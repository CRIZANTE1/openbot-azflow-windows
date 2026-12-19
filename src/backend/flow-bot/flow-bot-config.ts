import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CURRENT_DIR = path.dirname(fileURLToPath(import.meta.url));
export const OPENBOT_REPO_ROOT = path.resolve(CURRENT_DIR, "../../..");

export const DEFAULT_FLOW_GRAPH_DB_PATH = path.join(
  os.homedir(),
  "OpenBot",
  "Shared",
  "Data",
  "az-flow-graph.db"
);

export const DEFAULT_FLOW_CATALOG_PATH = path.join(
  OPENBOT_REPO_ROOT,
  "resources",
  "flow-scripts",
  "az-flows-graph-catalog.json"
);

export const DEFAULT_FLOW_SKILLS_INDEX_PATH = path.join(
  OPENBOT_REPO_ROOT,
  "resources",
  "flow-skills",
  "index.json"
);

export const DEFAULT_FLOW_SKILLS_DIR = path.join(
  OPENBOT_REPO_ROOT,
  "resources",
  "flow-skills"
);

export interface AzFlowBotSingleAgentLock {
  readonly enabled: true;
  readonly agentId: "az-flow-architect";
  readonly agentName: "Arquiteto de Fluxos Azure";
  readonly allowCreateAgent: false;
  readonly allowConnectMcp: false;
  readonly requireAppLogin: false;
}

export interface AzFlowBotLocalModelConfig {
  readonly providerId: "local-gemma";
  readonly baseUrl: "http://127.0.0.1:8080/v1";
  readonly defaultModel: "gemma-4-E2B-it";
  readonly modelFile: "gemma-4-E2B-it-Q4_0.gguf";
  readonly fallbackModel: "gemma-4-E2B-it";
  readonly runtimeBackend: "llama.cpp Vulkan (GPU)";
  readonly runtimeDir: string;
  readonly temperature: 0.0;
  readonly windowsMinVersion: "Windows 10 22H2 (Build 19045+) / Windows 11 64-bit";
  readonly autoInstallOnWindows: true;
  readonly autoPullModelOnBoot: true;
  readonly installerUrl: "https://github.com/ggml-org/llama.cpp/releases/download/b12924/llama-b12924-bin-win-vulkan-x64.zip";
  readonly modelDownloadUrl: "https://huggingface.co/ggml-org/gemma-4-E2B-it-GGUF/resolve/main/gemma-4-E2B-it-Q4_0.gguf";
}

export interface AzFlowBotSkillsPolicy {
  readonly preloadOnBoot: false;
  readonly bootLoadedSkillsCount: 0;
  readonly retriggerAfterExecution: true;
}

export interface AzFlowBotComplexityGate {
  readonly maxLocalNodes: 8;
  readonly requireExternalApiAboveNodes: 8;
}

export interface AzFlowBotConfig {
  readonly preconfiguredLocalModel: true;
  readonly executionModeBanner: string;
  readonly singleAgentLock: AzFlowBotSingleAgentLock;
  readonly localModel: AzFlowBotLocalModelConfig;
  readonly skillsPolicy: AzFlowBotSkillsPolicy;
  readonly complexityGate: AzFlowBotComplexityGate;
  readonly paths: {
    readonly defaultDbPath: string;
    readonly catalogPath: string;
    readonly skillsIndexPath: string;
    readonly skillsDir: string;
  };
}

