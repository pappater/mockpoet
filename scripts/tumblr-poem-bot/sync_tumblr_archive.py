#!/usr/bin/env python3
"""
Gist-Only Sync & Backfill Utility for Stray Ink (Tumblr Poetry Archive -> GitHub Gist).
GitHub Gist is the single source of truth — no files are written to docs/ or public/docs/.
Fetches existing posts from Tumblr, computes real inter-post cadence, packs poems into
500-entry JSON bundles (Gist-safe under GitHub's file cap), and uploads README.md,
chapters.json ("novel_title": "Stray Ink"), and bundles directly to the target Gist.
"""

import html
import json
import os
import re
import statistics
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional, Tuple

SCRIPTS_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPTS_DIR.parent.parent
POETRY_TYPES_FILE = SCRIPTS_DIR / "poetry_types.json"

DEFAULT_BLOG_HOST = "mockpoet.tumblr.com"
DEFAULT_GIST_ID = "eee4d7cb1f5b2b0c67473ff483b9d43a"
GIST_DESCRIPTION = "Stray Ink"
BUNDLE_SIZE = 500

GENERIC_HASHTAGS = {
    "poetry",
    "poem",
    "poems",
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
}


def load_json_file(filepath: Path) -> Optional[dict]:
    try:
        return json.loads(filepath.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return None


def save_text(filepath: Path, content: str) -> None:
    filepath.parent.mkdir(parents=True, exist_ok=True)
    filepath.write_text(content, encoding="utf-8")


def sync_config_gist_id(root_dir: Path, config_key: str, gist_id: str) -> None:
    if not gist_id or not config_key:
        return
    pattern = re.compile(
        rf"(^[ \t]*{re.escape(config_key)}:\s*\{{[\s\S]*?gist:\s*\{{[\s\S]*?\bid:\s*)(['\"])([^'\"]*)(\2)",
        re.MULTILINE,
    )
    for rel_path in ("src/config.js", "config.js"):
        cfg_path = root_dir / rel_path
        if not cfg_path.exists():
            continue
        content = cfg_path.read_text(encoding="utf-8")
        match = pattern.search(content)
        if not match or match.group(3) == gist_id:
            continue
        updated = content[: match.start(3)] + gist_id + content[match.end(3) :]
        save_text(cfg_path, updated)


def load_known_poetry_types() -> Dict[str, str]:
    data = load_json_file(POETRY_TYPES_FILE) or {}
    mapping: Dict[str, str] = {}
    for ptype in data.get("poetry_types") or []:
        cleaned = (
            ptype.lower()
            .replace(" (concrete poem)", "")
            .replace(" (letter poem)", "")
        )
        slug = re.sub(r"[^a-z0-9]+", "", cleaned)
        if slug:
            mapping[slug] = ptype
        mapping[re.sub(r"[^a-z0-9]+", "", ptype.lower())] = ptype
    return mapping


KNOWN_TYPES_BY_SLUG = load_known_poetry_types()


def infer_poetry_type(tags: List[str], fallback: str = "") -> str:
    if fallback:
        return fallback
    for tag in tags or []:
        t = (tag or "").strip()
        if not t:
            continue
        low = t.lower()
        if low in GENERIC_HASHTAGS:
            continue
        slug = re.sub(r"[^a-z0-9]+", "", low)
        if slug in KNOWN_TYPES_BY_SLUG:
            return KNOWN_TYPES_BY_SLUG[slug]
    for tag in reversed(tags or []):
        t = (tag or "").strip()
        if t and t.lower() not in GENERIC_HASHTAGS:
            return t.replace("-", " ").title()
    return ""


def html_to_markdown(raw_html: str, title: str = "") -> str:
    if not raw_html:
        return f"# {title}\n" if title else ""
    text = raw_html.replace("\r\n", "\n")
    text = re.sub(r"<br\s*/?>", "\n", text, flags=re.IGNORECASE)
    text = re.sub(r"</p\s*>", "\n\n", text, flags=re.IGNORECASE)
    text = re.sub(r"<p[^>]*>", "", text, flags=re.IGNORECASE)
    text = re.sub(r"<blockquote[^>]*>", "\n> ", text, flags=re.IGNORECASE)
    text = re.sub(r"</blockquote\s*>", "\n\n", text, flags=re.IGNORECASE)
    text = re.sub(r"<(em|i)[^>]*>(.*?)</\1>", r"*\2*", text, flags=re.IGNORECASE | re.DOTALL)
    text = re.sub(r"<(strong|b)[^>]*>(.*?)</\1>", r"**\2**", text, flags=re.IGNORECASE | re.DOTALL)
    text = re.sub(r"<[^>]+>", "", text)
    text = html.unescape(text)

    lines = [line.rstrip() for line in text.splitlines()]
    normalized_lines: List[str] = []
    blank_run = 0
    for line in lines:
        if line.strip() == "":
            blank_run += 1
            if blank_run <= 1:
                normalized_lines.append("")
        else:
            blank_run = 0
            normalized_lines.append(line)
    body = "\n".join(normalized_lines).strip()
    if title:
        return f"# {title}\n\n{body}".strip()
    return body


def parse_gmt_timestamp(date_gmt: str) -> Optional[datetime]:
    if not date_gmt:
        return None
    cleaned = date_gmt.replace(" GMT", "").replace(" UTC", "").strip()
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%SZ", "%Y-%m-%dT%H:%M:%S"):
        try:
            return datetime.strptime(cleaned, fmt).replace(tzinfo=timezone.utc)
        except ValueError:
            continue
    return None


def fetch_tumblr_page(blog_host: str, start: int, num: int = 50, retries: int = 3) -> dict:
    url = f"https://{blog_host}/api/read/json?start={start}&num={num}"
    for attempt in range(retries):
        try:
            req = urllib.request.Request(
                url,
                headers={"User-Agent": "mockpoet-archive-sync/1.0"},
            )
            with urllib.request.urlopen(req, timeout=20) as resp:
                raw = resp.read().decode("utf-8", errors="replace")
            if "var tumblr_api_read = " in raw:
                payload = raw.split("var tumblr_api_read = ", 1)[1].rstrip(";\n\r ")
                return json.loads(payload)
            return json.loads(raw)
        except Exception as exc:
            if attempt == retries - 1:
                raise RuntimeError(f"Failed fetching Tumblr page start={start}: {exc}") from exc
            time.sleep(0.8 * (attempt + 1))
    return {}


def fetch_all_tumblr_posts(blog_host: str = DEFAULT_BLOG_HOST) -> List[dict]:
    first = fetch_tumblr_page(blog_host, 0, 50)
    total = int(first.get("posts-total") or 0)
    all_posts: Dict[str, dict] = {}
    for p in first.get("posts") or []:
        pid = str(p.get("id") or "")
        if pid:
            all_posts[pid] = p

    starts = list(range(50, total, 50))
    if starts:
        print(f"Fetching {total} Tumblr posts across {len(starts) + 1} pages...")
        with ThreadPoolExecutor(max_workers=8) as pool:
            futures = {pool.submit(fetch_tumblr_page, blog_host, s, 50): s for s in starts}
            completed = 1
            for fut in as_completed(futures):
                data = fut.result()
                for p in data.get("posts") or []:
                    pid = str(p.get("id") or "")
                    if pid:
                        all_posts[pid] = p
                completed += 1
                if completed % 20 == 0 or completed == len(starts) + 1:
                    print(f"  Fetched {completed}/{len(starts) + 1} pages ({len(all_posts)} posts)")

    def normalize_post(post: dict) -> Optional[dict]:
        pid = str(post.get("id") or "")
        dt = parse_gmt_timestamp(post.get("date-gmt") or "")
        if not pid or not dt:
            return None
        ptype_raw = post.get("type") or "regular"
        if ptype_raw == "regular":
            title = html.unescape((post.get("regular-title") or "").strip())
            body_html = post.get("regular-body") or ""
        elif ptype_raw == "quote":
            title = html.unescape((post.get("quote-source") or "").strip())
            body_html = post.get("quote-text") or ""
        else:
            title = html.unescape((post.get("slug") or "").replace("-", " ").title())
            body_html = post.get("regular-body") or post.get("quote-text") or ""

        if not title:
            title = f"Dispatch {dt.strftime('%b %d, %Y')}"

        tags = post.get("tags") or []
        poetry_form = infer_poetry_type(tags)
        published_str = dt.strftime("%Y-%m-%d %H:%M:%S UTC")
        markdown = html_to_markdown(body_html, title=title)
        if not markdown:
            return None

        return {
            "tumblr_id": pid,
            "dt": dt,
            "published_date": published_str,
            "chapter_name": title,
            "poetry_type": poetry_form,
            "tumblr_url": post.get("url-with-slug") or post.get("url") or f"https://{blog_host}/post/{pid}",
            "markdown": markdown,
        }

    parsed: List[dict] = []
    for raw_post in all_posts.values():
        item = normalize_post(raw_post)
        if item:
            parsed.append(item)

    parsed.sort(key=lambda x: (x["dt"], int(x["tumblr_id"]) if x["tumblr_id"].isdigit() else 0))
    return parsed


def format_interval_label(minutes: float) -> str:
    if minutes <= 0:
        return "Irregular dispatches"
    if minutes < 45:
        rounded = max(5, int(round(minutes / 5.0) * 5))
        return f"Every ~{rounded} min"
    if minutes < 90:
        return "Every ~1 hour"
    hours = minutes / 60.0
    if hours < 20:
        rounded_h = round(hours * 2) / 2
        if rounded_h == int(rounded_h):
            h_int = int(rounded_h)
            return f"Every ~{h_int} hour" if h_int == 1 else f"Every ~{h_int} hours"
        return f"Every ~{rounded_h:.1f} hours"
    days = hours / 24.0
    rounded_d = max(1, round(days))
    return "Daily" if rounded_d == 1 else f"Every ~{rounded_d} days"


def compute_cadence(entries: List[dict]) -> dict:
    timestamps: List[datetime] = []
    for item in entries:
        dt = item.get("dt") or parse_gmt_timestamp(item.get("published_date") or "")
        if dt:
            timestamps.append(dt)
    timestamps.sort()

    if len(timestamps) < 2:
        return {
            "label": "Arrives intermittently",
            "avg_minutes": 0,
            "median_recent_minutes": 0,
            "last_gap_minutes": 0,
            "total_span_days": 0,
        }

    gaps_minutes = [
        (timestamps[i] - timestamps[i - 1]).total_seconds() / 60.0
        for i in range(1, len(timestamps))
        if (timestamps[i] - timestamps[i - 1]).total_seconds() > 0
    ]
    total_span_minutes = (timestamps[-1] - timestamps[0]).total_seconds() / 60.0
    avg_all = total_span_minutes / max(1, len(timestamps) - 1)
    recent_gaps = gaps_minutes[-50:] if len(gaps_minutes) > 50 else gaps_minutes
    median_recent = statistics.median(recent_gaps) if recent_gaps else avg_all
    last_gap = gaps_minutes[-1] if gaps_minutes else avg_all

    label_basis = median_recent if median_recent > 0 else avg_all
    return {
        "label": format_interval_label(label_basis),
        "avg_minutes": round(avg_all, 1),
        "median_recent_minutes": round(median_recent, 1),
        "last_gap_minutes": round(last_gap, 1),
        "total_span_days": round(total_span_minutes / 1440.0, 1),
    }


def build_bundles_and_catalog(
    entries: List[dict],
    gist_id: str,
) -> Tuple[Dict[str, str], str, dict]:
    cadence = compute_cadence(entries)
    total = len(entries)
    publish_now = (
        entries[-1]["published_date"]
        if entries
        else datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    )

    bundles: Dict[str, Dict[str, str]] = {}
    catalog_chapters: List[dict] = []

    for idx, entry in enumerate(entries, start=1):
        bundle_num = ((idx - 1) // BUNDLE_SIZE) + 1
        bundle_name = f"bundle_{bundle_num:03d}.json"
        poem_filename = f"poem_{idx:04d}.md"

        meta_comments = []
        if entry.get("poetry_type"):
            meta_comments.append(f"<!-- Form: {entry['poetry_type']} -->")
        if entry.get("published_date"):
            meta_comments.append(f"<!-- Published: {entry['published_date']} -->")
        if entry.get("tumblr_url"):
            meta_comments.append(f"<!-- Tumblr: {entry['tumblr_url']} -->")
        full_md = entry["markdown"].strip()
        if meta_comments:
            full_md = f"{full_md}\n\n" + "\n".join(meta_comments)

        bundles.setdefault(bundle_name, {})[poem_filename] = full_md

        item_meta = {
            "chapter": idx,
            "filename": poem_filename,
            "bundle": bundle_name,
            "chapter_name": entry["chapter_name"],
            "published_date": entry["published_date"],
        }
        if entry.get("poetry_type"):
            item_meta["poetry_type"] = entry["poetry_type"]
        if entry.get("tumblr_id"):
            item_meta["tumblr_id"] = entry["tumblr_id"]
        if entry.get("tumblr_url"):
            item_meta["tumblr_url"] = entry["tumblr_url"]
        if gist_id:
            item_meta["gist_url"] = f"https://gist.github.com/{gist_id}#{bundle_name}"
        catalog_chapters.append(item_meta)

    serialized_bundles = {
        bundle_name: json.dumps(bundle_map, ensure_ascii=False)
        for bundle_name, bundle_map in bundles.items()
    }
    readme_text = "# Stray Ink\n\nOriginal poems archived as they arrive.\n"
    catalog = {
        "novel_title": "Stray Ink",
        "genre": "Poetry",
        "subgenre": "Live Verse Wire",
        "difficulty": "medium",
        "update_frequency": cadence["label"],
        "cadence": cadence,
        "last_updated": publish_now,
        "completed": False,
        "total_chapters": total,
        "gist_id": gist_id,
        "chapters": catalog_chapters,
    }
    return serialized_bundles, readme_text, catalog


def resolve_tumblr_blog_host() -> str:
    blog_name = (os.environ.get("TUMBLR_BLOG_NAME") or "").strip()
    if blog_name and "." not in blog_name:
        return f"{blog_name}.tumblr.com"
    return blog_name or DEFAULT_BLOG_HOST


def read_gist_file_text(gfile) -> str:
    if gfile is None:
        return ""
    is_truncated = bool(getattr(gfile, "truncated", False))
    raw_url = getattr(gfile, "raw_url", None)
    if is_truncated and raw_url:
        req = urllib.request.Request(
            raw_url,
            headers={"User-Agent": "mockpoet-archive-sync/1.0"},
        )
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.read().decode("utf-8", errors="replace")
    content = getattr(gfile, "content", None) or ""
    if not content and raw_url:
        req = urllib.request.Request(
            raw_url,
            headers={"User-Agent": "mockpoet-archive-sync/1.0"},
        )
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.read().decode("utf-8", errors="replace")
    return content


def sync_stray_ink_to_gist(
    gh,
    gist_id: str,
    entries: Optional[List[dict]] = None,
    blog_host: Optional[str] = None,
) -> dict:
    from github import InputFileContent

    target_host = blog_host or resolve_tumblr_blog_host()
    if entries is None:
        entries = fetch_all_tumblr_posts(blog_host=target_host)
    if not entries:
        raise RuntimeError("No posts retrieved from Tumblr.")

    gist = gh.get_gist(gist_id) if gist_id else None
    serialized_bundles, readme_text, catalog = build_bundles_and_catalog(entries, gist_id=gist_id or "")
    catalog_json = json.dumps(catalog, indent=2, ensure_ascii=False)

    bundle_names = sorted(serialized_bundles.keys())

    if gist is None:
        # Create initial Gist with README + first batch, then push remaining bundles + chapters.json
        initial_files: Dict[str, InputFileContent] = {
            "README.md": InputFileContent(readme_text),
        }
        for bname in bundle_names[:4]:
            initial_files[bname] = InputFileContent(serialized_bundles[bname])
        gist = gh.get_user().create_gist(
            public=True,
            files=initial_files,
            description=GIST_DESCRIPTION,
        )
        gist_id = gist.id
        catalog["gist_id"] = gist_id
        for ch in catalog["chapters"]:
            ch["gist_url"] = f"https://gist.github.com/{gist_id}#{ch['bundle']}"
        catalog_json = json.dumps(catalog, indent=2, ensure_ascii=False)
        remaining_names = bundle_names[4:]
    else:
        remaining_names = bundle_names

    # Upload bundles in chunks of 4 to stay well below Gist PATCH payload limits
    chunk_size = 4
    for idx in range(0, len(remaining_names), chunk_size):
        chunk_files: Dict[str, Optional[InputFileContent]] = {}
        for bname in remaining_names[idx : idx + chunk_size]:
            chunk_files[bname] = InputFileContent(serialized_bundles[bname])
        gist.edit(
            description=GIST_DESCRIPTION,
            files=chunk_files,
        )

    final_files: Dict[str, Optional[InputFileContent]] = {
        "README.md": InputFileContent(readme_text),
        "chapters.json": InputFileContent(catalog_json),
    }
    for existing_fname in list(gist.files.keys()):
        if existing_fname == "gistfile1.txt":
            final_files[existing_fname] = None
        elif existing_fname.startswith("poem_") and existing_fname.endswith(".md"):
            final_files[existing_fname] = None
        elif existing_fname.startswith("bundle_") and existing_fname not in serialized_bundles:
            final_files[existing_fname] = None

    gist.edit(
        description=GIST_DESCRIPTION,
        files=final_files,
    )
    print(
        f"✓ Synced {catalog['total_chapters']} Stray Ink poems across "
        f"{len(serialized_bundles)} bundle(s) to Gist {gist_id}"
    )

    sync_config_gist_id(ROOT_DIR, "stray_ink", gist_id)
    cadence = catalog["cadence"]
    print(
        f"  Cadence: {cadence['label']} (recent median: {cadence['median_recent_minutes']}m, "
        f"overall avg: {cadence['avg_minutes']}m, span: {cadence['total_span_days']} days)"
    )
    return catalog


def main():
    gist_token = (os.environ.get("GIST_TOKEN") or "").strip()
    if not gist_token:
        print("ERROR: Missing required secret GIST_TOKEN.", file=sys.stderr)
        sys.exit(1)

    from github import Github

    gist_id = (os.environ.get("TUMBLR_POETRY_GIST_ID") or DEFAULT_GIST_ID).strip()
    gh = Github(gist_token)
    sync_stray_ink_to_gist(gh, gist_id=gist_id)


if __name__ == "__main__":
    main()
