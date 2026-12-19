#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
sharepoint-file-mirror.py
=========================
Motor Python de Espelhamento em Tempo Real (SharePoint <-> Arquivo Local) do OpenBot AzFlow Windows:
  - Conecta qualquer arquivo local (ex.: C:\Dados\placas_motoristas.txt) a um arquivo no SharePoint
  - Roda continuamente (watch/daemon) ou sob demanda (sync) sempre que o arquivo for atualizado
  - Sincronização Bidirecional / Pull / Push com controle de hash SHA-256 anti-loop:
      1. Quando o Power Automate atualiza o arquivo no SharePoint (ex.: e-mail chega no Outlook -> extrai Placa/Nome -> grava no SharePoint),
         o espelho Python detecta a mudança remota e atualiza atomicamente o .txt local na máquina.
      2. Quando o arquivo .txt local é alterado na máquina, o espelho Python detecta a mudança de SHA-256/mtime
         e envia automaticamente a nova versão para o SharePoint (via REST API OAuth2, Webhook Bridge ou pasta sincronizada).
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")


def resolve_state_dir() -> Path:
    override = (os.environ.get("AZFLOW_MIRROR_STATE_DIR") or "").strip()
    if override:
        p = Path(override)
        p.mkdir(parents=True, exist_ok=True)
        return p
    p = Path.home() / ".openbot" / "azflow"
    p.mkdir(parents=True, exist_ok=True)
    return p


def mirrors_registry_path() -> Path:
    return resolve_state_dir() / "sharepoint-mirrors.json"


def compute_bytes_sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def compute_file_sha256(path: Path) -> str | None:
    if not path.is_file():
        return None
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while True:
            chunk = f.read(65536)
            if not chunk:
                break
            h.update(chunk)
    return h.hexdigest()


def load_mirrors() -> list[dict[str, Any]]:
    reg = mirrors_registry_path()
    if not reg.is_file():
        return []
    try:
        data = json.loads(reg.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("mirrors"), list):
            return data["mirrors"]
        if isinstance(data, list):
            return data
    except Exception:
        pass
    return []


def save_mirrors(mirrors: list[dict[str, Any]]) -> Path:
    reg = mirrors_registry_path()
    reg.parent.mkdir(parents=True, exist_ok=True)
    tmp = reg.with_suffix(".tmp")
    payload = {"version": 1, "updatedAt": datetime.now(timezone.utc).isoformat(), "mirrors": mirrors}
    tmp.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, reg)
    return reg


