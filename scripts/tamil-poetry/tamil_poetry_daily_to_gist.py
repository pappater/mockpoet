#!/usr/bin/env python3
"""
Daily Tamil Poetry Generator (காற்றில் கலந்த கவிதை)
Generates one original Tamil poem per day across classical Sangam and modern Pudukkavithai traditions.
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
DOCS_DIR = ROOT_DIR / "docs" / "tamil-poetry"
PUBLIC_DOCS_DIR = ROOT_DIR / "public" / "docs" / "tamil-poetry"
PROMPTS_DIR = SCRIPTS_DIR / "prompts"
STYLES_FILE = SCRIPTS_DIR / "poets.json"


def select_random_style():
    data = load_json_file(STYLES_FILE)
    if not data or not data.get("styles"):
        print("ERROR: Could not load poets.json")
        sys.exit(1)
    style = random.choice(data["styles"])
    print(f"Selected Tamil style: {style}")
    return style


def generate_poem(api_key, poem_num, style):
    template = load_text(PROMPTS_DIR / "poem_prompt.txt")
    prompt = template.format(style=style)
    print(f"Generating Tamil Poem #{poem_num} ({style}) with {GEMINI_MODEL}...")
    return generate_text_with_gemini(api_key, prompt, preferred_model=GEMINI_MODEL)


def extract_poem_title(poem_text):
    lines = poem_text.strip().split("\n")
    if lines and lines[0].startswith("# "):
        return lines[0].replace("# ", "").strip()
    return f"தமிழ் கவிதை {datetime.now().strftime('%Y-%m-%d')}"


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
        if line.startswith("<!-- Poetry Type: ") and line.endswith(" -->"):
            item["poetry_type"] = line.replace("<!-- Poetry Type: ", "").replace(" -->", "").strip()
    return item


def main():
    api_key = require_gemini_key()

    gist, gist_id, poem_num, _ = resolve_gist_and_next_number(
        docs_dir=DOCS_DIR,
        file_prefix="poem_",
        gist_env_var="TAMIL_POETRY_GIST_ID",
        gist_description="Tamil Poetry Collection - காற்றில் கலந்த கவிதை",
    )

    style = select_random_style()
    poem_text = generate_poem(api_key, poem_num, style)

    poem_filename = f"poem_{poem_num:03d}.md"
    publish_datetime = datetime.now().strftime("%Y-%m-%d %H:%M:%S UTC")
    full_content = f"{poem_text}\n\n<!-- Poetry Type: {style} -->\n<!-- Published: {publish_datetime} -->"

    entry_meta = {
        "chapter": poem_num,
        "filename": poem_filename,
        "url": "",
        "gist_url": f"https://gist.github.com/{gist_id}#{poem_filename}" if gist_id else "",
        "chapter_name": extract_poem_title(poem_text),
        "poetry_type": style,
        "published_date": publish_datetime,
    }

    base_catalog_meta = {
        "novel_title": "காற்றில் கலந்த கவிதை (Tamil Poetry)",
        "genre": "Poetry",
        "subgenre": "Tamil Poetry",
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
        gist_description=f"Tamil Poetry Collection - {poem_num} Poems",
        parse_gist_file_fn=parse_gist_poem,
        ensure_ascii=False,
        config_key="tamil_poetry",
        root_dir=ROOT_DIR,
    )
    print(f"✓ Daily Tamil poem #{poem_num} complete!")


if __name__ == "__main__":
    main()
