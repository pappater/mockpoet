#!/usr/bin/env python3
"""
Tumblr Poem Bot -> Hourly Ink (Tumblr + GitHub Gist + mockpoet)
Posts an original poem to Tumblr every hour, archives it to a dedicated GitHub Gist,
and syncs the catalog so it appears live on mockpoet's Hourly Ink page.
"""

import os
import sys
import json
import random
from datetime import datetime
from pathlib import Path

import pytumblr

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

# Configuration
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")

# Tumblr API credentials
TUMBLR_CONSUMER_KEY = os.environ.get("TUMBLR_CONSUMER_KEY")
TUMBLR_CONSUMER_SECRET = os.environ.get("TUMBLR_CONSUMER_SECRET")
TUMBLR_OAUTH_TOKEN = os.environ.get("TUMBLR_OAUTH_TOKEN")
TUMBLR_OAUTH_SECRET = os.environ.get("TUMBLR_OAUTH_SECRET")
TUMBLR_BLOG_NAME = os.environ.get("TUMBLR_BLOG_NAME")

PROMPTS_DIR = SCRIPTS_DIR / "prompts"
POETRY_TYPES_FILE = SCRIPTS_DIR / "poetry_types.json"
CONFIG_FILE = SCRIPTS_DIR / "config.json"

DOCS_DIR = ROOT_DIR / "docs" / "tumblr-poems"
PUBLIC_DOCS_DIR = ROOT_DIR / "public" / "docs" / "tumblr-poems"
GIST_DESCRIPTION = "Hourly Ink — Live Tumblr Verse Wire"

# Popular poetry-related hashtags for Tumblr reach
POETRY_HASHTAGS = [
    "poetry",
    "poem",
    "poet",
    "writing",
    "writersofinstagram",
    "poetsofinstagram",
    "poetrycommunity",
    "writerscommunity",
    "creativewriting",
    "spilledink",
    "wordporn",
    "poetryisnotdead",
    "instapoetry",
    "instapoet",
    "modernpoetry",
]


def select_random_poetry_type() -> str:
    poetry_types_data = load_json_file(POETRY_TYPES_FILE)
    if not poetry_types_data or "poetry_types" not in poetry_types_data:
        print("ERROR: Could not load poetry types list from poetry_types.json", file=sys.stderr)
        sys.exit(1)

    poetry_types = poetry_types_data["poetry_types"]
    if not poetry_types:
        print("ERROR: Poetry types list is empty", file=sys.stderr)
        sys.exit(1)

    selected = random.choice(poetry_types)
    print(f"Selected poetry type: {selected}")
    return selected


def generate_poem(api_key: str, poetry_type: str) -> str:
    template = load_text(PROMPTS_DIR / "poem_prompt.txt")
    if not template:
        print("ERROR: Missing prompts/poem_prompt.txt", file=sys.stderr)
        sys.exit(1)
    prompt = template.format(poetry_type=poetry_type)
    print(f"Generating poem in the style of {poetry_type} ({GEMINI_MODEL})...")
    return generate_text_with_gemini(api_key, prompt, preferred_model=GEMINI_MODEL)


def extract_poem_title(poem_text: str) -> str:
    lines = poem_text.strip().split("\n")
    if lines and lines[0].startswith("# "):
        return lines[0].replace("# ", "").strip()
    return f"Poem {datetime.now().strftime('%Y-%m-%d %H:%M')}"


def generate_hashtags(poetry_type: str) -> list:
    hashtags = random.sample(POETRY_HASHTAGS, min(5, len(POETRY_HASHTAGS)))
    poetry_type_clean = (
        poetry_type.lower()
        .replace(" (concrete poem)", "")
        .replace(" (letter poem)", "")
    )
    words = poetry_type_clean.split()
    if len(words) <= 2:
        hashtags.append("".join(words))
    return hashtags


