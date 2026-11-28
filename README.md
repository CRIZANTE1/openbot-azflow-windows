# OpenBot AzFlow Windows (Single-Agent Edition)

Distribuicao dedicada do **OpenBot para Windows 10 22H2+ / Windows 11 (x64)** configurada em **Modo Agente Unico Travado (`Arquiteto de Fluxos Azure`)**, alimentada por **LLM Local Zero-Custo via Ollama (`127.0.0.1:11434`)**, banco **SQLite em Grafo (`az-flow-graph.db`)** com **40 fluxos reais de producao (995 nos e 982 arestas)** e **18 skills sob demanda**.

---

## Arquitetura Principal

1. **Modelo Local Pre-Configurado (Zero-Config / Zero-Custo)**:
   - Conecta automaticamente ao **Ollama no Windows** (`http://127.0.0.1:11434/v1`) usando modelos leves locais (`qwen2.5-coder:1.5b` ou `llama3.2:3b`).
   - Indicador visual permanente no topo da interface (`LocalFlowBotBanner.tsx`):
     - `🟢 MODELO LOCAL PRÉ-CONFIGURADO (Ollama 127.0.0.1:11434) • Agente Único: Arquiteto de Fluxos Azure • 40 Fluxos em Grafo SQLite • 18 Skills Sob Demanda`
     - `Guardrails: Ativos | Novos Agentes/MCPs: Bloqueados | Fluxos > 8 nós: Opção API`

2. **Banco SQLite em Grafo (`az-flow-graph.db`)**:
   - **40 fluxos reais** mapeados em estrutura de grafo (`flow_graphs`, `flow_nodes`, `flow_edges`, `flow_templates`, `flow_Audit_log`).
   - **995 nos** (triggers, acoes SharePoint, Office 365, Teams, Approvals, HTTP, escopos de controle `Try_Scope` / `Catch_Scope`, Copilot Studio) e **982 arestas** (`CONTAINS`, `RUNS_AFTER`, `ELSE_CONTAINS`).

3. **18 Skills Especializadas Sob Demanda (`resources/flow-skills/`)**:
   - Carregadas dinamicamente sob demanda para economizar janela de contexto do modelo local.

4. **Guardrails Rigidos e Seguranca Enterprise**:
   - Bloqueio de criacao de novos agentes, instalacao de MCPs externos, plugins ou alteracao de escopo.
   - Qualquer tentativa de prompt fora do dominio de automacao/fluxos Azure e recusada automaticamente.
   - **Escalonamento Inteligente (> 8 nos)**: fluxos com ate 8 nos rodam 100% no modelo local; para fluxos complexos (> 8 nos), o sistema oferece a escolha entre sintetizar por etapas no modelo local ou conectar chave de API externa sob demanda.
   - **Autenticacao Azure Sob Demanda**: operacoes locais nao exigem login; autenticacao `az login` / Power Platform e solicitada apenas quando o usuario pede deploy na nuvem.

---

## Estrutura do Repositorio

- `resources/cli/azflow-cli.mjs` — Super CLI e Servidor MCP JSON-RPC stdio (`status`, `flows`, `skills`, `build`, `validate`, `guardrails`, `auth`, `mcp`).
- `resources/flow-scripts/` — Catalogo completo em grafo (`az-flows-graph-catalog.json`) + 40 pacotes individuais com `workflow.json`, `graph.json` e `deploy.ps1`.
- `resources/flow-skills/` — 18 skills sob demanda (`index.json` + arquivos `.md`).
- `src/backend/flow-bot/` — Motor TypeScript do Agente Unico, schema SQLite em grafo, guardrails e orquestracao hibrida.
- `src/renderer/src/features/flow-bot/LocalFlowBotBanner.tsx` — Componente SolidJS do banner de transparencia e travamento visual Single-Agent.
- `build_openbot_windows.ps1` — Script PowerShell para Windows 10/11 x64 (valida OS, provisiona Ollama, inicializa SQLite e gera instalador `.exe` NSIS x64).
- `build_openbot_win_from_mac.sh` — Script de preparacao e linkagem global (`azflow-cli`) a partir do macOS.

---

## Como Executar no Windows 10/11 (x64)

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\build_openbot_windows.ps1
```

## Uso Rapido do `azflow-cli`

```bash
node ./resources/cli/azflow-cli.mjs status
node ./resources/cli/azflow-cli.mjs flows list
node ./resources/cli/azflow-cli.mjs skills list
node ./resources/cli/azflow-cli.mjs guardrails
```
