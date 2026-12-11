#!/usr/bin/env python3
"""
Daily Practical How-To Generator (The Everyday Manual)
Publishes one practical step-by-step guide per day to GitHub Gist + docs/everyday-manual/.
"""

import os
import random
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
DOCS_DIR = ROOT_DIR / "docs" / "everyday-manual"
PUBLIC_DOCS_DIR = ROOT_DIR / "public" / "docs" / "everyday-manual"
PROMPTS_DIR = SCRIPTS_DIR / "prompts"
TOPICS_FILE = SCRIPTS_DIR / "topics.json"
CONFIG_FILE = SCRIPTS_DIR / "config.json"


def select_topic():
    config = load_json_file(CONFIG_FILE) or {}
    min_words, max_words = config.get("word_count", [650, 950])
    topics_data = load_json_file(TOPICS_FILE) or {}
    topics = topics_data.get("topics") or [
        "How to mend a loose coat button so it never falls off again"
    ]
    return random.choice(topics), min_words, max_words


def extract_title(text: str) -> str:
    for line in (text or "").strip().splitlines():
        s = line.strip()
        if s.startswith("# "):
            return s[2:].strip()
    return f"Practical Guide {datetime.now().strftime('%Y-%m-%d')}"


def parse_gist_guide(filename, content, raw_url, gist_url):
    try:
        num = int(filename.replace("guide_", "").replace(".md", ""))
    except ValueError:
        return None
    item = {
        "chapter": num,
        "filename": filename,
        "url": raw_url,
        "gist_url": gist_url,
        "chapter_name": extract_title(content),
        "difficulty": "low",
    }
    for line in reversed(content.splitlines()[-6:]):
        if line.startswith("<!-- Published: ") and line.endswith(" -->"):
            item["published_date"] = line.replace("<!-- Published: ", "").replace(" -->", "").strip()
        if line.startswith("<!-- Topic: ") and line.endswith(" -->"):
            item["topic"] = line.replace("<!-- Topic: ", "").replace(" -->", "").strip()
    return item


def main():
    api_key = require_gemini_key()

    gist, gist_id, guide_num, _ = resolve_gist_and_next_number(
        docs_dir=DOCS_DIR,
        file_prefix="guide_",
        gist_env_var="EVERYDAY_MANUAL_GIST_ID",
        gist_description="The Everyday Manual - Daily Practical How-To Guides",
    )

    topic, min_words, max_words = select_topic()
    template = load_text(PROMPTS_DIR / "guide_prompt.txt")
    prompt = template.format(
        topic=topic,
        min_words=min_words,
        max_words=max_words,
    )
    guide_text = generate_text_with_gemini(api_key, prompt, preferred_model=GEMINI_MODEL)

    filename = f"guide_{guide_num:03d}.md"
    publish_datetime = datetime.now().strftime("%Y-%m-%d %H:%M:%S UTC")
    full_content = (
        f"{guide_text}\n\n"
        f"<!-- Difficulty: low -->\n"
        f"<!-- Topic: {topic} -->\n"
        f"<!-- Published: {publish_datetime} -->"
    )

    entry_meta = {
        "chapter": guide_num,
        "filename": filename,
        "url": "",
        "gist_url": f"https://gist.github.com/{gist_id}#{filename}" if gist_id else "",
        "chapter_name": extract_title(guide_text),
        "difficulty": "low",
        "topic": topic,
        "published_date": publish_datetime,
    }

    base_catalog_meta = {
        "novel_title": "The Everyday Manual",
        "genre": "Non-Fiction",
        "subgenre": "How-To Guide",
        "difficulty": "low",
        "update_frequency": "Updated daily",
        "last_updated": publish_datetime,
        "completed": False,
    }

    publish_entry_and_sync_catalog(
        docs_dir=DOCS_DIR,
        public_docs_dir=PUBLIC_DOCS_DIR,
        file_prefix="guide_",
        filename=filename,
        entry_content=full_content,
        entry_meta=entry_meta,
        base_catalog_meta=base_catalog_meta,
        gist=gist,
        gist_id=gist_id,
        gist_description=f"The Everyday Manual - {guide_num} Guides",
        parse_gist_file_fn=parse_gist_guide,
        config_key="everyday_manual",
        root_dir=ROOT_DIR,
    )
    print(f"✓ Daily guide #{guide_num} ({topic}) complete!")


if __name__ == "__main__":
    main()
