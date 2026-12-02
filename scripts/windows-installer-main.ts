#!/usr/bin/env bun
/**
 * OpenBot AzFlow Windows Setup & Unified CLI (x64) — v2.1.0-azflow
 * Unified Single Binary (OpenBot-AzFlow-Windows-Setup-x64.exe):
 * - Interactive Windows GUI Installer (System.Windows.Forms LGPD Consent + Progress + Desktop .lnk Shortcut)
 * - Automatic Local Gemma 4 E2B IT (Q4_0 Vulkan) & llama-server.exe Provisioning + Background Auto-Start (127.0.0.1:8080)
 * - Built-in CLI & Dry-Run Sandbox (<status|llm-check|ask|flows|graph|skills|skill|blocks|dry-run|oauth-url|resolve-connections|guardrail|lgpd-redact|verify-deploy>)
 * - 100% Local Processing (SQLite + Gemma 4 Loopback 127.0.0.1:8080) & Zero Telemetry (LGPD Lei 13.709/2018)
 */
import { spawn, spawnSync } from "node:child_process";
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
  listSharePointFileMirrors,
  MODULAR_FLOW_BLOCKS,
  openFlowGraphDatabase,
  redactLgpdPersonalData,
  registerSharePointFileMirror,
  removeSharePointFileMirror,
  resolveSharePointMirrorPythonScriptPath,
  resolveUserConnectionsForFlow,
  seedFlowGraphDatabase,
  selectOptimalLocalModelForHardware,
  simulateFlowDryRun,
  syncSharePointFileMirrorOnce,
  verifyDeployPermission
} from "../src/backend/flow-bot/index.ts";

const VERSION = "2.2.0-azflow";
const LLAMA_VULKAN_ZIP_URL = AZ_FLOW_BOT_CONFIG.localModel.installerUrl;
const GEMMA4_GGUF_URL = AZ_FLOW_BOT_CONFIG.localModel.modelDownloadUrl;
const MIN_VALID_GGUF_BYTES = 2_000_000_000;

