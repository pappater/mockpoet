#!/usr/bin/env python3
"""
Daily Worldwide Trending Articles Aggregator: The World Frontpage
Inspired by Hacker News (news.ycombinator.com), curates high-trending reads
across the entire World Wide Web with NO category restriction (science, history,
economics, art, literature, engineering, earth science, culture, essays, oddities)
and publishes each daily edition to GitHub Gist as the single source of truth.
"""

import html
import json
import os
import re
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List

SCRIPTS_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPTS_DIR.parent.parent
sys.path.insert(0, str(SCRIPTS_DIR.parent))

from gist_sync_helper import (  # noqa: E402
    generate_text_with_gemini,
    publish_entry_and_sync_catalog,
    resolve_gist_and_next_number,
)

GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-4-hydrogen")
DOCS_DIR = ROOT_DIR / "docs" / "world-frontpage"
PUBLIC_DOCS_DIR = ROOT_DIR / "public" / "docs" / "world-frontpage"

MULTI_TOPIC_RSS_FEEDS = [
    ("Quanta Magazine", "Science & Math", "https://www.quantamagazine.org/feed/"),
    ("Aeon", "Philosophy & Society", "https://aeon.co/feed.rss"),
    ("Works in Progress", "History & Systems", "https://worksinprogress.co/rss.xml"),
    ("Public Domain Review", "Art & Culture", "https://publicdomainreview.org/rss.xml"),
    ("BBC World", "World Affairs", "https://feeds.bbci.co.uk/news/world/rss.xml"),
    ("Nature News", "Science & Medicine", "https://www.nature.com/nature.rss"),
    ("Smithsonian Magazine", "History & Archaeology", "https://www.smithsonianmag.com/rss/latest_articles/"),
    ("Kottke", "Open Web & Oddities", "https://feeds.kottke.org/main"),
]


