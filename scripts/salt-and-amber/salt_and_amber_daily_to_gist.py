#!/usr/bin/env python3
"""
Daily Salt & Amber Poem Generator
Generates one poem per day using Google Gemini AI in the style of a randomly selected poet,
and publishes to GitHub Gist + repository docs/.
"""

import os
import sys
import random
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
DOCS_DIR = ROOT_DIR / "docs" / "salt-and-amber"
PUBLIC_DOCS_DIR = ROOT_DIR / "public" / "docs" / "salt-and-amber"
PROMPTS_DIR = SCRIPTS_DIR / "prompts"
POETS_FILE = SCRIPTS_DIR / "poets.json"


def select_random_poet():
    data = load_json_file(POETS_FILE)
    if not data or not data.get("poets"):
        print("ERROR: Could not load poets.json")
        sys.exit(1)
    poet = random.choice(data["poets"])
    print(f"Selected poet: {poet}")
    return poet


def generate_poem(api_key, poem_num, poet):
    template = load_text(PROMPTS_DIR / "poem_prompt.txt")
    prompt = template.format(poet=poet)
    print(f"Generating Poem #{poem_num} in the style of {poet} ({GEMINI_MODEL})...")
    return generate_text_with_gemini(api_key, prompt, preferred_model=GEMINI_MODEL)


def extract_poem_title(poem_text):
    lines = poem_text.strip().split("\n")
    if lines and lines[0].startswith("# "):
        return lines[0].replace("# ", "").strip()
    return f"Poem {datetime.now().strftime('%Y-%m-%d')}"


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
        "chapter_name": extract_poem_title(content),
    }
    for line in reversed(content.split("\n")[-6:]):
        if line.startswith("<!-- Published: ") and line.endswith(" -->"):
            item["published_date"] = line.replace("<!-- Published: ", "").replace(" -->", "").strip()
        if line.startswith("<!-- Poet Style: ") and line.endswith(" -->"):
            item["poet_style"] = line.replace("<!-- Poet Style: ", "").replace(" -->", "").strip()
    return item


def main():
    api_key = require_gemini_key()

    gist, gist_id, poem_num, _ = resolve_gist_and_next_number(
        docs_dir=DOCS_DIR,
        file_prefix="poem_",
        gist_env_var="SALT_AND_AMBER_GIST_ID",
        gist_description="Salt & Amber - Daily Poetry Collection",
    )

    poet = select_random_poet()
    poem_text = generate_poem(api_key, poem_num, poet)

    poem_filename = f"poem_{poem_num:03d}.md"
    publish_datetime = datetime.now().strftime("%Y-%m-%d %H:%M:%S UTC")
    full_content = f"{poem_text}\n\n<!-- Poet Style: {poet} -->\n<!-- Published: {publish_datetime} -->"

    entry_meta = {
        "chapter": poem_num,
        "filename": poem_filename,
        "url": "",
        "gist_url": f"https://gist.github.com/{gist_id}#{poem_filename}" if gist_id else "",
        "chapter_name": extract_poem_title(poem_text),
        "poet_style": poet,
        "published_date": publish_datetime,
    }

    base_catalog_meta = {
        "novel_title": "Salt & Amber",
        "genre": "Poetry",
        "subgenre": "Modern Verse",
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
        gist_description=f"Salt & Amber - Daily Poetry Collection - {poem_num} Poems",
        parse_gist_file_fn=parse_gist_poem,
        config_key="salt_and_amber",
        root_dir=ROOT_DIR,
    )
    print(f"✓ Daily Salt & Amber poem #{poem_num} complete!")


if __name__ == "__main__":
    main()
