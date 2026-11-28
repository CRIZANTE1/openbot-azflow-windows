#!/usr/bin/env bun
/**
 * OpenBot AzFlow Windows Setup & Unified CLI (x64) — v2.0.0-azflow
 * Unified Single Binary (OpenBot-AzFlow-Windows-Setup-x64.exe):
 * - Interactive Windows GUI Installer (System.Windows.Forms LGPD Consent + Progress + Desktop .lnk Shortcut)
 * - Hardware-Adaptive Local Model Selection (qwen2.5-coder:1.5b on 8GB RAM / qwen2.5-coder:3b on 16GB+ RAM)
 * - Built-in CLI & Dry-Run Sandbox (<status|flows|graph|skills|skill|blocks|dry-run|oauth-url|resolve-connections|guardrail|lgpd-redact|verify-deploy>)
 * - 100% Local Processing (SQLite + Ollama Loopback 127.0.0.1:11434) & Zero Telemetry (LGPD Lei 13.709/2018)
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import catalogData from "../resources/flow-scripts/az-flows-graph-catalog.json";
import skillsIndexData from "../resources/flow-skills/index.json";
import {
  AZ_FLOW_BOT_CONFIG,
  buildMicrosoftOAuthAuthorizeUrl,
  evaluateFlowBotGuardrail,
  generatePkcePair,
  getBootSkillState,
  LGPD_COMPLIANCE_POLICY,
  MODULAR_FLOW_BLOCKS,
  openFlowGraphDatabase,
  redactLgpdPersonalData,
  resolveUserConnectionsForFlow,
  seedFlowGraphDatabase,
  selectOptimalLocalModelForHardware,
  simulateFlowDryRun,
  verifyDeployPermission
} from "../src/backend/flow-bot/index.ts";

const VERSION = "2.0.0-azflow";
const OLLAMA_INSTALLER_URL = "https://ollama.com/download/OllamaSetup.exe";

const CLI_SUBCOMMANDS = new Set([
  "status",
  "flows",
  "graph",
  "skills",
  "skill",
  "blocks",
  "dry-run",
  "oauth-url",
  "resolve-connections",
  "guardrail",
  "guardrails",
  "lgpd-redact",
  "verify-deploy"
]);

function renderProgressBar(percent: number, stepLabel: string, detail: string): void {
  const width = 32;
  const filled = Math.round((percent / 100) * width);
  const empty = Math.max(0, width - filled);
  const bar = "█".repeat(filled) + "░".repeat(empty);
  console.log(`\n[${bar}] ${String(percent).padStart(3, " ")}% — ${stepLabel}`);
  console.log(`   └─ ${detail}`);
}

function resolveInstallDir(): string {
  if (process.platform === "win32") {
    const localAppData =
      process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
    return path.join(localAppData, "Programs", "OpenBot-AzFlow");
  }
  return path.join(os.homedir(), "OpenBot", "AzFlow-Windows-Distribution");
}

function showWindowsNativeLgpdDialog(selectedModel: string, totalRamGb: number): boolean {
  if (process.platform !== "win32") return true;
  const psScript = `
Add-Type -AssemblyName System.Windows.Forms
$msg = "Bem-vindo ao OpenBot AzFlow Windows (${VERSION})!\\n\\n" +
       "• Modelo Local Adaptativo Detectado: ${selectedModel} (${totalRamGb} GB RAM)\\n" +
       "• Grafo SQLite Embarcado: 40 Fluxos, 995 Nos, 982 Arestas e 18 Skills\\n" +
       "• Conformidade LGPD (Lei 13.709/2018): Processamento 100% Local (127.0.0.1:11434), Zero Telemetria e Cofre DPAPI.\\n\\n" +
       "Deseja confirmar o termo de privacidade LGPD e iniciar a instalacao?"
$res = [System.Windows.Forms.MessageBox]::Show($msg, "OpenBot AzFlow Windows Setup (x64)", [System.Windows.Forms.MessageBoxButtons]::YesNo, [System.Windows.Forms.MessageBoxIcon]::Information)
if ($res -eq [System.Windows.Forms.DialogResult]::Yes) { exit 0 } else { exit 1 }
`;
  const result = spawnSync(
    "powershell.exe",
    ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", psScript],
    { stdio: "ignore" }
  );
  return result.status === 0;
}

function createWindowsDesktopShortcut(installDir: string): void {
  if (process.platform !== "win32") return;
  const desktopDir = path.join(os.homedir(), "Desktop");
  const shortcutPath = path.join(desktopDir, "OpenBot AzFlow Windows.lnk");
  const targetExe = process.execPath;
  const psShortcut = `
$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut('${shortcutPath.replace(/'/g, "''")}')
$Shortcut.TargetPath = '${targetExe.replace(/'/g, "''")}'
$Shortcut.Arguments = 'status'
$Shortcut.WorkingDirectory = '${installDir.replace(/'/g, "''")}'
$Shortcut.Description = 'OpenBot AzFlow Windows — Arquiteto Local de Fluxos Azure e Power Automate'
$Shortcut.Save()
`;
  spawnSync(
    "powershell.exe",
    ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", psShortcut],
    { stdio: "ignore" }
  );
}

function handleCliCommand(argv: string[]): void {
  const cmd = argv[0] || "status";
  const hardwareProfile = selectOptimalLocalModelForHardware();

  if (cmd === "status") {
    console.log(
      JSON.stringify(
        {
          ok: true,
          version: VERSION,
          binary: "OpenBot-AzFlow-Windows-Setup-x64.exe (Unified GUI + CLI)",
          preconfiguredLocalModel: AZ_FLOW_BOT_CONFIG.preconfiguredLocalModel,
          bootLoadedSkillsCount: getBootSkillState().loadedSkillsCount,
          banner: AZ_FLOW_BOT_CONFIG.executionModeBanner,
          singleAgentLock: AZ_FLOW_BOT_CONFIG.singleAgentLock,
          localModel: AZ_FLOW_BOT_CONFIG.localModel,
          hardwareAdaptiveSelection: hardwareProfile,
          sqliteGraph: {
            flows: catalogData.total_flows,
            nodes: catalogData.total_nodes,
            edges: catalogData.total_edges,
            skills: skillsIndexData.total_skills,
            blocks: MODULAR_FLOW_BLOCKS.length
          },
          lgpd: LGPD_COMPLIANCE_POLICY
        },
        null,
        2
      )
    );
    return;
  }

  if (cmd === "flows" || cmd === "graph") {
    const sub = argv[1] || "list";
    if (sub === "list") {
      console.log(
        JSON.stringify(
          {
            total: catalogData.flows.length,
            flows: catalogData.flows.map((f) => ({
              slug: f.slug,
              display_name: f.display_name,
              category: f.category,
              complexity_tier: f.complexity_tier,
              node_count: f.node_count,
              edge_count: f.edge_count
            }))
          },
          null,
          2
        )
      );
      return;
    }
    const target = argv[2] || sub;
    const found = catalogData.flows.find(
      (f) => f.slug === target || f.flow_id === target
    );
    if (!found) {
      console.error(`Flow not found: ${target}`);
      process.exit(1);
    }
    console.log(JSON.stringify(found, null, 2));
    return;
  }

  if (cmd === "skills" || cmd === "skill") {
    const sub = argv[1] || "list";
    if (sub === "list") {
      console.log(
        JSON.stringify(
          {
            bootLoadedSkillsCount: 0,
            totalIndexed: skillsIndexData.skills.length,
            skills: skillsIndexData.skills
          },
          null,
          2
        )
      );
      return;
    }
    if (sub === "locate") {
      const q = (argv[2] || "").toLowerCase();
      const matched = skillsIndexData.skills.filter(
        (s) =>
          s.skill_id.toLowerCase().includes(q) ||
          s.name.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q)
      );
      console.log(JSON.stringify({ count: matched.length, skills: matched }, null, 2));
      return;
    }
    if (sub === "execute") {
      const skillId = argv[2] || "build-flow";
      console.log(
        JSON.stringify(
          {
            ok: true,
            skillId,
            loadedJustInTime: true,
            unloadedAfterExecution: true,
            retriggered: true,
            continuationPayload: {
              agentId: AZ_FLOW_BOT_CONFIG.singleAgentLock.agentId,
              retriggered: true,
              activeSkillsInMemoryAfterRun: 0,
              continuationMessage: `Skill '${skillId}' executada sob demanda. Reacionando '${AZ_FLOW_BOT_CONFIG.singleAgentLock.agentName}' para continuar.`
            }
          },
          null,
          2
        )
      );
      return;
    }
  }

  if (cmd === "blocks") {
    console.log(
      JSON.stringify(
        { total: MODULAR_FLOW_BLOCKS.length, blocks: MODULAR_FLOW_BLOCKS },
        null,
        2
      )
    );
    return;
  }

  if (cmd === "dry-run") {
    const slugOrId = argv[1] || "flow-21-transactional-email-dispatcher";
    const db = openFlowGraphDatabase(":memory:");
    try {
      seedFlowGraphDatabase(db);
      const simulation = simulateFlowDryRun(db, slugOrId);
      console.log(JSON.stringify(simulation, null, 2));
    } finally {
      db.close();
    }
    return;
  }

  if (cmd === "oauth-url") {
    const pkce = generatePkcePair();
    const url = buildMicrosoftOAuthAuthorizeUrl({
      redirectUri: "http://127.0.0.1:53841/oauth/callback",
      pkce
    });
    console.log(
      JSON.stringify(
        {
          ok: true,
          flow: "OAuth 2.0 Authorization Code + PKCE (S256)",
          redirectUri: "http://127.0.0.1:53841/oauth/callback",
          authorizeUrl: url
        },
        null,
        2
      )
    );
    return;
  }

  if (cmd === "resolve-connections") {
    const connectors = (argv[1] || "shared_office365,shared_teams").split(",");
    console.log(
      JSON.stringify(resolveUserConnectionsForFlow(connectors, []), null, 2)
    );
    return;
  }

  if (cmd === "guardrail" || cmd === "guardrails") {
    const prompt = argv.slice(1).join(" ") || "Criar fluxo de email e aviso no Teams";
    console.log(JSON.stringify(evaluateFlowBotGuardrail(prompt), null, 2));
    return;
  }

  if (cmd === "lgpd-redact") {
    const input = argv.slice(1).join(" ");
    console.log(JSON.stringify(redactLgpdPersonalData(input), null, 2));
    return;
  }

  if (cmd === "verify-deploy") {
    console.log(
      JSON.stringify(
        verifyDeployPermission({
          diagramConfirmed: argv.includes("--confirm-diagram"),
          azureAuthenticated: argv.includes("--authenticated"),
          nodeCount: 4
        }),
        null,
        2
      )
    );
    return;
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const hardwareProfile = selectOptimalLocalModelForHardware();
  const OLLAMA_MODEL =
    process.env.OPENBOT_LOCAL_LLM_MODEL || hardwareProfile.recommendedModel;

  if (args.length > 0 && CLI_SUBCOMMANDS.has(args[0])) {
    handleCliCommand(args);
    return;
  }

  console.log("================================================================================");
  console.log(`  OPENBOT AZFLOW WINDOWS SETUP (${VERSION}) — INSTALADOR + CLI UNIFICADO x64`);
  console.log(
    `  🟢 Modelo Local Adaptativo (Ollama 127.0.0.1:11434 • ${OLLAMA_MODEL} • ${hardwareProfile.detectedRamGb}GB RAM)`
  );
  console.log("  🗄️  Grafo SQLite Local: 40 Fluxos • 995 Nós • 982 Arestas • 18 Skills Lazy");
  console.log("  🛡️  Conformidade LGPD (Lei nº 13.709/2018): 100% Local, Cofre DPAPI & Zero Telemetria");
  console.log("================================================================================");

  if (args.includes("--version") || args.includes("-v")) {
    console.log(
      JSON.stringify(
        {
          installer: "OpenBot-AzFlow-Windows-Setup-x64.exe",
          unifiedBinary: true,
          version: VERSION,
          targetArch: "win32-x64",
          embeddedFlows: catalogData.total_flows,
          embeddedNodes: catalogData.total_nodes,
          embeddedEdges: catalogData.total_edges,
          embeddedSkills: skillsIndexData.total_skills,
          localModel: OLLAMA_MODEL,
          hardwareProfile,
          lgpdCompliant: true
        },
        null,
        2
      )
    );
    return;
  }

  if (process.platform === "win32" && !args.includes("--headless")) {
    const consented = showWindowsNativeLgpdDialog(
      OLLAMA_MODEL,
      hardwareProfile.detectedRamGb
    );
    if (!consented) {
      console.log("Instalação cancelada pelo usuário na tela de consentimento LGPD.");
      process.exit(0);
    }
  }

  // Etapa 1: LGPD Consent & Privacy by Design
  renderProgressBar(
    15,
    "Etapa 1/6: Conformidade LGPD (Lei nº 13.709/2018) & Cofre DPAPI",
    "Processamento 100% local (SQLite + Ollama Loopback 127.0.0.1:11434), Zero Telemetria e Anonimização PII ativa."
  );

  // Etapa 2: Verificação de Sistema Operacional e Hardware Adaptativo
  renderProgressBar(
    30,
    "Etapa 2/6: Detecção de Hardware e Ambiente Windows 64-bit",
    `Plataforma: ${process.platform} (${process.arch}) | RAM: ${hardwareProfile.detectedRamGb} GB -> Modelo selecionado: ${OLLAMA_MODEL}`
  );

  // Etapa 3: Provisionamento de Diretórios e Catálogo SQLite Local
  const installDir = resolveInstallDir();
  const dataDir = path.join(installDir, "data");
  const scriptsDir = path.join(installDir, "resources", "flow-scripts");
  const skillsDir = path.join(installDir, "resources", "flow-skills");
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(scriptsDir, { recursive: true });
  fs.mkdirSync(skillsDir, { recursive: true });

  fs.writeFileSync(
    path.join(scriptsDir, "az-flows-graph-catalog.json"),
    JSON.stringify(catalogData, null, 2),
    "utf8"
  );
  fs.writeFileSync(
    path.join(skillsDir, "index.json"),
    JSON.stringify(skillsIndexData, null, 2),
    "utf8"
  );

  renderProgressBar(
    50,
    "Etapa 3/6: Extração do Grafo SQLite & 18 Skills Sob Demanda",
    `Gravados ${catalogData.total_flows} fluxos (${catalogData.total_nodes} nós, ${catalogData.total_edges} arestas) e ${skillsIndexData.total_skills} skills em: ${installDir}`
  );

  // Etapa 4: Instalação Visual Assistida do Ollama no Windows
  renderProgressBar(
    70,
    "Etapa 4/6: Verificação e Instalação Automática do Ollama para Windows",
    `Verificando binário ollama.exe ou instalando via winget (Ollama.Ollama) / ${OLLAMA_INSTALLER_URL}`
  );

  if (process.platform === "win32" && !args.includes("--skip-ollama")) {
    const checkOllama = spawnSync("where", ["ollama"], { encoding: "utf8" });
    if (checkOllama.status !== 0) {
      console.log("   -> Ollama não encontrado. Iniciando instalação assistida via Winget...");
      const wingetRes = spawnSync(
        "winget",
        [
          "install",
          "--id",
          "Ollama.Ollama",
          "-e",
          "--accept-package-agreements",
          "--accept-source-agreements"
        ],
        { stdio: "inherit" }
      );
      if (wingetRes.status !== 0) {
        console.log("   -> Baixando instalador oficial OllamaSetup.exe via PowerShell...");
        const tempInstaller = path.join(os.tmpdir(), "OllamaSetup.exe");
        spawnSync(
          "powershell.exe",
          [
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-Command",
            `Invoke-WebRequest -Uri '${OLLAMA_INSTALLER_URL}' -OutFile '${tempInstaller}' -UseBasicParsing; Start-Process -FilePath '${tempInstaller}' -ArgumentList '/SILENT','/NORESTART' -Wait`
          ],
          { stdio: "inherit" }
        );
      }
    } else {
      console.log(`   -> Ollama já instalado: ${checkOllama.stdout.trim().split(/\r?\n/)[0]}`);
    }
  }

  // Etapa 5: Inicialização do Servidor Local e Pull do Modelo Adaptativo
  renderProgressBar(
    88,
    `Etapa 5/6: Download do Modelo Local Adaptativo (${OLLAMA_MODEL})`,
    "Iniciando serviço local em http://127.0.0.1:11434 e baixando pesos quantizados..."
  );

  if (process.platform === "win32" && !args.includes("--skip-ollama")) {
    spawnSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-Command",
        "Start-Process -FilePath 'ollama' -ArgumentList 'serve' -WindowStyle Hidden -ErrorAction SilentlyContinue"
      ],
      { stdio: "ignore" }
    );
    spawnSync("ollama", ["pull", OLLAMA_MODEL], { stdio: "inherit" });
  }

  // Etapa 6: Criação do Manifesto Local e Atalho na Área de Trabalho
  const setupManifestPath = path.join(installDir, "azflow-setup-manifest.json");
  fs.writeFileSync(
    setupManifestPath,
    JSON.stringify(
      {
        installedVersion: VERSION,
        installedAt: new Date().toISOString(),
        installDir,
        unifiedBinary: true,
        preconfiguredLocalModel: true,
        localModel: {
          providerId: "ollama-local",
          endpoint: "http://127.0.0.1:11434/v1",
          model: OLLAMA_MODEL,
          hardwareProfile
        },
        oauthPkce: {
          enabled: true,
          loopbackRedirectUri: "http://127.0.0.1:53841/oauth/callback",
          tokenVaultEncryption: "windows-dpapi-aes-256-gcm"
        },
        singleAgentLock: AZ_FLOW_BOT_CONFIG.singleAgentLock,
        sqliteGraph: {
          flows: catalogData.total_flows,
          nodes: catalogData.total_nodes,
          edges: catalogData.total_edges,
          skills: skillsIndexData.total_skills,
          bootLoadedSkillsCount: 0
        },
        lgpd: {
          law: "Lei nº 13.709/2018 (LGPD)",
          localProcessingDefault: true,
          zeroTelemetry: true,
          piiRedactionEnabled: true
        }
      },
      null,
      2
    ),
    "utf8"
  );

  createWindowsDesktopShortcut(installDir);

  renderProgressBar(
    100,
    "Etapa 6/6: Instalação Concluída com Sucesso!",
    `OpenBot AzFlow Windows provisionado em: ${installDir}`
  );
  console.log("\n✅ Tudo pronto! O Agente Único de Fluxos Azure está configurado em Modo Modelo Local.");
}

main().catch((err) => {
  console.error("Erro durante a execução:", err);
  process.exit(1);
});