def _fetch_json(url: str, timeout: int = 8):
    req = urllib.request.Request(
        url,
        headers={
            "Accept": "application/json",
            "User-Agent": "mockpoet-world-frontpage/1.0",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8", errors="replace"))


def _clean_text(raw: str) -> str:
    txt = html.unescape(re.sub(r"<[^>]+>", " ", str(raw or "")))
    return re.sub(r"\s+", " ", txt).strip()


def _extract_domain(url: str) -> str:
    try:
        host = urllib.parse.urlparse(url).netloc.lower()
        return re.sub(r"^www\.", "", host) or "web"
    except Exception:
        return "web"


def _normalize_url_key(url: str) -> str:
    try:
        p = urllib.parse.urlparse(url.strip())
        return f"{p.netloc.lower().lstrip('www.')}{p.path.rstrip('/')}"
    except Exception:
        return url.strip().lower()


def _infer_category_from_title(title: str, default_cat: str = "Open Web") -> str:
    low = title.lower()
    if any(k in low for k in ("climate", "ocean", "species", "biology", "forest", "fossil", "bird", "whale")):
        return "Nature & Ecology"
    if any(k in low for k in ("physics", "math", "prime", "quantum", "galaxy", "telescope", "theorem", "molecule")):
        return "Science & Math"
    if any(k in low for k in ("century", "ancient", "roman", "medieval", "archive", "manuscript", "archaeology", "museum")):
        return "History & Culture"
    if any(k in low for k in ("economy", "inflation", "housing", "transit", "city", "cities", "rail", "trade", "energy")):
        return "Society & Economics"
    if any(k in low for k in ("book", "poem", "film", "music", "painting", "design", "typography", "architect")):
        return "Arts & Letters"
    if any(k in low for k in ("linux", "sqlite", "compiler", "rust", "kernel", "browser", "open-source", "ai", "chip")):
        return "Engineering & Computing"
    return default_cat


def fetch_hacker_news_candidates(limit: int = 18) -> List[dict]:
    items = []
    seen_ids = set()
    for endpoint in (
        "https://hacker-news.firebaseio.com/v0/topstories.json",
        "https://hacker-news.firebaseio.com/v0/beststories.json",
    ):
        try:
            ids = _fetch_json(endpoint, timeout=8)
            if not isinstance(ids, list):
                continue
            for sid in ids[:24]:
                if sid in seen_ids:
                    continue
                seen_ids.add(sid)
                try:
                    st = _fetch_json(f"https://hacker-news.firebaseio.com/v0/item/{sid}.json", timeout=6)
                    if not isinstance(st, dict) or st.get("type") != "story" or st.get("dead") or st.get("deleted"):
                        continue
                    title = _clean_text(st.get("title") or "")
                    url = (st.get("url") or f"https://news.ycombinator.com/item?id={sid}").strip()
                    score = int(st.get("score") or 0)
                    comments = int(st.get("descendants") or 0)
                    if not title or score < 35:
                        continue
                    teaser = _clean_text(st.get("text") or "")[:240]
                    if not teaser:
                        teaser = f"Trending on Hacker News ({score} points, {comments} comments)."
                    items.append(
                        {
                            "title": title,
                            "url": url,
                            "domain": _extract_domain(url),
                            "source": "Hacker News",
                            "category": _infer_category_from_title(title, "Global Discussion"),
                            "score": score + comments,
                            "teaser": teaser,
                        }
                    )
                except Exception:
                    continue
                if len(items) >= limit:
                    break
        except Exception as exc:
            print(f"WARNING: HN feed failed ({exc})")
    return items


def fetch_lobsters_candidates(limit: int = 10) -> List[dict]:
    items = []
    try:
        rows = _fetch_json("https://lobste.rs/hottest.json", timeout=8)
        if isinstance(rows, list):
            for row in rows[:limit]:
                title = _clean_text(row.get("title") or "")
                url = (row.get("url") or row.get("comments_url") or "").strip()
                if not title or not url.startswith(("http://", "https://")):
                    continue
                tags = ", ".join((row.get("tags") or [])[:3])
                score = int(row.get("score") or 0)
                comments = int(row.get("comment_count") or 0)
                items.append(
                    {
                        "title": title,
                        "url": url,
                        "domain": _extract_domain(url),
                        "source": "Lobsters",
                        "category": _infer_category_from_title(title, "Systems & Craft"),
                        "score": score * 2 + comments,
                        "teaser": f"Active reader thread ({score} votes{', ' + tags if tags else ''}).",
                    }
                )
    except Exception as exc:
        print(f"WARNING: Lobsters feed failed ({exc})")
    return items


def fetch_wikipedia_trending_candidates(date_dt: datetime, limit: int = 8) -> List[dict]:
    items = []
    try:
        url = (
            "https://en.wikipedia.org/api/rest_v1/feed/featured/"
            f"{date_dt.strftime('%Y/%m/%d')}"
        )
        data = _fetch_json(url, timeout=8)
        mostread = ((data.get("mostread") or {}).get("articles") or []) if isinstance(data, dict) else []
        for art in mostread[:20]:
            norm_title = _clean_text(((art.get("titles") or {}).get("normalized")) or art.get("title") or "")
            if not norm_title or norm_title.lower() in ("main page", "special:search"):
                continue
            views = int(art.get("views") or 0)
            desc = _clean_text(art.get("extract") or art.get("description") or "")
            page_url = (
                (((art.get("content_urls") or {}).get("desktop") or {}).get("page"))
                or f"https://en.wikipedia.org/wiki/{urllib.parse.quote(norm_title.replace(' ', '_'))}"
            )
            if len(desc) < 35:
                continue
            items.append(
                {
                    "title": f"{norm_title} (Most Read Today)",
                    "url": page_url,
                    "domain": "en.wikipedia.org",
                    "source": "Wikipedia Trending",
                    "category": _infer_category_from_title(f"{norm_title} {desc}", "World Knowledge"),
                    "score": max(60, min(400, views // 1000)),
                    "teaser": desc[:240],
                }
            )
            if len(items) >= limit:
                break
    except Exception as exc:
        print(f"WARNING: Wikipedia most-read feed failed ({exc})")
    return items


def fetch_cross_web_rss_candidates(per_feed: int = 4) -> List[dict]:
    items = []
    for source_name, default_cat, feed_url in MULTI_TOPIC_RSS_FEEDS:
        try:
            req = urllib.request.Request(
                feed_url,
                headers={"User-Agent": "mockpoet-world-frontpage/1.0"},
            )
            with urllib.request.urlopen(req, timeout=8) as resp:
                root = ET.fromstring(resp.read())
            nodes = root.findall(".//item") or root.findall(".//{http://www.w3.org/2005/Atom}entry")
            count = 0
            for node in nodes:
                title_el = node.find("title")
                if title_el is None:
                    title_el = node.find("{http://www.w3.org/2005/Atom}title")
                desc_el = node.find("description")
                if desc_el is None:
                    desc_el = node.find("{http://www.w3.org/2005/Atom}summary")
                link_el = node.find("link")
                if link_el is None:
                    link_el = node.find("{http://www.w3.org/2005/Atom}link")
                raw_link = ""
                if link_el is not None:
                    raw_link = (link_el.text or link_el.attrib.get("href") or "").strip()
                title = _clean_text(title_el.text if title_el is not None else "")
                teaser = _clean_text(desc_el.text if desc_el is not None else "")[:240]
                if not title or not raw_link.startswith(("http://", "https://")):
                    continue
                items.append(
                    {
                        "title": title,
                        "url": raw_link,
                        "domain": _extract_domain(raw_link),
                        "source": source_name,
                        "category": _infer_category_from_title(title, default_cat),
                        "score": 85 - count * 10,
                        "teaser": teaser or f"Featured piece from {source_name}.",
                    }
                )
                count += 1
                if count >= per_feed:
                    break
        except Exception as exc:
            print(f"WARNING: RSS feed {source_name} failed ({exc})")
    return items


def _deduplicate_and_balance(candidates: List[dict], target_count: int = 12) -> List[dict]:
    seen_urls = set()
    seen_titles = set()
    unique = []
    for item in candidates:
        u_key = _normalize_url_key(item.get("url") or "")
        t_key = re.sub(r"[^a-z0-9]+", " ", (item.get("title") or "").lower()).strip()
        if not u_key or not t_key or u_key in seen_urls or t_key in seen_titles:
            continue
        seen_urls.add(u_key)
        seen_titles.add(t_key)
        unique.append(item)

    # Interleave across sources so the index reflects the whole web, not a single site
    by_source: Dict[str, List[dict]] = {}
    for item in unique:
        by_source.setdefault(item["source"], []).append(item)
    for bucket in by_source.values():
        bucket.sort(key=lambda x: x.get("score", 0), reverse=True)

    balanced = []
    source_names = sorted(by_source.keys(), key=lambda s: len(by_source[s]), reverse=True)
    while len(balanced) < min(36, len(unique)):
        progressed = False
        for src in source_names:
            bucket = by_source[src]
            if bucket:
                balanced.append(bucket.pop(0))
                progressed = True
                if len(balanced) >= 36:
                    break
        if not progressed:
            break
    return balanced[: max(target_count, 32)]


def curate_with_gemini(candidates: List[dict], date_str: str, edition_num: int) -> dict:
    api_key = (os.environ.get("GEMINI_API_KEY") or "").strip()
    if not api_key or not candidates:
        return {}

    allowed_by_url = {c["url"]: c for c in candidates}
    prompt = (
        f"You are editor of 'The World Frontpage', an unrestricted worldwide trending reading index inspired by Hacker News for {date_str} (Edition #{edition_num}).\n"
        "From the real candidate URLs below, pick the 12 most intellectually interesting, varied trending reads across ALL human subjects (science, history, economics, arts, culture, engineering, earth science, ideas — zero category limitations).\n"
        "Return STRICT valid JSON only (no markdown fences):\n"
        "{\n"
        '  "editionTitle": "Short evocative headline summarizing today\'s mix",\n'
        '  "leadNote": "2 crisp editorial sentences introducing today\'s curated frontpage.",\n'
        '  "items": [\n'
        '    {"url": "EXACT_URL_FROM_INPUT", "title": "Clean crisp headline", "category": "Short 1-2 word category", "summary": "1-2 clear sentences explaining what makes this worth reading right now"}\n'
        "  ]\n"
        "}\n"
        "CRITICAL RULE: Every `url` MUST match one of the exact candidate URLs provided below. Do not invent URLs.\n\n"
        f"CANDIDATES:\n{json.dumps(candidates[:32], ensure_ascii=False)}"
    )
    try:
        raw = generate_text_with_gemini(api_key, prompt, preferred_model=GEMINI_MODEL)
        match = re.search(r"\{[\s\S]*\}", raw or "")
        parsed = json.loads(match.group(0) if match else raw)
        if not isinstance(parsed, dict):
            return {}
        curated_items = []
        seen = set()
        for row in parsed.get("items") or []:
            if not isinstance(row, dict):
                continue
            url = str(row.get("url") or "").strip()
            if url not in allowed_by_url or url in seen:
                continue
            seen.add(url)
            src = allowed_by_url[url]
            curated_items.append(
                {
                    "title": _clean_text(row.get("title") or src["title"]) or src["title"],
                    "url": url,
                    "domain": src["domain"],
                    "category": _clean_text(row.get("category") or src["category"]) or src["category"],
                    "summary": _clean_text(row.get("summary") or src["teaser"]) or src["teaser"],
                    "source": src["source"],
                }
            )
        if len(curated_items) >= 6:
            return {
                "editionTitle": _clean_text(parsed.get("editionTitle") or ""),
                "leadNote": _clean_text(parsed.get("leadNote") or ""),
                "items": curated_items[:12],
            }
    except Exception as exc:
        print(f"WARNING: Gemini curation skipped ({exc}); using ranked multi-source selection.")
    return {}


def build_edition_markdown(edition_num: int, edition_title: str, lead_note: str, items: List[dict], publish_datetime: str) -> str:
    lines = [
        f"# {edition_title}",
        "",
        lead_note,
        "",
        "---",
        "",
    ]
    for idx, item in enumerate(items, start=1):
        lines.extend(
            [
                f"### {idx}. [{item['title']}]({item['url']})",
                f"**Category:** {item['category']} · `{item['domain']}`",
                "",
                item["summary"],
                "",
            ]
        )
    lines.append(f"<!-- Published: {publish_datetime} -->")
    return "\n".join(lines).rstrip() + "\n"


def parse_gist_edition(filename, content, raw_url, gist_url):
    m = re.match(r"^edition_(\d+)\.md$", filename or "")
    if not m:
        return None
    num = int(m.group(1))
    title = ""
    for line in (content or "").splitlines():
        if line.startswith("# "):
            title = line[2:].strip()
            break
    return {
        "chapter": num,
        "filename": filename,
        "url": raw_url,
        "gist_url": gist_url,
        "chapter_name": title or f"Worldwide Trending Index — Edition {num}",
    }


def main():
    now_utc = datetime.now(timezone.utc)
    date_str = now_utc.strftime("%Y-%m-%d")

    gist, gist_id, edition_num, _ = resolve_gist_and_next_number(
        docs_dir=DOCS_DIR,
        file_prefix="edition_",
        gist_env_var="WORLD_FRONTPAGE_GIST_ID",
        gist_description="The World Frontpage - Daily Worldwide Trending Web Index",
        root_dir=ROOT_DIR,
        config_key="world_frontpage",
    )

    candidates = []
    candidates.extend(fetch_hacker_news_candidates(limit=16))
    candidates.extend(fetch_lobsters_candidates(limit=8))
    candidates.extend(fetch_wikipedia_trending_candidates(now_utc, limit=8))
    candidates.extend(fetch_cross_web_rss_candidates(per_feed=4))

    balanced = _deduplicate_and_balance(candidates, target_count=12)
    curated = curate_with_gemini(balanced, date_str, edition_num)

    if curated and curated.get("items"):
        items = curated["items"]
        edition_title = curated.get("editionTitle") or f"Worldwide Trending Index — Edition {edition_num}"
        lead_note = curated.get("leadNote") or (
            "Twelve high-trending reads pulled across the open web today—spanning science, history, economics, arts, craft, and technology without category limits."
        )
    else:
        items = [
            {
                "title": c["title"],
                "url": c["url"],
                "domain": c["domain"],
                "category": c["category"],
                "summary": c["teaser"],
                "source": c["source"],
            }
            for c in balanced[:12]
        ]
        edition_title = f"Worldwide Trending Index — Edition {edition_num} ({date_str})"
        lead_note = (
            "Twelve high-trending reads gathered across Hacker News, Wikipedia Most Read, independent journals, and science and culture publications worldwide."
        )

    if not items:
        print("ERROR: No live trending articles could be fetched.", file=sys.stderr)
        sys.exit(1)

    publish_datetime = now_utc.strftime("%Y-%m-%d %H:%M:%S UTC")
    filename = f"edition_{edition_num:03d}.md"
    entry_content = build_edition_markdown(
        edition_num, edition_title, lead_note, items, publish_datetime
    )

    compact_items = [
        {
            "title": it["title"],
            "url": it["url"],
            "domain": it["domain"],
            "category": it["category"],
            "summary": it["summary"],
        }
        for it in items
    ]

    entry_meta = {
        "chapter": edition_num,
        "filename": filename,
        "url": "",
        "gist_url": f"https://gist.github.com/{gist_id}#{filename}" if gist_id else "",
        "chapter_name": edition_title,
        "published_date": publish_datetime,
        "items": compact_items,
    }

    base_catalog_meta = {
        "novel_title": "The World Frontpage",
        "genre": "Trending Web",
        "subgenre": "Trending Web",
        "difficulty": "mixed",
        "update_frequency": "Updated daily",
        "last_updated": publish_datetime,
        "completed": False,
    }

    trending_snapshot = json.dumps(
        {
            "edition": edition_num,
            "date": date_str,
            "title": edition_title,
            "updatedAt": publish_datetime,
            "items": compact_items,
        },
        indent=2,
        ensure_ascii=False,
    )

    publish_entry_and_sync_catalog(
        docs_dir=DOCS_DIR,
        public_docs_dir=PUBLIC_DOCS_DIR,
        file_prefix="edition_",
        filename=filename,
        entry_content=entry_content,
        entry_meta=entry_meta,
        base_catalog_meta=base_catalog_meta,
        gist=gist,
        gist_id=gist_id,
        gist_description=f"The World Frontpage - {edition_num} Daily Trending Web Editions",
        parse_gist_file_fn=parse_gist_edition,
        ensure_ascii=False,
        extra_gist_files={"trending_latest.json": trending_snapshot},
        config_key="world_frontpage",
        root_dir=ROOT_DIR,
    )
    print(f"✓ Published The World Frontpage Edition #{edition_num} ({len(compact_items)} links)")


if __name__ == "__main__":
    main()
