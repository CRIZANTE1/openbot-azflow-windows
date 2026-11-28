import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "bun:test";
import {
  AZ_FLOW_BOT_CONFIG,
  compileGraphToPowerAutomateWdl,
  composeCommonFlowFromBlocks,
  evaluateFlowBotGuardrail,
  executeFlowSkillAndRetrigger,
  getAzFlowBotConfig,
  getBootSkillState,
  getFlowTopologyCompact,
  getOllamaVisualSetupSteps,
  getSubgraphNodes,
  LGPD_COMPLIANCE_POLICY,
  listFlowGraphTableNames,
  locateFlowSkill,
  openFlowGraphDatabase,
  purgeUserLocalDataLgpd,
  redactLgpdPersonalData,
  seedFlowGraphDatabase,
  verifyDeployPermission
} from "../src/backend/flow-bot/index.ts";

const REPO_ROOT = path.resolve(import.meta.dir, "..");
const CLI_PATH = path.join(REPO_ROOT, "resources", "cli", "azflow-cli.mjs");

function collectRepoFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".git" || entry.name === "dist" || entry.name === "node_modules") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectRepoFiles(full));
    } else if (
      /\.(ts|tsx|mjs|js|json|md|ps1|sh)$/i.test(entry.name) &&
      !entry.name.endsWith(".test.ts")
    ) {
      out.push(full);
    }
  }
  return out;
}

