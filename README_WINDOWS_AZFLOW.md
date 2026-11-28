# OpenBot AzFlow Windows (`v1.1.0-azflow`) — Agente Único de Fluxos Azure / Power Platform com Modelo Local Pré-Configurado, Grafo SQLite (40 Fluxos) e 18 Skills Sob Demanda com Re-Acionamento

Esta edição especializada do **OpenBot Desktop para Windows (`win32-x64`)** transforma a plataforma em um **Painel Dedicado de Agente Único (`Arquiteto de Fluxos Azure`)**, 100% persistido em **SQLite Local (`WAL`)**, sem login de aplicativo, pré-configurado nativamente para execução com **Ollama para Windows** (`qwen2.5-coder:1.5b` / `gemma2:2b` em `http://127.0.0.1:11434/v1`), equipado com **40 fluxos corporativos universais (White-Label)** decompostos em um **Grafo Relacional SQLite (`995 nós` e `982 arestas`)**, **8 blocos modulares combináveis (`az_flow_blocks`)** e **18 skills oficiais sob demanda** com ciclo determinístico de **Re-Acionamento Automático (`Locate ➔ Execute ➔ Re-Trigger`)**.

---

## 1. Visão Geral da Arquitetura e Diferenciais

| Pilar Arquitetural | Especificação Técnica |
| :--- | :--- |
| **Modelo Local Pré-Configurado (Explícito)** | Configurado nativamente para **Ollama no Windows** (`http://127.0.0.1:11434/v1`), utilizando modelos ultra-leves otimizados para JSON/WDL (`qwen2.5-coder:1.5b` primário e `gemma2:2b` alternativo), com **Badge Explícito de Status Local** na barra superior da UI. |
| **Painel Single-Agent Travado (`100% SQLite`)** | Inicia diretamente no agente único **`Arquiteto de Fluxos Azure`** sem tela de login de app e sem popups de cofre/keychain. Criação de outros agentes e conexão manual de servidores MCP ficam desabilitadas/travadas na UI para máxima simplicidade operacional. |
| **Ciclo Lazy Skill + Re-Trigger (`0` no Boot)** | **`0` skills** são injetadas no prompt inicial (`0 tokens` de overhead de skills no boot). As **18 skills e referências oficiais** ficam indexadas na tabela SQLite `az_flow_skills` e em `resources/flow-skills/`. Quando necessário, o agente executa o ciclo **`Locate ➔ Execute ➔ Re-Trigger`**. |
| **Grafo SQLite de 40 Fluxos Corporativos (`995 nós / 982 arestas`)** | Catálogo completo de **40 templates corporativos universais** estruturados para 3 ambientes Power Platform (`Enterprise Cloud - Desenvolvimento`, `Workspace Corporativo` e `Default Environment`), particionados em tabelas relacionais (`az_flows`, `az_flow_nodes`, `az_flow_edges`) para nunca estourar a janela de contexto do modelo local. |
| **Particionamento Inteligente (`Small <= 8` vs `Large > 8`)** | **9 fluxos `small` (`<= 8` nós)** são criados e editados 100% pelo modelo local. **31 fluxos `large` (`> 8` nós)** são inspecionados e editados cirurgicamente nó a nó via Grafo SQLite. Para **criação de novos fluxos inéditos `> 8 nós`**, o agente compõe a partir de **8 Blocos Modulares (`az_flow_blocks`)** ou oferece escalonamento opcional para **API Externa** (OpenAI / Gemini / Claude). |
| **Guardrail Determinístico Mermaid + `az login`** | Nenhuma alteração ou deploy em produção no Power Platform / Azure é executada às cegas: o agente gera obrigatoriamente a **pré-visualização do Diagrama Mermaid** do fluxo e exige confirmação explícita do usuário antes de disparar o deploy autenticado via **`az login`** / token MSAL (`service.flow.microsoft.com`). |

---

## 2. Diagramas da Arquitetura

### 2.1. Arquitetura Geral: Grafo SQLite + Modelo Local Windows + Deploy Seguro Azure

