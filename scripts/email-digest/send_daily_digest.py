#!/usr/bin/env python3
"""
Pappater Daily Email Digest Sender.
Ensures today's consolidated digest issue exists in the rolling archive (generated via
`generate_daily_digest.py`), loads opted-in subscribers from Firestore & Gist, renders
the editorial PAPPATER newsletter HTML, and delivers via Gmail SMTP.
"""

import json
import os
import smtplib
import sys
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPTS_DIR))

from email_template import build_digest_email_html, build_digest_email_plain  # noqa: E402
from generate_daily_digest import generate_and_publish  # noqa: E402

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


def _build_firestore_client():
    raw_sa = (FIREBASE_SERVICE_ACCOUNT or "").strip()
    if not raw_sa:
        return None, None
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
        return client, firestore
    except Exception as exc:
        print(f"Warning: could not initialize Firestore client: {exc}")
        return None, None


def load_firestore_subscribers(client=None):
    if client is None:
        client, _ = _build_firestore_client()
    if client is None:
        return []
    try:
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


def sync_firestore_subscriber_count(count, client=None, firestore_mod=None):
    if client is None or firestore_mod is None:
        client, firestore_mod = _build_firestore_client()
    if client is None or firestore_mod is None:
        return
    try:
        safe_count = max(0, int(count))
        client.collection("digestStats").document("summary").set(
            {
                "subscriberCount": safe_count,
                "updatedAt": firestore_mod.SERVER_TIMESTAMP,
            }
        )
        print(f"Synced digestStats/summary subscriberCount={safe_count}")
    except Exception as exc:
        print(f"Warning: could not sync digestStats/summary: {exc}")


def load_subscribers(sync_stats=True):
    client, firestore_mod = _build_firestore_client()
    subscribers = []
    seen = set()

    for email in load_firestore_subscribers(client):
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

    real_subscriber_count = len(subscribers)
    if sync_stats:
        sync_firestore_subscriber_count(real_subscriber_count, client, firestore_mod)

    if not subscribers and GMAIL_ADDRESS:
        print("No external subscriber list configured; sending daily digest to GMAIL_ADDRESS.")
        subscribers.append({"email": GMAIL_ADDRESS, "emailDigest": {"optedIn": True}})

    return subscribers


def main():
    issue, _ = generate_and_publish(force=False, seed_days=30, use_gemini=True)
    subscribers = load_subscribers(sync_stats=True)

    if not GMAIL_ADDRESS or not GMAIL_APP_PASSWORD:
        print("Gmail SMTP secrets not configured; generated archive only and skipped email delivery.")
        return

    if not subscribers:
        print("No opted-in recipients configured.")
        return

    html_body = build_digest_email_html(issue, site_url=SITE_URL)
    plain_body = build_digest_email_plain(issue, site_url=SITE_URL)
    eng_word = ((issue.get("words") or {}).get("english") or {}).get("word", "")
    issue_num = issue.get("issueNumber", 1)
    date_label = issue.get("dateLabel", issue.get("date", ""))
    subject = f"MOCKPOET · Issue {issue_num} ({date_label})"
    if eng_word:
        subject = f"MOCKPOET · Issue {issue_num} · {eng_word}"

    sent_count = 0
    with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=30) as server:
        server.login(GMAIL_ADDRESS, GMAIL_APP_PASSWORD)
        for sub in subscribers:
            recipient = (sub.get("email") or "").strip()
            if not recipient or "@" not in recipient:
                continue
            try:
                msg = MIMEMultipart("alternative")
                msg["Subject"] = subject
                msg["From"] = GMAIL_ADDRESS
                msg["To"] = recipient
                msg.attach(MIMEText(plain_body, "plain", "utf-8"))
                msg.attach(MIMEText(html_body, "html", "utf-8"))
                server.sendmail(GMAIL_ADDRESS, recipient, msg.as_string())
                sent_count += 1
                print(f"Sent digest Issue #{issue_num} to {recipient}")
            except Exception as exc:
                print(f"Warning: failed sending digest Issue #{issue_num} to {recipient}: {exc}")

    print(f"Completed digest delivery for Issue #{issue_num}: {sent_count}/{len(subscribers)} sent.")
    if subscribers and sent_count == 0:
        raise RuntimeError(f"Failed to deliver digest Issue #{issue_num} to any recipient.")


if __name__ == "__main__":
    main()
