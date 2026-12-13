#!/usr/bin/env python3
"""
Daily Serialized Non-Fiction Generator: Before It Had a Name
Generates one chapter per day across the 14-chapter outline until complete,
maintaining continuity via series_bible.md, outline.md, and summaries.md,
and publishes to GitHub Gist as the single source of truth.
"""

import json
import os
import re
import sys
from datetime import datetime
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPTS_DIR.parent.parent
sys.path.insert(0, str(SCRIPTS_DIR.parent))

from gist_sync_helper import (  # noqa: E402
    generate_text_with_gemini,
    is_collection_completed,
    load_text,
    publish_entry_and_sync_catalog,
    require_gemini_key,
    resolve_gist_and_next_number,
    sanitize_gist_files,
    save_text,
)

GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-4-hydrogen")
DOCS_DIR = ROOT_DIR / "docs" / "before-it-had-a-name"
PUBLIC_DOCS_DIR = ROOT_DIR / "public" / "docs" / "before-it-had-a-name"
PROMPTS_DIR = SCRIPTS_DIR / "prompts"


def parse_outline_chapters(outline_text: str):
    chapters = {}
    for line in (outline_text or "").splitlines():
        m = re.match(r"^\d+\.\s+\*\*Chapter\s+(\d+):\s+([^*]+)\*\*", line.strip())
        if m:
            chapters[int(m.group(1))] = m.group(2).strip()
    return chapters


def main():
    chapters_path = DOCS_DIR / "chapters.json"
    if is_collection_completed(
        docs_dir=DOCS_DIR,
        gist_env_var="BEFORE_IT_HAD_A_NAME_GIST_ID",
        root_dir=ROOT_DIR,
        config_key="before_it_had_a_name",
    ):
        print("Before It Had a Name is already complete. Exiting.")
        sys.exit(0)

    gist, gist_id, next_chapter_num, existing_meta = resolve_gist_and_next_number(
        docs_dir=DOCS_DIR,
        file_prefix="chapter_",
        gist_env_var="BEFORE_IT_HAD_A_NAME_GIST_ID",
        gist_description="Before It Had a Name - Serialized Non-Fiction Book",
        root_dir=ROOT_DIR,
        config_key="before_it_had_a_name",
    )

    if existing_meta.get("completed", False):
        print("Before It Had a Name is already complete. Exiting.")
        sys.exit(0)

    outline = load_text(DOCS_DIR / "outline.md") or ""
    outline_map = parse_outline_chapters(outline)
    planned_total = max(outline_map.keys()) if outline_map else 14

    if next_chapter_num > planned_total:
        existing_meta["completed"] = True
        existing_meta["update_frequency"] = "Complete book"
        out = json.dumps(existing_meta, indent=2)
        if gist is not None:
            gist.edit(files=sanitize_gist_files({"chapters.json": out}))
        else:
            save_text(chapters_path, out)
            save_text(PUBLIC_DOCS_DIR / "chapters.json", out)
        print("All chapters completed; marked Before It Had a Name complete.")
        sys.exit(0)

    api_key = require_gemini_key()

    chapter_title = outline_map.get(next_chapter_num, f"Chapter {next_chapter_num}")
    series_bible = load_text(DOCS_DIR / "series_bible.md") or ""
    previous_summary = load_text(DOCS_DIR / "summaries.md") or ""
    if gist is not None and "summaries.md" in gist.files and (gist.files["summaries.md"].content or "").strip():
        previous_summary = gist.files["summaries.md"].content

    chapter_prompt = load_text(PROMPTS_DIR / "chapter_prompt.txt").format(
        chapter_num=next_chapter_num,
        chapter_title=chapter_title,
        series_bible=series_bible,
        outline=outline,
        previous_summary=previous_summary,
    )
    chapter_text = generate_text_with_gemini(api_key, chapter_prompt, preferred_model=GEMINI_MODEL)

    summary_prompt = load_text(PROMPTS_DIR / "summary_prompt.txt").format(
        chapter_num=next_chapter_num,
        chapter_title=chapter_title,
        chapter_text=chapter_text,
    )
    summary = generate_text_with_gemini(api_key, summary_prompt, preferred_model=GEMINI_MODEL)

    filename = f"chapter_{next_chapter_num:03d}.md"
    updated_summaries = (
        previous_summary.rstrip() + f"\n\n## Chapter {next_chapter_num}: {chapter_title}\n\n{summary}\n"
    ).lstrip()
    if gist is None:
        save_text(DOCS_DIR / "summaries.md", updated_summaries)
        save_text(PUBLIC_DOCS_DIR / "summaries.md", updated_summaries)

    is_completed = next_chapter_num >= planned_total
    publish_datetime = datetime.now().strftime("%Y-%m-%d %H:%M:%S UTC")

    entry_meta = {
        "chapter": next_chapter_num,
        "filename": filename,
        "url": "",
        "gist_url": f"https://gist.github.com/{gist_id}#{filename}" if gist_id else "",
        "chapter_name": chapter_title,
        "published_date": publish_datetime,
    }

    base_catalog_meta = {
        "novel_title": "Before It Had a Name",
        "genre": "Non-Fiction",
        "subgenre": "History of Ideas",
        "difficulty": "medium",
        "update_frequency": "Complete book" if is_completed else f"Updated daily ({next_chapter_num} of {planned_total} chapters)",
        "planned_chapters": planned_total,
        "last_updated": publish_datetime,
        "completed": is_completed,
    }

    extra_files = {"summaries.md": updated_summaries}
    if series_bible:
        extra_files["series_bible.md"] = series_bible
    if outline:
        extra_files["outline.md"] = outline

    publish_entry_and_sync_catalog(
        docs_dir=DOCS_DIR,
        public_docs_dir=PUBLIC_DOCS_DIR,
        file_prefix="chapter_",
        filename=filename,
        entry_content=chapter_text,
        entry_meta=entry_meta,
        base_catalog_meta=base_catalog_meta,
        gist=gist,
        gist_id=gist_id,
        gist_description=f"Before It Had a Name - {next_chapter_num}/{planned_total} Chapters",
        extra_gist_files=extra_files,
        config_key="before_it_had_a_name",
        root_dir=ROOT_DIR,
    )
    print(f"✓ Generated Chapter {next_chapter_num}: {chapter_title} (completed={is_completed})")


if __name__ == "__main__":
    main()
