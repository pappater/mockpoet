#!/usr/bin/env python3
"""
Daily Tech Essay Generator (The Silicon Ledger)
Generates one standalone single-page technology essay per day using Gemini AI
and publishes to GitHub Gist + docs/tech-essays/.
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
DOCS_DIR = ROOT_DIR / "docs" / "tech-essays"
PUBLIC_DOCS_DIR = ROOT_DIR / "public" / "docs" / "tech-essays"
PROMPTS_DIR = SCRIPTS_DIR / "prompts"
TOPICS_FILE = SCRIPTS_DIR / "topics.json"
CONFIG_FILE = SCRIPTS_DIR / "config.json"


def select_topic():
    config = load_json_file(CONFIG_FILE) or {}
    levels = config.get("difficulty_levels", ["low", "medium", "high"])
    difficulty = random.choice(levels)
    word_ranges = config.get("word_count_by_difficulty", {})
    min_words, max_words = word_ranges.get(difficulty, [1050, 1450])

    topics_data = load_json_file(TOPICS_FILE) or {}
    topics = topics_data.get("topics", ["Why local-first software endures"])
    topic = random.choice(topics)
    return difficulty, topic, min_words, max_words


def extract_title(text: str) -> str:
    for line in (text or "").strip().splitlines():
        s = line.strip()
        if s.startswith("# "):
            return s[2:].strip()
    return f"Tech Essay {datetime.now().strftime('%Y-%m-%d')}"


def parse_gist_essay(filename, content, raw_url, gist_url):
    try:
        essay_num = int(filename.replace("essay_", "").replace(".md", ""))
    except ValueError:
        return None
    item = {
        "chapter": essay_num,
        "filename": filename,
        "url": raw_url,
        "gist_url": gist_url,
        "chapter_name": extract_title(content),
        "difficulty": "medium",
    }
    for line in reversed(content.splitlines()[-6:]):
        if line.startswith("<!-- Published: ") and line.endswith(" -->"):
            item["published_date"] = line.replace("<!-- Published: ", "").replace(" -->", "").strip()
        if line.startswith("<!-- Difficulty: ") and line.endswith(" -->"):
            item["difficulty"] = line.replace("<!-- Difficulty: ", "").replace(" -->", "").strip().lower()
        if line.startswith("<!-- Topic: ") and line.endswith(" -->"):
            item["topic"] = line.replace("<!-- Topic: ", "").replace(" -->", "").strip()
    return item


def main():
    api_key = require_gemini_key()

    gist, gist_id, essay_num, _ = resolve_gist_and_next_number(
        docs_dir=DOCS_DIR,
        file_prefix="essay_",
        gist_env_var="TECH_ESSAYS_GIST_ID",
        gist_description="The Silicon Ledger - Daily Tech Essays",
    )

    difficulty, topic, min_words, max_words = select_topic()
    template = load_text(PROMPTS_DIR / "tech_essay_prompt.txt")
    prompt = template.format(
        topic=topic,
        difficulty=difficulty,
        min_words=min_words,
        max_words=max_words,
    )
    essay_text = generate_text_with_gemini(api_key, prompt, preferred_model=GEMINI_MODEL)

    essay_filename = f"essay_{essay_num:03d}.md"
    publish_datetime = datetime.now().strftime("%Y-%m-%d %H:%M:%S UTC")
    full_content = (
        f"{essay_text}\n\n"
        f"<!-- Difficulty: {difficulty} -->\n"
        f"<!-- Topic: {topic} -->\n"
        f"<!-- Published: {publish_datetime} -->"
    )

    entry_meta = {
        "chapter": essay_num,
        "filename": essay_filename,
        "url": "",
        "gist_url": f"https://gist.github.com/{gist_id}#{essay_filename}" if gist_id else "",
        "chapter_name": extract_title(essay_text),
        "difficulty": difficulty,
        "topic": topic,
        "published_date": publish_datetime,
    }

    base_catalog_meta = {
        "novel_title": "The Silicon Ledger",
        "genre": "Non-Fiction",
        "subgenre": "Tech Essays",
        "difficulty": "mixed",
        "update_frequency": "Updated daily",
        "last_updated": publish_datetime,
        "completed": False,
    }

    publish_entry_and_sync_catalog(
        docs_dir=DOCS_DIR,
        public_docs_dir=PUBLIC_DOCS_DIR,
        file_prefix="essay_",
        filename=essay_filename,
        entry_content=full_content,
        entry_meta=entry_meta,
        base_catalog_meta=base_catalog_meta,
        gist=gist,
        gist_id=gist_id,
        gist_description=f"The Silicon Ledger - {essay_num} Tech Essays",
        parse_gist_file_fn=parse_gist_essay,
        config_key="tech_ledger",
        root_dir=ROOT_DIR,
    )
    print(f"✓ Daily tech essay #{essay_num} ({difficulty}) complete!")


if __name__ == "__main__":
    main()