```mermaid
flowchart TD
    subgraph WIN["Windows 10 22H2 (Build 19045+) / Windows 11 64-bit"]
        UI["Painel Single-Agent Travado<br/>Agente Único: Arquiteto de Fluxos Azure<br/>Badge Explícito: Ollama Local (qwen2.5-coder:1.5b)"]
        OLLAMA["Runtime Local: Ollama for Windows<br/>Endpoint: http://127.0.0.1:11434/v1<br/>Modelos: qwen2.5-coder:1.5b / gemma2:2b"]
        CLI["Super CLI de Fluxos: azflow-cli.mjs<br/>Comandos: status, list, graph, mermaid, blocks, skills, deploy"]
    end

    subgraph SQLITE["Banco Local SQLite (WAL) — Zero Context Overflow"]
        T_FLOWS[("az_flows<br/>40 Fluxos Corporativos<br/>9 Small (<=8 nós) | 31 Large (>8 nós)")]
        T_NODES[("az_flow_nodes<br/>995 Nós WDL Isolados<br/>Triggers, Actions, Scopes, Agent Nodes")]
        T_EDGES[("az_flow_edges<br/>982 Arestas Relacionais<br/>runAfter Status & Branching")]
        T_BLOCKS[("az_flow_blocks<br/>8 Blocos Modulares Combináveis<br/>E-mail, Teams, Avisos, IA, Planner, Dataverse")]
        T_SKILLS[("az_flow_skills + az_skill_trigger_log<br/>18 Skills Oficiais Power Platform<br/>0 Carregadas no Boot")]
    end

    subgraph GUARD["Guardrail Determinístico & Roteamento Híbrido"]
        PREVIEW["Renderização Obrigatória do Diagrama Mermaid<br/>Validação Visual de Triggers, Ações e Conexões"]
        CONFIRM{"Aprovação Explícita<br/>do Usuário + az login?"}
        EXT_API["Escalonamento Opcional para API Externa<br/>(Apenas para Criação Inédita > 8 Nós)"]
    end

    subgraph AZURE["Microsoft Power Platform / Azure Environments"]
        ENV1["Enterprise Cloud - Desenvolvimento<br/>00000000-0000-0000-0000-000000000001 (36 fluxos)"]
        ENV2["Workspace Corporativo<br/>00000000-0000-0000-0000-000000000002 (3 fluxos)"]
        ENV3["Default Environment<br/>Default-00000000-0000-0000-0000-000000000003 (1 fluxo)"]
    end

    UI <--> OLLAMA
    UI <--> CLI
    CLI <--> T_FLOWS
    T_FLOWS --> T_NODES
    T_FLOWS --> T_EDGES
    CLI <--> T_BLOCKS
    CLI <--> T_SKILLS
    CLI --> PREVIEW
    PREVIEW --> CONFIRM
    CONFIRM -->|"Sim (Deploy Local/Grafo)"| ENV1
    CONFIRM -->|"Sim (Deploy Local/Grafo)"| ENV2
    CONFIRM -->|"Sim (Deploy Local/Grafo)"| ENV3
    CONFIRM -.->|"Fluxo Inédito > 8 Nós"| EXT_API
    EXT_API --> PREVIEW
```

### 2.2. Ciclo de Skills Sob Demanda com Re-Acionamento (`Locate ➔ Execute ➔ Re-Trigger`)

```mermaid
sequenceDiagram
    autonumber
    actor User as Usuário (Windows UI / CLI)
    participant Bot as Arquiteto de Fluxos Azure (Ollama 1.5B/2B)
    participant Engine as Lazy Skill Re-Trigger Engine
    participant DB as SQLite (az_flow_skills / az_skill_trigger_log)
    participant Graph as Grafo SQLite (995 Nós / 8 Blocos)
    participant Azure as Power Platform API (az login)

    User->>Bot: Solicita criação, diagnóstico ou edição de fluxo (ex: "Adicionar cobrança no Teams ao Fluxo B.1")
    Note over Bot: Boot com 0 Skills carregadas no prompt inicial (Contexto ~100% livre)
    Bot->>Engine: Emite intenção / solicita skill ("locate-skill: build-flow")
    Engine->>DB: 1. LOCATE: Busca metadados e instruções em az_flow_skills
    DB-->>Engine: Retorna SKILL.md ("build-flow") + registra evento em az_skill_trigger_log
    Engine->>Graph: 2. EXECUTE: Extrai apenas os nós relevantes do fluxo ou bloco modular (<= 8 nós)
    Graph-->>Engine: Retorna subgrafo WDL enxuto + referências de conexão
    Engine->>Bot: 3. RE-TRIGGER: Re-aciona o agente injetando a skill localizada + subgrafo no turno
    Bot-->>User: Apresenta proposta técnica + Diagrama Mermaid completo para confirmação
    User->>Bot: Confirma Diagrama Mermaid ("Aprovar e Publicar")
    Bot->>Azure: Autentica via az login / MSAL e publica definição WDL no ambiente alvo
    Azure-->>User: Fluxo atualizado/publicado com backup automático em ~/.flowagent/backups
```

---

## 3. Requisitos de Sistema e Configuração do Ollama para Windows

### 3.1. Requisitos de Sistema (Windows)

