#!/usr/bin/env python3
"""
Fetches, filters, and curates an engaging, strictly 24-hour live news stream
across Tamil Nadu, India, and the World from dozens of diverse publications
(newspapers, business, tech, science, engineering, public feeds) and publishes
`live-news.json` directly to a dedicated public GitHub Gist.

- Strictly 24-hour rolling posts only.
- Strictly zero entertainment, cinema, celebrity gossip, or sports hype.
- Per-source caps so no single outlet ever dominates the feed.
"""

from __future__ import annotations

import email.utils
import html as _html
import json
import os
import re
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Dict, List, Optional, Tuple

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT_DIR / "scripts"))

from gist_sync_helper import (  # noqa: E402
    _lookup_config_gist_id,
    load_text,
    sanitize_gist_files,
    save_text,
)

USER_AGENT = "mockpoet-news-wire/2.0 (+https://pappater.github.io/mockpoet/)"
IST_OFFSET = timezone(timedelta(hours=5, minutes=30))
MAX_ITEM_AGE_HOURS = 24
MAX_ITEMS_PER_SOURCE = 3
MAX_TOTAL_ITEMS = 45

REGION_LIMITS = {
    "tamilNadu": 18,
    "india": 14,
    "world": 14,
}

# Diverse multi-source feeds (Tamil Nadu prioritized + India + World/Tech/Business/Science)
RSS_FEEDS: List[Dict[str, str]] = [
    # Tamil Nadu — multi-outlet Google News 24h + The Hindu regional + New Indian Express
    {
        "key": "gnews_tn_broad",
        "region": "tamilNadu",
        "sourceName": "Tamil Nadu Press",
        "isAggregator": "1",
        "defaultTopic": "civic",
        "url": "https://news.google.com/rss/search?q=Tamil+Nadu+OR+Chennai+OR+Coimbatore+OR+Madurai+when:1d&hl=en-IN&gl=IN&ceid=IN:en",
    },
    {
        "key": "gnews_tn_industry",
        "region": "tamilNadu",
        "sourceName": "Tamil Nadu Business & Tech",
        "isAggregator": "1",
        "defaultTopic": "business",
        "url": "https://news.google.com/rss/search?q=(Chennai+OR+Coimbatore+OR+Hosur+OR+Thoothukudi)+(tech+OR+factory+OR+port+OR+metro+OR+ISRO+OR+investment)+when:1d&hl=en-IN&gl=IN&ceid=IN:en",
    },
    {
        "key": "thehindu_tn",
        "region": "tamilNadu",
        "sourceName": "The Hindu · Tamil Nadu",
        "defaultTopic": "civic",
        "url": "https://www.thehindu.com/news/national/tamil-nadu/feeder/default.rss",
    },
    {
        "key": "thehindu_chennai",
        "region": "tamilNadu",
        "sourceName": "The Hindu · Chennai",
        "defaultTopic": "civic",
        "url": "https://www.thehindu.com/news/cities/chennai/feeder/default.rss",
    },
    {
        "key": "thehindu_coimbatore",
        "region": "tamilNadu",
        "sourceName": "The Hindu · Coimbatore",
        "defaultTopic": "civic",
        "url": "https://www.thehindu.com/news/cities/Coimbatore/feeder/default.rss",
    },
    {
        "key": "nie_tn",
        "region": "tamilNadu",
        "sourceName": "New Indian Express",
        "isAggregator": "1",
        "defaultTopic": "civic",
        "url": "https://news.google.com/rss/search?q=site:newindianexpress.com+(Tamil+Nadu+OR+Chennai+OR+Coimbatore)+when:1d&hl=en-IN&gl=IN&ceid=IN:en",
    },
    # India — National, Policy, Economy, Science
    {
        "key": "gnews_india_econ_sci",
        "region": "india",
        "sourceName": "India Press",
        "isAggregator": "1",
        "defaultTopic": "business",
        "url": "https://news.google.com/rss/search?q=India+(economy+OR+RBI+OR+ISRO+OR+semiconductor+OR+science+OR+energy)+when:1d&hl=en-IN&gl=IN&ceid=IN:en",
    },
    {
        "key": "thehindu_india",
        "region": "india",
        "sourceName": "The Hindu",
        "defaultTopic": "civic",
        "url": "https://www.thehindu.com/news/national/feeder/default.rss",
    },
    {
        "key": "businessline_india",
        "region": "india",
        "sourceName": "BusinessLine",
        "defaultTopic": "business",
        "url": "https://www.thehindubusinessline.com/news/feeder/default.rss",
    },
    {
        "key": "thehindu_scitech",
        "region": "india",
        "sourceName": "The Hindu · Sci-Tech",
        "defaultTopic": "science",
        "url": "https://www.thehindu.com/sci-tech/feeder/default.rss",
    },
    # World — Global Affairs, Business, Tech, Science
    {
        "key": "bbc_world",
        "region": "world",
        "sourceName": "BBC News",
        "defaultTopic": "civic",
        "url": "https://feeds.bbci.co.uk/news/world/rss.xml",
    },
    {
        "key": "bbc_business",
        "region": "world",
        "sourceName": "BBC Business",
        "defaultTopic": "business",
        "url": "https://feeds.bbci.co.uk/news/business/rss.xml",
    },
    {
        "key": "bbc_science",
        "region": "world",
        "sourceName": "BBC Science",
        "defaultTopic": "science",
        "url": "https://feeds.bbci.co.uk/news/science_and_environment/rss.xml",
    },
    {
        "key": "ars_tech",
        "region": "world",
        "sourceName": "Ars Technica",
        "defaultTopic": "tech",
        "url": "https://feeds.arstechnica.com/arstechnica/index",
    },
    {
        "key": "gnews_world_tech",
        "region": "world",
        "sourceName": "Global Tech & Science",
        "isAggregator": "1",
        "defaultTopic": "tech",
        "url": "https://news.google.com/rss/search?q=(semiconductor+OR+artificial+intelligence+OR+climate+OR+physics+OR+energy)+when:1d&hl=en-US&gl=US&ceid=US:en",
    },
]

