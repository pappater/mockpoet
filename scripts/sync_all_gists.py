#!/usr/bin/env python3
"""
One-shot Sync / Backfill Script for all Gist-backed Literary Collections.
Uploads existing local seed markdown files, drama continuity files, and
chapters.json catalogs to their configured GitHub Gists (using GIST_TOKEN and
the *_GIST_ID repository secrets), updates raw_urls in docs/<slug>/chapters.json
and public/docs/<slug>/chapters.json, and wires Gist IDs into src/config.js & config.js.
Does not make any Gemini API calls.
"""

import json
import os
import re
import sys
from datetime import datetime
from pathlib import Path
from typing import Dict, List

from github import Github

SCRIPTS_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPTS_DIR.parent
sys.path.insert(0, str(SCRIPTS_DIR))

from gist_sync_helper import (  # noqa: E402
    _extract_num_from_filename,
    load_json_file,
    load_text,
    sanitize_gist_files,
    save_text,
    sync_config_gist_id,
)

COLLECTIONS = [
    {
        "slug": "novel-gist",
        "config_key": "weight_of_promises",
        "env_var": "NOVEL_GIST_ID",
        "file_prefix": "chapter_",
        "ensure_ascii": True,
        "extra_files": ["series_bible.md", "outline.md", "summaries.md"],
    },
    {
        "slug": "stranger-novel",
        "config_key": "indifferent_shore",
        "env_var": "STRANGER_NOVEL_GIST_ID",
        "file_prefix": "chapter_",
        "ensure_ascii": True,
        "extra_files": ["series_bible.md", "outline.md", "summaries.md"],
    },
    {
        "slug": "werewolf-novel",
        "config_key": "moonbound_devotion",
        "env_var": "WEREWOLF_NOVEL_GIST_ID",
        "file_prefix": "chapter_",
        "ensure_ascii": True,
        "extra_files": ["series_bible.md", "outline.md", "summaries.md"],
    },
    {
        "slug": "hemingway-novel",
        "config_key": "sun_also_rises_again",
        "env_var": "HEMINGWAY_NOVEL_GIST_ID",
        "file_prefix": "chapter_",
        "ensure_ascii": True,
        "extra_files": ["series_bible.md", "outline.md", "summaries.md"],
    },
    {
        "slug": "clueless-mind",
        "config_key": "clueless_mind",
        "env_var": "CLUELESS_MIND_GIST_ID",
        "file_prefix": "chapter_",
        "ensure_ascii": True,
        "extra_files": ["series_bible.md", "outline.md", "summaries.md"],
    },
    {
        "slug": "satire-novel",
        "config_key": "bureaucratic_odyssey",
        "env_var": "SATIRE_NOVEL_GIST_ID",
        "file_prefix": "chapter_",
        "ensure_ascii": True,
        "extra_files": ["series_bible.md", "outline.md", "summaries.md"],
    },
    {
        "slug": "flying-banana",
        "config_key": "flying_banana",
        "env_var": "FLYING_BANANA_GIST_ID",
        "file_prefix": "story_",
        "ensure_ascii": True,
        "extra_files": [],
    },
    {
        "slug": "hydrogen-jukebox",
        "config_key": "hydrogen_jukebox",
        "env_var": "HYDROGEN_JUKEBOX_GIST_ID",
        "file_prefix": "poem_",
        "ensure_ascii": True,
        "extra_files": [],
    },
    {
        "slug": "of-old-man",
        "config_key": "of_old_man",
        "env_var": "OF_OLD_MAN_GIST_ID",
        "file_prefix": "poem_",
        "ensure_ascii": True,
        "extra_files": [],
    },
    {
        "slug": "wandering-minstrel",
        "config_key": "wandering_minstrel",
        "env_var": "WANDERING_MINSTREL_GIST_ID",
        "file_prefix": "poem_",
        "ensure_ascii": True,
        "extra_files": [],
    },
    {
        "slug": "farce-drama",
        "config_key": "absurd_ascent",
        "env_var": "FARCE_DRAMA_GIST_ID",
        "file_prefix": "act_",
        "ensure_ascii": True,
        "extra_files": ["series_bible.md", "outline.md", "summaries.md"],
    },
    {
        "slug": "tamil-poetry",
        "config_key": "tamil_poetry",
        "env_var": "TAMIL_POETRY_GIST_ID",
        "file_prefix": "poem_",
        "ensure_ascii": False,
        "extra_files": [],
    },
    {
        "slug": "salt-and-amber",
        "config_key": "salt_and_amber",
        "env_var": "SALT_AND_AMBER_GIST_ID",
        "file_prefix": "poem_",
        "ensure_ascii": True,
        "extra_files": [],
    },
    {
        "slug": "paper-lantern",
        "config_key": "paper_lantern",
        "env_var": "PAPER_LANTERN_GIST_ID",
        "file_prefix": "story_",
        "ensure_ascii": True,
        "extra_files": [],
    },
    {
        "slug": "curious-ledger",
        "config_key": "curious_ledger",
        "env_var": "CURIOUS_LEDGER_GIST_ID",
        "file_prefix": "essay_",
        "ensure_ascii": True,
        "extra_files": [],
    },
    {
        "slug": "tech-essays",
        "config_key": "tech_ledger",
        "env_var": "TECH_ESSAYS_GIST_ID",
        "file_prefix": "essay_",
        "ensure_ascii": True,
        "extra_files": [],
        "description": "The Silicon Ledger - Daily Tech Essays",
    },
    {
        "slug": "morning-editorial",
        "config_key": "morning_editorial",
        "env_var": "MORNING_EDITORIAL_GIST_ID",
        "file_prefix": "editorial_",
        "ensure_ascii": True,
        "extra_files": [],
        "description": "The Morning Editorial - Daily Newspaper Context",
    },
    {
        "slug": "everyday-manual",
        "config_key": "everyday_manual",
        "env_var": "EVERYDAY_MANUAL_GIST_ID",
        "file_prefix": "guide_",
        "ensure_ascii": True,
        "extra_files": [],
        "description": "The Everyday Manual - Daily Practical How-To Guides",
    },
    {
        "slug": "unedited-hour",
        "config_key": "unedited_hour",
        "env_var": "UNEDITED_HOUR_GIST_ID",
        "file_prefix": "entry_",
        "ensure_ascii": True,
        "extra_files": [],
        "description": "The Unedited Hour - Daily Stream of Consciousness",
    },
    {
        "slug": "quiet-engines",
        "config_key": "quiet_engines",
        "env_var": "QUIET_ENGINES_GIST_ID",
        "file_prefix": "chapter_",
        "ensure_ascii": True,
        "extra_files": ["series_bible.md", "outline.md", "summaries.md"],
        "description": "The Quiet Engines - Serialized Non-Fiction Book",
    },
    {
        "slug": "clockmakers-alibi",
        "config_key": "clockmakers_alibi",
        "env_var": "CLOCKMAKERS_ALIBI_GIST_ID",
        "file_prefix": "act_",
        "ensure_ascii": True,
        "extra_files": ["series_bible.md", "outline.md", "summaries.md"],
    },
    {
        "slug": "monsoon-street",
        "config_key": "monsoon_street",
        "env_var": "MONSOON_STREET_GIST_ID",
        "file_prefix": "act_",
        "ensure_ascii": True,
        "extra_files": ["series_bible.md", "outline.md", "summaries.md"],
    },
    {
        "slug": "pocket-wisdom",
        "config_key": "pocket_wisdom",
        "env_var": "POCKET_WISDOM_GIST_ID",
        "file_prefix": "quote_",
        "ensure_ascii": False,
        "extra_files": [],
    },
    {
        "slug": "before-it-had-a-name",
        "config_key": "before_it_had_a_name",
        "env_var": "BEFORE_IT_HAD_A_NAME_GIST_ID",
        "file_prefix": "chapter_",
        "ensure_ascii": True,
        "extra_files": ["series_bible.md", "outline.md", "summaries.md"],
        "description": "Before It Had a Name - Serialized Non-Fiction Book",
    },
    {
        "slug": "world-frontpage",
        "config_key": "world_frontpage",
        "env_var": "WORLD_FRONTPAGE_GIST_ID",
        "file_prefix": "edition_",
        "ensure_ascii": False,
        "extra_files": [],
        "description": "The World Frontpage - Daily Worldwide Trending Web Index",
    },
    {
        "slug": "thinai-thuligal",
        "config_key": "thinai_thuligal",
        "env_var": "THINAI_THULIGAL_GIST_ID",
        "file_prefix": "poem_",
        "ensure_ascii": False,
        "extra_files": [],
        "description": "திணைத் துளிகள் (Thinai Drops) - Daily Tamil Micro-Verse",
    },
    {
        "slug": "tumblr-poems",
        "config_key": "stray_ink",
        "env_var": "TUMBLR_POETRY_GIST_ID",
        "file_prefix": "poem_",
        "ensure_ascii": False,
        "gist_only": True,
        "extra_files": [],
    },
]


