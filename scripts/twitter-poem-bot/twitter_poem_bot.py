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
PROMPTS_DIR = SCRIPTS_DIR / "prompts"
POETRY_TYPES_FILE = SCRIPTS_DIR / "poetry_types.json"
CONFIG_FILE = SCRIPTS_DIR / "config.json"

TWITTER_CHAR_LIMIT = 280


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
    client = genai.Client(api_key=GEMINI_API_KEY)
    template = load_file(PROMPTS_DIR / "poem_prompt.txt")
    if not template:
        print("ERROR: Missing prompts/poem_prompt.txt")
        sys.exit(1)
    prompt = template.format(poetry_type=poetry_type)

    candidates = []
    for m in [GEMINI_MODEL, "gemini-4-hydrogen", "gemini-2.5-flash", "gemini-2.5-flash-lite"]:
        if m and m not in candidates:
            candidates.append(m)

    last_errors = []
    for model_name in candidates:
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
        except Exception as exc:
            last_errors.append(f"{model_name}: {exc}")
            print(f"WARNING: Model '{model_name}' failed ({exc}); trying fallback model...")

    print("ERROR: Failed to generate poem with all Gemini models:\n  - " + "\n  - ".join(last_errors))
    sys.exit(1)


def post_to_twitter(poem_text):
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
            f"ERROR 401 Unauthorized: {exc}\n"
            "Fix: Verify TWITTER_API_KEY, TWITTER_API_SECRET, TWITTER_ACCESS_TOKEN, and "
            "TWITTER_ACCESS_TOKEN_SECRET belong to the same X App and regenerate Access Tokens."
        )
        sys.exit(1)
    except tweepy.Forbidden as exc:
        print(
            f"ERROR 403 Forbidden: {exc}\n"
            "Fix: In the X Developer Portal, verify (1) App is inside a Project, "
            "(2) User authentication permissions are set to 'Read and write', and "
            "(3) Access Token & Secret were regenerated AFTER enabling 'Read and write'."
        )
        sys.exit(1)
    except tweepy.TooManyRequests as exc:
        print(
            f"ERROR 429 Rate Limited: {exc}\n"
            "Fix: X Free Tier daily/monthly post quota reached. Lower cron frequency if persistent."
        )
        sys.exit(1)
    except Exception as exc:
        print(f"ERROR: Failed to post to X: {exc}")
        sys.exit(1)


def main():
    required = {
        "GEMINI_API_KEY": GEMINI_API_KEY,
        "TWITTER_API_KEY": TWITTER_API_KEY,
        "TWITTER_API_SECRET": TWITTER_API_SECRET,
        "TWITTER_ACCESS_TOKEN": TWITTER_ACCESS_TOKEN,
        "TWITTER_ACCESS_TOKEN_SECRET": TWITTER_ACCESS_TOKEN_SECRET,
    }
    missing = [name for name, val in required.items() if not val]
    if missing:
        print(
            f"ERROR: Missing required secret(s): {', '.join(missing)}. "
            "Add them in GitHub Repository Settings -> Secrets and variables -> Actions."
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
    post_to_twitter(poem_text)


if __name__ == "__main__":
    main()