| Componente | Requisito Mínimo | Recomendado |
| :--- | :--- | :--- |
| **Sistema Operacional** | **Windows 10 22H2 (Build 19045+)** 64-bit | **Windows 11 23H2+ (64-bit)** |
| **Processador (CPU)** | x86_64 com suporte a AVX2 (Intel Core i5 8ª Ger / AMD Ryzen 5) | Intel Core Ultra / i7 ou AMD Ryzen 7 (8+ núcleos) |
| **Memória RAM** | **8 GB RAM** (Consumo do modelo 1.5B Q4_K_M: ~1.1 GB) | **16 GB RAM** |
| **GPU (Opcional)** | Integrada (Intel Iris Xe / AMD Radeon Graphics) | NVIDIA RTX (CUDA) ou AMD Radeon (ROCm) com 4 GB+ VRAM |
| **Armazenamento** | 4 GB livres em SSD NVMe (App + SQLite + Pesos Ollama) | 10 GB livres em SSD NVMe |
| **Runtime Local de IA** | **Ollama for Windows** (`OllamaSetup.exe`, porta `11434`) | Ollama `v0.5+` servindo em `http://127.0.0.1:11434/v1` |
| **Autenticação Azure** | **Azure CLI (`az login`)** para deploy no Power Platform | Azure CLI `2.60+` com acesso ao tenant corporativo (`empresa.com.br`) |

### 3.2. Instalação e Provisionamento do Modelo Local no Windows (PowerShell)

```powershell
# 1. Instalar o Ollama para Windows e o Azure CLI via Winget
winget install -e --id Ollama.Ollama
winget install -e --id Microsoft.AzureCLI

# 2. Baixar o modelo padrão ultra-leve pré-configurado (Qwen 2.5 Coder 1.5B - ~986 MB)
ollama pull qwen2.5-coder:1.5b

# 3. (Opcional) Baixar o modelo secundário homologado (Gemma 2 2B - ~1.6 GB)
ollama pull gemma2:2b

# 4. Verificar que o servidor OpenAI-compatible do Ollama está ativo em 127.0.0.1:11434
Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/tags"

# 5. Autenticar no Azure / Power Platform antes de realizar deploy de fluxos
az login --allow-no-subscriptions
```

### 3.3. Configuração Explícita do Modelo Local no OpenBot AzFlow

O OpenBot AzFlow Windows já inicializa pré-configurado sem necessidade de cadastrar chaves de API:
- **Provider ID**: `ollama-local-windows` (compatível com OpenAI Chat Completions em `http://127.0.0.1:11434/v1`)
- **Modelo Primário Padrão**: `qwen2.5-coder:1.5b` (`temperature: 0.1`, contexto otimizado para subgrafos WDL de até `4096` tokens)
- **Modelo Alternativo Homologado**: `gemma2:2b`
- **Badge Explícito na UI**: Exibe permanentemente no cabeçalho do agente `Arquiteto de Fluxos Azure` o indicador **`🟢 Modelo Local: Ollama (qwen2.5-coder:1.5b @ 127.0.0.1:11434)`**, além do contador **`Skills no Boot: 0 | Grafo SQLite: 40 Fluxos (995 Nós)`**.

---

## 4. Localização dos Arquivos no Repositório

| Arquivo / Diretório | Descrição Técnica |
| :--- | :--- |
| `scripts/harvest-36-azure-flows.mjs` | Script extrator e decompositor que prepara os 40 templates corporativos (36 do ambiente de Desenvolvimento + 4 complementares), decompõe `triggers`, `actions` e `runAfter` em `995 nós` e `982 arestas`, gera os diagramas Mermaid e indexa as 18 skills. |
| `resources/flow-scripts/az-flows-graph-catalog.json` | Catálogo mestre em grafo contendo os 40 fluxos, 3 ambientes, 10 categorias, 995 nós, 982 arestas e diagramas Mermaid prontos para seed imediato no SQLite. |
| `resources/flow-scripts/flows/<slug>.flow.json` | **40 pacotes individuais `.flow.json`** prontos para deploy/restauração, contendo metadados do grafo, `connection_references` e `wdl_definition` completa. |
| `resources/flow-skills/index.json` | Índice estruturado das **18 skills e referências oficiais** de Power Automate / Power Platform SST com gatilhos semânticos (`triggers`), categorias e tamanhos em bytes. |
| `resources/flow-skills/<skill-id>/SKILL.md` | Diretórios e arquivos Markdown das 18 skills carregadas sob demanda pelo motor `Locate ➔ Execute ➔ Re-Trigger`. |
| `resources/cli/azflow-cli.mjs` | CLI administrativo dedicado para consulta do Grafo SQLite, inspeção de nós, geração de Mermaid, composição com os 8 blocos modulares, acionamento de skills e deploy com confirmação. |

---

## 5. Referência de Comandos do `azflow-cli`

