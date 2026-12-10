#!/usr/bin/env python3
"""
Daily Newspaper Editorial Generator (The Morning Editorial)
Generates one contextual newspaper editorial per day giving historical and
institutional background to current events, publishing to Gist + docs/morning-editorial/.
"""

import os
import random
import sys
import urllib.request
import xml.etree.ElementTree as ET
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
DOCS_DIR = ROOT_DIR / "docs" / "morning-editorial"
PUBLIC_DOCS_DIR = ROOT_DIR / "public" / "docs" / "morning-editorial"
PROMPTS_DIR = SCRIPTS_DIR / "prompts"
TOPICS_FILE = SCRIPTS_DIR / "topics.json"


def fetch_headline_context() -> str:
    feeds = [
        "https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en",
        "https://feeds.bbci.co.uk/news/world/rss.xml",
    ]
    headlines = []
    for url in feeds:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "mockpoet-editorial/1.0"})
            with urllib.request.urlopen(req, timeout=8) as resp:
                xml_text = resp.read().decode("utf-8", errors="replace")
            root = ET.fromstring(xml_text)
            for item in root.findall(".//item")[:4]:
                title = (item.findtext("title") or "").strip()
                if title:
                    headlines.append(f"- {title}")
            if headlines:
                break
        except Exception:
            continue
    return "\n".join(headlines[:5]) if headlines else "- Focus on durable civic, environmental, and institutional context."


def extract_title(text: str) -> str:
    for line in (text or "").strip().splitlines():
        s = line.strip()
        if s.startswith("# "):
            return s[2:].strip()
    return f"Editorial {datetime.now().strftime('%Y-%m-%d')}"


def parse_gist_editorial(filename, content, raw_url, gist_url):
    try:
        num = int(filename.replace("editorial_", "").replace(".md", ""))
    except ValueError:
        return None
    item = {
        "chapter": num,
        "filename": filename,
        "url": raw_url,
        "gist_url": gist_url,
        "chapter_name": extract_title(content),
    }
    for line in reversed(content.splitlines()[-5:]):
        if line.startswith("<!-- Published: ") and line.endswith(" -->"):
            item["published_date"] = line.replace("<!-- Published: ", "").replace(" -->", "").strip()
        if line.startswith("<!-- Topic: ") and line.endswith(" -->"):
            item["topic"] = line.replace("<!-- Topic: ", "").replace(" -->", "").strip()
    return item


def main():
    api_key = require_gemini_key()

    gist, gist_id, editorial_num, _ = resolve_gist_and_next_number(
        docs_dir=DOCS_DIR,
        file_prefix="editorial_",
        gist_env_var="MORNING_EDITORIAL_GIST_ID",
        gist_description="The Morning Editorial - Daily Newspaper Context",
    )

    beats = (load_json_file(TOPICS_FILE) or {}).get("beats") or [
        {"topic": "Civic Infrastructure", "angle": "How public systems shape everyday resilience"}
    ]
    chosen = random.choice(beats)
    headline_context = fetch_headline_context()

    template = load_text(PROMPTS_DIR / "editorial_prompt.txt")
    prompt = template.format(
        topic=chosen["topic"],
        angle=chosen["angle"],
        headline_context=headline_context,
    )
    editorial_text = generate_text_with_gemini(api_key, prompt, preferred_model=GEMINI_MODEL)

    filename = f"editorial_{editorial_num:03d}.md"
    publish_datetime = datetime.now().strftime("%Y-%m-%d %H:%M:%S UTC")
    full_content = (
        f"{editorial_text}\n\n"
        f"<!-- Topic: {chosen['topic']} -->\n"
        f"<!-- Published: {publish_datetime} -->"
    )

    entry_meta = {
        "chapter": editorial_num,
        "filename": filename,
        "url": "",
        "gist_url": f"https://gist.github.com/{gist_id}#{filename}" if gist_id else "",
        "chapter_name": extract_title(editorial_text),
        "topic": chosen["topic"],
        "published_date": publish_datetime,
    }

    base_catalog_meta = {
        "novel_title": "The Morning Editorial",
        "genre": "Editorial",
        "subgenre": "Newspaper Editorial & Context",
        "difficulty": "medium",
        "update_frequency": "Updated daily",
        "last_updated": publish_datetime,
        "completed": False,
    }

    publish_entry_and_sync_catalog(
        docs_dir=DOCS_DIR,
        public_docs_dir=PUBLIC_DOCS_DIR,
        file_prefix="editorial_",
        filename=filename,
        entry_content=full_content,
        entry_meta=entry_meta,
        base_catalog_meta=base_catalog_meta,
        gist=gist,
        gist_id=gist_id,
        gist_description=f"The Morning Editorial - {editorial_num} Editorials",
        parse_gist_file_fn=parse_gist_editorial,
        config_key="morning_editorial",
        root_dir=ROOT_DIR,
    )
    print(f"✓ Daily editorial #{editorial_num} ({chosen['topic']}) complete!")


if __name__ == "__main__":
    main()
