#!/usr/bin/env python3
"""
Twitter/X Poem Bot
Generates a short poem (< 280 characters) in one of 100 literary forms using Gemini 4 Hydrogen
and posts it via X API v2 using OAuth 1.0a User Context.
"""

import json
import os
import random
import sys
import uuid
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import format_datetime
from pathlib import Path

from google import genai
import tweepy

GEMINI_API_KEY = (os.environ.get("GEMINI_API_KEY") or "").strip()
GEMINI_MODEL = (os.environ.get("GEMINI_MODEL") or "gemini-4-hydrogen").strip()

TWITTER_API_KEY = (os.environ.get("TWITTER_API_KEY") or "").strip()
TWITTER_API_SECRET = (os.environ.get("TWITTER_API_SECRET") or "").strip()
TWITTER_ACCESS_TOKEN = (os.environ.get("TWITTER_ACCESS_TOKEN") or "").strip()
TWITTER_ACCESS_TOKEN_SECRET = (os.environ.get("TWITTER_ACCESS_TOKEN_SECRET") or "").strip()

SCRIPTS_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPTS_DIR.parent.parent
PROMPTS_DIR = SCRIPTS_DIR / "prompts"
POETRY_TYPES_FILE = SCRIPTS_DIR / "poetry_types.json"
CONFIG_FILE = SCRIPTS_DIR / "config.json"
RSS_FILE = ROOT_DIR / "public" / "twitter-poems-rss.xml"
SITE_URL = os.environ.get("SITE_URL", "https://pappater.github.io/mockpoet/")

TWITTER_CHAR_LIMIT = 280
MAX_RSS_ITEMS = 30


def load_file(filepath):
    try:
        return Path(filepath).read_text(encoding="utf-8")
    except FileNotFoundError:
        return None


