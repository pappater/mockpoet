#!/usr/bin/env python3
"""
Tumblr Poem Bot -> Stray Ink (Tumblr + GitHub Gist Single Source of Truth)
Generates an original poem, posts it to Tumblr, reads and updates Stray Ink's
GitHub Gist directly (no local docs/ or public/docs/ files), recalculates live
posting cadence, and updates the Gist title and catalog to "Stray Ink".
"""

import json
import os
import random
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, Optional

import pytumblr

SCRIPTS_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPTS_DIR.parent.parent
sys.path.insert(0, str(SCRIPTS_DIR.parent))
sys.path.insert(0, str(SCRIPTS_DIR))

from gist_sync_helper import (  # noqa: E402
    generate_text_with_gemini,
    load_json_file,
    load_text,
    require_gemini_key,
    sanitize_gist_files,
    sync_config_gist_id,
)
from sync_tumblr_archive import (  # noqa: E402
    BUNDLE_SIZE,
    DEFAULT_GIST_ID,
    GIST_DESCRIPTION,
    compute_cadence,
    fetch_all_tumblr_posts,
    read_gist_file_text,
    sync_stray_ink_to_gist,
)

GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")

TUMBLR_CONSUMER_KEY = os.environ.get("TUMBLR_CONSUMER_KEY")
TUMBLR_CONSUMER_SECRET = os.environ.get("TUMBLR_CONSUMER_SECRET")
TUMBLR_OAUTH_TOKEN = os.environ.get("TUMBLR_OAUTH_TOKEN")
TUMBLR_OAUTH_SECRET = os.environ.get("TUMBLR_OAUTH_SECRET")
TUMBLR_BLOG_NAME = os.environ.get("TUMBLR_BLOG_NAME")

PROMPTS_DIR = SCRIPTS_DIR / "prompts"
POETRY_TYPES_FILE = SCRIPTS_DIR / "poetry_types.json"
CONFIG_FILE = SCRIPTS_DIR / "config.json"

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
    return f"Poem {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M')}"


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


def post_to_tumblr(poem_text: str, poetry_type: str) -> tuple:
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
            post_id = str(response["id"])
            tumblr_url = f"https://{TUMBLR_BLOG_NAME}.tumblr.com/post/{post_id}"
            print("✓ Successfully posted to Tumblr!")
            print(f"  Post ID: {post_id}")
            print(f"  View at: {tumblr_url}")
            return post_id, tumblr_url

        print(f"ERROR: Unexpected response from Tumblr: {response}", file=sys.stderr)
        sys.exit(1)
    except Exception as exc:
        print(f"ERROR: Failed to post to Tumblr: {exc}", file=sys.stderr)
        sys.exit(1)