O utilitário de linha de comando `azflow-cli` (ou `node resources/cli/azflow-cli.mjs`) permite operar todo o catálogo em grafo, blocos modulares e skills sob demanda via terminal ou integração interna do bot:

```bash
# 1. Status geral do ambiente AzFlow (Modelo Local Ollama, SQLite Graph, contagens de nós/arestas e Azure Auth)
azflow-cli status [--json]

# 2. Listar os 40 fluxos do Grafo SQLite (filtrando por categoria, ambiente ou tier small/large)
azflow-cli flows list [--tier small|large] [--category email|teams|avisos|agentes|planner|ocr|sigs|sst|sisso|dataverse] [--env <env-id>] [--json]

# 3. Inspecionar o resumo e os nós de um fluxo específico sem carregar o JSON bruto inteiro
azflow-cli flows get <slug-ou-flow-id> [--json]

# 4. Inspecionar um único nó (WDL fragment isolado) e suas arestas de entrada/saída no grafo
azflow-cli flows node <slug-ou-flow-id> <node-id> [--json]

# 5. Gerar / exibir o Diagrama Mermaid de qualquer um dos 40 fluxos (obrigatório antes do deploy)
azflow-cli flows mermaid <slug-ou-flow-id>

# 6. Listar e compor novos fluxos usando os 8 Blocos Modulares Combináveis (az_flow_blocks)
azflow-cli blocks list [--json]
azflow-cli blocks compose --name "Novo Fluxo de Alerta" --blocks "trigger-recurrence,action-sharepoint-get,action-teams-alert" [--json]

# 7. Ciclo Lazy Skill + Re-Trigger (Locate ➔ Execute ➔ Re-Trigger)
azflow-cli skills list [--json]
azflow-cli skills locate "<consulta-ou-intencao>" [--json]
azflow-cli skills trigger <skill-id> --context "<tarefa>" [--json]

# 8. Deploy seguro no Azure / Power Platform (exige validação Mermaid + az login + --confirm-mermaid)
azflow-cli deploy <slug-ou-flow-id> --env <env-id> --confirm-mermaid [--use-external-api] [--json]
```

---

## 6. Os 8 Blocos Modulares Combináveis (`az_flow_blocks`)

Para permitir que o modelo local (`qwen2.5-coder:1.5b` / `gemma2:2b`) construa novos fluxos comuns de até 8 nós com **100% de precisão sintática no schema WDL**, o banco SQLite inclui a tabela `az_flow_blocks` com **8 blocos modulares pré-validados**:

| # | `block_id` | Categoria | Conector Principal | Operação WDL / Papel no Fluxo |
| :-: | :--- | :--- | :--- | :--- |
| **1** | `block-trigger-recurrence` | `avisos` | `builtin_recurrence` | Gatilho agendado (`Recurrence`) configurável por minuto, hora, dia ou semana com fuso `E. South America Standard Time`. |
| **2** | `block-trigger-forms-webhook` | `teams` | `shared_microsoftforms` | Gatilho de resposta submetida no Microsoft Forms (`CreateFormWebhook`) seguido de `Get_response_details`. |
| **3** | `block-action-email-v2` | `email` | `shared_office365` | Envio padronizado de e-mail HTML corporativo (`SendEmailV2`) com suporte a anexos, CC e importância alta. |
| **4** | `block-action-teams-card` | `teams` | `shared_teams` | Publicação de mensagem ou Adaptive Card em chat/canal do Microsoft Teams (`PostMessageToConversation` / `PostCardToConversation`). |
| **5** | `block-action-sharepoint-query` | `dataverse` | `shared_sharepointonline` | Consulta filtrada OData em listas SharePoint (`GetItems`) com paginação e filtro defensivo. |
| **6** | `block-action-dataverse-upsert` | `dataverse` | `shared_commondataserviceforapps` | Listagem, criação ou atualização transacional de registros nas tabelas do Microsoft Dataverse (`ListRecords` / `UpdateRecord`). |
| **7** | `block-action-planner-task` | `planner` | `shared_planner` | Criação automática de tarefa de plano de ação no Microsoft Planner (`CreateTask_V4`) vinculada a bucket e responsável. |
| **8** | `block-action-agent-copilot` | `agentes` | `shared_agentnode` | Invocação de Agente IA / Copilot Studio (`ExecuteCopilotAsyncV2` / `Agent`) para análise de desvios, OCR de PDF ou estruturação de plano de ação. |

> **Nota sobre Fluxos Inéditos `> 8 Nós`:** Quando o usuário solicita a criação do zero de um fluxo altamente complexo (`> 8 nós`) que extrapola a combinação direta dos 8 blocos modulares pelo modelo local `1.5B`, a interface oferece um seletor explícito para delegar a síntese inicial do grafo a uma **API Externa opcional** (OpenAI / Gemini / Anthropic), mantendo a validação Mermaid e o deploy local via `az login`.