def _parse_gist_json_safely(raw_text: str) -> dict:
    try:
        parsed = json.loads(raw_text or "{}")
        return parsed if isinstance(parsed, dict) else {}
    except Exception:
        repaired = re.sub(r'("|\d|true|false|null)\s*\n(\s*)"', r'\1,\n\2"', raw_text or "{}")
        repaired = re.sub(r",\s*([}\]])", r"\1", repaired)
        try:
            parsed = json.loads(repaired)
            return parsed if isinstance(parsed, dict) else {}
        except Exception:
            return {}


def sync_collection(gh: Github, cfg: dict) -> bool:
    slug = cfg["slug"]
    env_var = cfg["env_var"]
    file_prefix = cfg["file_prefix"]
    docs_dir = ROOT_DIR / "docs" / slug
    public_docs_dir = ROOT_DIR / "public" / "docs" / slug

    if cfg.get("gist_only") and cfg["config_key"] == "stray_ink":
        sys.path.insert(0, str(SCRIPTS_DIR / "tumblr-poem-bot"))
        from sync_tumblr_archive import DEFAULT_GIST_ID, sync_stray_ink_to_gist

        gist_id = (os.environ.get(env_var) or DEFAULT_GIST_ID).strip()
        sync_stray_ink_to_gist(gh, gist_id=gist_id)
        return True

    meta = load_json_file(docs_dir / "chapters.json")
    if not meta:
        print(f"WARNING: Missing chapters.json for {slug}; skipping.")
        return False

    gist_id = (os.environ.get(env_var) or meta.get("gist_id") or "").strip()
    if not gist_id:
        seed_files: Dict[str, str] = {}
        readme_seed = load_text(docs_dir / "README.md")
        if readme_seed:
            seed_files["README.md"] = readme_seed
        if docs_dir.exists():
            for md_path in sorted(docs_dir.glob(f"{file_prefix}*.md")):
                seed_files[md_path.name] = md_path.read_text(encoding="utf-8")
        if not seed_files:
            seed_files["README.md"] = f"# {meta.get('novel_title') or slug}\n"
        gist = gh.get_user().create_gist(
            public=True,
            files=sanitize_gist_files(seed_files),
            description=cfg.get("description") or meta.get("novel_title") or slug,
        )
        gist_id = gist.id
        print(f"✓ Auto-created public Gist for {slug}: {gist_id}")
    else:
        gist = gh.get_gist(gist_id)
    upload_files: Dict[str, str] = {}

    readme = load_text(docs_dir / "README.md")
    if readme:
        upload_files["README.md"] = readme

    for extra_name in cfg["extra_files"]:
        extra_content = load_text(docs_dir / extra_name)
        if extra_content:
            upload_files[extra_name] = extra_content

    if docs_dir.exists():
        for md_path in sorted(docs_dir.glob(f"{file_prefix}*.md")):
            upload_files[md_path.name] = md_path.read_text(encoding="utf-8")

    changed_upload_files: Dict[str, str] = {}
    for fname, content in upload_files.items():
        existing_gfile = gist.files.get(fname)
        if existing_gfile is not None and not existing_gfile.truncated and existing_gfile.content == content:
            continue
        changed_upload_files[fname] = content

    if changed_upload_files:
        gist.edit(files=sanitize_gist_files(changed_upload_files))
        refreshed = gh.get_gist(gist_id)
    else:
        refreshed = gist

    merged_by_num: Dict[int, dict] = {}
    filename_to_num: Dict[str, int] = {}

    # Seed from local chapters.json first
    for item in meta.get("chapters") or []:
        if isinstance(item, dict) and isinstance(item.get("chapter"), int):
            merged_by_num[item["chapter"]] = dict(item)
            if item.get("filename"):
                filename_to_num[item["filename"]] = item["chapter"]

    # Also merge any newer metadata already recorded in Gist's chapters.json
    existing_gist_meta: dict = {}
    if "chapters.json" in refreshed.files:
        existing_gist_meta = _parse_gist_json_safely(refreshed.files["chapters.json"].content or "{}")
        for item in existing_gist_meta.get("chapters") or []:
            if isinstance(item, dict) and isinstance(item.get("chapter"), int):
                num = item["chapter"]
                merged_by_num[num] = {**merged_by_num.get(num, {}), **item}
                if item.get("filename"):
                    filename_to_num[item["filename"]] = num

    for fname, gfile in refreshed.files.items():
        num = filename_to_num.get(fname) or _extract_num_from_filename(fname, file_prefix)
        if num is None:
            continue
        if num in merged_by_num:
            merged_by_num[num]["url"] = gfile.raw_url or merged_by_num[num].get("url", "")
            merged_by_num[num]["gist_url"] = f"https://gist.github.com/{gist_id}#{fname}"
        else:
            content = gfile.content or ""
            title = ""
            for line in content.splitlines():
                s = line.strip()
                if s.startswith("# "):
                    title = s[2:].strip()
                    break
            merged_by_num[num] = {
                "chapter": num,
                "filename": fname,
                "url": gfile.raw_url or "",
                "gist_url": f"https://gist.github.com/{gist_id}#{fname}",
                "chapter_name": title or fname.replace(".md", "").replace("_", " ").title(),
            }

    ordered_chapters: List[dict] = [merged_by_num[k] for k in sorted(merged_by_num.keys())]
    meta["gist_id"] = gist_id
    meta["total_chapters"] = len(ordered_chapters)
    meta["chapters"] = ordered_chapters

    def _strip_timestamp_key(obj: dict, ts_key: str) -> dict:
        if not isinstance(obj, dict):
            return {}
        return {k: v for k, v in obj.items() if k != ts_key}

    catalog_changed = _strip_timestamp_key(existing_gist_meta, "last_updated") != _strip_timestamp_key(meta, "last_updated")
    if catalog_changed:
        meta["last_updated"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S UTC")
    elif existing_gist_meta.get("last_updated"):
        meta["last_updated"] = existing_gist_meta["last_updated"]
    else:
        meta["last_updated"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S UTC")

    catalog_json = json.dumps(meta, indent=2, ensure_ascii=cfg["ensure_ascii"])
    gist_catalog_patch: Dict[str, str] = {}
    if catalog_changed or "chapters.json" not in refreshed.files:
        gist_catalog_patch["chapters.json"] = catalog_json

    if slug == "world-frontpage" and ordered_chapters:
        latest_edition = ordered_chapters[-1]
        if latest_edition.get("items"):
            existing_trending = {}
            if "trending_latest.json" in refreshed.files and not refreshed.files["trending_latest.json"].truncated:
                existing_trending = _parse_gist_json_safely(refreshed.files["trending_latest.json"].content or "{}")
            trending_candidate = {
                "edition": latest_edition.get("chapter"),
                "title": latest_edition.get("chapter_name", "The World Frontpage"),
                "updatedAt": meta["last_updated"],
                "items": latest_edition["items"],
            }
            if _strip_timestamp_key(existing_trending, "updatedAt") != _strip_timestamp_key(trending_candidate, "updatedAt"):
                gist_catalog_patch["trending_latest.json"] = json.dumps(
                    trending_candidate,
                    indent=2,
                    ensure_ascii=False,
                )

    if gist_catalog_patch:
        refreshed.edit(files=sanitize_gist_files(gist_catalog_patch))

    existing_local_catalog = load_text(docs_dir / "chapters.json")
    if existing_local_catalog != catalog_json:
        save_text(docs_dir / "chapters.json", catalog_json)
    existing_public_catalog = load_text(public_docs_dir / "chapters.json")
    if existing_public_catalog != catalog_json:
        save_text(public_docs_dir / "chapters.json", catalog_json)
    sync_config_gist_id(ROOT_DIR, cfg["config_key"], gist_id)

    status_label = "Synced" if (changed_upload_files or gist_catalog_patch) else "Unchanged"
    print(f"✓ {status_label} {slug} -> https://gist.github.com/{gist_id} ({len(ordered_chapters)} entries)")
    return True


def main():
    gist_token = (os.environ.get("GIST_TOKEN") or "").strip()
    if not gist_token:
        print("ERROR: Missing required secret GIST_TOKEN.", file=sys.stderr)
        sys.exit(1)

    gh = Github(gist_token)
    synced_count = 0
    for cfg in COLLECTIONS:
        if sync_collection(gh, cfg):
            synced_count += 1

    print(f"\nCompleted backfill sync across {synced_count} collection(s).")


if __name__ == "__main__":
    main()
