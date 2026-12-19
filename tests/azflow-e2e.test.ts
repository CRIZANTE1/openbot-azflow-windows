import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "bun:test";
import {
  applyBlockParameterOverrides,
  AZ_FLOW_BOT_CONFIG,
  buildMicrosoftOAuthAuthorizeUrl,
  compileGraphToPowerAutomateWdl,
  composeCommonFlowFromBlocks,
  evaluateFlowBotGuardrail,
  executeFlowSkillAndRetrigger,
  generatePkcePair,
  getAzFlowBotConfig,
  getBootSkillState,
  getFlowTopologyCompact,
  getOllamaVisualSetupSteps,
  getSubgraphNodes,
  LGPD_COMPLIANCE_POLICY,
  listFlowGraphTableNames,
  locateFlowSkill,
  MODULAR_FLOW_BLOCKS,
  openFlowGraphDatabase,
  protectTokenSecret,
  purgeUserLocalDataLgpd,
  redactLgpdPersonalData,
  registerSharePointFileMirror,
  resolveUserConnectionsForFlow,
  seedFlowGraphDatabase,
  selectOptimalLocalModelForHardware,
  simulateFlowDryRun,
  startLocalOAuthLoopbackServer,
  syncSharePointFileMirrorOnce,
  unprotectTokenSecret,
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

describe("OpenBot AzFlow Windows v2.1 — Suíte Automatizada Completa (Unit + Integration + CLI E2E + MCP + LGPD + Security)", () => {
  it("1. [Config & Single-Agent Lock + Seleção Adaptativa Gemma 4 E2B] valida Modelo Local pré-configurado (local-gemma 127.0.0.1:8080) e perfil adaptativo por RAM/GPU", () => {
    const cfg = getAzFlowBotConfig();
    expect(cfg.preconfiguredLocalModel).toBe(true);
    expect(cfg.executionModeBanner).toContain("MODELO LOCAL PRÉ-CONFIGURADO");
    expect(cfg.localModel.providerId).toBe("local-gemma");
    expect(cfg.localModel.baseUrl).toBe("http://127.0.0.1:8080/v1");
    expect(cfg.localModel.defaultModel).toBe("gemma-4-E2B-it");
    expect(cfg.localModel.modelFile).toBe("gemma-4-E2B-it-Q4_0.gguf");
    expect(cfg.localModel.autoInstallOnWindows).toBe(true);
    expect(cfg.localModel.autoPullModelOnBoot).toBe(true);
    expect(cfg.localModel.installerUrl).toContain("llama.cpp/releases/download");
    expect(cfg.localModel.modelDownloadUrl).toContain("gemma-4-E2B-it-Q4_0.gguf");
    expect(cfg.singleAgentLock.enabled).toBe(true);
    expect(cfg.singleAgentLock.agentId).toBe("az-flow-architect");
    expect(cfg.singleAgentLock.allowCreateAgent).toBe(false);
    expect(cfg.singleAgentLock.allowConnectMcp).toBe(false);
    expect(cfg.singleAgentLock.requireAppLogin).toBe(false);

    // Seleção adaptativa do perfil Gemma 4 E2B conforme RAM / GPU
    const lowRam = selectOptimalLocalModelForHardware({
      totalMemBytes: 8 * 1024 ** 3,
      hasDedicatedGpu: false
    });
    expect(lowRam.recommendedModel).toBe("gemma-4-E2B-it");
    expect(lowRam.recommendedContextSize).toBe(2048);

    const highRam = selectOptimalLocalModelForHardware({
      totalMemBytes: 16 * 1024 ** 3,
      hasDedicatedGpu: false
    });
    expect(highRam.recommendedModel).toBe("gemma-4-E2B-it");
    expect(highRam.recommendedContextSize).toBe(4096);

    const dedicatedGpu = selectOptimalLocalModelForHardware({
      totalMemBytes: 8 * 1024 ** 3,
      hasDedicatedGpu: true
    });
    expect(dedicatedGpu.recommendedModel).toBe("gemma-4-E2B-it");
    expect(dedicatedGpu.recommendedContextSize).toBe(4096);
  });

  it("2. [SQLite Flow Graph] popula 40 fluxos (995 nós, 982 arestas), 18 skills e 9 blocos modulares com input_schema_json", () => {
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
      expect(stats.blocksCount).toBe(9);

      const blockWithInputs = MODULAR_FLOW_BLOCKS.find(
        (b) => b.block_id === "action-send-email-html"
      );
      const parsedSchema = JSON.parse(blockWithInputs?.input_schema_json ?? "[]");
      expect(parsedSchema.length).toBeGreaterThanOrEqual(3);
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

  it("5. [Block Composer, Parameter Overrides & WDL Compiler] cria fluxo customizado aplicando overrides de parâmetros sem editar JSON bruto", () => {
    const db = openFlowGraphDatabase(":memory:");
    try {
      seedFlowGraphDatabase(db);

      const composed = composeCommonFlowFromBlocks(db, {
        slug: "test-email-agent-teams",
        displayName: "Automação de E-mail com Agente IA e Teams",
        blockIds: [
          "trigger-outlook-new-email",
          "action-invoke-copilot-agent",
          "action-teams-post-card",
          "action-send-email-html"
        ],
        userParameters: {
          recipientEmail: "diretoria@empresa.local",
          emailSubject: "[Urgente] Alerta de Operação",
          teamsCardTitle: "Incidente Crítico Detectado"
        }
      });
      expect(composed.ok).toBe(true);
      expect(composed.nodeCount).toBe(4);

      const wdl = compileGraphToPowerAutomateWdl(db, "test-email-agent-teams", {
        availableUserConnections: [
          {
            connectorId: "shared_office365",
            connectionName: "shared-office365-real-guid-01",
            displayName: "Office 365 Outlook",
            status: "Connected"
          }
        ]
      });
      expect(wdl).not.toBeNull();
      expect(Object.keys(wdl?.definition.actions ?? {}).length).toBe(3);

      const emailAction = wdl?.definition.actions[
        "step_4_action_send_email_html"
      ] as any;
      expect(emailAction?.inputs?.parameters?.["emailMessage/To"]).toBe("diretoria@empresa.local");
      expect(emailAction?.inputs?.parameters?.["emailMessage/Subject"]).toBe(
        "[Urgente] Alerta de Operação"
      );
      expect(wdl?.connectionReferences?.shared_office365?.connectionName).toBe(
        "shared-office365-real-guid-01"
      );

      // Valida helper unitário de overrides
      const overriddenJson = applyBlockParameterOverrides(
        JSON.stringify({
          type: "Recurrence",
          recurrence: { frequency: "Day", interval: 1 }
        }),
        { scheduleHour: "14" }
      );
      expect(JSON.parse(overriddenJson).recurrence.schedule.hours).toEqual(["14"]);
    } finally {
      db.close();
    }
  });

  it("6. [Recursive Scope/Loop/Condition Compiler] reconstrói sub-árvores de escopos aninhados (parent_scope_id !== null) de baixo para cima", () => {
    const db = openFlowGraphDatabase(":memory:");
    try {
      seedFlowGraphDatabase(db);
      // Busca um nó filho aninhado (parent_scope_id IS NOT NULL) em qualquer fluxo do catálogo
      const childNode = db
        .prepare(
          "SELECT flow_id, node_id, parent_scope_id, wdl_fragment_json FROM az_flow_nodes WHERE parent_scope_id IS NOT NULL LIMIT 1"
        )
        .get() as any;
      expect(childNode).toBeTruthy();

      const updatedFrag = JSON.parse(childNode.wdl_fragment_json);
      updatedFrag.metadata = { modifiedInSqliteTest: true };
      db.prepare(
        "UPDATE az_flow_nodes SET wdl_fragment_json = ? WHERE flow_id = ? AND node_id = ?"
      ).run(JSON.stringify(updatedFrag), childNode.flow_id, childNode.node_id);

      const compiled = compileGraphToPowerAutomateWdl(db, childNode.flow_id);
      expect(compiled).not.toBeNull();
      const serialized = JSON.stringify(compiled?.definition.actions);
      expect(serialized).toContain('"modifiedInSqliteTest":true');
    } finally {
      db.close();
    }
  });

  it("7. [OAuth2 PKCE + Loopback + Cofre DPAPI/AES-256-GCM] gera par PKCE S256, cifra/decifra segredo e recebe callback OAuth local", async () => {
    const pkce = generatePkcePair();
    expect(pkce.codeVerifier.length).toBeGreaterThanOrEqual(40);
    expect(pkce.codeChallenge.length).toBeGreaterThanOrEqual(40);

    const authUrl = buildMicrosoftOAuthAuthorizeUrl({
      redirectUri: "http://127.0.0.1:53841/oauth/callback",
      pkce
    });
    expect(authUrl).toContain("code_challenge_method=S256");
    expect(authUrl).toContain(encodeURIComponent(pkce.codeChallenge));

    // Testa criptografia em repouso do cofre de tokens (DPAPI / AES-256-GCM)
    const rawToken = JSON.stringify({ accessToken: "mock-oauth-token-123", expiresOn: 999999 });
    const encrypted = protectTokenSecret(rawToken);
    expect(JSON.stringify(encrypted)).not.toContain("mock-oauth-token-123");
    const decrypted = unprotectTokenSecret(encrypted);
    expect(decrypted).toBe(rawToken);

    // Testa servidor loopback efêmero OAuth2
    const loopback = await startLocalOAuthLoopbackServer();
    try {
      const callbackRes = await fetch(
        `${loopback.redirectUri}?code=auth_code_ok_777&state=${encodeURIComponent(loopback.pkce.state)}`
      );
      expect(callbackRes.status).toBe(200);
      const html = await callbackRes.text();
      expect(html).toContain("Autenticação Microsoft Concluída");
    } finally {
      await loopback.close();
    }
  });

  it("8. [Auto-Discovery & Auto-Bind de Conexões Power Automate] mapeia conexões ativas e gera URL de 1 clique para conexões ausentes", () => {
    const report = resolveUserConnectionsForFlow(
      ["shared_office365", "shared_teams", "builtin_recurrence"],
      [
        {
          connectorId: "shared_office365",
          connectionName: "conn-o365-active-01",
          displayName: "Office 365 Outlook",
          status: "Connected"
        }
      ],
      "Default-Enterprise-Env"
    );

    expect(report.allConnected).toBe(false);
    expect(report.missingConnectors.map((m) => m.connectorId)).toEqual(["shared_teams"]);
    expect(report.resolvedReferences.shared_office365?.status).toBe("Connected");
    expect(report.resolvedReferences.shared_office365?.connectionName).toBe(
      "conn-o365-active-01"
    );
    expect(report.missingConnectors[0]?.oneClickConsentUrl).toContain(
      "make.powerautomate.com/environments/Default-Enterprise-Env/connections?apiName=shared_teams"
    );
  });

  it("9. [Simulador Local Dry-Run Pré-Deploy] simula fluxo localmente gerando preview de E-mail HTML, Adaptive Card do Teams e resposta do Agente IA", () => {
    const db = openFlowGraphDatabase(":memory:");
    try {
      seedFlowGraphDatabase(db);
      composeCommonFlowFromBlocks(db, {
        slug: "dry-run-preview-flow",
        displayName: "Fluxo Completo com Preview Local",
        blockIds: [
          "trigger-outlook-new-email",
          "action-invoke-copilot-agent",
          "action-teams-post-card",
          "action-send-email-html"
        ],
        userParameters: {
          recipientEmail: "analista@empresa.local",
          emailSubject: "Resumo Diário Simulado"
        }
      });

      const dryRun = simulateFlowDryRun(db, "dry-run-preview-flow", {
        senderEmail: "analista@empresa.local",
        subject: "Resumo Diário Simulado"
      });
      expect(dryRun).not.toBeNull();
      expect(dryRun?.ok).toBe(true);
      expect(dryRun?.stepsTrace.length).toBe(4);
      expect(dryRun?.previews.emailHtmlPreview).toContain("Resumo Diário Simulado");
      expect(dryRun?.previews.teamsAdaptiveCardPreview.type).toBe("AdaptiveCard");
      expect(dryRun?.previews.copilotAgentReplyPreview).toContain("analista@empresa.local");
    } finally {
      db.close();
    }
  });

  it("10. [Guardrails & Deploy Gate] bloqueia novos agentes, MCPs, assuntos aleatórios e deploy sem confirmação de diagrama", () => {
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

  it("11. [LGPD & Visual Feedback] valida barra de progresso de 7 fases, anonimizador PII e Direito de Eliminação (Art. 18)", () => {
    expect(LGPD_COMPLIANCE_POLICY.privacyByDesign.zeroTelemetry).toBe(true);
    const steps = getOllamaVisualSetupSteps("ollama_binary_install");
    expect(steps.length).toBe(7);
    expect(steps.find((s) => s.id === "ollama_binary_install")?.status).toBe("in_progress");

    const syntheticBearerSample = ["Bearer", "token123456789012"].join(" ");
    const redacted = redactLgpdPersonalData(
      `CPF 123.456.789-00 CNPJ 12.345.678/0001-99 email user@corp.com tel (11) 98888-7777 ${syntheticBearerSample}`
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

  it("12. [E2E CLI & MCP Server] executa azflow-cli status, dry-run do instalador unificado e protocolo JSON-RPC MCP stdio", async () => {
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

  it("13. [Security & White-Label Audit] garante ZERO credenciais, ZERO tokens, ZERO URLs reais de Dataverse e ZERO caminhos pessoais no repositório", () => {
    const files = collectRepoFiles(REPO_ROOT);
    expect(files.length).toBeGreaterThan(50);

    const forbiddenInternalArtifacts = new RegExp(
      [
        "https?://org[0-9a-f]{8}\\.crm\\d?\\.dynamics\\.com",
        "[?&]sig=[A-Za-z0-9%+/=_-]{15,}",
        "/Users/[A-Za-z0-9._-]+/"
      ].join("|"),
      "i"
    );
    const forbiddenSecrets = /\b(eyJ[A-Za-z0-9_-]{15,}|sk-[A-Za-z0-9]{20,}|gh[po]_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z-_]{35})\b/;

    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      expect(forbiddenInternalArtifacts.test(content)).toBe(false);
      expect(forbiddenSecrets.test(content)).toBe(false);
    }
  });

  it("14. [SharePoint <-> Local File Python Mirror] compõe fluxo Outlook -> IA -> SharePoint UpdateFile e sincroniza espelho .txt via Python", () => {
    const db = openFlowGraphDatabase(":memory:");
    try {
      seedFlowGraphDatabase(db);
      const composed = composeCommonFlowFromBlocks(db, {
        slug: "email-placa-sharepoint-mirror-txt",
        displayName: "Extrair Placa e Nome do E-mail para TXT Espelhado no SharePoint",
        category: "sharepoint",
        blockIds: [
          "trigger-outlook-new-email",
          "action-invoke-copilot-agent",
          "action-sharepoint-update-mirrored-file"
        ]
      });
      expect(composed.ok).toBe(true);
      expect(composed.nodeCount).toBe(3);
      const wdl = compileGraphToPowerAutomateWdl(db, "email-placa-sharepoint-mirror-txt");
      expect(wdl?.connectionReferences.shared_sharepointonline).toBeDefined();
    } finally {
      db.close();
    }

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "azflow-sp-mirror-"));
    try {
      const localTxt = path.join(tmpDir, "local", "placas_motoristas.txt");
      const remoteSpTxt = path.join(tmpDir, "sharepoint", "placas_motoristas.txt");
      fs.mkdirSync(path.dirname(remoteSpTxt), { recursive: true });
      fs.writeFileSync(remoteSpTxt, "PLACA: ABC-1D23 | MOTORISTA: JOAO SILVA\n", "utf8");

      // 1. Bind & Pull from SharePoint to Local via TypeScript + Python
      const reg = registerSharePointFileMirror({
        localPath: localTxt,
        remoteMirrorPath: remoteSpTxt,
        stateDir: tmpDir
      });
      expect(reg.ok).toBe(true);

      const syncPull = syncSharePointFileMirrorOnce(reg.mirror.id, tmpDir);
      expect(syncPull.results[0]?.action).toBe("pulled_from_sharepoint");
      expect(fs.readFileSync(localTxt, "utf8")).toContain("ABC-1D23");

      // 2. Edit Local .txt -> Push to SharePoint via Python watch script
      fs.appendFileSync(localTxt, "PLACA: XYZ-9K88 | MOTORISTA: MARIA SOUZA\n", "utf8");
      const pyScript = path.join(REPO_ROOT, "scripts", "sharepoint-file-mirror.py");
      const pyBin = process.platform === "win32" ? "python" : "python3";
      const pyWatch = spawnSync(
        pyBin,
        [pyScript, "watch", "--interval", "0.2", "--max-cycles", "1"],
        {
          encoding: "utf8",
          env: { ...process.env, AZFLOW_MIRROR_STATE_DIR: tmpDir }
        }
      );
      expect(pyWatch.status).toBe(0);
      const watchJson = JSON.parse(pyWatch.stdout);
      expect(watchJson.ok).toBe(true);
      expect(watchJson.events[0]?.action).toBe("pushed_to_sharepoint");
      expect(fs.readFileSync(remoteSpTxt, "utf8")).toContain("XYZ-9K88");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