def get_az_sharepoint_token(site_url: str) -> str | None:
    env_token = (os.environ.get("AZFLOW_SHAREPOINT_BEARER_TOKEN") or "").strip()
    if env_token:
        return env_token
    try:
        parsed = urllib.parse.urlparse(site_url)
        resource = f"{parsed.scheme}://{parsed.netloc}/"
        proc = subprocess.run(
            ["az", "account", "get-access-token", "--resource", resource, "-o", "json"],
            capture_output=True,
            text=True,
            timeout=15,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        if proc.returncode == 0 and proc.stdout.strip():
            return json.loads(proc.stdout).get("accessToken")
    except Exception:
        pass
    return None


def pull_from_sharepoint(mirror: dict[str, Any]) -> bytes | None:
    """Lê os bytes atualizados do arquivo no SharePoint (via pasta espelho/OneDrive, HTTP Bridge ou REST API)."""
    # 1. Se houver caminho de espelho local / OneDrive / mock de teste configurado
    remote_mirror_path = (mirror.get("remoteMirrorPath") or "").strip()
    if remote_mirror_path:
        rp = Path(remote_mirror_path)
        if rp.is_file():
            return rp.read_bytes()

    # 2. Via Webhook / HTTP Bridge (Power Automate)
    bridge_url = (mirror.get("bridgeUrl") or os.environ.get("AZFLOW_SHAREPOINT_BRIDGE_URL") or "").strip()
    if bridge_url:
        req_body = json.dumps(
            {
                "action": "download_sharepoint",
                "siteUrl": mirror.get("siteUrl"),
                "folderPath": mirror.get("folderPath"),
                "fileName": mirror.get("remoteFileName"),
            }
        ).encode("utf-8")
        req = urllib.request.Request(
            bridge_url,
            data=req_body,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=30) as resp:
            body = json.loads(resp.read().decode("utf-8"))
            if body.get("fileBase64"):
                return base64.b64decode(body["fileBase64"])
            if isinstance(body.get("content"), str):
                return body["content"].encode("utf-8")

    # 3. Via SharePoint REST API (_api/web/GetFileByServerRelativeUrl)
    site_url = (mirror.get("siteUrl") or "").rstrip("/")
    folder_path = "/" + (mirror.get("folderPath") or "").strip("/")
    remote_name = mirror.get("remoteFileName") or Path(mirror["localPath"]).name
    token = get_az_sharepoint_token(site_url)
    if site_url and token:
        site_path = urllib.parse.urlparse(site_url).path.rstrip("/")
        rel_url = f"{site_path}{folder_path}/{remote_name}" if not folder_path.startswith(site_path) else f"{folder_path}/{remote_name}"
        quoted_rel = urllib.parse.quote(rel_url)
        api_url = f"{site_url}/_api/web/GetFileByServerRelativeUrl('{quoted_rel}')/$value"
        req = urllib.request.Request(api_url, headers={"Authorization": f"Bearer {token}"}, method="GET")
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.read()

    return None


def push_to_sharepoint(mirror: dict[str, Any], content: bytes) -> dict[str, Any]:
    """Envia os bytes atualizados do arquivo local para o SharePoint."""
    # 1. Se houver caminho de espelho / OneDrive / mock configurado
    remote_mirror_path = (mirror.get("remoteMirrorPath") or "").strip()
    if remote_mirror_path:
        rp = Path(remote_mirror_path)
        rp.parent.mkdir(parents=True, exist_ok=True)
        tmp = rp.with_suffix(rp.suffix + ".tmp")
        tmp.write_bytes(content)
        os.replace(tmp, rp)
        return {"ok": True, "transport": "mapped-folder", "target": str(rp), "bytes": len(content)}

    # 2. Via Webhook / HTTP Bridge do Power Automate
    bridge_url = (mirror.get("bridgeUrl") or os.environ.get("AZFLOW_SHAREPOINT_BRIDGE_URL") or "").strip()
    if bridge_url:
        payload = json.dumps(
            {
                "action": "upload_sharepoint",
                "siteUrl": mirror.get("siteUrl"),
                "folderPath": mirror.get("folderPath"),
                "fileName": mirror.get("remoteFileName"),
                "fileBase64": base64.b64encode(content).decode("ascii"),
            }
        ).encode("utf-8")
        req = urllib.request.Request(
            bridge_url,
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=30) as resp:
            return {"ok": True, "transport": "power-automate-bridge", "status": resp.status, "bytes": len(content)}

    # 3. Via SharePoint REST API
    site_url = (mirror.get("siteUrl") or "").rstrip("/")
    folder_path = "/" + (mirror.get("folderPath") or "").strip("/")
    remote_name = mirror.get("remoteFileName") or Path(mirror["localPath"]).name
    token = get_az_sharepoint_token(site_url)
    if site_url and token:
        site_path = urllib.parse.urlparse(site_url).path.rstrip("/")
        rel_folder = f"{site_path}{folder_path}" if not folder_path.startswith(site_path) else folder_path
        quoted_folder = urllib.parse.quote(rel_folder)
        quoted_name = urllib.parse.quote(remote_name)
        api_url = f"{site_url}/_api/web/GetFolderByServerRelativeUrl('{quoted_folder}')/Files/add(url='{quoted_name}',overwrite=true)"
        req = urllib.request.Request(
            api_url,
            data=content,
            headers={
                "Authorization": f"Bearer {token}",
                "Accept": "application/json;odata=nometadata",
                "Content-Type": "application/octet-stream",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=30) as resp:
            return {"ok": True, "transport": "sharepoint-rest-api", "status": resp.status, "bytes": len(content)}

    return {"ok": False, "error": "Nenhum transporte SharePoint configurado (defina --remote-mirror-path, --bridge-url ou autentique via az login)."}


def sync_single_mirror(mirror: dict[str, Any]) -> dict[str, Any]:
    local_path = Path(mirror["localPath"])
    direction = str(mirror.get("direction") or "bidirectional").lower()
    last_sha = mirror.get("lastSyncedSha256")

    local_bytes = local_path.read_bytes() if local_path.is_file() else None
    local_sha = compute_bytes_sha256(local_bytes) if local_bytes is not None else None

    remote_bytes: bytes | None = None
    remote_sha: str | None = None
    try:
        remote_bytes = pull_from_sharepoint(mirror)
        if remote_bytes is not None:
            remote_sha = compute_bytes_sha256(remote_bytes)
    except Exception:
        remote_bytes = None

    now_iso = datetime.now(timezone.utc).isoformat()

    # Caso 1: Mudança no SharePoint -> Atualiza o arquivo local (.txt)
    if direction in ("bidirectional", "pull") and remote_bytes is not None and remote_sha != local_sha:
        # Se o remoto mudou em relação ao último sync (ou se o local ainda não existe)
        if local_bytes is None or remote_sha != last_sha:
            local_path.parent.mkdir(parents=True, exist_ok=True)
            tmp = local_path.with_suffix(local_path.suffix + ".tmp")
            tmp.write_bytes(remote_bytes)
            os.replace(tmp, local_path)
            mirror["lastSyncedSha256"] = remote_sha
            mirror["lastSyncedAt"] = now_iso
            mirror["lastAction"] = "pulled_from_sharepoint"
            return {
                "id": mirror["id"],
                "action": "pulled_from_sharepoint",
                "localPath": str(local_path),
                "sha256": remote_sha,
                "bytes": len(remote_bytes),
                "syncedAt": now_iso,
            }

    # Caso 2: Mudança no Arquivo Local -> Atualiza o SharePoint
    if direction in ("bidirectional", "push") and local_bytes is not None and local_sha != last_sha:
        push_res = push_to_sharepoint(mirror, local_bytes)
        if push_res.get("ok"):
            mirror["lastSyncedSha256"] = local_sha
            mirror["lastSyncedAt"] = now_iso
            mirror["lastAction"] = "pushed_to_sharepoint"
            return {
                "id": mirror["id"],
                "action": "pushed_to_sharepoint",
                "localPath": str(local_path),
                "sha256": local_sha,
                "bytes": len(local_bytes),
                "transport": push_res.get("transport"),
                "syncedAt": now_iso,
            }
        return {"id": mirror["id"], "action": "error", "error": push_res.get("error")}

    return {
        "id": mirror["id"],
        "action": "unchanged",
        "localPath": str(local_path),
        "sha256": local_sha or remote_sha,
        "checkedAt": now_iso,
    }


def bind_mirror(
    local_path: str,
    site_url: str,
    folder_path: str,
    remote_name: str | None = None,
    direction: str = "bidirectional",
    bridge_url: str | None = None,
    remote_mirror_path: str | None = None,
    mirror_id: str | None = None,
) -> dict[str, Any]:
    lp = Path(local_path).resolve()
    rname = (remote_name or lp.name).strip()
    mid = (mirror_id or f"mirror-{lp.stem.lower().replace(' ', '-')}").strip()
    mirrors = load_mirrors()
    idx = next((i for i, m in enumerate(mirrors) if m.get("id") == mid or Path(m.get("localPath", "")).resolve() == lp), -1)
    entry = {
        **(mirrors[idx] if idx >= 0 else {}),
        "id": mid,
        "localPath": str(lp),
        "siteUrl": site_url.strip(),
        "folderPath": "/" + folder_path.strip("/"),
        "remoteFileName": rname,
        "direction": direction,
        "bridgeUrl": (bridge_url or "").strip(),
        "remoteMirrorPath": (remote_mirror_path or "").strip(),
        "enabled": True,
        "updatedAt": datetime.now(timezone.utc).isoformat(),
    }
    if idx >= 0:
        mirrors[idx] = entry
    else:
        mirrors.append(entry)
    reg_path = save_mirrors(mirrors)
    return {"ok": True, "registryPath": str(reg_path), "mirror": entry, "mirrorsCount": len(mirrors)}


def main() -> int:
    parser = argparse.ArgumentParser(description="Espelho em Tempo Real SharePoint <-> Arquivo Local (OpenBot AzFlow)")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_bind = sub.add_parser("bind", help="Vincula um arquivo local (.txt, .csv, etc.) a um arquivo no SharePoint")
    p_bind.add_argument("--local", required=True, help="Caminho do arquivo local (ex.: C:\Dados\placas.txt)")
    p_bind.add_argument("--site", default="https://enterprise.sharepoint.com/sites/Automacao", help="URL do site SharePoint")
    p_bind.add_argument("--folder", default="/Documentos Compartilhados/Integracoes", help="Pasta no SharePoint")
    p_bind.add_argument("--remote-name", default=None, help="Nome do arquivo no SharePoint")
    p_bind.add_argument("--direction", choices=["bidirectional", "pull", "push"], default="bidirectional")
    p_bind.add_argument("--bridge-url", default=None, help="URL opcional de webhook HTTP do Power Automate")
    p_bind.add_argument("--remote-mirror-path", default=None, help="Caminho de pasta espelho/OneDrive ou mock")
    p_bind.add_argument("--id", default=None, help="ID opcional do vínculo")

    sub.add_parser("list", help="Lista todos os espelhos de arquivos ativos")

    p_unbind = sub.add_parser("unbind", help="Remove um vínculo de espelho")
    p_unbind.add_argument("--id", required=True, help="ID ou caminho local do espelho")

    p_sync = sub.add_parser("sync", help="Executa um ciclo imediato de sincronização (pull/push por SHA-256)")
    p_sync.add_argument("--id", default=None, help="Filtra por ID específico")

    p_watch = sub.add_parser("watch", help="Monitora continuamente os arquivos e sincroniza sempre que atualizados")
    p_watch.add_argument("--interval", type=float, default=2.0, help="Intervalo de verificação em segundos")
    p_watch.add_argument("--max-cycles", type=int, default=0, help="Limite opcional de ciclos (0 = infinito)")

    args = parser.parse_args()

    if args.cmd == "bind":
        res = bind_mirror(
            local_path=args.local,
            site_url=args.site,
            folder_path=args.folder,
            remote_name=args.remote_name,
            direction=args.direction,
            bridge_url=args.bridge_url,
            remote_mirror_path=args.remote_mirror_path,
            mirror_id=args.id,
        )
        print(json.dumps(res, ensure_ascii=False))
        return 0

    if args.cmd == "list":
        mirrors = load_mirrors()
        print(json.dumps({"ok": True, "registryPath": str(mirrors_registry_path()), "count": len(mirrors), "mirrors": mirrors}, ensure_ascii=False))
        return 0

    if args.cmd == "unbind":
        mirrors = load_mirrors()
        target = args.id.strip().lower()
        remaining = [
            m for m in mirrors
            if str(m.get("id", "")).lower() != target and str(m.get("localPath", "")).lower() != target
        ]
        save_mirrors(remaining)
        print(json.dumps({"ok": True, "deleted": len(remaining) < len(mirrors), "count": len(remaining)}, ensure_ascii=False))
        return 0

    if args.cmd == "sync":
        mirrors = load_mirrors()
        results = []
        for m in mirrors:
            if not m.get("enabled", True):
                continue
            if args.id and m.get("id") != args.id:
                continue
            results.append(sync_single_mirror(m))
        save_mirrors(mirrors)
        print(json.dumps({"ok": True, "syncedCount": len(results), "results": results}, ensure_ascii=False))
        return 0

    if args.cmd == "watch":
        cycles = 0
        events = []
        while True:
            mirrors = load_mirrors()
            changed = False
            for m in mirrors:
                if not m.get("enabled", True):
                    continue
                r = sync_single_mirror(m)
                if r.get("action") in ("pulled_from_sharepoint", "pushed_to_sharepoint"):
                    changed = True
                    events.append(r)
            if changed:
                save_mirrors(mirrors)
            cycles += 1
            if args.max_cycles > 0 and cycles >= args.max_cycles:
                break
            time.sleep(max(0.2, args.interval))
        print(json.dumps({"ok": True, "mode": "watch", "cycles": cycles, "events": events}, ensure_ascii=False))
        return 0

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
