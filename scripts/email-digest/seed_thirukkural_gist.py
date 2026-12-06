#!/usr/bin/env python3
"""
Seeds or updates the public GitHub Gist holding all 1,330 Thirukkural couplets
with English meanings and transliterations, and keeps src/config.js + config.js synced.
"""

import json
import os
import re
import sys
import urllib.request
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
LOCAL_THIRUKKURAL_PATH = ROOT_DIR / "docs" / "digest" / "thirukkural.json"
PUBLIC_THIRUKKURAL_PATH = ROOT_DIR / "public" / "data" / "thirukkural.json"
UPSTREAM_THIRUKKURAL_URL = (
    "https://raw.githubusercontent.com/tk120404/thirukkural/master/thirukkural.json"
)


def load_or_fetch_thirukkural():
    for candidate in (LOCAL_THIRUKKURAL_PATH, PUBLIC_THIRUKKURAL_PATH):
        if candidate.exists():
            try:
                data = json.loads(candidate.read_text(encoding="utf-8"))
                if isinstance(data, dict) and len(data.get("kurals", [])) >= 1330:
                    return data
            except Exception:
                pass

    with urllib.request.urlopen(UPSTREAM_THIRUKKURAL_URL, timeout=25) as resp:
        raw = json.loads(resp.read().decode("utf-8"))

    kurals = []
    for item in raw.get("kural", []):
        kurals.append(
            {
                "number": item.get("Number"),
                "line1": (item.get("Line1") or "").strip(),
                "line2": (item.get("Line2") or "").strip(),
                "meaning": (item.get("Translation") or "").strip(),
                "explanation": (item.get("explanation") or "").strip(),
                "transliteration": (
                    f"{(item.get('transliteration1') or '').strip()} / "
                    f"{(item.get('transliteration2') or '').strip()}"
                ).strip(" /"),
                "adikaram": (item.get("adikaram_name") or "").strip(),
                "adikaramTranslation": (item.get("adikaram_translation") or "").strip(),
                "paul": (item.get("paul_name") or "").strip(),
                "paulTranslation": (item.get("paul_translation") or "").strip(),
            }
        )

    payload = {
        "title": "Thirukkural — All 1330 Couplets with English Meaning",
        "total": len(kurals),
        "kurals": kurals,
    }
    encoded = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    for dest in (LOCAL_THIRUKKURAL_PATH, PUBLIC_THIRUKKURAL_PATH):
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(encoded, encoding="utf-8")
    return payload


def sync_digest_config_key(key_name, value):
    if not value:
        return
    pattern = re.compile(
        rf"({re.escape(key_name)}\s*:\s*)(['\"])([^'\"]*)(\2)"
    )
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


def ensure_thirukkural_gist():
    payload = load_or_fetch_thirukkural()
    gist_token = (os.environ.get("GIST_TOKEN") or "").strip()
    gist_id = (os.environ.get("THIRUKKURAL_GIST_ID") or "").strip()

    if not gist_id:
        for rel in ("src/config.js",):
            cfg_path = ROOT_DIR / rel
            if cfg_path.exists():
                m = re.search(
                    r"thirukkuralGistId\s*:\s*['\"]([^'\"]+)['\"]",
                    cfg_path.read_text(encoding="utf-8"),
                )
                if m:
                    gist_id = m.group(1).strip()
                    break

    if not gist_token:
        print("INFO: GIST_TOKEN not set; using local 1,330 Thirukkural dataset.")
        return gist_id, payload

    from github import Github, InputFileContent

    gh = Github(gist_token)
    compact_json = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    readme_text = (
        "# Thirukkural — 1,330 Couplets with English Meaning\n\n"
        "Public JSON archive containing all 1,330 Thirukkural couplets in Tamil alongside "
        "English translations, explanations, transliterations, and chapter metadata.\n"
    )
    files = {
        "thirukkural.json": InputFileContent(compact_json),
        "README.md": InputFileContent(readme_text),
    }

    if gist_id:
        try:
            gist = gh.get_gist(gist_id)
            if "thirukkural.json" not in gist.files:
                gist.edit(
                    description="Thirukkural — All 1,330 Couplets with English Meaning",
                    files=files,
                )
                print(f"Populated existing Thirukkural Gist: {gist_id}")
            return gist_id, payload
        except Exception as exc:
            print(f"WARNING: Could not open Thirukkural Gist {gist_id} ({exc}); creating new public Gist.")

    gist = gh.get_user().create_gist(
        public=True,
        files=files,
        description="Thirukkural — All 1,330 Couplets with English Meaning",
    )
    gist_id = gist.id
    print(f"Created public Thirukkural Gist ({len(payload['kurals'])} kurals): {gist_id}")
    sync_digest_config_key("thirukkuralGistId", gist_id)
    return gist_id, payload


if __name__ == "__main__":
    resolved_id, data = ensure_thirukkural_gist()
    print(f"Thirukkural ready: {data.get('total', 0)} couplets, gist_id={resolved_id or '(local)'}")
