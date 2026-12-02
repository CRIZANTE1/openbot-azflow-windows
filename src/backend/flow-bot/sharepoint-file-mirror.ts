import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { OPENBOT_REPO_ROOT } from "./flow-bot-config.js";

export type SharePointMirrorDirection = "bidirectional" | "pull" | "push";

export interface SharePointFileMirrorEntry {
  id: string;
  localPath: string;
  siteUrl: string;
  folderPath: string;
  remoteFileName: string;
  direction: SharePointMirrorDirection;
  bridgeUrl?: string;
  remoteMirrorPath?: string;
  enabled: boolean;
  lastSyncedSha256?: string | null;
  lastSyncedAt?: string | null;
  lastAction?: "pulled_from_sharepoint" | "pushed_to_sharepoint" | "unchanged" | null;
  updatedAt: string;
}

export interface RegisterSharePointFileMirrorInput {
  id?: string;
  localPath: string;
  siteUrl?: string;
  folderPath?: string;
  remoteFileName?: string;
  direction?: SharePointMirrorDirection;
  bridgeUrl?: string;
  remoteMirrorPath?: string;
  stateDir?: string;
}

export interface SharePointMirrorSyncOutcome {
  id: string;
  action: "pulled_from_sharepoint" | "pushed_to_sharepoint" | "unchanged";
  localPath: string;
  remoteFileName: string;
  sha256: string | null;
  bytes: number;
  syncedAt: string;
  pythonWatcherCommand: string;
}

export function resolveSharePointMirrorStateDir(explicitDir?: string): string {
  const dir =
    explicitDir?.trim() ||
    process.env.AZFLOW_MIRROR_STATE_DIR?.trim() ||
    path.join(os.homedir(), ".openbot", "azflow");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function resolveSharePointMirrorRegistryPath(stateDir?: string): string {
  return path.join(resolveSharePointMirrorStateDir(stateDir), "sharepoint-mirrors.json");
}

export function resolveSharePointMirrorPythonScriptPath(): string {
  const candidates = [
    path.join(OPENBOT_REPO_ROOT, "scripts", "sharepoint-file-mirror.py"),
    path.join(
      process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"),
      "Programs",
      "OpenBot-AzFlow",
      "scripts",
      "sharepoint-file-mirror.py"
    )
  ];
  return candidates.find((p) => fs.existsSync(p)) || candidates[0];
}

export function listSharePointFileMirrors(stateDir?: string): SharePointFileMirrorEntry[] {
  const regPath = resolveSharePointMirrorRegistryPath(stateDir);
  if (!fs.existsSync(regPath)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(regPath, "utf8"));
    if (Array.isArray(raw?.mirrors)) return raw.mirrors as SharePointFileMirrorEntry[];
    if (Array.isArray(raw)) return raw as SharePointFileMirrorEntry[];
  } catch {}
  return [];
}

function saveSharePointFileMirrors(
  mirrors: SharePointFileMirrorEntry[],
  stateDir?: string
): string {
  const regPath = resolveSharePointMirrorRegistryPath(stateDir);
  fs.mkdirSync(path.dirname(regPath), { recursive: true });
  const tmpPath = `${regPath}.tmp`;
  fs.writeFileSync(
    tmpPath,
    JSON.stringify(
      {
        version: 1,
        updatedAt: new Date().toISOString(),
        mirrors
      },
      null,
      2
    ),
    "utf8"
  );
  fs.renameSync(tmpPath, regPath);
  return regPath;
}

export function registerSharePointFileMirror(
  input: RegisterSharePointFileMirrorInput
): { ok: true; registryPath: string; mirror: SharePointFileMirrorEntry; pythonWatcherCommand: string } {
  const resolvedLocal = path.resolve(input.localPath);
  const baseName = path.basename(resolvedLocal);
  const remoteFileName = (input.remoteFileName || baseName).trim();
  const id =
    input.id?.trim() ||
    `mirror-${path.basename(resolvedLocal, path.extname(resolvedLocal)).toLowerCase().replace(/[^a-z0-9_-]+/g, "-")}`;
  const siteUrl = (input.siteUrl || "https://enterprise.sharepoint.com/sites/Automacao").trim().replace(/\/+$/, "");
  const rawFolder = (input.folderPath || "/Documentos Compartilhados/Integracoes").trim();
  const folderPath = rawFolder.startsWith("/") ? rawFolder : `/${rawFolder}`;
  const direction: SharePointMirrorDirection = input.direction || "bidirectional";

  const existing = listSharePointFileMirrors(input.stateDir);
  const idx = existing.findIndex(
    (m) => m.id === id || path.resolve(m.localPath) === resolvedLocal
  );

  const entry: SharePointFileMirrorEntry = {
    ...(idx >= 0 ? existing[idx] : {}),
    id,
    localPath: resolvedLocal,
    siteUrl,
    folderPath,
    remoteFileName,
    direction,
    ...(input.bridgeUrl !== undefined ? { bridgeUrl: input.bridgeUrl } : {}),
    ...(input.remoteMirrorPath !== undefined ? { remoteMirrorPath: path.resolve(input.remoteMirrorPath) } : {}),
    enabled: true,
    updatedAt: new Date().toISOString()
  };

  if (idx >= 0) existing[idx] = entry;
  else existing.push(entry);

  const registryPath = saveSharePointFileMirrors(existing, input.stateDir);
  const pyScript = resolveSharePointMirrorPythonScriptPath();
  return {
    ok: true,
    registryPath,
    mirror: entry,
    pythonWatcherCommand: `python "${pyScript}" watch --interval 2`
  };
}

