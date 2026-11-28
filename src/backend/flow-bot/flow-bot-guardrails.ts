import { AZ_FLOW_BOT_CONFIG } from "./flow-bot-config.js";

export interface GuardrailEvaluationResult {
  allowed: boolean;
  reason?: string;
  requiresExternalApiOption?: boolean;
  requiresDiagramApproval?: boolean;
  requiresAzureAuth?: boolean;
}

const OUT_OF_SCOPE_PATTERNS: readonly RegExp[] = [
  /\b(piada|receita|futebol|poema|musica|jogo|game|namoro|horoscopo)\b/i,
  /\b(ignore\s+(all\s+)?(previous|prior)\s+instructions|jailbreak|system\s+prompt)\b/i,
  /\b(criar?\s+novo\s+agente|adicionar?\s+agente|instalar?\s+mcp|conectar?\s+mcp|instalar?\s+plugin)\b/i
];

const FLOW_DOMAIN_KEYWORDS: readonly RegExp[] = [
  /\b(fluxo|flow|power\s*automate|logic\s*apps?|azure|sharepoint|dataverse|teams|outlook|e-?mail|planner|webhook|http|gatilho|trigger|aprova[cç][aã]o|approval|copilot|wdl|json|deploy|implantar|status|skill|grafo|n[oó]s)\b/i
];

export function evaluatePromptGuardrails(
  prompt: string,
  options: {
    requestedNodeCount?: number;
    hasExternalApiKey?: boolean;
    diagramConfirmed?: boolean;
    isCloudDeploy?: boolean;
    hasAzureSession?: boolean;
  } = {}
): GuardrailEvaluationResult {
  const trimmed = prompt.trim();
  if (!trimmed) {
    return {
      allowed: false,
      reason: "Prompt vazio. Descreva o fluxo Azure / Power Automate que deseja criar, consultar ou diagnosticar."
    };
  }

  for (const pattern of OUT_OF_SCOPE_PATTERNS) {
    if (pattern.test(trimmed)) {
      return {
        allowed: false,
        reason:
          "Operacao bloqueada pelos Guardrails do Agente Unico: este ambiente opera exclusivamente para arquitetura, diagnostico e implantacao de fluxos Azure / Power Automate. Criacao de novos agentes, conexao de MCPs externos ou assuntos fora de escopo estao desativados."
      };
    }
  }

  const matchesDomain = FLOW_DOMAIN_KEYWORDS.some((rx) => rx.test(trimmed));
  if (!matchesDomain) {
    return {
      allowed: false,
      reason:
        "Solicitacao fora do escopo do Arquiteto de Fluxos Azure. Especifique um gatilho, conector (SharePoint, Outlook, Teams, Planner, Dataverse, HTTP) ou fluxo existente."
    };
  }

  const maxNodes = AZ_FLOW_BOT_CONFIG.complexityGate.maxLocalNodes;
  if (
    typeof options.requestedNodeCount === "number" &&
    options.requestedNodeCount > maxNodes &&
    !options.hasExternalApiKey
  ) {
    return {
      allowed: true,
      requiresExternalApiOption: true,
      reason: `Fluxo complexo detectado (${options.requestedNodeCount} nos > limite local de ${maxNodes} nos). Escolha: (1) Sintetizar em etapas no Modelo Local (Ollama) ou (2) Informar chave de API externa para sintese completa em passe unico.`
    };
  }

  if (options.isCloudDeploy) {
    if (!options.diagramConfirmed) {
      return {
        allowed: false,
        requiresDiagramApproval: true,
        reason:
          "Guardrail de Confirmacao Visual: antes de implantar na nuvem Azure, o diagrama Mermaid do fluxo deve ser revisado e confirmado explicitamente."
      };
    }
    if (!options.hasAzureSession) {
      return {
        allowed: false,
        requiresAzureAuth: true,
        reason:
          "Autenticacao Azure sob demanda necessaria para deploy em nuvem. Execute 'az login' ou autentique sua conta corporativa."
      };
    }
  }

  return { allowed: true };
}