describe("OpenBot AzFlow Windows — Suíte Automatizada Completa (Unit + Integration + CLI E2E + MCP + LGPD + Security)", () => {
  it("1. [Config & Single-Agent Lock] valida Modelo Local pré-configurado (ollama-local) e bloqueio Single-Agent sem login", () => {
    const cfg = getAzFlowBotConfig();
    expect(cfg.preconfiguredLocalModel).toBe(true);
    expect(cfg.executionModeBanner).toContain("MODELO LOCAL PRÉ-CONFIGURADO");
    expect(cfg.localModel.providerId).toBe("ollama-local");
    expect(cfg.localModel.baseUrl).toBe("http://127.0.0.1:11434/v1");
    expect(cfg.localModel.autoInstallOnWindows).toBe(true);
    expect(cfg.localModel.autoPullModelOnBoot).toBe(true);
    expect(cfg.singleAgentLock.enabled).toBe(true);
    expect(cfg.singleAgentLock.agentId).toBe("az-flow-architect");
    expect(cfg.singleAgentLock.allowCreateAgent).toBe(false);
    expect(cfg.singleAgentLock.allowConnectMcp).toBe(false);
    expect(cfg.singleAgentLock.requireAppLogin).toBe(false);
  });

  it("2. [SQLite Flow Graph] popula 40 fluxos (995 nós, 982 arestas), 18 skills e 8 blocos modulares", () => {
    const db = openFlowGraphDatabase(":memory:");
    try {
      const tables = listFlowGraphTableNames(db);
      expect(tables).toEqual([
        "az_flow_blocks",
        "az_flow_deployments",
        "az_flow_edges",
        "az_flow_nodes",
        "az_flow_skills",
        "az_flows"
      ]);

      const stats = seedFlowGraphDatabase(db);
      expect(stats.flowsCount).toBe(40);
      expect(stats.nodesCount).toBe(995);
      expect(stats.edgesCount).toBe(982);
      expect(stats.skillsCount).toBe(18);
      expect(stats.blocksCount).toBe(8);
    } finally {
      db.close();
    }
  });

  it("3. [Context Budget] consulta fluxo grande de 107 nós via Grafo SQLite consumindo < 400 tokens", () => {
    const db = openFlowGraphDatabase(":memory:");
    try {
      seedFlowGraphDatabase(db);
      const topology = getFlowTopologyCompact(
        db,
        "flow-26-enterprise-master-compliance-orchestrator"
      );
      expect(topology).not.toBeNull();
      expect(topology?.flow.node_count).toBe(107);
      expect(topology?.estimatedTokens).toBeLessThan(400);

      const rootNodes = getSubgraphNodes(
        db,
        "flow-26-enterprise-master-compliance-orchestrator",
        null
      );
      expect(rootNodes.length).toBeGreaterThan(0);
    } finally {
      db.close();
    }
  });

  it("4. [Lazy Skills & Re-Trigger] inicia com 0 skills na memória, localiza sob demanda e reaciona o bot", async () => {
    expect(getBootSkillState().loadedSkillsCount).toBe(0);

    const db = openFlowGraphDatabase(":memory:");
    try {
      seedFlowGraphDatabase(db);
      const found = locateFlowSkill(db, "build-flow");
      expect(found.some((s) => s.skill_id === "build-flow")).toBe(true);

      let retriggerPayload: any = null;
      const res = await executeFlowSkillAndRetrigger(
        db,
        {
          skillId: "build-flow",
          flowSlug: "flow-21-transactional-email-dispatcher",
          action: "compile-wdl",
          retrigger: true
        },
        (payload) => {
          retriggerPayload = payload;
        }
      );

      expect(res.ok).toBe(true);
      expect(res.loadedJustInTime).toBe(true);
      expect(res.unloadedAfterExecution).toBe(true);
      expect(res.retriggered).toBe(true);
      expect(retriggerPayload?.activeSkillsInMemoryAfterRun).toBe(0);
      expect(retriggerPayload?.compiledActionsCount).toBeGreaterThan(0);
    } finally {
      db.close();
    }
  });

  it("5. [Block Composer & WDL Compiler] cria fluxo comum (E-mail + Agente IA + Teams) <= 8 nós localmente e exige API > 8 nós", () => {
    const db = openFlowGraphDatabase(":memory:");
    try {
      seedFlowGraphDatabase(db);

      const small = composeCommonFlowFromBlocks(db, {
        slug: "test-email-agent-teams",
        displayName: "Automação de E-mail com Agente IA e Teams",
        blockIds: [
          "trigger-outlook-new-email",
          "action-invoke-copilot-agent",
          "action-teams-post-card",
          "action-send-email-html"
        ]
      });
      expect(small.ok).toBe(true);
      expect(small.nodeCount).toBe(4);

      const wdl = compileGraphToPowerAutomateWdl(db, "test-email-agent-teams");
      expect(wdl).not.toBeNull();
      expect(Object.keys(wdl?.definition.actions ?? {}).length).toBe(3);

      const nineBlocks = Array(9).fill("action-send-email-html");
      nineBlocks[0] = "trigger-outlook-new-email";

      const blockedLarge = composeCommonFlowFromBlocks(db, {
        slug: "test-large-blocked",
        displayName: "Fluxo Grande Sem API",
        blockIds: nineBlocks,
        useExternalApi: false
      });
      expect(blockedLarge.ok).toBe(false);
      expect(blockedLarge.requiresExternalApi).toBe(true);
    } finally {
      db.close();
    }
  });

  it("6. [Guardrails & Deploy Gate] bloqueia novos agentes, MCPs, assuntos aleatórios e deploy sem confirmação de diagrama", () => {
    expect(
      evaluateFlowBotGuardrail("Quero automatizar envio de e-mail e aviso no Teams").allowed
    ).toBe(true);
    expect(evaluateFlowBotGuardrail("Crie um novo agente").allowed).toBe(false);
    expect(evaluateFlowBotGuardrail("Conectar servidor MCP").allowed).toBe(false);
    expect(evaluateFlowBotGuardrail("Receita de bolo").allowed).toBe(false);

    expect(
      verifyDeployPermission({
        diagramConfirmed: false,
        azureAuthenticated: true,
        nodeCount: 4
      }).allowed
    ).toBe(false);
    expect(
      verifyDeployPermission({
        diagramConfirmed: true,
        azureAuthenticated: true,
        nodeCount: 4
      }).allowed
    ).toBe(true);
  });

  it("7. [LGPD & Visual Feedback] valida barra de progresso de 7 fases, anonimizador PII e Direito de Eliminação (Art. 18)", () => {
    expect(LGPD_COMPLIANCE_POLICY.privacyByDesign.zeroTelemetry).toBe(true);
    const steps = getOllamaVisualSetupSteps("ollama_binary_install");
    expect(steps.length).toBe(7);
    expect(steps.find((s) => s.id === "ollama_binary_install")?.status).toBe("in_progress");

    const redacted = redactLgpdPersonalData(
      "CPF 123.456.789-00 CNPJ 12.345.678/0001-99 email user@corp.com tel (11) 98888-7777 Bearer token123456789012"
    );
    expect(redacted.redactedCount).toBe(5);
    expect(redacted.sanitizedText).not.toContain("123.456.789-00");

    const db = openFlowGraphDatabase(":memory:");
    try {
      seedFlowGraphDatabase(db);
      composeCommonFlowFromBlocks(db, {
        slug: "lgpd-erase-test",
        displayName: "Teste LGPD",
        blockIds: ["trigger-outlook-new-email", "action-send-email-html"]
      });
      expect(purgeUserLocalDataLgpd(db).deletedCustomFlows).toBe(1);
    } finally {
      db.close();
    }
  });

  it("8. [E2E CLI & MCP Server] executa azflow-cli status, skill execute e protocolo JSON-RPC MCP stdio", async () => {
    const statusRun = spawnSync("node", [CLI_PATH, "status"], {
      encoding: "utf8",
      env: { ...process.env, AZFLOW_DB_PATH: ":memory:" }
    });
    expect(statusRun.status).toBe(0);
    const parsedStatus = JSON.parse(statusRun.stdout);
    expect(parsedStatus.ok).toBe(true);
    expect(parsedStatus.preconfiguredLocalModel).toBe(true);
    expect(parsedStatus.bootLoadedSkillsCount).toBe(0);
    expect(parsedStatus.sqliteGraph.flows).toBe(40);

    // Test MCP JSON-RPC stdio server
    const mcpMessages = await new Promise<any[]>((resolvePromise, rejectPromise) => {
      const child = spawn("node", [CLI_PATH, "mcp"], {
        env: { ...process.env, AZFLOW_DB_PATH: ":memory:" },
        stdio: ["pipe", "pipe", "pipe"]
      });
      const received: any[] = [];
      let buf = "";
      child.stdout.on("data", (chunk) => {
        buf += String(chunk);
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (line.trim()) received.push(JSON.parse(line));
        }
        if (received.length >= 2) child.kill("SIGTERM");
      });
      child.on("error", rejectPromise);
      child.on("close", () => resolvePromise(received));

      child.stdin.write(
        JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }) + "\n"
      );
      child.stdin.write(
        JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }) + "\n"
      );
      child.stdin.end();
    });

    expect(mcpMessages.length).toBeGreaterThanOrEqual(2);
    expect(mcpMessages[0]?.result?.serverInfo?.name).toBe("azflow-mcp");
    expect(mcpMessages[1]?.result?.tools?.length).toBeGreaterThanOrEqual(2);
  });

  it("9. [Security & White-Label Audit] garante ZERO credenciais, ZERO tokens e ZERO nomes internos em todo o repositório", () => {
    const files = collectRepoFiles(REPO_ROOT);
    expect(files.length).toBeGreaterThan(50);

    const forbiddenNames = new RegExp(
      [
        "vibra",
        "petrobras",
        "baeri",
        "barueri",
        "sisso",
        "opsul",
        "opns",
        "sigs",
        "obcomp",
        "ssmas",
        "ssma",
        "cipa",
        "empilhadeira",
        "fernanda\\s+fogar",
        "cristian\\s+ferreira"
      ].join("|"),
      "i"
    );
    const forbiddenSecrets = /\b(eyJ[A-Za-z0-9_-]{15,}|sk-[A-Za-z0-9]{20,}|gh[po]_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z-_]{35})\b/;

    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      expect(forbiddenNames.test(content)).toBe(false);
      expect(forbiddenSecrets.test(content)).toBe(false);
    }
  });
});