def main():
    api_key = require_gemini_key()

    gist_token = (os.environ.get("GIST_TOKEN") or "").strip()
    if not gist_token:
        print("ERROR: Missing required secret GIST_TOKEN for Gist-only Stray Ink archive.", file=sys.stderr)
        sys.exit(1)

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
    print("Stray Ink — Tumblr Poem Bot & Gist Single-Source Sync")
    print("=" * 60)

    config_data = load_json_file(CONFIG_FILE)
    if config_data:
        print(f"Configuration: {config_data.get('note', 'Default settings')}")

    from github import Github

    gist_id = (os.environ.get("TUMBLR_POETRY_GIST_ID") or DEFAULT_GIST_ID).strip()
    gh = Github(gist_token)
    gist = gh.get_gist(gist_id)

    poetry_type = select_random_poetry_type()
    poem_text = generate_poem(api_key, poetry_type)
    post_id, tumblr_url = post_to_tumblr(poem_text, poetry_type)

    # First-time bundle migration: if Gist is still in legacy single-file format,
    # backfill all historical Tumblr posts (plus the new post) cleanly into Gist bundles.
    if "bundle_001.json" not in gist.files:
        print("Migrating Stray Ink Gist to bundled single-source format...")
        blog_host = (
            f"{TUMBLR_BLOG_NAME}.tumblr.com"
            if TUMBLR_BLOG_NAME and "." not in TUMBLR_BLOG_NAME
            else TUMBLR_BLOG_NAME
        )
        entries = fetch_all_tumblr_posts(blog_host=blog_host)
        if not any(e.get("tumblr_id") == str(post_id) for e in entries):
            publish_dt = datetime.now(timezone.utc)
            entries.append(
                {
                    "tumblr_id": str(post_id),
                    "dt": publish_dt,
                    "published_date": publish_dt.strftime("%Y-%m-%d %H:%M:%S UTC"),
                    "chapter_name": extract_poem_title(poem_text),
                    "poetry_type": poetry_type,
                    "tumblr_url": tumblr_url,
                    "markdown": poem_text.strip(),
                }
            )
        sync_stray_ink_to_gist(gh, gist_id=gist_id, entries=entries, blog_host=blog_host)
        return

    remote_catalog = {}
    if "chapters.json" in gist.files:
        try:
            remote_catalog = json.loads(read_gist_file_text(gist.files["chapters.json"]) or "{}")
        except Exception:
            remote_catalog = {}

    chapters = list(remote_catalog.get("chapters") or [])
    next_num = max((c.get("chapter", 0) for c in chapters if isinstance(c, dict)), default=0) + 1
    bundle_num = ((next_num - 1) // BUNDLE_SIZE) + 1
    bundle_name = f"bundle_{bundle_num:03d}.json"
    poem_filename = f"poem_{next_num:04d}.md"
    publish_datetime = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")

    full_content = (
        f"{poem_text.strip()}\n\n"
        f"<!-- Form: {poetry_type} -->\n"
        f"<!-- Published: {publish_datetime} -->\n"
        f"<!-- Tumblr: {tumblr_url} -->"
    )

    bundle_map: Dict[str, str] = {}
    if bundle_name in gist.files:
        try:
            bundle_map = json.loads(read_gist_file_text(gist.files[bundle_name]) or "{}")
        except Exception:
            bundle_map = {}

    bundle_map[poem_filename] = full_content
    bundle_json = json.dumps(bundle_map, ensure_ascii=False)

    new_entry = {
        "chapter": next_num,
        "filename": poem_filename,
        "bundle": bundle_name,
        "chapter_name": extract_poem_title(poem_text),
        "published_date": publish_datetime,
        "poetry_type": poetry_type,
        "tumblr_id": post_id,
        "tumblr_url": tumblr_url,
        "gist_url": f"https://gist.github.com/{gist_id}#{bundle_name}",
    }
    chapters.append(new_entry)
    cadence = compute_cadence(chapters)

    catalog = {
        "novel_title": "Stray Ink",
        "genre": "Poetry",
        "subgenre": "Live Verse Wire",
        "difficulty": "medium",
        "update_frequency": cadence["label"],
        "cadence": cadence,
        "last_updated": publish_datetime,
        "completed": False,
        "total_chapters": len(chapters),
        "gist_id": gist_id,
        "chapters": chapters,
    }
    catalog_json = json.dumps(catalog, indent=2, ensure_ascii=False)

    upload_files: Dict[str, Optional[str]] = {
        "README.md": "# Stray Ink\n\nOriginal poems archived as they arrive.\n",
        "chapters.json": catalog_json,
        bundle_name: bundle_json,
    }
    for existing_fname in list(gist.files.keys()):
        if existing_fname == "gistfile1.txt":
            upload_files[existing_fname] = None
        elif existing_fname.startswith("poem_") and existing_fname.endswith(".md"):
            upload_files[existing_fname] = None

    gist.edit(
        description=GIST_DESCRIPTION,
        files=sanitize_gist_files(upload_files),
    )
    sync_config_gist_id(ROOT_DIR, "stray_ink", gist_id)

    print("\n" + "=" * 60)
    print(f"✓ Poem #{next_num} synced directly to Stray Ink Gist ({gist_id}). Cadence: {cadence['label']}")
    print("=" * 60)


if __name__ == "__main__":
    main()
