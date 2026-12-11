#!/usr/bin/env python3
"""
Daily Stream-of-Consciousness Generator (The Unedited Hour)
Selects a random ordinary persona across age, gender, and hour of day,
generates an unfiltered interior monologue, and publishes to Gist + docs/unedited-hour/.
"""

import os
import random
import re
import sys
from datetime import datetime
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPTS_DIR.parent.parent
sys.path.insert(0, str(SCRIPTS_DIR.parent))

from gist_sync_helper import (  # noqa: E402
    generate_text_with_gemini,
    load_json_file,
    load_text,
    publish_entry_and_sync_catalog,
    require_gemini_key,
    resolve_gist_and_next_number,
)

GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-4-hydrogen")
DOCS_DIR = ROOT_DIR / "docs" / "unedited-hour"
PUBLIC_DOCS_DIR = ROOT_DIR / "public" / "docs" / "unedited-hour"
PROMPTS_DIR = SCRIPTS_DIR / "prompts"
PERSONAS_FILE = SCRIPTS_DIR / "personas.json"


def select_persona():
    data = load_json_file(PERSONAS_FILE) or {}
    voices = data.get("voices") or [
        {"age": 38, "gender": "Man", "role": "Night clerk sitting under a buzzing lamp"}
    ]
    hours = data.get("hours") or ["11:15 PM"]
    voice = random.choice(voices)
    hour = random.choice(hours)
    return voice, hour


def extract_title(text: str) -> str:
    for line in (text or "").strip().splitlines():
        s = line.strip()
        if s.startswith("# "):
            return s[2:].strip()
    return f"Unedited Hour {datetime.now().strftime('%Y-%m-%d')}"


def extract_speaker(text: str, fallback: str = "") -> str:
    m = re.search(r"^\*Speaker:\s*(.+?)\*$", text or "", flags=re.MULTILINE)
    if m:
        parts = [p.strip() for p in m.group(1).split("·") if p.strip()]
        return " · ".join(parts[:3])
    return fallback


def parse_gist_entry(filename, content, raw_url, gist_url):
    try:
        num = int(filename.replace("entry_", "").replace(".md", ""))
    except ValueError:
        return None
    item = {
        "chapter": num,
        "filename": filename,
        "url": raw_url,
        "gist_url": gist_url,
        "chapter_name": extract_title(content),
    }
    speaker = extract_speaker(content)
    if speaker:
        item["author_style"] = speaker
    for line in reversed(content.splitlines()[-6:]):
        if line.startswith("<!-- Published: ") and line.endswith(" -->"):
            item["published_date"] = line.replace("<!-- Published: ", "").replace(" -->", "").strip()
        if line.startswith("<!-- Voice: ") and line.endswith(" -->") and not item.get("author_style"):
            item["author_style"] = line.replace("<!-- Voice: ", "").replace(" -->", "").strip()
    return item


def main():
    api_key = require_gemini_key()

    gist, gist_id, entry_num, _ = resolve_gist_and_next_number(
        docs_dir=DOCS_DIR,
        file_prefix="entry_",
        gist_env_var="UNEDITED_HOUR_GIST_ID",
        gist_description="The Unedited Hour - Daily Stream of Consciousness",
    )

    voice, hour = select_persona()
    template = load_text(PROMPTS_DIR / "stream_prompt.txt")
    prompt = template.format(
        age=voice["age"],
        gender=voice["gender"],
        role=voice["role"],
        hour=hour,
    )
    monologue_text = generate_text_with_gemini(api_key, prompt, preferred_model=GEMINI_MODEL)

    filename = f"entry_{entry_num:03d}.md"
    publish_datetime = datetime.now().strftime("%Y-%m-%d %H:%M:%S UTC")
    fallback_voice = f"{voice['age']} · {voice['gender']}"
    speaker_badge = extract_speaker(monologue_text, fallback=fallback_voice)

    full_content = (
        f"{monologue_text}\n\n"
        f"<!-- Voice: {speaker_badge} -->\n"
        f"<!-- Topic: {hour} interiority -->\n"
        f"<!-- Published: {publish_datetime} -->"
    )

    entry_meta = {
        "chapter": entry_num,
        "filename": filename,
        "url": "",
        "gist_url": f"https://gist.github.com/{gist_id}#{filename}" if gist_id else "",
        "chapter_name": extract_title(monologue_text),
        "author_style": speaker_badge,
        "published_date": publish_datetime,
    }

    base_catalog_meta = {
        "novel_title": "The Unedited Hour",
        "genre": "Fiction",
        "subgenre": "Stream of Consciousness",
        "difficulty": "medium",
        "update_frequency": "Updated daily",
        "last_updated": publish_datetime,
        "completed": False,
    }

    publish_entry_and_sync_catalog(
        docs_dir=DOCS_DIR,
        public_docs_dir=PUBLIC_DOCS_DIR,
        file_prefix="entry_",
        filename=filename,
        entry_content=full_content,
        entry_meta=entry_meta,
        base_catalog_meta=base_catalog_meta,
        gist=gist,
        gist_id=gist_id,
        gist_description=f"The Unedited Hour - {entry_num} Entries",
        parse_gist_file_fn=parse_gist_entry,
        config_key="unedited_hour",
        root_dir=ROOT_DIR,
    )
    print(f"✓ Daily stream entry #{entry_num} ({speaker_badge}) complete!")


if __name__ == "__main__":
    main()
