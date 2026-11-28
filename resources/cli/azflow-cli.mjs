#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const CLI_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(CLI_DIR, "../..");
const DEFAULT_DB_PATH =
  process.env.AZFLOW_DB_PATH ||
  path.join(os.homedir(), "OpenBot", "Shared", "Data", "az-flow-graph.db");
const CATALOG_PATH = path.join(
  REPO_ROOT,
  "resources",
  "flow-scripts",
  "az-flows-graph-catalog.json"
);
const SKILLS_INDEX_PATH = path.join(REPO_ROOT, "resources", "flow-skills", "index.json");
const SKILLS_DIR = path.join(REPO_ROOT, "resources", "flow-skills");

const SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS az_flow_skills (
  skill_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  keywords_json TEXT NOT NULL DEFAULT '[]',
  file_path TEXT NOT NULL,
  tools_json TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS az_flows (
  flow_id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  environment_id TEXT NOT NULL,
  category TEXT NOT NULL,
  complexity_tier TEXT NOT NULL,
  node_count INTEGER NOT NULL DEFAULT 0,
  edge_count INTEGER NOT NULL DEFAULT 0,
  trigger_type TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'Started',
  required_connections_json TEXT NOT NULL DEFAULT '[]',
  mermaid_diagram TEXT NOT NULL,
  source_file TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS az_flow_nodes (
  flow_id TEXT NOT NULL,
  node_id TEXT NOT NULL,
  parent_scope_id TEXT,
  node_kind TEXT NOT NULL,
  title TEXT NOT NULL,
  connector_id TEXT NOT NULL,
  operation_id TEXT NOT NULL,
  summary TEXT NOT NULL,
  wdl_fragment_json TEXT NOT NULL,
  PRIMARY KEY (flow_id, node_id),
  FOREIGN KEY (flow_id) REFERENCES az_flows(flow_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS az_flow_edges (
  edge_id TEXT NOT NULL,
  flow_id TEXT NOT NULL,
  source_node_id TEXT NOT NULL,
  target_node_id TEXT NOT NULL,
  run_after_status TEXT NOT NULL DEFAULT 'Succeeded',
  branch_label TEXT,
  PRIMARY KEY (flow_id, edge_id),
  FOREIGN KEY (flow_id) REFERENCES az_flows(flow_id) ON DELETE CASCADE
);
`;

function ensureDatabase(dbPath = DEFAULT_DB_PATH) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(SCHEMA_SQL);

  const existingFlows = db.prepare("SELECT COUNT(*) AS count FROM az_flows").get().count;
  const existingSkills = db.prepare("SELECT COUNT(*) AS count FROM az_flow_skills").get().count;

  if (existingFlows === 0 || existingSkills === 0) {
    const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, "utf8"));
    const skillsIndex = JSON.parse(fs.readFileSync(SKILLS_INDEX_PATH, "utf8"));

    const upsertSkill = db.prepare(`
      INSERT OR REPLACE INTO az_flow_skills (
        skill_id, name, category, description, keywords_json, file_path, tools_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const upsertFlow = db.prepare(`
      INSERT OR REPLACE INTO az_flows (
        flow_id, slug, display_name, environment_id, category, complexity_tier,
        node_count, edge_count, trigger_type, state, required_connections_json,
        mermaid_diagram, source_file
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const deleteNodes = db.prepare("DELETE FROM az_flow_nodes WHERE flow_id = ?");
    const deleteEdges = db.prepare("DELETE FROM az_flow_edges WHERE flow_id = ?");
    const upsertNode = db.prepare(`
      INSERT OR REPLACE INTO az_flow_nodes (
        flow_id, node_id, parent_scope_id, node_kind, title,
        connector_id, operation_id, summary, wdl_fragment_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const upsertEdge = db.prepare(`
      INSERT OR REPLACE INTO az_flow_edges (
        edge_id, flow_id, source_node_id, target_node_id, run_after_status, branch_label
      ) VALUES (?, ?, ?, ?, ?, ?)
    `);

    db.exec("BEGIN IMMEDIATE");
    try {
      for (const skill of skillsIndex.skills) {
        const resolvedFile = path.resolve(SKILLS_DIR, skill.relative_path);
        upsertSkill.run(
          skill.skill_id,
          skill.title && skill.title !== ">" ? skill.title : skill.name,
          skill.category,
          skill.description === ">" ? `${skill.name} (${skill.category})` : skill.description,
          JSON.stringify(skill.triggers ?? [skill.skill_id, skill.category]),
          resolvedFile,
          JSON.stringify(["get_flow", "validate_flow"])
        );
      }

      for (const flow of catalog.flows) {
        const triggerNode = flow.nodes.find((n) => n.node_kind === "trigger") ?? flow.nodes[0];
        const triggerType = triggerNode
          ? `${triggerNode.connector_id}::${triggerNode.operation_id}`
          : "Unknown";

        upsertFlow.run(
          flow.flow_id,
          flow.slug,
          flow.display_name,
          flow.environment_id,
          flow.category,
          flow.complexity_tier,
          flow.nodes.length,
          flow.edges.length,
          triggerType,
          flow.state || "Started",
          JSON.stringify(flow.required_connections ?? []),
          flow.mermaid_diagram,
          flow.script_path
        );

        deleteNodes.run(flow.flow_id);
        deleteEdges.run(flow.flow_id);

        for (const n of flow.nodes) {
          upsertNode.run(
            flow.flow_id,
            n.node_id,
            n.parent_scope_id ?? null,
            n.node_kind,
            n.title,
            n.connector_id,
            n.operation_id,
            n.summary,
            n.wdl_fragment_json
          );
        }

        for (const e of flow.edges) {
          upsertEdge.run(
            e.edge_id,
            flow.flow_id,
            e.source_node_id,
            e.target_node_id,
            e.run_after_status || "Succeeded",
            e.branch_label ?? null
          );
        }
      }
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  }

  return db;
}

function getStats(db) {
  const flows = db.prepare("SELECT COUNT(*) AS count FROM az_flows").get().count;
  const nodes = db.prepare("SELECT COUNT(*) AS count FROM az_flow_nodes").get().count;
  const edges = db.prepare("SELECT COUNT(*) AS count FROM az_flow_edges").get().count;
  const skills = db.prepare("SELECT COUNT(*) AS count FROM az_flow_skills").get().count;
  return { flows, nodes, edges, skills };
}

function runMcpServer(db) {
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  rl.on("line", (line) => {
    if (!line.trim()) return;
    try {
      const req = JSON.parse(line);
      if (req.method === "initialize") {
        process.stdout.write(
          JSON.stringify({
            jsonrpc: "2.0",
            id: req.id,
            result: {
              protocolVersion: "2024-11-05",
              capabilities: { tools: {} },
              serverInfo: { name: "azflow-mcp", version: "1.0.0" }
            }
          }) + "\n"
        );
      } else if (req.method === "tools/list") {
        process.stdout.write(
          JSON.stringify({
            jsonrpc: "2.0",
            id: req.id,
            result: {
              tools: [
                {
                  name: "azflow_status",
                  description: "Retorna status do Agente Unico AzFlow, modelo local Ollama e estatisticas do grafo SQLite.",
                  inputSchema: { type: "object", properties: {} }
                },
                {
                  name: "azflow_search_flows",
                  description: "Busca fluxos reais no grafo SQLite por palavra-chave ou categoria.",
                  inputSchema: {
                    type: "object",
                    properties: { query: { type: "string" } }
                  }
                }
              ]
            }
          }) + "\n"
        );
      } else if (req.method === "tools/call") {
        const name = req.params?.name;
        if (name === "azflow_status") {
          const stats = getStats(db);
          process.stdout.write(
            JSON.stringify({
              jsonrpc: "2.0",
              id: req.id,
              result: {
                content: [{ type: "text", text: JSON.stringify(stats, null, 2) }]
              }
            }) + "\n"
          );
        } else {
          const q = `%${req.params?.arguments?.query ?? ""}%`;
          const rows = db
            .prepare(
              "SELECT flow_id, slug, display_name, category, node_count, edge_count FROM az_flows WHERE display_name LIKE ? OR category LIKE ? LIMIT 15"
            )
            .all(q, q);
          process.stdout.write(
            JSON.stringify({
              jsonrpc: "2.0",
              id: req.id,
              result: {
                content: [{ type: "text", text: JSON.stringify(rows, null, 2) }]
              }
            }) + "\n"
          );
        }
      }
    } catch {
      // ignore malformed JSON-RPC lines
    }
  });
}

function main() {
  const args = process.argv.slice(2);
  const cmd = args[0] || "status";
  const db = ensureDatabase();

  if (cmd === "mcp") {
    runMcpServer(db);
    return;
  }

  if (cmd === "status") {
    const stats = getStats(db);
    console.log(
      JSON.stringify(
        {
          ok: true,
          banner:
            "🟢 MODELO LOCAL PRÉ-CONFIGURADO (Ollama 127.0.0.1:11434) • Agente Único: Arquiteto de Fluxos Azure • 40 Fluxos em Grafo SQLite • 18 Skills Sob Demanda",
          mode: "single-agent-locked",
          localModel: {
            provider: "ollama-local",
            endpoint: "http://127.0.0.1:11434/v1",
            defaultModel: "qwen2.5-coder:1.5b"
          },
          sqliteGraph: {
            dbPath: DEFAULT_DB_PATH,
            ...stats
          },
          guardrails: {
            allowCreateAgent: false,
            allowConnectMcp: false,
            requireAppLogin: false,
            maxLocalNodes: 8
          }
        },
        null,
        2
      )
    );
    db.close();
    return;
  }

  if (cmd === "flows") {
    const sub = args[1] || "list";
    if (sub === "list") {
      const rows = db
        .prepare(
          "SELECT slug, display_name, category, complexity_tier, node_count, edge_count, trigger_type FROM az_flows ORDER BY node_count DESC"
        )
        .all();
      console.log(JSON.stringify({ total: rows.length, flows: rows }, null, 2));
    } else if (sub === "show" || sub === "graph") {
      const target = args[2] || "";
      const flow = db
        .prepare("SELECT * FROM az_flows WHERE slug = ? OR flow_id = ?")
        .get(target, target);
      if (!flow) {
        console.error(`Flow not found: ${target}`);
        process.exit(1);
      }
      const nodes = db
        .prepare("SELECT node_id, parent_scope_id, node_kind, title, connector_id, operation_id FROM az_flow_nodes WHERE flow_id = ?")
        .all(flow.flow_id);
      const edges = db
        .prepare("SELECT edge_id, source_node_id, target_node_id, run_after_status, branch_label FROM az_flow_edges WHERE flow_id = ?")
        .all(flow.flow_id);
      console.log(JSON.stringify({ flow, nodes, edges }, null, 2));
    }
    db.close();
    return;
  }

  if (cmd === "skills") {
    const sub = args[1] || "list";
    if (sub === "list") {
      const rows = db
        .prepare("SELECT skill_id, name, category, description FROM az_flow_skills ORDER BY skill_id ASC")
        .all();
      console.log(JSON.stringify({ total: rows.length, skills: rows }, null, 2));
    } else if (sub === "read") {
      const id = args[2] || "";
      const row = db
        .prepare("SELECT * FROM az_flow_skills WHERE skill_id = ?")
        .get(id);
      if (!row) {
        console.error(`Skill not found: ${id}`);
        process.exit(1);
      }
      console.log(fs.readFileSync(row.file_path, "utf8"));
    }
    db.close();
    return;
  }

  if (cmd === "guardrails") {
    console.log(
      JSON.stringify(
        {
          singleAgentLocked: true,
          allowCreateAgent: false,
          allowConnectMcp: false,
          maxLocalNodes: 8,
          requireDiagramConfirmationBeforeDeploy: true,
          requireOnDemandAzureLoginForCloudDeploy: true
        },
        null,
        2
      )
    );
    db.close();
    return;
  }

  if (cmd === "auth") {
    try {
      const out = execFileSync("az", ["account", "show", "--output", "json"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"]
      });
      console.log(JSON.stringify({ authenticated: true, account: JSON.parse(out) }, null, 2));
    } catch {
      console.log(
        JSON.stringify(
          {
            authenticated: false,
            message: "Sessao Azure CLI nao iniciada. Para deploy na nuvem, execute: az login"
          },
          null,
          2
        )
      );
    }
    db.close();
    return;
  }

  console.log("Usage: azflow-cli <status|flows|skills|guardrails|auth|mcp>");
  db.close();
}

main();
