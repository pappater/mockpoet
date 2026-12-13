#!/usr/bin/env python3
"""
Daily Drama Generator: Glass Houses on Monsoon Street
Generates one scene per day across 3 Acts (12 scenes total) until complete,
then marks the drama as completed and stops generating.
"""

import os
import sys
import json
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
DOCS_DIR = ROOT_DIR / "docs" / "monsoon-street"
PUBLIC_DOCS_DIR = ROOT_DIR / "public" / "docs" / "monsoon-street"
PROMPTS_DIR = SCRIPTS_DIR / "prompts"

DRAMA_STRUCTURE = [
    (1, 1, "The Leaking Skylight"),
    (1, 2, "The Sealed Envelope"),
    (1, 3, "Filter Coffee and Deeds"),
    (1, 4, "The Midnight Power Cut"),
    (2, 1, "Inventory of Ghosts"),
    (2, 2, "The Neighbor's Mango Tree"),
    (2, 3, "Unreturned Letters"),
    (2, 4, "Rain in the Courtyard"),
    (3, 1, "The Architect's Blueprint"),
    (3, 2, "Keys on the Veranda"),
    (3, 3, "The Open Library"),
    (3, 4, "After the Cloudburst"),
]


def main():
    chapters_path = DOCS_DIR / "chapters.json"
    if is_collection_completed(
        docs_dir=DOCS_DIR,
        gist_env_var="MONSOON_STREET_GIST_ID",
        root_dir=ROOT_DIR,
        config_key="monsoon_street",
    ):
        print("Drama is already completed. Exiting.")
        sys.exit(0)

    gist, gist_id, next_chapter_num, existing_meta = resolve_gist_and_next_number(
        docs_dir=DOCS_DIR,
        file_prefix="act_",
        gist_env_var="MONSOON_STREET_GIST_ID",
        gist_description="Glass Houses on Monsoon Street - 3-Act Tragicomedy",
        root_dir=ROOT_DIR,
        config_key="monsoon_street",
    )

    if existing_meta.get("completed", False):
        print("Drama is already completed. Exiting.")
        sys.exit(0)

    next_index = next_chapter_num - 1
    if next_index >= len(DRAMA_STRUCTURE):
        existing_meta["completed"] = True
        existing_meta["update_frequency"] = "Complete drama"
        out = json.dumps(existing_meta, indent=2)
        if gist is not None:
            gist.edit(files=sanitize_gist_files({"chapters.json": out}))
        else:
            save_text(chapters_path, out)
            save_text(PUBLIC_DOCS_DIR / "chapters.json", out)
        print("All scenes finished; marked drama as completed.")
        sys.exit(0)

    api_key = require_gemini_key()

    act_num, scene_num, scene_title = DRAMA_STRUCTURE[next_index]
    series_bible = load_text(DOCS_DIR / "series_bible.md") or ""
    outline = load_text(DOCS_DIR / "outline.md") or ""
    previous_summary = load_text(DOCS_DIR / "summaries.md") or ""
    if gist is not None and "summaries.md" in gist.files and (gist.files["summaries.md"].content or "").strip():
        previous_summary = gist.files["summaries.md"].content

    scene_prompt = load_text(PROMPTS_DIR / "scene_prompt.txt").format(
        act_num=act_num,
        scene_num=scene_num,
        scene_title=scene_title,
        series_bible=series_bible,
        outline=outline,
        previous_summary=previous_summary,
    )
    scene_text = generate_text_with_gemini(api_key, scene_prompt, preferred_model=GEMINI_MODEL)

    summary_prompt = load_text(PROMPTS_DIR / "summary_prompt.txt").format(
        act_num=act_num,
        scene_num=scene_num,
        scene_text=scene_text,
    )
    summary = generate_text_with_gemini(api_key, summary_prompt, preferred_model=GEMINI_MODEL)

    filename = f"act_{act_num}_scene_{scene_num:02d}.md"
    updated_summaries = previous_summary + f"\n\n## Act {act_num}, Scene {scene_num}: {scene_title}\n\n{summary}"
    if gist is None:
        save_text(DOCS_DIR / "summaries.md", updated_summaries)
        save_text(PUBLIC_DOCS_DIR / "summaries.md", updated_summaries)

    is_completed = (next_index + 1) >= len(DRAMA_STRUCTURE)
    publish_datetime = datetime.now().strftime("%Y-%m-%d %H:%M:%S UTC")

    entry_meta = {
        "chapter": next_chapter_num,
        "act": act_num,
        "scene": scene_num,
        "filename": filename,
        "url": "",
        "gist_url": f"https://gist.github.com/{gist_id}#{filename}" if gist_id else "",
        "chapter_name": f"Act {act_num}, Scene {scene_num}: {scene_title}",
        "published_date": publish_datetime,
    }

    base_catalog_meta = {
        "novel_title": "Glass Houses on Monsoon Street",
        "genre": "Drama",
        "subgenre": "Tragicomedy",
        "difficulty": "medium",
        "update_frequency": "Complete drama" if is_completed else f"Updated daily ({next_chapter_num} of {len(DRAMA_STRUCTURE)} scenes)",
        "planned_chapters": len(DRAMA_STRUCTURE),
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
        file_prefix="act_",
        filename=filename,
        entry_content=scene_text,
        entry_meta=entry_meta,
        base_catalog_meta=base_catalog_meta,
        gist=gist,
        gist_id=gist_id,
        gist_description=f"Glass Houses on Monsoon Street - {next_chapter_num}/{len(DRAMA_STRUCTURE)} Scenes",
        extra_gist_files=extra_files,
        config_key="monsoon_street",
        root_dir=ROOT_DIR,
    )
    print(f"✓ Generated Act {act_num}, Scene {scene_num}: {scene_title} (completed={is_completed})")


if __name__ == "__main__":
    main()