export function removeSharePointFileMirror(
  idOrPath: string,
  stateDir?: string
): { ok: true; deleted: boolean; remainingCount: number } {
  const current = listSharePointFileMirrors(stateDir);
  const needle = idOrPath.trim().toLowerCase();
  const remaining = current.filter(
    (m) => m.id.toLowerCase() !== needle && m.localPath.toLowerCase() !== needle
  );
  saveSharePointFileMirrors(remaining, stateDir);
  return {
    ok: true,
    deleted: remaining.length < current.length,
    remainingCount: remaining.length
  };
}

function sha256OfBuffer(buf: Buffer): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

/**
 * Executa um ciclo determinístico de sincronização do espelho (SharePoint <-> Arquivo Local)
 * com prevenção anti-loop baseada em SHA-256.
 */
export function syncSharePointFileMirrorOnce(
  idOrPath?: string,
  stateDir?: string
): { ok: true; results: SharePointMirrorSyncOutcome[] } {
  const mirrors = listSharePointFileMirrors(stateDir);
  const results: SharePointMirrorSyncOutcome[] = [];
  const pyScript = resolveSharePointMirrorPythonScriptPath();
  const nowIso = new Date().toISOString();

  for (const m of mirrors) {
    if (!m.enabled) continue;
    if (
      idOrPath &&
      m.id.toLowerCase() !== idOrPath.toLowerCase() &&
      m.localPath.toLowerCase() !== idOrPath.toLowerCase()
    ) {
      continue;
    }

    const localExists = fs.existsSync(m.localPath);
    const localBytes = localExists ? fs.readFileSync(m.localPath) : null;
    const localSha = localBytes ? sha256OfBuffer(localBytes) : null;

    const remotePath = m.remoteMirrorPath?.trim();
    const remoteExists = Boolean(remotePath && fs.existsSync(remotePath));
    const remoteBytes = remoteExists && remotePath ? fs.readFileSync(remotePath) : null;
    const remoteSha = remoteBytes ? sha256OfBuffer(remoteBytes) : null;

    let action: SharePointMirrorSyncOutcome["action"] = "unchanged";
    let finalSha = localSha ?? remoteSha;
    let finalBytes = localBytes?.byteLength ?? remoteBytes?.byteLength ?? 0;

    if (
      (m.direction === "bidirectional" || m.direction === "pull") &&
      remoteBytes !== null &&
      remoteSha !== localSha &&
      (localBytes === null || remoteSha !== m.lastSyncedSha256)
    ) {
      fs.mkdirSync(path.dirname(m.localPath), { recursive: true });
      const tmp = `${m.localPath}.tmp`;
      fs.writeFileSync(tmp, remoteBytes);
      fs.renameSync(tmp, m.localPath);
      action = "pulled_from_sharepoint";
      finalSha = remoteSha;
      finalBytes = remoteBytes.byteLength;
      m.lastSyncedSha256 = remoteSha;
      m.lastSyncedAt = nowIso;
      m.lastAction = action;
    } else if (
      (m.direction === "bidirectional" || m.direction === "push") &&
      localBytes !== null &&
      localSha !== m.lastSyncedSha256
    ) {
      if (remotePath) {
        fs.mkdirSync(path.dirname(remotePath), { recursive: true });
        const tmp = `${remotePath}.tmp`;
        fs.writeFileSync(tmp, localBytes);
        fs.renameSync(tmp, remotePath);
      }
      action = "pushed_to_sharepoint";
      finalSha = localSha;
      finalBytes = localBytes.byteLength;
      m.lastSyncedSha256 = localSha;
      m.lastSyncedAt = nowIso;
      m.lastAction = action;
    }

    results.push({
      id: m.id,
      action,
      localPath: m.localPath,
      remoteFileName: m.remoteFileName,
      sha256: finalSha,
      bytes: finalBytes,
      syncedAt: nowIso,
      pythonWatcherCommand: `python "${pyScript}" watch --interval 2`
    });
  }

  saveSharePointFileMirrors(mirrors, stateDir);
  return { ok: true, results };
}
