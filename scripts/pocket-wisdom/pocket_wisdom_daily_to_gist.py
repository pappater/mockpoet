#!/usr/bin/env python3
"""
Daily Pocket Wisdom & Kurals Generator
Generates one concise bilingual literary quote & micro-reflection per day using Gemini 4 Hydrogen
and publishes to GitHub Gist + repository docs/.
"""

import os
import sys
from datetime import datetime
from pathlib import Path

from google import genai

SCRIPTS_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPTS_DIR.parent.parent
sys.path.insert(0, str(SCRIPTS_DIR.parent))

from gist_sync_helper import (  # noqa: E402
    load_text,
    publish_entry_and_sync_catalog,
    require_gemini_key,
    resolve_gist_and_next_number,
)

GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-4-hydrogen")
DOCS_DIR = ROOT_DIR / "docs" / "pocket-wisdom"
PUBLIC_DOCS_DIR = ROOT_DIR / "public" / "docs" / "pocket-wisdom"
PROMPTS_DIR = SCRIPTS_DIR / "prompts"


def generate_quote(api_key, language):
    client = genai.Client(api_key=api_key)
    template = load_text(PROMPTS_DIR / "quote_prompt.txt")
    prompt = template.format(language=language)
    response = client.models.generate_content(
        model=GEMINI_MODEL,
        contents=prompt,
    )
    return response.text.strip()


def extract_title_and_quote(text):
    title = ""
    quote = ""
    for line in text.splitlines():
        s = line.strip()
        if not title and s.startswith("# "):
            title = s.replace("# ", "", 1).strip()
        elif not quote and s.startswith("> "):
            quote = s.replace("> ", "", 1).strip().strip('"')
    return title or f"Reflection {datetime.now().strftime('%Y-%m-%d')}", quote


def parse_gist_quote(filename, content, raw_url, gist_url):
    try:
        num = int(filename.replace("quote_", "").replace(".md", ""))
    except ValueError:
        return None
    title, quote_line = extract_title_and_quote(content)
    item = {
        "chapter": num,
        "filename": filename,
        "url": raw_url,
        "gist_url": gist_url,
        "chapter_name": title,
        "quote": quote_line,
    }
    for line in reversed(content.splitlines()[-6:]):
        if line.startswith("<!-- Language: ") and line.endswith(" -->"):
            item["language"] = line.replace("<!-- Language: ", "").replace(" -->", "").strip()
        if line.startswith("<!-- Published: ") and line.endswith(" -->"):
            item["published_date"] = line.replace("<!-- Published: ", "").replace(" -->", "").strip()
    return item


def main():
    api_key = require_gemini_key()

    gist, gist_id, num, _ = resolve_gist_and_next_number(
        docs_dir=DOCS_DIR,
        file_prefix="quote_",
        gist_env_var="POCKET_WISDOM_GIST_ID",
        gist_description="Pocket Wisdom & Kurals - Bilingual Daily Reflections",
    )

    language = "Tamil" if num % 2 == 0 else "English"
    text = generate_quote(api_key, language)
    title, quote_line = extract_title_and_quote(text)

    filename = f"quote_{num:03d}.md"
    publish_dt = datetime.now().strftime("%Y-%m-%d %H:%M:%S UTC")
    full_content = (
        f"{text}\n\n"
        f"<!-- Language: {language} -->\n"
        f"<!-- Quote: {quote_line} -->\n"
        f"<!-- Published: {publish_dt} -->"
    )

    entry_meta = {
        "chapter": num,
        "filename": filename,
        "url": "",
        "gist_url": f"https://gist.github.com/{gist_id}#{filename}" if gist_id else "",
        "chapter_name": title,
        "language": language,
        "quote": quote_line,
        "published_date": publish_dt,
    }

    base_catalog_meta = {
        "novel_title": "Pocket Wisdom & Kurals",
        "genre": "Aphorisms & Quotes",
        "subgenre": "Bilingual Reflections",
        "language": "English & Tamil",
        "difficulty": "low",
        "update_frequency": "Updated daily",
        "last_updated": publish_dt,
        "completed": False,
    }

    publish_entry_and_sync_catalog(
        docs_dir=DOCS_DIR,
        public_docs_dir=PUBLIC_DOCS_DIR,
        file_prefix="quote_",
        filename=filename,
        entry_content=full_content,
        entry_meta=entry_meta,
        base_catalog_meta=base_catalog_meta,
        gist=gist,
        gist_id=gist_id,
        gist_description=f"Pocket Wisdom & Kurals - {num} Reflections",
        parse_gist_file_fn=parse_gist_quote,
        ensure_ascii=False,
    )
    print(f"✓ Daily Pocket Wisdom #{num} ({language}) published!")


if __name__ == "__main__":
    main()