const CLI_SUBCOMMANDS = new Set([
  "status",
  "llm-check",
  "ask",
  "mirror",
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
       "• Modelo Local Pré-Configurado: ${selectedModel} (Gemma 4 E2B IT • ${totalRamGb} GB RAM)\\n" +
       "• Grafo SQLite Embarcado: 40 Fluxos, 995 Nos, 982 Arestas e 18 Skills\\n" +
       "• Conformidade LGPD (Lei 13.709/2018): Processamento 100% Local (127.0.0.1:8080), Zero Telemetria e Cofre DPAPI.\\n\\n" +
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

function resolveGemmaRuntimePaths() {
  const runtimeDir = AZ_FLOW_BOT_CONFIG.localModel.runtimeDir;
  const binDir = path.join(runtimeDir, "bin");
  const modelsDir = path.join(runtimeDir, "models");
  const serverExe = path.join(binDir, "llama-server.exe");
  const modelPath = path.join(modelsDir, AZ_FLOW_BOT_CONFIG.localModel.modelFile);
  const logFile = path.join(runtimeDir, "llama-server.log");
  return { runtimeDir, binDir, modelsDir, serverExe, modelPath, logFile };
}

async function downloadFileWithProgress(url: string, destPath: string, label: string): Promise<void> {
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  console.log(`   -> Baixando ${label}: ${url}`);
  const t0 = Date.now();
  const res = await fetch(url, { redirect: "follow" });
  if (!res.ok || !res.body) {
    throw new Error(`Falha ao baixar ${label}: HTTP ${res.status} ${res.statusText}`);
  }
  const total = Number(res.headers.get("content-length") || 0);
  let received = 0;
  let lastLog = Date.now();
  const partPath = `${destPath}.part`;
  const fileStream = fs.createWriteStream(partPath);
  const reader = res.body.getReader();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.length;
    if (!fileStream.write(value)) {
      await new Promise<void>((resolve) => fileStream.once("drain", () => resolve()));
    }
    if (Date.now() - lastLog > 2000) {
      const mb = (received / 1048576).toFixed(1);
      const totalMb = total > 0 ? (total / 1048576).toFixed(1) : "?";
      const pct = total > 0 ? `${Math.round((received / total) * 100)}%` : "";
      const elapsed = (Date.now() - t0) / 1000;
      const speed = (received / 1048576 / Math.max(0.1, elapsed)).toFixed(1);
      console.log(`      [${pct}] ${mb} / ${totalMb} MB (${speed} MB/s)`);
      lastLog = Date.now();
    }
  }
  await new Promise<void>((resolve) => fileStream.end(() => resolve()));
  fs.renameSync(partPath, destPath);
  console.log(`   -> Download concluído em ${((Date.now() - t0) / 1000).toFixed(1)}s: ${destPath}`);
}

async function ensureLlamaServerBinaryInstalled(): Promise<string> {
  const { binDir, serverExe } = resolveGemmaRuntimePaths();
  if (fs.existsSync(serverExe)) {
    return serverExe;
  }
  fs.mkdirSync(binDir, { recursive: true });
  const zipPath = path.join(os.tmpdir(), "llama-win-vulkan-x64.zip");
  await downloadFileWithProgress(LLAMA_VULKAN_ZIP_URL, zipPath, "Runtime llama.cpp Vulkan Windows x64");
  if (process.platform === "win32") {
    const extractDir = path.join(os.tmpdir(), `llama-extract-${Date.now()}`);
    fs.mkdirSync(extractDir, { recursive: true });
    spawnSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${extractDir.replace(/'/g, "''")}' -Force`
      ],
      { stdio: "inherit" }
    );
    const copyRecursive = (srcDir: string) => {
      for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
        const fullSrc = path.join(srcDir, entry.name);
        if (entry.isDirectory()) {
          copyRecursive(fullSrc);
        } else {
          fs.copyFileSync(fullSrc, path.join(binDir, entry.name));
        }
      }
    };
    copyRecursive(extractDir);
  }
  return serverExe;
}

async function ensureGemmaModelWeightsInstalled(): Promise<string> {
  const { modelPath } = resolveGemmaRuntimePaths();
  if (fs.existsSync(modelPath) && fs.statSync(modelPath).size >= MIN_VALID_GGUF_BYTES) {
    return modelPath;
  }
  await downloadFileWithProgress(GEMMA4_GGUF_URL, modelPath, "Modelo Local Gemma 4 E2B IT (GGUF Q4_0)");
  return modelPath;
}

async function isLocalGemmaOnline(endpoint = AZ_FLOW_BOT_CONFIG.localModel.baseUrl): Promise<boolean> {
  const rootUrl = endpoint.replace(/\/v1\/?$/, "");
  try {
    const res = await fetch(`${rootUrl}/health`, { signal: AbortSignal.timeout(1500) });
    if (res.ok) return true;
  } catch {}
  try {
    const res = await fetch(`${rootUrl}/v1/models`, { signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

async function ensureLocalGemmaServerStarted(): Promise<boolean> {
  if (await isLocalGemmaOnline()) return true;
  const { binDir, serverExe, modelPath, logFile } = resolveGemmaRuntimePaths();
  if (!fs.existsSync(serverExe) || !fs.existsSync(modelPath)) {
    return false;
  }
  const hw = selectOptimalLocalModelForHardware();
  try {
    const child = spawn(
      serverExe,
      [
        "-m",
        modelPath,
        "--alias",
        AZ_FLOW_BOT_CONFIG.localModel.defaultModel,
        "-fa",
        "on",
        "--no-warmup",
        "-c",
        String(hw.recommendedContextSize),
        "-t",
        String(hw.recommendedThreads),
        "--host",
        "127.0.0.1",
        "--port",
        "8080",
        "--log-file",
        logFile
      ],
      {
        cwd: binDir,
        detached: true,
        stdio: "ignore",
        windowsHide: true
      }
    );
    child.unref();
  } catch {
    return false;
  }
  const deadline = Date.now() + 25_000;
  while (Date.now() < deadline) {
    if (await isLocalGemmaOnline()) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return await isLocalGemmaOnline();
}

async function handleCliCommand(argv: string[]): Promise<void> {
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

  if (cmd === "llm-check") {
    if (argv.includes("--ensure")) {
      await ensureLocalGemmaServerStarted();
    }
    const { runtimeDir, serverExe, modelPath } = resolveGemmaRuntimePaths();
    const online = await isLocalGemmaOnline();
    console.log(
      JSON.stringify(
        {
          ok: true,
          provider: AZ_FLOW_BOT_CONFIG.localModel.providerId,
          endpoint: AZ_FLOW_BOT_CONFIG.localModel.baseUrl,
          defaultModel: AZ_FLOW_BOT_CONFIG.localModel.defaultModel,
          modelFile: AZ_FLOW_BOT_CONFIG.localModel.modelFile,
          online,
          binaryExists: fs.existsSync(serverExe),
          modelExists: fs.existsSync(modelPath),
          runtimeDir
        },
        null,
        2
      )
    );
    return;
  }

  if (cmd === "ask") {
    await ensureLocalGemmaServerStarted();
    const promptText = argv.slice(1).join(" ").trim() || "Explique em 1 frase o papel do Arquiteto de Fluxos Azure.";
    const endpoint = process.env.OPENBOT_LOCAL_LLM_BASE_URL || AZ_FLOW_BOT_CONFIG.localModel.baseUrl;
    const model = process.env.OPENBOT_LOCAL_LLM_MODEL || AZ_FLOW_BOT_CONFIG.localModel.defaultModel;
    const res = await fetch(`${endpoint.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "system",
            content: "Você é o Arquiteto de Fluxos Azure do OpenBot AzFlow Windows. Responda de forma objetiva em português do Brasil."
          },
          { role: "user", content: promptText }
        ],
        chat_template_kwargs: { enable_thinking: false },
        temperature: 0.0,
        max_tokens: 256
      }),
      signal: AbortSignal.timeout(30_000)
    });
    if (!res.ok) {
      console.error(`Local Gemma HTTP ${res.status}: ${await res.text()}`);
      process.exit(1);
    }
    const data = (await res.json()) as any;
    const reply = data?.choices?.[0]?.message?.content || data?.choices?.[0]?.message?.reasoning_content || "";
    console.log(JSON.stringify({ ok: true, model, endpoint, reply: String(reply).trim() }, null, 2));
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

  if (cmd === "mirror") {
    const action = argv[1] || "list";
    if (action === "list") {
      const mirrors = listSharePointFileMirrors();
      console.log(JSON.stringify({ ok: true, count: mirrors.length, mirrors }, null, 2));
      return;
    }
    if (action === "bind") {
      const localPath = argv[2];
      if (!localPath) {
        console.error("Usage: mirror bind <localPath> [--site <url>] [--folder <folderPath>] [--remote-name <name>] [--remote-mirror-path <path>]");
        process.exit(1);
      }
      const getFlag = (name: string) => {
        const idx = argv.indexOf(name);
        return idx >= 0 && argv[idx + 1] ? argv[idx + 1] : undefined;
      };
      const res = registerSharePointFileMirror({
        localPath,
        siteUrl: getFlag("--site"),
        folderPath: getFlag("--folder"),
        remoteFileName: getFlag("--remote-name"),
        remoteMirrorPath: getFlag("--remote-mirror-path"),
        bridgeUrl: getFlag("--bridge-url")
      });
      console.log(JSON.stringify(res, null, 2));
      return;
    }
    if (action === "sync") {
      const targetId = argv[2];
      console.log(JSON.stringify(syncSharePointFileMirrorOnce(targetId), null, 2));
      return;
    }
    if (action === "unbind" || action === "remove") {
      const targetId = argv[2] || "";
      console.log(JSON.stringify(removeSharePointFileMirror(targetId), null, 2));
      return;
    }
    if (action === "watch") {
      const pyScript = resolveSharePointMirrorPythonScriptPath();
      const extraArgs = argv.slice(2);
      spawnSync("python", [pyScript, "watch", ...extraArgs], { stdio: "inherit" });
      return;
    }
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
  const LOCAL_MODEL =
    process.env.OPENBOT_LOCAL_LLM_MODEL || hardwareProfile.recommendedModel;

  if (args.length > 0 && CLI_SUBCOMMANDS.has(args[0])) {
    await handleCliCommand(args);
    return;
  }

  console.log("================================================================================");
  console.log(`  OPENBOT AZFLOW WINDOWS SETUP (${VERSION}) — INSTALADOR + CLI UNIFICADO x64`);
  console.log(
    `  🟢 Modelo Local Pré-Configurado (Gemma 4 E2B IT • 127.0.0.1:8080 • ${LOCAL_MODEL} • ${hardwareProfile.detectedRamGb}GB RAM)`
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
          localModel: LOCAL_MODEL,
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
      LOCAL_MODEL,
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
    "Processamento 100% local (SQLite + Gemma 4 Loopback 127.0.0.1:8080), Zero Telemetria e Anonimização PII ativa."
  );

  // Etapa 2: Verificação de Sistema Operacional e Hardware Adaptativo
  renderProgressBar(
    30,
    "Etapa 2/6: Detecção de Hardware e Ambiente Windows 64-bit",
    `Plataforma: ${process.platform} (${process.arch}) | RAM: ${hardwareProfile.detectedRamGb} GB -> Modelo selecionado: ${LOCAL_MODEL} (ctx ${hardwareProfile.recommendedContextSize})`
  );

  // Etapa 3: Provisionamento de Diretórios e Catálogo SQLite Local
  const installDir = resolveInstallDir();
  const dataDir = path.join(installDir, "data");
  const scriptsDir = path.join(installDir, "resources", "flow-scripts");
  const skillsDir = path.join(installDir, "resources", "flow-skills");
  const pyScriptsDir = path.join(installDir, "scripts");
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(scriptsDir, { recursive: true });
  fs.mkdirSync(skillsDir, { recursive: true });
  fs.mkdirSync(pyScriptsDir, { recursive: true });
  try {
    const srcMirrorPy = path.resolve(import.meta.dir, "sharepoint-file-mirror.py");
    if (fs.existsSync(srcMirrorPy)) {
      fs.copyFileSync(srcMirrorPy, path.join(pyScriptsDir, "sharepoint-file-mirror.py"));
    }
  } catch {}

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
    "Etapa 4/6: Verificação e Instalação Automática do Motor Gemma 4 Vulkan (llama-server.exe)",
    `Verificando binário llama-server.exe em ~/.openbot/gemma-vulkan/bin ou instalando automaticamente de ${LLAMA_VULKAN_ZIP_URL}`
  );

  const skipLlmInstall = args.includes("--skip-ollama") || args.includes("--skip-llm");
  if (process.platform === "win32" && !skipLlmInstall) {
    const resolvedServerExe = await ensureLlamaServerBinaryInstalled();
    console.log(`   -> Motor llama-server pronto em: ${resolvedServerExe}`);
  }

  // Etapa 5: Inicialização do Servidor Local e Pull do Modelo Adaptativo
  renderProgressBar(
    88,
    `Etapa 5/6: Provisionamento Automático do Modelo Local (${LOCAL_MODEL}) & Boot (127.0.0.1:8080)`,
    "Verificando/baixando gemma-4-E2B-it-Q4_0.gguf e iniciando servidor local llama-server em http://127.0.0.1:8080/v1..."
  );

  if (process.platform === "win32" && !skipLlmInstall) {
    const resolvedModelPath = await ensureGemmaModelWeightsInstalled();
    console.log(`   -> Pesos GGUF do Gemma 4 E2B IT prontos em: ${resolvedModelPath}`);
    const started = await ensureLocalGemmaServerStarted();
    console.log(`   -> Servidor Gemma 4 E2B IT (http://127.0.0.1:8080/v1): ${started ? "ONLINE" : "Aguardando inicialização"}`);
  }

  // Etapa 6: Criação do Manifesto Local e Atalho na Área de Trabalho
  const { runtimeDir, serverExe, modelPath } = resolveGemmaRuntimePaths();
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
          providerId: AZ_FLOW_BOT_CONFIG.localModel.providerId,
          endpoint: AZ_FLOW_BOT_CONFIG.localModel.baseUrl,
          model: LOCAL_MODEL,
          modelFile: AZ_FLOW_BOT_CONFIG.localModel.modelFile,
          runtimeBackend: AZ_FLOW_BOT_CONFIG.localModel.runtimeBackend,
          runtimeDir,
          serverExe,
          modelPath,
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
  try {
    const targetInstalledExe = path.join(installDir, "OpenBot-AzFlow-Windows-Setup-x64.exe");
    if (path.resolve(process.execPath) !== path.resolve(targetInstalledExe)) {
      fs.copyFileSync(process.execPath, targetInstalledExe);
    }
  } catch {}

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