---

## 7. Catálogo das 18 Skills e Referências Sob Demanda (`az_flow_skills`)

No acionamento inicial do bot, **`0` skills estão carregadas na memória do prompt**. O motor `Locate ➔ Execute ➔ Re-Trigger` consulta sob demanda estas **18 skills e referências oficiais** indexadas em `resources/flow-skills/index.json` (totalizando `132.527 bytes` fora do prefill):

| # | `skill_id` | Categoria | Título Oficial | Tamanho | Gatilhos de Acionamento (`triggers`) |
| :-: | :--- | :--- | :--- | :---: | :--- |
| **1** | `create-flow` | `authoring` | Guided Flow Creation Wizard | 4.518 B | `criar fluxo`, `novo fluxo`, `scaffold_flow`, `create_flow`, `template` |
| **2** | `build-flow` | `authoring` | Flow Builder Agent | 10.023 B | `editar fluxo`, `adicionar acao`, `update_flow`, `condicao`, `loop`, `runAfter` |
| **3** | `debug-flow` | `debugging` | Debug a Failed Flow Run | 7.015 B | `debug`, `testar fluxo`, `run_flow`, `preflight_flow`, `smoke_test` |
| **4** | `diagnose-flow` | `diagnostics` | Deep Flow Diagnostic Agent | 4.964 B | `diagnosticar`, `falha na execucao`, `diagnose_run`, `get_run_details`, `erro` |
| **5** | `browse-flows` | `discovery` | Browse Environments and Flows | 2.063 B | `listar fluxos`, `inspecionar fluxo`, `list_flows`, `get_flow`, `historico` |
| **6** | `manage-flows` | `lifecycle` | Flow Lifecycle Manager | 4.146 B | `publicar`, `ativar`, `desativar`, `copiar`, `excluir`, `backup`, `restore` |
| **7** | `manage-desktop-flows` | `desktop` | Desktop Flow Manager | 3.314 B | `desktop flow`, `rpa`, `pad`, `machine group`, `list_desktop_flows` |
| **8** | `route-environments` | `governance` | Environment Routing Manager | 3.064 B | `ambiente`, `environment`, `list_environments`, `set_current_env`, `enterprise-dev` |
| **9** | `setup` | `authentication` | First-Time Setup Guide | 14.039 B | `login`, `autenticacao`, `whoami`, `doctor`, `reconnect`, `msal` |
| **10** | `telemetry` | `observability` | Power Automate Telemetry Control | 2.546 B | `telemetria`, `metricas`, `auditoria`, `logs` |
| **11** | `report-issue` | `support` | report-issue | 584 B | `reportar bug`, `issue`, `feedback` |
| **12** | `definition-reference` | `wdl-reference` | Flow Definition Reference | 7.369 B | `wdl`, `schema`, `workflow definition language`, `triggers`, `actions`, `runAfter` |
| **13** | `connection-patterns` | `connectors` | Connection Resolution Patterns | 2.727 B | `connectionReferences`, `shared_office365`, `shared_teams`, `shared_sharepointonline`, `conector` |
| **14** | `error-troubleshooting` | `troubleshooting` | Common API Errors & Fixes | 12.896 B | `erro 400`, `erro 403`, `odata`, `cotacao`, `templatevalidationerror`, `corrida` |
| **15** | `power-automate-engineering-blueprint` | `architecture` | Power Automate Engineering & Resilience Blueprint | 14.486 B | `odata`, `toupper`, `escape aspas`, `sharepoint`, `dataverse`, `upsert`, `defensivo` |
| **16** | `powerplatform-sst-agent-blueprint` | `agents-sst` | Power Platform & Copilot Studio SST Blueprint | 30.587 B | `sst`, `agente ia`, `unidade operacional`, `anexo u`, `anexo c`, `empilhadeira`, `copilot studio`, `ocr` |
| **17** | `cli-reference` | `cli` | Power Automate CLI Reference | 4.471 B | `cli`, `flowagent`, `pac`, `linha de comando` |
| **18** | `telemetry-reference` | `observability` | Power Automate telemetry | 3.715 B | `telemetry reference`, `eventos`, `rastreamento` |

---

## 8. Catálogo Completo dos 40 Fluxos Corporativos no Grafo SQLite (`995 Nós` / `982 Arestas`)

### 8.1. Resumo por Ambiente Power Platform