NOISE_PATTERN = re.compile(
    r"\b("
    r"kollywood|bollywood|hollywood|tollywood|mollywood|cinema|movie|movies|film|"
    r"films|actor|actress|filmmaker|trailer|teaser|box office|ott release|"
    r"netflix|prime video|hotstar|zee5|sonyliv|celebrity|paparazzi|red carpet|"
    r"bigg boss|reality show|tv show|serial|soap opera|web series|webseries|"
    r"music video|album launch|soundtrack|grammy|oscar|oscars|emmy|cannes|"
    r"k-?pop|concert tour|fan club|star kid|wedding photos|divorce|dating rumour|"
    r"gossip|rumour|rumor|horoscope|astrology|zodiac|tarot|vaastu|"
    r"fashion week|beauty pageant|miss world|miss universe|makeup|"
    r"viral video|meme|memes|influencer|youtuber|instagram reel|tiktok|"
    r"sponsored|advertorial|shopping deal|coupon|black friday|amazon sale|"
    r"dream11|fantasy cricket|ipl auction|ipl live|t20|test match|odi series|"
    r"you won't believe|shocking truth|jaw-dropping"
    r")\b",
    re.IGNORECASE,
)

TOPIC_RULES: List[Tuple[str, re.Pattern]] = [
    (
        "science",
        re.compile(
            r"\b(isro|nasa|space|rocket|satellite|moon|mars|orbit|quantum|genome|dna|"
            r"climate|monsoon|cyclone|reservoir|glacier|ecology|wildlife|conservation|"
            r"research|study finds|scientists|physics|biology|vaccine|hospital|medical|"
            r"astronomy|telescope|solar flare|ocean|wetland|forest|tiger|elephant)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "tech",
        re.compile(
            r"\b(ai|artificial intelligence|software|semiconductor|chip|chips|fab|"
            r"cyber|cloud|linux|open[- ]source|data centre|data center|telecom|5g|6g|"
            r"broadband|startup|saas|robotics|ev battery|electric vehicle|digital public|"
            r"upi|gpu|compute|algorithm|browser|encryption|developer|llm|model)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "business",
        re.compile(
            r"\b(economy|economic|rbi|inflation|gdp|export|exports|import|trade|tariff|"
            r"port|shipping|industrial|manufacturing|msme|investment|mou|factory|plant|"
            r"rupee|fiscal|tax|gst|budget|banking|credit|fdi|agriculture|crop|msp|textile|"
            r"handloom|auto sector|market|stock|bond|pharma|acquisition|pharma)\b",
            re.IGNORECASE,
        ),
    ),
]


def clean_text(raw: str) -> str:
    text = re.sub(r"<[^>]+>", " ", str(raw or ""))
    text = _html.unescape(text)
    text = re.sub(r"\[([^\]]+)\]\((https?://[^)]+)\)", r"\1", text)
    text = re.sub(r"https?://\S+", "", text)
    text = re.sub(r"\bwww\.[A-Za-z0-9\-._~:/?#\[\]@!$&'()*+,;=%]+", "", text)
    text = re.sub(r"\s{2,}", " ", text).strip()
    return text


def is_entertainment_or_noise(title: str, summary: str = "") -> bool:
    combined = f"{title or ''} {summary or ''}".strip()
    if not combined:
        return True
    return bool(NOISE_PATTERN.search(combined))


def classify_topic(title: str, summary: str, default_topic: str = "civic") -> str:
    combined = f"{title or ''} {summary or ''}"
    for topic, pattern in TOPIC_RULES:
        if pattern.search(combined):
            return topic
    return default_topic if default_topic in ("civic", "business", "tech", "science") else "civic"


def parse_pub_date(raw_date: str, fallback_dt: datetime) -> datetime:
    text = str(raw_date or "").strip()
    if not text:
        return fallback_dt
    try:
        dt = email.utils.parsedate_to_datetime(text)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except Exception:
        pass
    try:
        iso = text.replace("Z", "+00:00")
        dt = datetime.fromisoformat(iso)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except Exception:
        return fallback_dt


def safe_http_url(url: str) -> str:
    clean = str(url or "").strip()
    if clean.startswith(("http://", "https://")):
        return clean
    return ""


def domain_label(url: str, fallback: str = "News Desk") -> str:
    try:
        host = urllib.parse.urlparse(url).netloc.lower()
        host = re.sub(r"^www\.", "", host)
        mapping = {
            "thehindu.com": "The Hindu",
            "thehindubusinessline.com": "BusinessLine",
            "newindianexpress.com": "New Indian Express",
            "dtnext.in": "DT Next",
            "thenewsminute.com": "The News Minute",
            "indianexpress.com": "Indian Express",
            "livemint.com": "Mint",
            "economictimes.indiatimes.com": "Economic Times",
            "bbc.co.uk": "BBC News",
            "bbc.com": "BBC News",
            "arstechnica.com": "Ars Technica",
            "dev.to": "DEV Community",
            "news.ycombinator.com": "Hacker News",
        }
        return mapping.get(host, host or fallback)
    except Exception:
        return fallback


def split_aggregator_title(raw_title: str, default_source: str) -> Tuple[str, str]:
    cleaned = clean_text(raw_title)
    parts = cleaned.rsplit(" - ", 1)
    if len(parts) == 2 and 2 <= len(parts[1].strip()) <= 48:
        return parts[0].strip(), parts[1].strip()
    return cleaned, default_source


def normalize_headline_key(headline: str) -> str:
    words = re.findall(r"[a-z0-9]+", (headline or "").lower())
    return " ".join(words[:10])


def trim_summary(summary: str, headline: str) -> str:
    clean = clean_text(summary)
    headline_clean = clean_text(headline)
    if not clean:
        return ""
    if clean.lower() == headline_clean.lower() or clean.lower().startswith(headline_clean[:40].lower()):
        return ""
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", clean) if s.strip()]
    if not sentences:
        return clean[:220]
    joined = " ".join(sentences[:2])
    if len(joined) > 240:
        joined = joined[:237].rstrip(" ,;:-") + "..."
    return joined


def fetch_rss_feed(feed_cfg: Dict[str, str], now_utc: datetime) -> List[dict]:
    url = feed_cfg["url"]
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    items: List[dict] = []
    cutoff = now_utc - timedelta(hours=MAX_ITEM_AGE_HOURS)
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            raw_xml = resp.read()
        root = ET.fromstring(raw_xml)
    except Exception as exc:
        print(f"WARNING: Could not fetch RSS feed {feed_cfg['key']}: {exc}")
        return items

    nodes = root.findall(".//item")
    is_atom = False
    if not nodes:
        nodes = root.findall(".//{http://www.w3.org/2005/Atom}entry")
        is_atom = True

    is_aggregator = bool(feed_cfg.get("isAggregator"))
    for node in nodes[:25]:
        if is_atom:
            ns = "{http://www.w3.org/2005/Atom}"
            raw_title = node.findtext(f"{ns}title") or ""
            raw_desc = node.findtext(f"{ns}summary") or node.findtext(f"{ns}content") or ""
            raw_pub = node.findtext(f"{ns}updated") or node.findtext(f"{ns}published") or ""
            link_el = node.find(f"{ns}link")
            raw_link = (link_el.attrib.get("href") if link_el is not None else "") or ""
        else:
            raw_title = node.findtext("title") or ""
            raw_desc = node.findtext("description") or ""
            raw_pub = node.findtext("pubDate") or node.findtext("{http://purl.org/dc/elements/1.1/}date") or ""
            raw_link = node.findtext("link") or ""

        link = safe_http_url(raw_link)
        if not link:
            continue

        source_node_name = clean_text(node.findtext("source") or "")
        if is_aggregator:
            headline, extracted_source = split_aggregator_title(raw_title, feed_cfg["sourceName"])
            source_name = source_node_name or extracted_source
            summary = ""
        else:
            headline = clean_text(raw_title)
            source_name = source_node_name or feed_cfg["sourceName"] or domain_label(link)
            summary = trim_summary(raw_desc, headline)

        if not headline or is_entertainment_or_noise(headline, summary):
            continue

        pub_dt = parse_pub_date(raw_pub, now_utc - timedelta(hours=48))
        if pub_dt < cutoff or pub_dt > now_utc + timedelta(minutes=15):
            continue

        topic = classify_topic(headline, summary, feed_cfg.get("defaultTopic", "civic"))
        items.append(
            {
                "id": f"{feed_cfg['key']}-{abs(hash(link)) % 10**8}",
                "region": feed_cfg["region"],
                "topic": topic,
                "headline": headline,
                "summary": summary,
                "sourceName": source_name,
                "sourceUrl": link,
                "publishedAt": pub_dt.isoformat(),
                "_sortTs": pub_dt.timestamp(),
            }
        )
    return items


def fetch_hn_24h(now_utc: datetime) -> List[dict]:
    cutoff_ts = int((now_utc - timedelta(hours=MAX_ITEM_AGE_HOURS)).timestamp())
    url = (
        "https://hn.algolia.com/api/v1/search_by_date"
        f"?tags=story&numericFilters=points>35,created_at_i>{cutoff_ts}&hitsPerPage=12"
    )
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    out: List[dict] = []
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            data = json.loads(resp.read().decode("utf-8", errors="replace"))
        for hit in data.get("hits") or []:
            headline = clean_text(hit.get("title") or "")
            link = safe_http_url(hit.get("url") or "")
            if not headline or not link or is_entertainment_or_noise(headline):
                continue
            pub_dt = parse_pub_date(hit.get("created_at") or "", now_utc)
            host = domain_label(link, "Hacker News")
            pts = int(hit.get("points") or 0)
            cmts = int(hit.get("num_comments") or 0)
            out.append(
                {
                    "id": f"hn-{hit.get('objectID')}",
                    "region": "world",
                    "topic": classify_topic(headline, "", "tech"),
                    "headline": headline,
                    "summary": f"{pts} points · {cmts} comments on Hacker News ({host}).",
                    "sourceName": host,
                    "sourceUrl": link,
                    "publishedAt": pub_dt.isoformat(),
                    "_sortTs": pub_dt.timestamp(),
                }
            )
    except Exception as exc:
        print(f"WARNING: Could not fetch HN 24h stories: {exc}")
    return out


def fetch_devto_24h(now_utc: datetime) -> List[dict]:
    url = "https://dev.to/api/articles?top=1&per_page=8"
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    out: List[dict] = []
    cutoff = now_utc - timedelta(hours=MAX_ITEM_AGE_HOURS)
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            rows = json.loads(resp.read().decode("utf-8", errors="replace"))
        for row in rows if isinstance(rows, list) else []:
            headline = clean_text(row.get("title") or "")
            link = safe_http_url(row.get("url") or "")
            summary = trim_summary(row.get("description") or "", headline)
            if not headline or not link or is_entertainment_or_noise(headline, summary):
                continue
            pub_dt = parse_pub_date(row.get("published_at") or "", now_utc)
            if pub_dt < cutoff:
                continue
            out.append(
                {
                    "id": f"devto-{row.get('id')}",
                    "region": "world",
                    "topic": "tech",
                    "headline": headline,
                    "summary": summary,
                    "sourceName": "DEV Community",
                    "sourceUrl": link,
                    "publishedAt": pub_dt.isoformat(),
                    "_sortTs": pub_dt.timestamp(),
                }
            )
    except Exception as exc:
        print(f"WARNING: Could not fetch DEV.to stories: {exc}")
    return out


def fetch_spaceflight_news(now_utc: datetime) -> List[dict]:
    url = "https://api.spaceflightnewsapi.net/v4/articles/?limit=5"
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    out: List[dict] = []
    cutoff = now_utc - timedelta(hours=MAX_ITEM_AGE_HOURS)
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            payload = json.loads(resp.read().decode("utf-8", errors="replace"))
        for row in (payload.get("results") or [])[:4]:
            headline = clean_text(row.get("title") or "")
            link = safe_http_url(row.get("url") or "")
            summary = trim_summary(row.get("summary") or "", headline)
            if not headline or not link or is_entertainment_or_noise(headline, summary):
                continue
            pub_dt = parse_pub_date(row.get("published_at") or "", now_utc)
            if pub_dt < cutoff:
                continue
            out.append(
                {
                    "id": f"snapi-{row.get('id', abs(hash(link)) % 10**8)}",
                    "region": "world",
                    "topic": "science",
                    "headline": headline,
                    "summary": summary,
                    "sourceName": clean_text(row.get("news_site") or "Spaceflight News"),
                    "sourceUrl": link,
                    "publishedAt": pub_dt.isoformat(),
                    "_sortTs": pub_dt.timestamp(),
                }
            )
    except Exception as exc:
        print(f"WARNING: Could not fetch Spaceflight News API: {exc}")
    return out


def deduplicate_and_cap(items: List[dict], region_limits: Dict[str, int]) -> List[dict]:
    seen_urls = set()
    seen_titles = set()
    source_counts: Dict[str, int] = {}
    region_counts: Dict[str, int] = {k: 0 for k in region_limits}

    # Strictly chronological newest-first stream while maintaining per-source diversity
    sorted_items = sorted(items, key=lambda x: x.get("_sortTs", 0.0), reverse=True)
    ordered: List[dict] = []

    for item in sorted_items:
        if len(ordered) >= MAX_TOTAL_ITEMS:
            break
        region = item.get("region")
        if region not in region_counts:
            continue
        if region_counts[region] >= region_limits[region]:
            continue

        src_key = (item.get("sourceName") or "news").strip().lower()
        if source_counts.get(src_key, 0) >= MAX_ITEMS_PER_SOURCE:
            continue

        url_key = item.get("sourceUrl", "").split("?")[0].rstrip("/").lower()
        title_key = normalize_headline_key(item.get("headline", ""))
        if not title_key or url_key in seen_urls or title_key in seen_titles:
            continue

        seen_urls.add(url_key)
        seen_titles.add(title_key)
        source_counts[src_key] = source_counts.get(src_key, 0) + 1
        region_counts[region] += 1
        clean_entry = {k: v for k, v in item.items() if not k.startswith("_")}
        ordered.append(clean_entry)

    return ordered


def _configured_news_wire_gist_id() -> str:
    return (
        (os.environ.get("NEWS_WIRE_GIST_ID") or "").strip()
        or _lookup_config_gist_id(ROOT_DIR, "", config_key="newsWire")
    )


def _fetch_existing_live_news_payload(gist_id: str) -> Optional[dict]:
    if not gist_id:
        return None
    raw_url = f"https://gist.githubusercontent.com/pappater/{gist_id}/raw/live-news.json"
    req = urllib.request.Request(raw_url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            data = json.loads(resp.read().decode("utf-8", errors="replace"))
            return data if isinstance(data, dict) else None
    except Exception:
        return None


def _item_signature_list(items: List[dict]) -> List[Tuple[str, str, str, str]]:
    return [
        (
            str(it.get("id") or ""),
            str(it.get("headline") or ""),
            str(it.get("summary") or ""),
            str(it.get("topic") or ""),
        )
        for it in (items or [])
    ]


def optionally_polish_with_gemini(
    items: List[dict],
    existing_items_by_id: Optional[Dict[str, dict]] = None,
) -> List[dict]:
    api_key = (os.environ.get("GEMINI_API_KEY") or "").strip()
    if not items:
        return items

    cached_map = existing_items_by_id or {}
    reused: Dict[str, dict] = {}
    to_polish: List[dict] = []

    for it in items:
        item_id = str(it.get("id") or "")
        prev = cached_map.get(item_id)
        if (
            prev
            and prev.get("headline") == it.get("headline")
            and len(clean_text(prev.get("summary") or "")) >= 18
        ):
            merged = dict(it)
            merged["summary"] = clean_text(prev["summary"])
            prev_topic = str(prev.get("topic") or "").strip().lower()
            if prev_topic in ("civic", "business", "tech", "science"):
                merged["topic"] = prev_topic
            reused[item_id] = merged
        else:
            to_polish.append(it)

    if not api_key or not to_polish:
        if reused and not to_polish:
            print("INFO: Reused existing polished summaries for all curated items; skipping Gemini call.")
        return [reused.get(str(it.get("id") or ""), it) for it in items]

    try:
        from gist_sync_helper import generate_text_with_gemini

        compact_input = [
            {
                "id": it["id"],
                "region": it["region"],
                "headline": it["headline"],
                "summary": it["summary"],
            }
            for it in to_polish
        ]
        prompt = (
            "You are curating 'The Quiet Wire', a sharp, live 24-hour Twitter-like awareness feed.\n"
            "Write a crisp 1-sentence take (`summary`, under 24 words) ONLY adding useful context beyond the headline "
            "(never repeat the headline). Also verify `topic` is one of: civic, business, tech, science.\n"
            "Return STRICT valid JSON array matching `[{\"id\": \"...\", \"topic\": \"...\", \"summary\": \"...\"}]`.\n\n"
            f"ITEMS:\n{json.dumps(compact_input, ensure_ascii=False)}"
        )
        raw = generate_text_with_gemini(
            api_key,
            prompt,
            preferred_model=(os.environ.get("GEMINI_MODEL") or "gemini-4-hydrogen").strip(),
        )
        match = re.search(r"\[[\s\S]*\]", raw or "")
        if not match:
            return [reused.get(str(it.get("id") or ""), it) for it in items]
        polished_rows = json.loads(match.group(0))
        by_id = {str(r.get("id")): r for r in polished_rows if isinstance(r, dict)}
        out = []
        for it in items:
            item_id = str(it.get("id") or "")
            if item_id in reused:
                out.append(reused[item_id])
                continue
            patch = by_id.get(item_id)
            updated = dict(it)
            if patch:
                new_summary = clean_text(patch.get("summary") or "")
                new_topic = str(patch.get("topic") or "").strip().lower()
                if len(new_summary) >= 18 and not is_entertainment_or_noise(updated["headline"], new_summary):
                    updated["summary"] = new_summary
                if new_topic in ("civic", "business", "tech", "science"):
                    updated["topic"] = new_topic
            out.append(updated)
        return out
    except Exception as exc:
        print(f"INFO: Keeping raw summaries cleanly (Gemini polish skipped: {exc})")
        return [reused.get(str(it.get("id") or ""), it) for it in items]


def build_live_news_payload(
    now_utc: Optional[datetime] = None,
    allow_gemini: bool = True,
    existing_payload: Optional[dict] = None,
) -> dict:
    now = now_utc or datetime.now(timezone.utc)
    if existing_payload is None:
        existing_payload = _fetch_existing_live_news_payload(_configured_news_wire_gist_id())

    collected: List[dict] = []
    for feed in RSS_FEEDS:
        collected.extend(fetch_rss_feed(feed, now))
    collected.extend(fetch_hn_24h(now))
    collected.extend(fetch_devto_24h(now))
    collected.extend(fetch_spaceflight_news(now))

    curated = deduplicate_and_cap(collected, REGION_LIMITS)
    existing_by_id = {
        str(row.get("id") or ""): row
        for row in ((existing_payload or {}).get("items") or [])
        if isinstance(row, dict) and row.get("id")
    }
    if allow_gemini:
        curated = optionally_polish_with_gemini(curated, existing_items_by_id=existing_by_id)

    counts = {
        "tamilNadu": sum(1 for it in curated if it["region"] == "tamilNadu"),
        "india": sum(1 for it in curated if it["region"] == "india"),
        "world": sum(1 for it in curated if it["region"] == "world"),
    }
    return {
        "title": "The Quiet Wire",
        "subtitle": "Live 24-hour Tamil Nadu, India, and world awareness feed—pulled from diverse publications with zero entertainment noise.",
        "updatedAt": now.isoformat(),
        "updatedAtIst": now.astimezone(IST_OFFSET).strftime("%Y-%m-%d %H:%M IST"),
        "totalItems": len(curated),
        "counts": counts,
        "items": curated,
    }


def _sync_news_wire_gist_id_in_configs(gist_id: str) -> None:
    if not gist_id:
        return
    pattern = re.compile(
        r"(^[ \t]*newsWire:\s*\{[\s\S]*?gist:\s*\{[\s\S]*?\bid:\s*)(['\"])([^'\"]*)(\2)",
        re.MULTILINE,
    )
    for rel_path in ("src/config.js", "config.js"):
        cfg_path = ROOT_DIR / rel_path
        content = load_text(cfg_path)
        if not content:
            continue
        match = pattern.search(content)
        if not match or match.group(3) == gist_id:
            continue
        updated = content[: match.start(3)] + gist_id + content[match.end(3) :]
        save_text(cfg_path, updated)
        print(f"Updated {rel_path} (newsWire.gist.id = {gist_id})")


def publish_live_news_to_gist(payload: dict, existing_payload: Optional[dict] = None) -> Optional[str]:
    gist_token = (os.environ.get("GIST_TOKEN") or "").strip()
    gist_id = _configured_news_wire_gist_id()
    if not gist_token:
        print("INFO: GIST_TOKEN not set; skipping remote Gist upload.")
        return gist_id or None

    if existing_payload and gist_id:
        same_items = _item_signature_list(payload.get("items") or []) == _item_signature_list(
            existing_payload.get("items") or []
        )
        if same_items:
            prev_ts = existing_payload.get("updatedAt")
            try:
                prev_dt = datetime.fromisoformat(str(prev_ts).replace("Z", "+00:00"))
                if datetime.now(timezone.utc) - prev_dt < timedelta(hours=2):
                    print(f"INFO: live-news.json unchanged on Gist {gist_id}; skipping Gist write.")
                    return gist_id
            except Exception:
                pass

    from github import Github

    gh = Github(gist_token)
    body_json = json.dumps(payload, indent=2, ensure_ascii=False)
    files = sanitize_gist_files({"live-news.json": body_json})

    if gist_id:
        gist = gh.get_gist(gist_id)
        gist.edit(
            description="MOCKPOET Quiet Wire — Live 24h Tamil Nadu, India & World Feed",
            files=files,
        )
    else:
        gist = gh.get_user().create_gist(
            public=True,
            files=files,
            description="MOCKPOET Quiet Wire — Live 24h Tamil Nadu, India & World Feed",
        )
        gist_id = gist.id
        print(f"Created live-news Gist automatically: {gist_id}")

    _sync_news_wire_gist_id_in_configs(gist_id)
    print(f"✓ Published live-news.json ({payload.get('totalItems', 0)} items) to Gist {gist_id}")
    return gist_id


def main() -> int:
    existing_payload = _fetch_existing_live_news_payload(_configured_news_wire_gist_id())
    payload = build_live_news_payload(existing_payload=existing_payload)
    if payload["totalItems"] == 0:
        print("WARNING: Fetched 0 live news items; refusing to overwrite Gist with empty feed.")
        return 0
    publish_live_news_to_gist(payload, existing_payload=existing_payload)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