export const AZ_FLOW_BOT_CONFIG: AzFlowBotConfig = Object.freeze({
  preconfiguredLocalModel: true,
  executionModeBanner:
    "🟢 MODELO LOCAL PRÉ-CONFIGURADO (Gemma 4 E2B • 127.0.0.1:8080) • Agente Único de Fluxos Azure • 40 Fluxos em Grafo SQL • 18 Skills Sob Demanda",
  singleAgentLock: Object.freeze({
    enabled: true,
    agentId: "az-flow-architect",
    agentName: "Arquiteto de Fluxos Azure",
    allowCreateAgent: false,
    allowConnectMcp: false,
    requireAppLogin: false
  }),
  localModel: Object.freeze({
    providerId: "local-gemma",
    baseUrl: "http://127.0.0.1:8080/v1",
    defaultModel: "gemma-4-E2B-it",
    modelFile: "gemma-4-E2B-it-Q4_0.gguf",
    fallbackModel: "gemma-4-E2B-it",
    runtimeBackend: "llama.cpp Vulkan (GPU)",
    runtimeDir: path.join(os.homedir(), ".openbot", "gemma-vulkan"),
    temperature: 0.0,
    windowsMinVersion: "Windows 10 22H2 (Build 19045+) / Windows 11 64-bit",
    autoInstallOnWindows: true,
    autoPullModelOnBoot: true,
    installerUrl: "https://github.com/ggml-org/llama.cpp/releases/download/b12924/llama-b12924-bin-win-vulkan-x64.zip",
    modelDownloadUrl: "https://huggingface.co/ggml-org/gemma-4-E2B-it-GGUF/resolve/main/gemma-4-E2B-it-Q4_0.gguf"
  }),
  skillsPolicy: Object.freeze({
    preloadOnBoot: false,
    bootLoadedSkillsCount: 0,
    retriggerAfterExecution: true
  }),
  complexityGate: Object.freeze({
    maxLocalNodes: 8,
    requireExternalApiAboveNodes: 8
  }),
  paths: Object.freeze({
    defaultDbPath: DEFAULT_FLOW_GRAPH_DB_PATH,
    catalogPath: DEFAULT_FLOW_CATALOG_PATH,
    skillsIndexPath: DEFAULT_FLOW_SKILLS_INDEX_PATH,
    skillsDir: DEFAULT_FLOW_SKILLS_DIR
  })
});

export function getAzFlowBotConfig(): AzFlowBotConfig {
  return AZ_FLOW_BOT_CONFIG;
}

export interface HardwareProfileInput {
  totalMemBytes?: number;
  hasDedicatedGpu?: boolean;
}

export interface SelectedModelRecommendation {
  recommendedModel: "gemma-4-E2B-it";
  modelFile: "gemma-4-E2B-it-Q4_0.gguf";
  endpoint: "http://127.0.0.1:8080/v1";
  fallbackModel: "gemma-4-E2B-it";
  recommendedContextSize: 4096 | 2048;
  recommendedThreads: 6 | 4;
  detectedRamGb: number;
  tierReason: string;
}

/**
 * Seleciona automaticamente o perfil ideal do Gemma 4 E2B IT (llama-server Vulkan) conforme
 * a memória RAM e placa de vídeo da máquina Windows do usuário.
 */
export function selectOptimalLocalModelForHardware(
  input: HardwareProfileInput = {}
): SelectedModelRecommendation {
  const totalBytes = input.totalMemBytes ?? os.totalmem();
  const ramGb = Math.round(totalBytes / (1024 * 1024 * 1024));
  const hasGpu = input.hasDedicatedGpu === true;

  if (ramGb >= 14 || hasGpu) {
    return {
      recommendedModel: "gemma-4-E2B-it",
      modelFile: "gemma-4-E2B-it-Q4_0.gguf",
      endpoint: "http://127.0.0.1:8080/v1",
      fallbackModel: "gemma-4-E2B-it",
      recommendedContextSize: 4096,
      recommendedThreads: 6,
      detectedRamGb: ramGb,
      tierReason: `Hardware com ${ramGb} GB RAM${hasGpu ? " + GPU dedicada" : ""} detectado: Gemma 4 E2B IT (Q4_0 Vulkan, ctx 4096) selecionado para máxima velocidade e precisão.`
    };
  }

  return {
    recommendedModel: "gemma-4-E2B-it",
    modelFile: "gemma-4-E2B-it-Q4_0.gguf",
    endpoint: "http://127.0.0.1:8080/v1",
    fallbackModel: "gemma-4-E2B-it",
    recommendedContextSize: 2048,
    recommendedThreads: 4,
    detectedRamGb: ramGb,
    tierReason: `Hardware com ${ramGb} GB RAM detectado: Gemma 4 E2B IT (Q4_0 Vulkan, ctx 2048) selecionado para execução enxuta sem pressionar memória.`
  };
}
