#!/usr/bin/env python3
"""
Seeds or updates the public GitHub Gist holding famous quotes from
https://github.com/pappater/niche/blob/main/public/quotes.json
and syncs nicheQuotesGistId into src/config.js and config.js.
Never writes JSON datasets into the UI repository.
"""

import json
import os
import re
import tempfile
import urllib.request
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
CACHE_DIR = Path(tempfile.gettempdir()) / "mockpoet_digest_cache"
UPSTREAM_NICHE_QUOTES_URL = (
    "https://raw.githubusercontent.com/pappater/niche/main/public/quotes.json"
)


def _flatten_quote_items(node):
    """Recursively flattens arbitrarily nested lists/dicts of quotes from niche quotes.json."""
    out = []
    if isinstance(node, list):
        for child in node:
            out.extend(_flatten_quote_items(child))
    elif isinstance(node, dict):
        q = str(node.get("quote") or node.get("text") or "").strip()
        if q.startswith('"') and q.endswith('"') and len(q) > 2:
            q = q[1:-1].strip()
        a = str(node.get("author") or "Unknown").strip()
        if q:
            item = {"quote": q, "author": a}
            if node.get("image"):
                item["image"] = str(node["image"]).strip()
            out.append(item)
    return out


def sync_digest_config_key(key_name, value):
    if not value:
        return
    pattern = re.compile(rf"({re.escape(key_name)}\s*:\s*)(['\"])([^'\"]*)(\2)")
    for rel in ("src/config.js", "config.js"):
        path = ROOT_DIR / rel
        if not path.exists():
            continue
        text = path.read_text(encoding="utf-8")
        match = pattern.search(text)
        if not match or match.group(3) == value:
            continue
        updated = text[: match.start(3)] + value + text[match.end(3) :]
        path.write_text(updated, encoding="utf-8")
        print(f"Synced {rel}: {key_name} = {value}")


def _read_config_niche_gist_id():
    cfg_path = ROOT_DIR / "src" / "config.js"
    if not cfg_path.exists():
        return ""
    m = re.search(
        r"nicheQuotesGistId\s*:\s*['\"]([^'\"]*)['\"]",
        cfg_path.read_text(encoding="utf-8"),
    )
    return m.group(1).strip() if m else ""


def load_or_fetch_niche_quotes(gist_id=""):
    resolved_gist_id = (
        gist_id or os.environ.get("NICHE_QUOTES_GIST_ID") or _read_config_niche_gist_id()
    ).strip()

    if resolved_gist_id:
        try:
            url = f"https://gist.githubusercontent.com/pappater/{resolved_gist_id}/raw/niche_quotes.json"
            req = urllib.request.Request(url, headers={"User-Agent": "mockpoet-digest-generator"})
            with urllib.request.urlopen(req, timeout=12) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                quotes = _flatten_quote_items(
                    data.get("quotes") if isinstance(data, dict) else data
                )
                if quotes:
                    return quotes
        except Exception:
            pass

    cache_file = CACHE_DIR / "niche_quotes.json"
    if cache_file.exists():
        try:
            data = json.loads(cache_file.read_text(encoding="utf-8"))
            quotes = _flatten_quote_items(
                data.get("quotes") if isinstance(data, dict) else data
            )
            if quotes:
                return quotes
        except Exception:
            pass

    req = urllib.request.Request(
        UPSTREAM_NICHE_QUOTES_URL, headers={"User-Agent": "mockpoet-digest-generator"}
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        raw = json.loads(resp.read().decode("utf-8"))

    raw_flat = _flatten_quote_items(raw)
    seen = set()
    quotes = []
    for item in raw_flat:
        key = (item["quote"].lower(), item["author"].lower())
        if key not in seen:
            seen.add(key)
            quotes.append(item)

    if quotes:
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        cache_file.write_text(
            json.dumps({"total": len(quotes), "quotes": quotes}, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
    return quotes


def ensure_niche_quotes_gist():
    gist_id = (os.environ.get("NICHE_QUOTES_GIST_ID") or _read_config_niche_gist_id()).strip()
    quotes = load_or_fetch_niche_quotes(gist_id=gist_id)
    gist_token = (os.environ.get("GIST_TOKEN") or "").strip()

    if not gist_token:
        print(f"INFO: GIST_TOKEN not set; loaded {len(quotes)} niche quotes from Gist/upstream.")
        return gist_id, quotes

    from github import Github, InputFileContent

    gh = Github(gist_token)
    payload = {
        "title": "Niche Famous Quotes Archive (from pappater/niche)",
        "source": "https://github.com/pappater/niche/blob/main/public/quotes.json",
        "total": len(quotes),
        "quotes": quotes,
    }
    encoded = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    readme = (
        "# Famous Quotes Archive (Niche)\n\n"
        f"Public JSON archive of {len(quotes)} famous quotes sourced from `pappater/niche` "
        "for the MOCKPOET daily digest.\n"
    )
    files = {
        "niche_quotes.json": InputFileContent(encoded),
        "README.md": InputFileContent(readme),
    }

    if gist_id:
        try:
            gist = gh.get_gist(gist_id)
            existing = gist.files.get("niche_quotes.json")
            if not existing or not (existing.content or "").strip():
                gist.edit(
                    description=f"MOCKPOET Niche Quotes Archive ({len(quotes)} quotes)",
                    files=files,
                )
                print(f"Populated Niche Quotes Gist: {gist_id}")
            return gist_id, quotes
        except Exception as exc:
            print(f"WARNING: Could not open Niche Quotes Gist {gist_id} ({exc}); creating new public Gist.")

    created = gh.get_user().create_gist(
        public=True,
        files=files,
        description=f"MOCKPOET Niche Quotes Archive ({len(quotes)} quotes)",
    )
    gist_id = created.id
    print(f"Created public Niche Quotes Gist ({len(quotes)} quotes): {gist_id}")
    sync_digest_config_key("nicheQuotesGistId", gist_id)
    return gist_id, quotes


if __name__ == "__main__":
    resolved_id, items = ensure_niche_quotes_gist()
    print(f"Niche quotes ready: {len(items)} quotes, gist_id={resolved_id or '(upstream)'}")