def post_to_tumblr(poem_text: str, poetry_type: str) -> str:
    try:
        client = pytumblr.TumblrRestClient(
            TUMBLR_CONSUMER_KEY,
            TUMBLR_CONSUMER_SECRET,
            TUMBLR_OAUTH_TOKEN,
            TUMBLR_OAUTH_SECRET,
        )

        hashtags = generate_hashtags(poetry_type)
        title = extract_poem_title(poem_text)

        lines = poem_text.strip().split("\n")
        if lines and lines[0].startswith("# "):
            body_lines = lines[1:]
            while body_lines and body_lines[0].strip() == "":
                body_lines.pop(0)
            body = "\n".join(body_lines)
        else:
            body = poem_text

        print("\nPosting to Tumblr...")
        print(f"Title: {title}")
        print(f"Tags: {', '.join(hashtags)}")
        print("-" * 60)
        print(body)
        print("-" * 60)

        response = client.create_text(
            TUMBLR_BLOG_NAME,
            state="published",
            title=title,
            body=body,
            tags=hashtags,
        )

        if "id" in response:
            post_id = response["id"]
            tumblr_url = f"https://{TUMBLR_BLOG_NAME}.tumblr.com/post/{post_id}"
            print("✓ Successfully posted to Tumblr!")
            print(f"  Post ID: {post_id}")
            print(f"  View at: {tumblr_url}")
            return tumblr_url

        print(f"ERROR: Unexpected response from Tumblr: {response}", file=sys.stderr)
        sys.exit(1)
    except Exception as exc:
        print(f"ERROR: Failed to post to Tumblr: {exc}", file=sys.stderr)
        sys.exit(1)


def parse_gist_poem(filename: str, content: str, raw_url: str, gist_url: str):
    if not (filename.startswith("poem_") and filename.endswith(".md")):
        return None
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
    for line in reversed(content.split("\n")[-8:]):
        if line.startswith("<!-- Form: ") and line.endswith(" -->"):
            item["poetry_type"] = line.replace("<!-- Form: ", "").replace(" -->", "").strip()
        if line.startswith("<!-- Published: ") and line.endswith(" -->"):
            item["published_date"] = line.replace("<!-- Published: ", "").replace(" -->", "").strip()
        if line.startswith("<!-- Tumblr: ") and line.endswith(" -->"):
            item["tumblr_url"] = line.replace("<!-- Tumblr: ", "").replace(" -->", "").strip()
    return item


def main():
    api_key = require_gemini_key()

    missing_tumblr = [
        name
        for name, val in [
            ("TUMBLR_CONSUMER_KEY", TUMBLR_CONSUMER_KEY),
            ("TUMBLR_CONSUMER_SECRET", TUMBLR_CONSUMER_SECRET),
            ("TUMBLR_OAUTH_TOKEN", TUMBLR_OAUTH_TOKEN),
            ("TUMBLR_OAUTH_SECRET", TUMBLR_OAUTH_SECRET),
            ("TUMBLR_BLOG_NAME", TUMBLR_BLOG_NAME),
        ]
        if not val
    ]
    if missing_tumblr:
        print(f"ERROR: Missing environment variable(s): {', '.join(missing_tumblr)}", file=sys.stderr)
        sys.exit(1)

    print("=" * 60)
    print("Hourly Ink — Tumblr Poem Bot & Gist Archiver")
    print("=" * 60)

    config_data = load_json_file(CONFIG_FILE)
    if config_data:
        print(f"Configuration: {config_data.get('note', 'Hourly settings')}")

    gist, gist_id, poem_num, _ = resolve_gist_and_next_number(
        docs_dir=DOCS_DIR,
        file_prefix="poem_",
        gist_env_var="TUMBLR_POETRY_GIST_ID",
        gist_description=GIST_DESCRIPTION,
    )

    poetry_type = select_random_poetry_type()
    poem_text = generate_poem(api_key, poetry_type)
    tumblr_url = post_to_tumblr(poem_text, poetry_type)

    poem_filename = f"poem_{poem_num:03d}.md"
    publish_datetime = datetime.now().strftime("%Y-%m-%d %H:%M:%S UTC")
    full_content = (
        f"{poem_text}\n\n"
        f"<!-- Form: {poetry_type} -->\n"
        f"<!-- Published: {publish_datetime} -->\n"
        f"<!-- Tumblr: {tumblr_url} -->"
    )

    entry_meta = {
        "chapter": poem_num,
        "filename": poem_filename,
        "url": "",
        "gist_url": f"https://gist.github.com/{gist_id}#{poem_filename}" if gist_id else "",
        "chapter_name": extract_poem_title(poem_text),
        "poetry_type": poetry_type,
        "published_date": publish_datetime,
        "tumblr_url": tumblr_url,
    }

    base_catalog_meta = {
        "novel_title": "Hourly Ink",
        "genre": "Poetry",
        "subgenre": "Hourly Tumblr Dispatch",
        "difficulty": "medium",
        "update_frequency": "Updated hourly",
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
        gist_description=GIST_DESCRIPTION,
        parse_gist_file_fn=parse_gist_poem,
        ensure_ascii=True,
        config_key="hourly_ink",
        root_dir=ROOT_DIR,
    )

    print("\n" + "=" * 60)
    print(f"✓ Poem #{poem_num} posted to Tumblr & archived to Hourly Ink!")
    print("=" * 60)


if __name__ == "__main__":
    main()
