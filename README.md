<div align="center">

# ⚡ OpenBot AzFlow Windows (`v2.2.0-azflow`)

**Open-Source Single-Agent Architecture for Authoring, Local Dry-Run Simulation, SQLite Graph Validation, and Deployment of Azure & Power Platform Workflows (Windows 10 22H2+ / Windows 11 x64)**

[![License: Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg?style=flat-square)](./LICENSE)
[![Windows x64](https://img.shields.io/badge/Windows-10_22H2%2B_%7C_11_x64-0078D6?style=flat-square&logo=windows)](https://github.com/CRIZANTE1/openbot-azflow-windows/releases/tag/v2.2.0-azflow)
[![Local AI: Gemma 4 E2B](https://img.shields.io/badge/Local_LLM-Gemma_4_E2B_127.0.0.1:8080-10b981?style=flat-square)](https://huggingface.co/ggml-org/gemma-4-E2B-it-GGUF)
[![SQLite Flow Graph](https://img.shields.io/badge/SQLite_Graph-40_Flows_%7C_995_Nodes_%7C_982_Edges-3b82f6?style=flat-square)](./resources/flow-scripts/az-flows-graph-catalog.json)
[![Skills: Lazy + Re-Trigger](https://img.shields.io/badge/Lazy_Skills-0_at_Boot_%7C_18_Indexed-8b5cf6?style=flat-square)](./resources/flow-skills/index.json)
[![LGPD Compliant](https://img.shields.io/badge/Privacy-LGPD_100%25_Local-10b981?style=flat-square)](./src/backend/flow-bot/flow-lgpd-and-setup.ts)

[**Download Windows Installer (`.exe`)**](https://github.com/CRIZANTE1/openbot-azflow-windows/releases/tag/v2.2.0-azflow) • [**Detailed Architecture**](./README_WINDOWS_AZFLOW.md) • [**Apache 2.0 License**](./LICENSE)

</div>

---

## Overview

**OpenBot AzFlow Windows** is an open-source (**Apache License 2.0**) desktop and CLI distribution engineered for automation architects and developers who need to **design, inspect, dry-run, and deploy Microsoft Power Automate and Azure Logic Apps workflows** with **zero cloud LLM inference cost**, **local-first privacy (LGPD)**, and **deterministic context-window budgeting**.

Built on **6 strict architectural pillars**:

1. **Pre-Configured Local LLM Runtime (`local-gemma`):**
   - Ships pre-configured for local inference on Windows via **Gemma 4 E2B IT (`http://127.0.0.1:8080/v1`)** running on `llama-server.exe` Vulkan (`gemma-4-E2B-it-Q4_0.gguf`).
   - Automatically provisions `llama-server.exe`, downloads model weights with step-by-step visual progress, and launches the background inference server.
2. **Locked Single-Agent Kiosk Mode (Zero Cloud Login Required):**
   - Boots directly into a dedicated **Azure Flow Architect** workspace backed by local SQLite, with deterministic guardrails blocking off-domain prompts, unauthorized agent spawning, or unapproved MCP plugins.
   - Microsoft Entra ID authentication is requested **on demand** only when the user confirms a Mermaid diagram and triggers cloud deployment.
3. **Zero-Boot Lazy Skills + Automatic Re-Trigger (`Locate → Execute → Re-Trigger`):**
   - Loads **0 skills into memory at boot** (`bootLoadedSkillsCount = 0`).
   - Resolves any of the **18 indexed workflow skills** on demand from SQLite (`azflow-cli skill locate`), executes outside the prompt (`azflow-cli skill execute --retrigger`), unloads from memory, and automatically re-triggers the agent with the structured result.
4. **SQLite Flow Graph Decomposition (`SQL Flow Graph`):**
   - Partitioning **40 production Power Automate blueprints** into **995 nodes (`az_flow_nodes`)** and **982 directed edges (`az_flow_edges`)** allows a local model to inspect even a **107-node workflow** in **under 400 tokens**.
   - **Complexity Routing:** Small workflows (`≤ 8 nodes`) are authored completely locally from validated modular blocks; greenfield large workflows (`> 8 nodes`) can optionally invoke an external API with automated PII redaction before writing partitioned nodes back to SQLite.
5. **Mandatory Mermaid Approval & Deterministic WDL Compilation:**
   - Every workflow change renders a Mermaid topology diagram for explicit user confirmation before compiling final Power Automate WDL JSON and `connectionReferences` deterministically from SQLite (`compileGraphToPowerAutomateWdl`).
6. **Privacy by Design & LGPD Compliance:**
   - **Zero telemetry** and 100% local default execution.
   - **Automated PII Redaction (`redactLgpdPersonalData`):** scrubs CPF, CNPJ, emails, phone numbers, and API tokens before any external API call or log entry.
   - **Right to Erasure (Art. 18):** instant local purge of deployment history and custom workflows (`purgeUserLocalDataLgpd`).

---

## Highlights in `v2.2.0-azflow`

1. **OAuth 2.0 PKCE + Native Loopback & DPAPI/AES-256-GCM Vault (`azure-oauth-pkce.ts`):** 1-click browser sign-in (`http://127.0.0.1`) with encrypted-at-rest tokens via **Windows DPAPI** / **AES-256-GCM** (no Azure CLI dependency).
2. **Connection Auto-Discovery & Auto-Bind (`power-automate-connection-resolver.ts`):** automatically maps active `connectionReferences` (`shared_office365`, `shared_teams`, `shared_planner`, `shared_agentnode`) and generates 1-click activation links for missing connectors.
3. **Dynamic Block Parameter Overrides (`input_schema_json` & `applyBlockParameterOverrides`):** customize email recipients, Teams Adaptive Cards, schedules, and Copilot Studio prompts without hand-editing raw WDL JSON.
4. **Bottom-Up Recursive Scope Compiler (`buildNestedActionsTree`):** reconstructs nested `Scope`, `Foreach`, `Until`, and `If` branches directly from SQLite.
5. **Pre-Deploy Dry-Run Simulator (`simulateFlowDryRun`):** previews HTML emails, Teams Adaptive Cards, and AI agent responses 100% locally before publishing.
6. **Real-Time Python SharePoint ↔ Local File Mirror (`scripts/sharepoint-file-mirror.py`):** bidirectional synchronization between SharePoint files and local `.txt`/`.csv` files integrated as a first-class workflow block and MCP/CLI command.
7. **Hardware-Adaptive Gemma 4 E2B Provisioning & Unified Windows `.exe`:** single x64 executable combining the GUI installer (with LGPD consent & desktop shortcut) and CLI/Dry-Run runtime.

---

## Direct Downloads — GitHub Releases (`v2.2.0-azflow`)

Pre-built binaries for **Windows 10 (22H2 / Build 19045+) and Windows 11 (x64)**:

👉 **[https://github.com/CRIZANTE1/openbot-azflow-windows/releases/tag/v2.2.0-azflow](https://github.com/CRIZANTE1/openbot-azflow-windows/releases/tag/v2.2.0-azflow)**

| Artifact | Size | Description |
| :--- | :--- | :--- |
| **[`OpenBot-AzFlow-Windows-Setup-x64.exe`](https://github.com/CRIZANTE1/openbot-azflow-windows/releases/download/v2.2.0-azflow/OpenBot-AzFlow-Windows-Setup-x64.exe)** | `112 MB` | **Unified Windows x64 Installer & CLI:** GUI setup with LGPD consent, 6-stage progress bar, automated `llama-server.exe` (Vulkan) + `gemma-4-E2B-it-Q4_0.gguf` provisioning, and local SQLite initialization. |
| **[`azflow-cli-win-x64.exe`](https://github.com/CRIZANTE1/openbot-azflow-windows/releases/download/v2.2.0-azflow/azflow-cli-win-x64.exe)** | `112 MB` | **Standalone CLI & MCP Server (Windows x64):** Single binary bundling the 40 graph flows, 18 lazy skills, 9 modular blocks, guardrails, and LGPD filter. |
| **[`OpenBot-AzFlow-Windows-Portable-x64.zip`](https://github.com/CRIZANTE1/openbot-azflow-windows/releases/download/v2.2.0-azflow/OpenBot-AzFlow-Windows-Portable-x64.zip)** | `1.2 MB` | **Portable Source & Assets Bundle:** Source code, PowerShell scripts, 40-flow catalog, 18 skills, and pre-seeded SQLite database. |
| **[`az-flow-graph.db`](https://github.com/CRIZANTE1/openbot-azflow-windows/releases/download/v2.2.0-azflow/az-flow-graph.db)** | `1.8 MB` | **Pre-Seeded SQLite 3 (WAL):** 6 graph tables (`40 flows`, `995 nodes`, `982 edges`, `18 skills`, `9 blocks`). |
| **[`SHA256SUMS.txt`](https://github.com/CRIZANTE1/openbot-azflow-windows/releases/download/v2.2.0-azflow/SHA256SUMS.txt)** | `380 B` | SHA-256 checksums for release artifact verification. |

---

## System Architecture & Lazy Skill Lifecycle

```mermaid
flowchart TD
    subgraph WINDOWS_UI ["Windows Single-Agent Workspace (Zero Login • 100% Local SQLite)"]
        B0["Status Badge: PRE-CONFIGURED LOCAL MODEL (Gemma 4 E2B • 127.0.0.1:8080)"]
        U1["Dedicated Agent: Azure Flow Architect"] --> G1["FlowGuardrailEngine (Deterministic Filter)"]
        U2["Mermaid Viewer + Confirm & Publish Gate"]
        U3["LGPD Center: Consent + PII Redaction + Art. 18 Erasure"]
    end

    subgraph LOCAL_AI ["Local Runtime & Complexity Router (<= 8 Nodes vs > 8 Nodes)"]
        G1 -->|"Domain = Azure Flows"| R1{"Workflow Size?"}
        G1 -.->|"Spawn Agent / External MCP / Off-Topic"| X1["Immediate Deterministic Block"]
        R1 -->|"Graph Query or Standard Flow (<= 8 nodes)"| L1["Local Gemma 4 E2B IT (llama-server Vulkan 127.0.0.1:8080)"]
        R1 -->|"Greenfield Large Flow (> 8 nodes)"| A1["Optional External API (With LGPD PII Redaction)"]
    end

    subgraph LAZY_SKILLS ["18 On-Demand Lazy Skills (0 at Boot + Auto Re-Trigger)"]
        L1 -->|"1. Locate skill in SQLite"| S1["az_flow_skills (locateFlowSkill)"]
        S1 -->|"2. Execute outside prompt"| S2["FlowSkillRunner (executeFlowSkillAndRetrigger)"]
        S2 -->|"3. Unload (0 active) & Re-Trigger"| L1
    end

    subgraph SQLITE_GRAPH ["Local SQLite Graph (az-flow-graph.db — 40 Flows, 995 Nodes, 982 Edges)"]
        S2 <-->|"Compact Topology (< 400 tokens)"| T1[("az_flows & az_flow_blocks")]
        A1 -->|"Write Partitioned Nodes"| T2[("az_flow_nodes (995 nodes)")]
        T1 --- T2
        T2 --- T3[("az_flow_edges (982 runAfter edges)")]
    end

    subgraph AZURE_DEPLOY ["Deterministic WDL Compiler & Azure Deployment"]
        U2 -->|"1. User Confirms Diagram"| C1["compileGraphToPowerAutomateWdl()"]
        C1 -->|"2. On-Demand Auth"| AZ1["Microsoft Entra ID (OAuth2 PKCE)"]
        AZ1 -->|"3. Provision & Activate"| AZ2["Power Automate / Azure Logic Apps"]
    end
```

---

## Composable Modular Blocks (`az_flow_blocks`)

The agent composes everyday automation flows (**Email, Teams, Schedules, AI Agents, Planner, and SharePoint Mirroring**) from **9 canonical blocks** stored in SQLite:

| Block ID | Type | Category | Connector / Operation | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `trigger-outlook-new-email` | `trigger` | **Email** | `shared_office365::OnNewEmailV3` | Triggers when a new email arrives in Office 365 Outlook. |
| `trigger-recurrence-schedule` | `trigger` | **Schedule** | `builtin_recurrence::Recurrence` | Runs on a recurring schedule (daily, weekly, or hourly). |
| `trigger-http-webhook` | `trigger` | **Webhook / Agents** | `builtin_request::Request` | Receives HTTP JSON payloads from external systems or AI agents. |
| `trigger-dataverse-or-sp-item` | `trigger` | **Data** | `shared_sharepointonline::OnUpdatedItem` | Triggers when a SharePoint or Dataverse item is created/updated. |
| `action-send-email-html` | `action` | **Email** | `shared_office365::SendEmailV2` | Sends formatted HTML email notifications with importance flags. |
| `action-teams-post-card` | `action` | **Teams** | `shared_teams::PostCardToConversation` | Posts an **Adaptive Card** alert to a Microsoft Teams chat or channel. |
| `action-invoke-copilot-agent` | `agent_node` | **AI Agent** | `shared_agentnode::InvokeAgent` | Invokes a Copilot Studio Agent for classification, summarization, or action plans. |
| `action-planner-create-task` | `action` | **Planner** | `shared_planner::CreateTask_V3` | Creates a tracked task with due date and assignee in Microsoft Planner. |
| `action-sharepoint-update-mirrored-file` | `action` | **SharePoint Mirror** | `shared_sharepointonline::UpdateFile` | Updates a SharePoint file bridged to the real-time Python local file mirror (`sharepoint-file-mirror.py`). |

---

## 18 On-Demand Workflow Skills (`resources/flow-skills/`)

| # | Skill ID | Category | Responsibility |
| :-: | :--- | :--- | :--- |
| 1 | `build-flow` | `authoring` | End-to-end autonomous flow authoring (`scaffold`, `validate`, `preflight`, `create_flow`). |
| 2 | `create-flow` | `authoring` | Guided flow creation with connection and parameter mapping. |
| 3 | `setup` | `auth` | Authentication & diagnostics (`whoami`, `doctor`, `reconnect`, `switch_account`). |
| 4 | `route-environments` | `environments` | Power Platform environment discovery and routing (`list_environments`, `set_current_env`). |
| 5 | `browse-flows` | `discovery` | Flow, connector, and operation inspection (`list_flows`, `get_flow`, `search_operations`). |
| 6 | `manage-flows` | `lifecycle` | Surgical updates, publishing, copying, and backup restoration (`update_flow`, `publish_flow`). |
| 7 | `manage-desktop-flows` | `rpa` | Power Automate Desktop flow execution and machine group management. |
| 8 | `debug-flow` | `debugging` | Smoke testing (`run_flow`, `smoke_test`) and run-history inspection. |
| 9 | `diagnose-flow` | `diagnostics` | Automated run failure root-cause analysis (`diagnose_run`) and WDL expression checks. |
| 10 | `power-automate-engineering-blueprint` | `blueprint` | Defensive patterns: OData case sensitivity, idempotent upserts, and approval state machines. |
| 11 | `copilot-studio-agent-blueprint` | `blueprint` | Copilot Studio agent orchestration (`InvokeAgent`), AI Builder OCR, and Teams alerts. |
| 12 | `definition-reference` | `reference` | Full WDL schema specification (`triggers`, `actions`, `scopes`, `loops`, `runAfter`). |
| 13 | `connection-patterns` | `reference` | `$connections`, `$authentication`, and `connectionReferences` injection patterns. |
| 14 | `error-troubleshooting` | `reference` | API error, permissions, OData, and throttling remediation guide. |
| 15 | `cli-reference` | `reference` | CLI command and FlowAgent engine reference. |
| 16 | `telemetry` | `observability` | Workflow execution performance metrics analysis. |
| 17 | `telemetry-reference` | `reference` | Zero-external-telemetry local audit specification. |
| 18 | `report-issue` | `support` | Structured connector and dependency diagnostics. |

---

## CLI Usage & Automated Test Suite

### 1. Windows PowerShell (Unified Executable)

```powershell
# Launch interactive GUI installer
.\OpenBot-AzFlow-Windows-Setup-x64.exe

# Run CLI commands directly from the unified binary
.\OpenBot-AzFlow-Windows-Setup-x64.exe status
.\OpenBot-AzFlow-Windows-Setup-x64.exe flows list
.\OpenBot-AzFlow-Windows-Setup-x64.exe dry-run flow-21-transactional-email-dispatcher
.\OpenBot-AzFlow-Windows-Setup-x64.exe skill locate build-flow
.\OpenBot-AzFlow-Windows-Setup-x64.exe skill execute build-flow
.\OpenBot-AzFlow-Windows-Setup-x64.exe blocks
.\OpenBot-AzFlow-Windows-Setup-x64.exe lgpd-redact "User CPF 123.456.789-00 email notifications@example.com"
```

### 2. Node.js / Bun & E2E Test Suite (14 Test Suites • 299 Assertions)

```bash
# Inspect engine status & SQLite graph metrics
node ./resources/cli/azflow-cli.mjs status

# Execute an on-demand lazy skill with re-trigger
node ./resources/cli/azflow-cli.mjs skill execute build-flow

# Run the full automated E2E, MCP, Security & LGPD test suite
bun test ./tests/azflow-e2e.test.ts
```

---

## License

Distributed under the **Apache License, Version 2.0**. See [`LICENSE`](./LICENSE) for full legal terms.