| Ambiente (`display_name`) | `environment_id` | Qtd. Fluxos | Papel Operacional |
| :--- | :--- | :---: | :--- |
| **Enterprise Cloud - Desenvolvimento** | `00000000-0000-0000-0000-000000000001` | **36** | Ambiente principal de automações SST, SIGS, SISSO, Planner, OCR de PDFs, E-mails e Agentes Copilot. |
| **Workspace Corporativo** | `00000000-0000-0000-0000-000000000002` | **3** | Fluxos complementares de Ficha EPI Corporativa e Portais Web autenticados (Blitz de SMS e SMART Multas). |
| **Default Environment** | `Default-00000000-0000-0000-0000-000000000003` | **1** | Controle corporativo de Vencimento de ASO. |
| **TOTAL NO GRAFO SQLITE** | **3 Ambientes** | **40 Fluxos** | **9 Fluxos `small` (`<= 8` nós) + 31 Fluxos `large` (`> 8` nós) = `995 Nós` e `982 Arestas`** |

### 8.2. Os 9 Fluxos `Small` (`<= 8` Nós) — 100% Geráveis e Editáveis pelo Modelo Local (`Ollama 1.5B/2B`)

| # | Nome de Exibição (`display_name`) | `flow_id` | Ambiente | Categoria | Nós / Arestas | Status | Conectores Utilizados |
| :-: | :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| **1** | **SISSO - Copiloto IA FTA e Estruturador de Plano de Acao** | `f23b3c81-f40d-5a57-1fb6-3e4f0276e92f` | `898c553e...` | `sisso` | `8n / 7e` | `Started` | `shared_agentnode` |
| **2** | **SISSO - Lembrete e Cobranca Automatica de Planos de Acao** | `e74fd76b-bfd4-84f6-a0d6-777e43ac38de` | `898c553e...` | `sisso` | `6n / 5e` | `Started` | `shared_commondataserviceforapps` |
| **3** | **OPER_OPSUL - Alerta de Desvio Blitz de SMS no Teams (Unidade Operacional)** | `1ab121cb-fbc1-b251-5c32-f820df970d86` | `898c553e...` | `teams` | `4n / 3e` | `Started` | `shared_teams` |
| **4** | **SSMA_Assistente_IA_Standard_Bridge** | `67831d7c-01d6-99b5-218c-09cf44c998d4` | `898c553e...` | `agentes` | `4n / 3e` | `Started` | `shared_agentnode` |
| **5** | **OPER_OPSUL - Lembrete Semanal de Inspeção NR-05 e NR-20 (CIPA - Sem Gerente)** | `f53f3929-223e-3b5a-baae-f03eb9d684c0` | `898c553e...` | `avisos` | `7n / 6e` | `Started` | `shared_agentnode`, `shared_teams` |
| **6** | **Fluxo B.1 - Emails** | `4f3559e1-e8e1-c09b-3f74-82f5121df504` | `898c553e...` | `email` | `5n / 4e` | `Started` | `shared_office365`, `shared_sharepointonline` |
| **7** | **ESM - Emissão e Envio de Ficha EPI Corporativa** | `037cbcd7-e7bc-c4e2-b229-4facbe909493` | `4a9ba077...` | `email` | `6n / 5e` | `Started` | `shared_office365` |
| **8** | **OPER_OPSUL - Portal Web Blitz de SMS (Com Login)** | `38abac2b-332e-58e2-31ea-7e092597d2d7` | `4a9ba077...` | `dataverse` | `2n / 1e` | `Started` | `builtin_request`, `builtin_response` |
| **9** | **SST - Portal Web SMART Multas (Com Login)** | `3da02bef-2b7e-35a9-7c45-3ce95fab04c2` | `4a9ba077...` | `dataverse` | `2n / 1e` | `Started` | `builtin_request`, `builtin_response` |

### 8.3. Os 31 Fluxos `Large` (`> 8` Nós) — Particionados em Grafo no SQLite para Zero Estouro de Contexto

