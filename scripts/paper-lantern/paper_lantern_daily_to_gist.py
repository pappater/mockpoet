#!/usr/bin/env python3
"""
Daily Paper Lantern Short Story Generator
Generates one short story per day using Google Gemini AI in the style of a randomly selected
literary author, and publishes to GitHub Gist + repository docs/.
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
DOCS_DIR = ROOT_DIR / "docs" / "paper-lantern"
PUBLIC_DOCS_DIR = ROOT_DIR / "public" / "docs" / "paper-lantern"
PROMPTS_DIR = SCRIPTS_DIR / "prompts"
AUTHORS_FILE = SCRIPTS_DIR / "authors.json"
CONFIG_FILE = SCRIPTS_DIR / "config.json"


def select_random_author():
    authors_data = load_json_file(AUTHORS_FILE)
    if not authors_data or not authors_data.get("authors"):
        print("ERROR: Could not load authors list")
        sys.exit(1)
    selected = random.choice(authors_data["authors"])
    print(f"Selected author: {selected}")
    return selected


def generate_short_story(api_key, story_num, author, min_words, max_words):
    template = load_text(PROMPTS_DIR / "story_prompt.txt")
    prompt = template.format(author=author, min_words=min_words, max_words=max_words)
    print(f"Generating Short Story #{story_num} in the style of {author} ({GEMINI_MODEL})...")
    return generate_text_with_gemini(api_key, prompt, preferred_model=GEMINI_MODEL)


def extract_story_title(story_text):
    lines = story_text.strip().split("\n")
    if lines and lines[0].startswith("# "):
        return lines[0].replace("# ", "").strip()
    return f"Story {datetime.now().strftime('%Y-%m-%d')}"


def parse_gist_story(filename, content, raw_url, gist_url):
    try:
        story_num = int(filename.replace("story_", "").replace(".md", ""))
    except ValueError:
        return None
    item = {
        "chapter": story_num,
        "filename": filename,
        "url": raw_url,
        "gist_url": gist_url,
        "chapter_name": extract_story_title(content),
    }
    for line in reversed(content.split("\n")[-6:]):
        if line.startswith("<!-- Published: ") and line.endswith(" -->"):
            item["published_date"] = line.replace("<!-- Published: ", "").replace(" -->", "").strip()
        if line.startswith("<!-- Author Style: ") and line.endswith(" -->"):
            item["author_style"] = line.replace("<!-- Author Style: ", "").replace(" -->", "").strip()
    return item


def main():
    api_key = require_gemini_key()

    config_data = load_json_file(CONFIG_FILE) or {}
    min_words = config_data.get("min_word_count", 5000)
    max_words = config_data.get("max_word_count", 7500)

    gist, gist_id, story_num, _ = resolve_gist_and_next_number(
        docs_dir=DOCS_DIR,
        file_prefix="story_",
        gist_env_var="PAPER_LANTERN_GIST_ID",
        gist_description="The Paper Lantern - Short Story Collection",
    )

    author = select_random_author()
    story_text = generate_short_story(api_key, story_num, author, min_words, max_words)

    story_filename = f"story_{story_num:03d}.md"
    publish_datetime = datetime.now().strftime("%Y-%m-%d %H:%M:%S UTC")
    full_content = f"{story_text}\n\n<!-- Author Style: {author} -->\n<!-- Published: {publish_datetime} -->"

    entry_meta = {
        "chapter": story_num,
        "filename": story_filename,
        "url": "",
        "gist_url": f"https://gist.github.com/{gist_id}#{story_filename}" if gist_id else "",
        "chapter_name": extract_story_title(story_text),
        "author_style": author,
        "published_date": publish_datetime,
    }

    base_catalog_meta = {
        "novel_title": "The Paper Lantern",
        "genre": "Fiction",
        "subgenre": "Short Stories",
        "difficulty": "medium",
        "update_frequency": "Updated daily",
        "last_updated": publish_datetime,
        "completed": False,
    }

    publish_entry_and_sync_catalog(
        docs_dir=DOCS_DIR,
        public_docs_dir=PUBLIC_DOCS_DIR,
        file_prefix="story_",
        filename=story_filename,
        entry_content=full_content,
        entry_meta=entry_meta,
        base_catalog_meta=base_catalog_meta,
        gist=gist,
        gist_id=gist_id,
        gist_description=f"The Paper Lantern - Short Story Collection - {story_num} Stories",
        parse_gist_file_fn=parse_gist_story,
        config_key="paper_lantern",
        root_dir=ROOT_DIR,
    )
    print(f"✓ Daily Paper Lantern short story #{story_num} complete!")


if __name__ == "__main__":
    main()
