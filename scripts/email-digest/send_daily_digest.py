#!/usr/bin/env python3
"""
Free Daily Email Digest Sender
Reads opted-in subscribers from a GitHub Gist (`subscribers.json`), optional
DIGEST_RECIPIENTS, or falls back to GMAIL_ADDRESS; selects a random short story
and random daily quote, fits the story cleanly in the email body (with a direct
"Continue reading" link if longer), and sends via Gmail SMTP.
"""

import os
import re
import json
import html
import random
import smtplib
import unicodedata
import urllib.request
from datetime import datetime
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from pathlib import Path

GIST_TOKEN = os.environ.get("GIST_TOKEN")
SUBSCRIBERS_GIST_ID = os.environ.get("SUBSCRIBERS_GIST_ID")
DIGEST_RECIPIENTS = os.environ.get("DIGEST_RECIPIENTS", "")
FIREBASE_SERVICE_ACCOUNT = os.environ.get("FIREBASE_SERVICE_ACCOUNT", "")
FIRESTORE_PROJECT_ID = os.environ.get("FIRESTORE_PROJECT_ID", "gen-lang-client-0332395852")
FIRESTORE_DATABASE_ID = os.environ.get(
    "FIRESTORE_DATABASE_ID",
    "ai-studio-mockpoet-a1a9e200-9bc9-41a7-851c-9659f872db8b",
)
GMAIL_ADDRESS = os.environ.get("GMAIL_ADDRESS")
GMAIL_APP_PASSWORD = os.environ.get("GMAIL_APP_PASSWORD")
SITE_URL = os.environ.get("SITE_URL", "https://pappater.github.io/mockpoet/")

DOCS_ROOT = Path(__file__).parent.parent.parent / "docs"
SHORT_STORY_SOURCES = [
    ("paper-lantern", "paper_lantern"),
    ("flying-banana", "flying_banana"),
]
MAX_EMAIL_BODY_CHARS = 1800


def slugify(text):
    if not text:
        return ""
    value = unicodedata.normalize("NFC", str(text)).lower().strip()
    value = re.sub(r"\s+", "_", value)
    value = "".join(
        ch for ch in value
        if ch in ("_", "-") or unicodedata.category(ch)[0] in ("L", "M", "N")
    )
    value = re.sub(r"__+", "_", value).strip("_")
    return value


def get_chapter_slug(entry):
    return slugify(entry.get("chapter_name")) or f"entry_{entry.get('chapter', '')}"


def fetch_markdown(folder, entry):
    md_path = DOCS_ROOT / folder / entry["filename"]
    if md_path.exists():
        return md_path.read_text(encoding="utf-8")
    if entry.get("url"):
        try:
            with urllib.request.urlopen(entry["url"], timeout=15) as resp:
                return resp.read().decode("utf-8", errors="replace")
        except Exception:
            return ""
    return ""


def clean_markdown_paragraphs(markdown):
    stripped = re.sub(r"<!--[\s\S]*?-->", "", markdown or "").strip()
    stripped = re.sub(r"^#\s+.*$", "", stripped, count=1, flags=re.MULTILINE).strip()
    raw_blocks = re.split(r"\n\s*\n", stripped)
    paragraphs = []
    for block in raw_blocks:
        lines = [line.strip() for line in block.splitlines() if line.strip() and line.strip() != "---"]
        if not lines:
            continue
        text = " ".join(lines)
        text = re.sub(r"^>+\s*", "", text)
        text = re.sub(r"[*_`]", "", text).strip()
        if text:
            paragraphs.append(text)
    return paragraphs


def fit_story_for_email(paragraphs, max_chars=MAX_EMAIL_BODY_CHARS):
    if not paragraphs:
        return [], False

    selected = []
    total_chars = 0
    was_truncated = False

    for idx, para in enumerate(paragraphs):
        added_len = len(para) + (2 if selected else 0)
        if total_chars + added_len <= max_chars:
            selected.append(para)
            total_chars += added_len
        else:
            if idx == 0:
                cutoff = max_chars - 1
                trimmed = para[:cutoff]
                last_space = trimmed.rfind(" ")
                if last_space > max_chars // 2:
                    trimmed = trimmed[:last_space]
                selected.append(trimmed.rstrip(" ,;:-") + "…")
            else:
                selected[-1] = selected[-1].rstrip(".") + "…"
            was_truncated = True
            break

    return selected, was_truncated