def load_json(filepath):
    try:
        return json.loads(Path(filepath).read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return None


def select_random_poetry_type():
    poetry_types_data = load_json(POETRY_TYPES_FILE)
    if not poetry_types_data or not poetry_types_data.get("poetry_types"):
        print("ERROR: Could not load poetry types list from poetry_types.json")
        sys.exit(1)

    selected = random.choice(poetry_types_data["poetry_types"])
    print(f"Selected poetry type: {selected}")
    return selected


def generate_poem(poetry_type, max_attempts=5):
    import time

    client = genai.Client(api_key=GEMINI_API_KEY)
    template = load_file(PROMPTS_DIR / "poem_prompt.txt")
    if not template:
        print("ERROR: Missing prompts/poem_prompt.txt")
        sys.exit(1)
    prompt = template.format(poetry_type=poetry_type)

    candidates = []
    for m in [GEMINI_MODEL, "gemini-4-hydrogen", "gemini-3.5-flash-lite", "gemini-2.5-flash"]:
        if m and m not in candidates:
            candidates.append(m)

    last_errors = []
    for model_name in candidates:
        for transient_retry in range(2):
            try:
                poem_text = ""
                for attempt in range(1, max_attempts + 1):
                    print(f"Generating poem in style '{poetry_type}' with {model_name} (attempt {attempt}/{max_attempts})...")
                    response = client.models.generate_content(model=model_name, contents=prompt)
                    poem_text = (getattr(response, "text", None) or "").strip()
                    if not poem_text:
                        continue

                    char_count = len(poem_text)
                    print(f"Generated poem length: {char_count} characters")
                    if char_count <= TWITTER_CHAR_LIMIT:
                        return poem_text

                    print(f"Poem exceeds {TWITTER_CHAR_LIMIT} characters by {char_count - TWITTER_CHAR_LIMIT}; retrying...")

                if poem_text:
                    return poem_text[: TWITTER_CHAR_LIMIT - 3].rstrip() + "..."
                last_errors.append(f"{model_name}: empty response text")
                break
            except Exception as exc:
                msg = str(exc).upper()
                is_transient = ("503" in msg or "UNAVAILABLE" in msg or "429" in msg) and "404" not in msg
                if is_transient and transient_retry == 0:
                    print(f"WARNING: Model '{model_name}' temporary error ({exc}); retrying in 4s...")
                    time.sleep(4)
                    continue
                last_errors.append(f"{model_name}: {exc}")
                print(f"WARNING: Model '{model_name}' failed ({exc}); trying fallback model...")
                break

    print("ERROR: Failed to generate poem with all Gemini models:\n  - " + "\n  - ".join(last_errors))
    sys.exit(1)


def publish_to_rss_feed(poem_text, poetry_type):
    """Append the generated <280-char poem to public/twitter-poems-rss.xml for zero-cost RSS->X tools like IFTTT."""
    RSS_FILE.parent.mkdir(parents=True, exist_ok=True)
    existing_items = []
    if RSS_FILE.exists():
        try:
            tree = ET.parse(RSS_FILE)
            channel = tree.getroot().find("channel")
            if channel is not None:
                for item in channel.findall("item"):
                    existing_items.append({
                        "title": (item.findtext("title") or "").strip(),
                        "description": (item.findtext("description") or "").strip(),
                        "link": (item.findtext("link") or SITE_URL).strip(),
                        "guid": (item.findtext("guid") or str(uuid.uuid4())).strip(),
                        "pubDate": (item.findtext("pubDate") or "").strip(),
                    })
        except Exception:
            existing_items = []

    now_rfc = format_datetime(datetime.now(timezone.utc))
    first_line = next((ln.strip() for ln in poem_text.splitlines() if ln.strip()), poetry_type)
    new_item = {
        "title": f"{poetry_type}: {first_line[:60]}",
        "description": poem_text,
        "link": f"{SITE_URL.rstrip('/')}/?source=rss-poem#{uuid.uuid4().hex[:8]}",
        "guid": f"mockpoet-poem-{uuid.uuid4().hex}",
        "pubDate": now_rfc,
    }
    items = [new_item] + existing_items[: MAX_RSS_ITEMS - 1]

    rss = ET.Element("rss", version="2.0")
    channel = ET.SubElement(rss, "channel")
    ET.SubElement(channel, "title").text = "mockpoet · Short Poems for X & RSS"
    ET.SubElement(channel, "link").text = SITE_URL
    ET.SubElement(channel, "description").text = "Short literary poems (under 280 characters) generated by mockpoet."
    ET.SubElement(channel, "lastBuildDate").text = now_rfc

    for it in items:
        el = ET.SubElement(channel, "item")
        ET.SubElement(el, "title").text = it["title"]
        ET.SubElement(el, "link").text = it["link"]
        ET.SubElement(el, "guid", isPermaLink="false").text = it["guid"]
        ET.SubElement(el, "pubDate").text = it["pubDate"]
        ET.SubElement(el, "description").text = it["description"]

    ET.indent(rss, space="  ")
    RSS_FILE.write_text('<?xml version="1.0" encoding="UTF-8"?>\n' + ET.tostring(rss, encoding="unicode"), encoding="utf-8")
    print(f"✓ Published poem to free RSS feed: {RSS_FILE.relative_to(ROOT_DIR)}")


def post_to_twitter(poem_text):
    if not all([TWITTER_API_KEY, TWITTER_API_SECRET, TWITTER_ACCESS_TOKEN, TWITTER_ACCESS_TOKEN_SECRET]):
        print("INFO: X API keys not fully configured; poem saved to RSS feed only.")
        return

    try:
        # Use strict OAuth 1.0a User Context (do not attach app-only bearer_token for write endpoints)
        client = tweepy.Client(
            consumer_key=TWITTER_API_KEY,
            consumer_secret=TWITTER_API_SECRET,
            access_token=TWITTER_ACCESS_TOKEN,
            access_token_secret=TWITTER_ACCESS_TOKEN_SECRET,
        )

        print(f"\nPosting to X ({len(poem_text)} characters):")
        print("-" * 60)
        print(poem_text)
        print("-" * 60)

        response = client.create_tweet(text=poem_text)
        tweet_id = response.data["id"]
        print("✓ Successfully posted to X!")
        print(f"  Tweet ID: {tweet_id}")
        print(f"  View at: https://x.com/i/web/status/{tweet_id}")
    except tweepy.Unauthorized as exc:
        print(
            f"WARNING 401 Unauthorized on direct X API: {exc}\n"
            "Fix: Verify TWITTER_API_KEY, TWITTER_API_SECRET, TWITTER_ACCESS_TOKEN, and "
            "TWITTER_ACCESS_TOKEN_SECRET belong to the same X App and regenerate Access Tokens."
        )
    except tweepy.Forbidden as exc:
        print(
            f"WARNING 403 Forbidden on direct X API: {exc}\n"
            "Fix: Set X App permissions to 'Read and write' and regenerate Access Token & Secret."
        )
    except tweepy.TooManyRequests as exc:
        print(
            f"WARNING 429 Rate Limited on direct X API: {exc}\n"
            "Poem remains available in the free RSS feed."
        )
    except Exception as exc:
        msg = str(exc)
        if "402" in msg or "Payment Required" in msg or "credits depleted" in msg.lower():
            print(
                "WARNING: Direct X API returned 402 Payment Required (credits depleted).\n"
                "X now charges prepaid pay-per-use credits for direct developer API writes.\n"
                "FREE WORKAROUND: Poem was saved to public/twitter-poems-rss.xml — connect IFTTT's free "
                "'RSS Feed -> X (Post a tweet)' applet to your GitHub Pages RSS feed URL (or your Tumblr RSS) to post for $0."
            )
            return
        print(f"WARNING: Direct X API post skipped due to error: {exc}")


def main():
    if not GEMINI_API_KEY:
        print(
            "ERROR: Missing required secret: GEMINI_API_KEY. "
            "Add it in GitHub Repository Settings -> Secrets and variables -> Actions."
        )
        sys.exit(1)

    print("=" * 60)
    print("Twitter/X Poem Bot")
    print("=" * 60)

    config_data = load_json(CONFIG_FILE)
    if config_data:
        print(f"Configuration: {config_data.get('note', 'Default settings')}")

    poetry_type = select_random_poetry_type()
    poem_text = generate_poem(poetry_type)
    publish_to_rss_feed(poem_text, poetry_type)
    post_to_twitter(poem_text)


if __name__ == "__main__":
    main()
