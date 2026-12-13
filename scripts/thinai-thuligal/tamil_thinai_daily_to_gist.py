#!/usr/bin/env python3
"""
Daily Tamil Micro-Verse Generator (திணைத் துளிகள் / Thinai Drops)
Generates one concise Tamil miniature poem daily anchored in the five Sangam
landscapes (Ainthinai) and contemporary twilight vignettes, publishing to Gist
as the single source of truth.
"""

import os
import random
import sys
from datetime import datetime, timezone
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
DOCS_DIR = ROOT_DIR / "docs" / "thinai-thuligal"
PUBLIC_DOCS_DIR = ROOT_DIR / "public" / "docs" / "thinai-thuligal"
PROMPTS_DIR = SCRIPTS_DIR / "prompts"
THEMES_FILE = SCRIPTS_DIR / "themes.json"


def select_theme() -> str:
    data = load_json_file(THEMES_FILE)
    themes = (data or {}).get("themes") or []
    if not themes:
        print("ERROR: Could not load scripts/thinai-thuligal/themes.json", file=sys.stderr)
        sys.exit(1)
    chosen = random.choice(themes)
    print(f"Selected Thinai theme: {chosen}")
    return chosen


def generate_poem(api_key: str, poem_num: int, theme: str) -> str:
    template = load_text(PROMPTS_DIR / "poem_prompt.txt")
    prompt = template.format(theme=theme)
    print(f"Generating Thinai Drops Poem #{poem_num} with {GEMINI_MODEL}...")
    return generate_text_with_gemini(api_key, prompt, preferred_model=GEMINI_MODEL)


def extract_title(poem_text: str) -> str:
    for line in (poem_text or "").splitlines():
        s = line.strip()
        if s.startswith("# "):
            return s[2:].strip()
    return f"திணைத் துளி {datetime.now(timezone.utc).strftime('%Y-%m-%d')}"


def parse_gist_poem(filename, content, raw_url, gist_url):
    try:
        poem_num = int(filename.replace("poem_", "").replace(".md", ""))
    except ValueError:
        return None
    item = {
        "chapter": poem_num,
        "filename": filename,
        "url": raw_url,
        "gist_url": gist_url,
        "chapter_name": extract_title(content),
    }
    for line in reversed((content or "").splitlines()[-6:]):
        if line.startswith("<!-- Published: ") and line.endswith(" -->"):
            item["published_date"] = line.replace("<!-- Published: ", "").replace(" -->", "").strip()
        if line.startswith("<!-- Thinai Theme: ") and line.endswith(" -->"):
            item["poetry_type"] = line.replace("<!-- Thinai Theme: ", "").replace(" -->", "").strip()
    return item


def main():
    api_key = require_gemini_key()

    gist, gist_id, poem_num, _ = resolve_gist_and_next_number(
        docs_dir=DOCS_DIR,
        file_prefix="poem_",
        gist_env_var="THINAI_THULIGAL_GIST_ID",
        gist_description="திணைத் துளிகள் (Thinai Drops) - Daily Tamil Micro-Verse",
        root_dir=ROOT_DIR,
        config_key="thinai_thuligal",
    )

    theme = select_theme()
    poem_text = generate_poem(api_key, poem_num, theme)

    poem_filename = f"poem_{poem_num:03d}.md"
    publish_datetime = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    full_content = (
        f"{poem_text.strip()}\n\n"
        f"<!-- Thinai Theme: {theme} -->\n"
        f"<!-- Published: {publish_datetime} -->\n"
    )

    entry_meta = {
        "chapter": poem_num,
        "filename": poem_filename,
        "url": "",
        "gist_url": f"https://gist.github.com/{gist_id}#{poem_filename}" if gist_id else "",
        "chapter_name": extract_title(poem_text),
        "poetry_type": theme,
        "published_date": publish_datetime,
    }

    base_catalog_meta = {
        "novel_title": "திணைத் துளிகள் (Thinai Drops)",
        "genre": "Poetry",
        "subgenre": "Tamil Micro-Verse",
        "language": "Tamil",
        "difficulty": "medium",
        "update_frequency": "Updated daily",
        "last_updated": publish_datetime,
        "completed": False,
    }

    publish_entry_and_sync_catalog(
        docs_dir=DOCS_DIR,
        public_docs_dir=PUBLIC_DOCS_DIR,
        file_prefix="poem_",
        filename=poem_filename,
        entry_content=full_content,
        entry_meta=entry_meta,
        base_catalog_meta=base_catalog_meta,
        gist=gist,
        gist_id=gist_id,
        gist_description=f"திணைத் துளிகள் (Thinai Drops) - {poem_num} Tamil Micro-Poems",
        parse_gist_file_fn=parse_gist_poem,
        ensure_ascii=False,
        config_key="thinai_thuligal",
        root_dir=ROOT_DIR,
    )
    print(f"✓ Daily Thinai Drops poem #{poem_num} complete!")


if __name__ == "__main__":
    main()