def read_random_short_story():
    candidates = []
    for folder, novel_key in SHORT_STORY_SOURCES:
        meta_path = DOCS_ROOT / folder / "chapters.json"
        if not meta_path.exists():
            continue
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        for entry in meta.get("chapters", []):
            candidates.append((folder, novel_key, entry))

    if not candidates:
        return None, [], False, SITE_URL

    random.shuffle(candidates)
    for folder, novel_key, entry in candidates[:8]:
        raw_md = fetch_markdown(folder, entry)
        paragraphs = clean_markdown_paragraphs(raw_md)
        if paragraphs:
            fitted, was_truncated = fit_story_for_email(paragraphs)
            story_url = f"{SITE_URL.rstrip('/')}/reader/{novel_key}/{get_chapter_slug(entry)}"
            return entry, fitted, was_truncated, story_url

    folder, novel_key, entry = candidates[0]
    story_url = f"{SITE_URL.rstrip('/')}/reader/{novel_key}/{get_chapter_slug(entry)}"
    return entry, [], False, story_url


def read_random_quote():
    meta_path = DOCS_ROOT / "pocket-wisdom" / "chapters.json"
    if not meta_path.exists():
        return None, ""
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    chapters = meta.get("chapters", [])
    if not chapters:
        return None, ""
    entry = random.choice(chapters)
    raw_md = fetch_markdown("pocket-wisdom", entry)
    paragraphs = clean_markdown_paragraphs(raw_md)
    quote_text = " ".join(paragraphs)[:360].strip()
    return entry, quote_text


def load_firestore_subscribers():
    raw_sa = (FIREBASE_SERVICE_ACCOUNT or "").strip()
    if not raw_sa:
        return []
    try:
        from google.cloud import firestore
        from google.oauth2 import service_account

        info = json.loads(raw_sa)
        creds = service_account.Credentials.from_service_account_info(info)
        project_id = info.get("project_id") or FIRESTORE_PROJECT_ID
        client = firestore.Client(
            project=project_id,
            credentials=creds,
            database=FIRESTORE_DATABASE_ID,
        )

        emails = []
        for snap in client.collection("digestSubscribers").where("optedIn", "==", True).stream():
            data = snap.to_dict() or {}
            email = (data.get("email") or "").strip()
            if email:
                emails.append(email)

        for user_ref in client.collection("users").list_documents():
            pref_snap = user_ref.collection("private").document("preferences").get()
            if not pref_snap.exists:
                continue
            data = pref_snap.to_dict() or {}
            if data.get("emailDigestOptedIn") is True:
                email = (data.get("digestEmail") or data.get("email") or "").strip()
                if email:
                    emails.append(email)

        return emails
    except Exception as exc:
        print(f"Warning: could not load subscribers from Firestore: {exc}")
        return []


def load_subscribers():
    subscribers = []
    seen = set()

    for email in load_firestore_subscribers():
        if email.lower() not in seen:
            seen.add(email.lower())
            subscribers.append({"email": email, "emailDigest": {"optedIn": True}})

    if GIST_TOKEN and SUBSCRIBERS_GIST_ID:
        try:
            from github import Github
            gist = Github(GIST_TOKEN).get_gist(SUBSCRIBERS_GIST_ID)
            if "subscribers.json" in gist.files:
                data = json.loads(gist.files["subscribers.json"].content or "{}")
                for sub in data.get("subscribers", []):
                    email = (sub.get("email") or "").strip()
                    if email and sub.get("emailDigest", {}).get("optedIn") and email.lower() not in seen:
                        seen.add(email.lower())
                        subscribers.append(sub)
        except Exception as exc:
            print(f"Warning: could not load subscribers from Gist: {exc}")

    if DIGEST_RECIPIENTS.strip():
        for raw in DIGEST_RECIPIENTS.split(","):
            email = raw.strip()
            if email and email.lower() not in seen:
                seen.add(email.lower())
                subscribers.append({"email": email, "emailDigest": {"optedIn": True}})

    if not subscribers and GMAIL_ADDRESS:
        print("No external subscriber list configured; sending daily digest to GMAIL_ADDRESS.")
        subscribers.append({"email": GMAIL_ADDRESS, "emailDigest": {"optedIn": True}})

    return subscribers