| # | Nome de Exibição (`display_name`) | `flow_id` | Ambiente | Categoria | Nós / Arestas | Status | Conectores Utilizados |
| :-: | :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| **10** | **auto_sst_standard** | `de4b3607-9f5d-cf9a-e757-5a6e66e52b33` | `898c553e...` | `sst` | `107n / 114e` | `Started` | `shared_agentnode`, `shared_commondataserviceforapps`, `shared_sharepointonline`, `shared_teams` |
| **11** | **cowork_sst_standard** | `2ecc44d0-beae-9138-f85f-1d2979edf3e4` | `898c553e...` | `agentes` | `80n / 86e` | `Started` | `shared_agentnode`, `shared_commondataserviceforapps`, `shared_office365`, `shared_teams` |
| **12** | **Fluxo A SIGS \| Aprovação do Plano e Criação do Serviço** | `073c209a-f150-fbb8-c958-dae35006b4db` | `898c553e...` | `sigs` | `47n / 46e` | `Started` | `shared_approvals`, `shared_commondataserviceforapps`, `shared_office365`, `shared_sharepointonline` |
| **13** | **Fluxo SIGS F \| Sincronização da Mesa com o Planner** | `1cca3329-767a-14fc-c34f-78b9fec4861d` | `898c553e...` | `sigs` | `46n / 47e` | `Started` | `shared_agentnode`, `shared_planner`, `shared_sharepointonline`, `shared_teams` |
| **14** | **SISSO - Bridge Dataverse e Sincronizacao SharePoint CPA** | `86e78a43-e0a9-787c-1185-9beeec572f77` | `898c553e...` | `sisso` | `43n / 42e` | `Started` | `shared_agentnode`, `shared_commondataserviceforapps`, `shared_sharepointonline` |
| **15** | **auto_reg_opns_multas_v2** | `21ee4cdb-7cc4-b4d4-1fdd-b0bcfc1596b9` | `898c553e...` | `dataverse` | `42n / 41e` | `Started` | `shared_agentnode`, `shared_commondataserviceforapps`, `shared_sharepointonline` |
| **16** | **SST - Auditoria PT - Leitura Automática de PDF (Anexo U) - Unidade Operacional** | `82ea52af-2604-dc33-d981-cf35ecbe21fd` | `898c553e...` | `ocr` | `41n / 40e` | `Started` | `shared_agentnode`, `shared_commondataserviceforapps`, `shared_planner`, `shared_sharepointonline`, `shared_teams` |
| **17** | **SST - Auditoria PT - Relatório de Análise Semanal - Unidade Operacional** | `59ed976b-0516-9a49-1a8b-a5d4ad267997` | `898c553e...` | `sst` | `39n / 38e` | `Started` | `shared_agentnode`, `shared_office365`, `shared_sharepointonline` |
| **18** | **Fluxo SIGS E \| Tarefas Operacionais da Mesa** | `22687a9c-bc89-a599-34b0-cb74ef5cc813` | `898c553e...` | `sigs` | `37n / 36e` | `Started` | `shared_planner`, `shared_sharepointonline` |
| **19** | **auto_resumo_suprimentos_t4** | `ade85f04-b35c-a45a-fd52-c6484cc14bfa` | `898c553e...` | `email` | `36n / 35e` | `Stopped` | `shared_agentnode`, `shared_teams` |
| **20** | **SST - Auditoria PT - Relatório de Análise Mensal - Unidade Operacional** | `666e6a72-1f9c-5df7-be74-fdbe9bd418cd` | `898c553e...` | `sst` | `33n / 32e` | `Started` | `shared_agentnode`, `shared_office365`, `shared_sharepointonline` |
| **21** | **SST - Empilhadeira - Processamento do Microsoft Forms via Agentes e Tratativa no Teams - Unidade Operacional** | `44210afa-02a9-b686-8493-127a5874d01f` | `898c553e...` | `teams` | `32n / 31e` | `Started` | `shared_agentnode`, `shared_microsoftforms`, `shared_planner`, `shared_sharepointonline`, `shared_teams` |
| **22** | **Fluxo D \| Vínculo Serviço–Mesa** | `36593ff2-57ea-04e5-96ff-938d8ef6567c` | `898c553e...` | `sigs` | `32n / 31e` | `Started` | `shared_agentnode`, `shared_sharepointonline` |
| **23** | **FLUXO B - Arquivamento SIGS** | `4ecfdcde-b770-1d17-3c93-641047563ae7` | `898c553e...` | `sigs` | `31n / 30e` | `Started` | `shared_agentnode`, `shared_commondataserviceforapps`, `shared_sharepointonline` |
| **24** | **SST - OBCOMP - Cobrança e Painel Semanal - Unidade Operacional** | `1c14240d-f8bd-dbbf-ec57-e987c78e41a7` | `898c553e...` | `avisos` | `30n / 31e` | `Started` | `shared_agentnode`, `shared_office365`, `shared_sharepointonline`, `shared_teams` |
| **25** | **auto_alerta_divulgacao_standard** | `99e3053e-a60a-2ac9-9b91-a79cec9b8db1` | `898c553e...` | `avisos` | `27n / 26e` | `Started` | `shared_agentnode`, `shared_commondataserviceforapps`, `shared_office365`, `shared_teams` |
| **26** | **AUD_OBRAS - Plano de Ação no Planner SSMAS OBRAS** | `2fc88ced-a1d3-3508-98d1-d25dc3d19015` | `898c553e...` | `planner` | `25n / 24e` | `Started` | `shared_agentnode`, `shared_planner` |
| **27** | **SST - Auditoria PT - Consulta Meta, Cobrança Diária e Card Semanal - Unidade Operacional** | `67432183-e924-e101-0af8-39f7c3a96dca` | `898c553e...` | `avisos` | `24n / 23e` | `Started` | `shared_agentnode`, `shared_sharepointonline`, `shared_teams` |
| **28** | **SST - Empilhadeira - Aviso Diário no Teams (Link Forms vs Botão Ignorar com Desvio) - Unidade Operacional** | `b8529e29-9afc-33ea-3412-8b3c98fc575a` | `898c553e...` | `teams` | `23n / 22e` | `Started` | `shared_agentnode`, `shared_sharepointonline`, `shared_teams` |
| **29** | **SISSO - Emitir e Criar Planos de Acao na Lista SharePoint CPA** | `1c44e840-6da1-9cee-2ed3-fb813f3403b8` | `898c553e...` | `sisso` | `19n / 18e` | `Started` | `shared_sharepointonline` |
| **30** | **OPER_OPSUL - Agente IA e Plano de Ação NR-20 no Planner CIPA** | `fe52d07d-5a88-e4e8-09ef-bc128b7f7725` | `898c553e...` | `planner` | `18n / 17e` | `Started` | `shared_agentnode`, `shared_planner`, `shared_teams` |
| **31** | **SST - OBCOMP - Relatório de Análise Trimestral - Unidade Operacional** | `613981c6-a1ce-3e32-f802-55d8e439fffd` | `898c553e...` | `sst` | `18n / 17e` | `Started` | `shared_agentnode`, `shared_office365`, `shared_sharepointonline` |
| **32** | **SST - Empilhadeira - 04 - Relatório Semanal Executivo de Checklists e Itens Críticos - Unidade Operacional** | `54632ab4-ba27-551a-6d7b-d5de14b110f3` | `898c553e...` | `sst` | `18n / 23e` | `Started` | `shared_office365`, `shared_sharepointonline` |
| **33** | **FLUXO C - Geração_Tarefas_Planner_Gestor** | `81bff6e3-f20c-0600-f9be-c0be058aad85` | `898c553e...` | `planner` | `17n / 16e` | `Started` | `shared_planner`, `shared_sharepointonline` |
| **34** | **reprocess_sst_standard** | `72b14ce5-c7bd-4296-7080-f759153a0c13` | `898c553e...` | `sst` | `15n / 14e` | `Started` | `shared_sharepointonline`, `shared_teams` |
| **35** | **SST - Empilhadeira - Leitura Automática de PDF (Anexo C) via Agentes IA - Unidade Operacional** | `22aa7206-d4e7-a002-171b-f732dfb00e6c` | `898c553e...` | `ocr` | `14n / 13e` | `Started` | `shared_agentnode`, `shared_commondataserviceforapps`, `shared_sharepointonline`, `shared_teams` |
| **36** | **Vencimento de ASO** | `b6073c3b-2c06-45b9-9c2d-8d0fc2f00715` | `Default-809f...` | `avisos` | `14n / 13e` | `Stopped` | `shared_flowpush`, `shared_office365users`, `shared_sharepointonline` |
| **37** | **SIGS_Analise_IA_Anexo_I_Standard** | `01a62947-db88-e37e-3fd6-71d070c28679` | `898c553e...` | `sigs` | `13n / 12e` | `Started` | `shared_agentnode`, `shared_commondataserviceforapps`, `shared_sharepointonline` |
| **38** | **auto_sync_placa_transportador_diario** | `3af3f29b-a0df-6b7c-eeaa-c0cf7d7f9c68` | `898c553e...` | `dataverse` | `11n / 10e` | `Started` | `shared_commondataserviceforapps`, `shared_sharepointonline` |
| **39** | **SISSO - Consultar Acidentes e Planos SharePoint CPA** | `61c658a4-7bdf-a797-cf4d-b27a0aa68410` | `898c553e...` | `sisso` | `10n / 11e` | `Started` | `shared_sharepointonline` |
| **40** | **SST - 00 - Watchdog e Auditoria Diária Silenciosa - Unidade Operacional** | `26ecdc21-7f17-66a6-f3d9-1a6c8396ab88` | `898c553e...` | `avisos` | `9n / 8e` | `Started` | `shared_sharepointonline` |

---

## 9. Instruções de Build, Colheita do Catálogo e Execução de Testes

```bash
cd ~/openbot

# 1. Atualizar / regerar o catálogo de 40 fluxos em grafo e as 18 skills oficiais
node scripts/harvest-36-azure-flows.mjs

# 2. Compilar os bundles Main, Preload e Renderer do Electron
~/.bun/bin/bun run build

# 3. Empacotar o instalador Windows (x64 NSIS / ZIP portável)
~/.bun/bin/bunx electron-builder --win --x64 --config electron-builder.yml
```