def build_email_html(story, story_paragraphs, was_truncated, story_url, quote_entry, quote_text):
    story_title = html.escape((story or {}).get("chapter_name", "Daily Short Fiction"))
    quote_title = html.escape((quote_entry or {}).get("chapter_name", "Daily Reflection"))
    safe_quote_text = html.escape(quote_text or "")
    safe_story_url = html.escape(story_url or SITE_URL, quote=True)
    safe_site_url = html.escape(SITE_URL, quote=True)

    paragraphs_html = "\n".join(
        f'<p style="margin:0 0 16px; font-size:16px; line-height:1.78; color:#242428;">{html.escape(p)}</p>'
        for p in (story_paragraphs or ["Explore a quiet short story on mockpoet."])
    )
    cta_label = "Continue reading full story &rarr;" if was_truncated else "Open story on mockpoet &rarr;"

    quote_block = ""
    if safe_quote_text:
        quote_block = f"""
          <hr style="border:none; border-top:1px solid #E3E3DD; margin:24px 0;" />
          <p style="font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size:11px; letter-spacing:0.08em; text-transform:uppercase; color:#74747D; margin:0 0 10px;">
            Today&rsquo;s Quote &middot; {quote_title}
          </p>
          <blockquote style="margin:0 0 24px; padding:2px 0 2px 16px; border-left:2px solid #18181B; font-style:italic; font-size:17px; line-height:1.7; color:#141416;">
            &ldquo;{safe_quote_text}&rdquo;
          </blockquote>
        """

    return f"""
    <html>
      <body style="margin:0; background:#FAFAF8; color:#242428; padding:32px 16px; font-family: Georgia, 'Times New Roman', serif;">
        <div style="max-width:600px; margin:0 auto; background:#FFFFFF; border:1px solid #E3E3DD; border-radius:10px; padding:32px 28px;">
          <p style="font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size:11px; letter-spacing:0.12em; text-transform:uppercase; color:#74747D; margin:0 0 18px;">
            mockpoet &middot; Daily Literary Digest
          </p>
          <h1 style="margin:0 0 18px; font-size:26px; font-weight:600; line-height:1.22; letter-spacing:-0.015em; color:#141416;">
            {story_title}
          </h1>
          {paragraphs_html}
          <div style="margin:20px 0 8px;">
            <a href="{safe_story_url}" style="display:inline-block; background:#18181B; color:#FAFAF8; text-decoration:none; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size:13px; font-weight:500; padding:10px 18px; border-radius:6px;">
              {cta_label}
            </a>
          </div>
          {quote_block}
          <div style="padding-top:16px; border-top:1px solid #E3E3DD; margin-top:18px;">
            <a href="{safe_site_url}" style="font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size:12px; color:#52525A; text-decoration:none;">
              Visit mockpoet &rarr;
            </a>
          </div>
        </div>
      </body>
    </html>
    """


def main():
    if not GMAIL_ADDRESS or not GMAIL_APP_PASSWORD:
        print("Gmail SMTP secrets not configured; skipping automated email digest.")
        return

    subscribers = load_subscribers()
    if not subscribers:
        print("No opted-in recipients configured.")
        return

    story, story_paragraphs, was_truncated, story_url = read_random_short_story()
    quote_entry, quote_text = read_random_quote()
    story_title = (story or {}).get("chapter_name", "Daily Short Fiction")
    html_body = build_email_html(story, story_paragraphs, was_truncated, story_url, quote_entry, quote_text)

    plain_story = "\n\n".join(story_paragraphs)
    plain_parts = [
        f"{story_title}",
        "",
        plain_story,
    ]
    if was_truncated:
        plain_parts.append(f"\nContinue reading full story: {story_url}")
    if quote_text:
        plain_parts.append(f'\nQuote: "{quote_text}"')
    plain_parts.append(f"\nVisit mockpoet: {SITE_URL}")
    plain_body = "\n".join(plain_parts)

    with smtplib.SMTP_SSL("smtp.gmail.com", 465) as server:
        server.login(GMAIL_ADDRESS, GMAIL_APP_PASSWORD)
        for sub in subscribers:
            recipient = sub.get("email")
            if not recipient:
                continue
            msg = MIMEMultipart("alternative")
            msg["Subject"] = f"mockpoet · {story_title} ({datetime.now().strftime('%b %d')})"
            msg["From"] = GMAIL_ADDRESS
            msg["To"] = recipient
            msg.attach(MIMEText(plain_body, "plain", "utf-8"))
            msg.attach(MIMEText(html_body, "html", "utf-8"))
            server.sendmail(GMAIL_ADDRESS, recipient, msg.as_string())
            print(f"Sent digest to {recipient}")


if __name__ == "__main__":
    main()
