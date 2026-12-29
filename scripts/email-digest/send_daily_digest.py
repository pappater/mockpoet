#!/usr/bin/env python3
"""
Pappater Daily Email Digest Sender.
Ensures today's consolidated digest issue exists in the rolling archive (generated via
`generate_daily_digest.py` on the IST calendar date), enforces strict one-delivery-per-date
idempotency via Firestore + Gist `delivery_log.json`, loads opted-in subscribers from
Firestore & Gist, renders the editorial MOCKPOET newsletter HTML, and delivers via Gmail SMTP.
"""

import argparse
import json
import os
import smtplib
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPTS_DIR))

from email_template import build_digest_email_html, build_digest_email_plain  # noqa: E402
from generate_daily_digest import (  # noqa: E402
    _read_config_digest_gist_id,
    generate_and_publish,
)

IST = timezone(timedelta(hours=5, minutes=30))
# Retain full delivery log history so issue numbering remains monotonic.
CACHE_DELIVERY_LOG_PATH = (
    Path(tempfile.gettempdir()) / "mockpoet_digest_cache" / "delivery_log.json"
)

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


def canonical_email_key(email):
    raw = str(email or "").strip().lower()
    if "@" not in raw:
        return raw
    local, domain = raw.rsplit("@", 1)
    if domain in ("gmail.com", "googlemail.com"):
        local = local.split("+", 1)[0].replace(".", "")
        domain = "gmail.com"
    return f"{local}@{domain}"


def _resolve_archive_gist_id(archive_payload=None):
    return (
        (archive_payload or {}).get("archiveGistId")
        or os.environ.get("DIGEST_ARCHIVE_GIST_ID")
        or _read_config_digest_gist_id()
        or ""
    ).strip()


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


def load_subscribers(sync_stats=True, client=None, firestore_mod=None):
    if client is None or firestore_mod is None:
        client, firestore_mod = _build_firestore_client()
    subscribers = []
    seen = set()

    def _add_email(raw_email, extra=None):
        email = str(raw_email or "").strip()
        if not email or "@" not in email:
            return
        key = canonical_email_key(email)
        if key in seen:
            return
        seen.add(key)
        entry = dict(extra) if isinstance(extra, dict) else {"emailDigest": {"optedIn": True}}
        entry["email"] = email
        subscribers.append(entry)

    for email in load_firestore_subscribers(client):
        _add_email(email)

    if GIST_TOKEN and SUBSCRIBERS_GIST_ID:
        try:
            from github import Github

            gist = Github(GIST_TOKEN).get_gist(SUBSCRIBERS_GIST_ID)
            if "subscribers.json" in gist.files:
                data = json.loads(gist.files["subscribers.json"].content or "{}")
                for sub in data.get("subscribers", []):
                    if sub.get("emailDigest", {}).get("optedIn"):
                        _add_email(sub.get("email"), extra=sub)
        except Exception as exc:
            print(f"Warning: could not load subscribers from Gist: {exc}")

    if DIGEST_RECIPIENTS.strip():
        for raw in DIGEST_RECIPIENTS.split(","):
            _add_email(raw)

    real_subscriber_count = len(subscribers)
    if sync_stats:
        sync_firestore_subscriber_count(real_subscriber_count, client, firestore_mod)

    if not subscribers and GMAIL_ADDRESS:
        print("No external subscriber list configured; sending daily digest to GMAIL_ADDRESS.")
        _add_email(GMAIL_ADDRESS)

    return subscribers


def _load_gist_delivery_log(archive_gist_id):
    gist_token = (GIST_TOKEN or os.environ.get("GIST_TOKEN") or "").strip()
    gist_obj = None
    log_data = {"sentDates": {}}

    if archive_gist_id:
        try:
            if gist_token:
                from github import Github

                gist_obj = Github(gist_token).get_gist(archive_gist_id)
                if "delivery_log.json" in gist_obj.files:
                    parsed = json.loads(gist_obj.files["delivery_log.json"].content or "{}")
                    if isinstance(parsed.get("sentDates"), dict):
                        log_data = parsed
            else:
                import urllib.request

                raw_url = f"https://gist.githubusercontent.com/pappater/{archive_gist_id}/raw/delivery_log.json"
                with urllib.request.urlopen(raw_url, timeout=10) as resp:
                    parsed = json.loads(resp.read().decode("utf-8"))
                    if isinstance(parsed.get("sentDates"), dict):
                        log_data = parsed
        except Exception as exc:
            print(f"INFO: Could not load delivery_log.json from Gist ({exc}); checking cache.")

    if not log_data.get("sentDates") and CACHE_DELIVERY_LOG_PATH.exists():
        try:
            parsed = json.loads(CACHE_DELIVERY_LOG_PATH.read_text(encoding="utf-8"))
            if isinstance(parsed.get("sentDates"), dict):
                log_data = parsed
        except Exception:
            pass

    return gist_obj, log_data


def load_delivery_status(issue_date, archive_gist_id="", client=None):
    completed = False
    sent_keys = set()
    sent_emails = []

    def _merge_record(rec):
        nonlocal completed
        if not isinstance(rec, dict):
            return
        if rec.get("completed") is True or int(rec.get("sentCount") or 0) > 0:
            completed = True
        for em in rec.get("recipients") or []:
            clean = str(em or "").strip()
            if not clean:
                continue
            key = canonical_email_key(clean)
            if key not in sent_keys:
                sent_keys.add(key)
                sent_emails.append(clean)

    gist_obj, gist_log = _load_gist_delivery_log(archive_gist_id)
    _merge_record((gist_log.get("sentDates") or {}).get(issue_date))

    if client is not None and issue_date:
        try:
            snap = client.collection("digestDelivery").document(issue_date).get()
            if snap.exists:
                _merge_record(snap.to_dict() or {})
        except Exception as exc:
            print(f"Warning: could not read digestDelivery/{issue_date} from Firestore: {exc}")

    return {
        "completed": completed,
        "sentKeys": sent_keys,
        "sentEmails": sent_emails,
        "gistObj": gist_obj,
        "gistLog": gist_log,
    }


def record_delivery_status(
    issue_date,
    issue_num,
    sent_emails,
    delivery_state,
    archive_gist_id="",
    client=None,
):
    merged_keys = set()
    merged_emails = []
    for em in list(delivery_state.get("sentEmails") or []) + list(sent_emails or []):
        clean = str(em or "").strip()
        if not clean:
            continue
        key = canonical_email_key(clean)
        if key not in merged_keys:
            merged_keys.add(key)
            merged_emails.append(clean)

    now_ist_iso = datetime.now(IST).isoformat(timespec="seconds")
    record = {
        "date": issue_date,
        "issueNumber": int(issue_num or 1),
        "completed": bool(merged_emails),
        "sentCount": len(merged_emails),
        "recipients": merged_emails,
        "sentAt": now_ist_iso,
    }

    if client is not None and issue_date:
        try:
            client.collection("digestDelivery").document(issue_date).set(record)
        except Exception as exc:
            print(f"Warning: could not persist digestDelivery/{issue_date} to Firestore: {exc}")

    gist_log = dict(delivery_state.get("gistLog") or {})
    sent_dates = dict(gist_log.get("sentDates") or {})
    sent_dates[issue_date] = record
    ordered_keys = sorted(sent_dates.keys(), reverse=True)
    trimmed_log = {
        "updatedAt": now_ist_iso,
        "sentDates": {k: sent_dates[k] for k in ordered_keys},
    }
    encoded = json.dumps(trimmed_log, indent=2, ensure_ascii=False)

    CACHE_DELIVERY_LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
    CACHE_DELIVERY_LOG_PATH.write_text(encoded, encoding="utf-8")

    gist_token = (GIST_TOKEN or os.environ.get("GIST_TOKEN") or "").strip()
    gist_obj = delivery_state.get("gistObj")
    if gist_token and archive_gist_id:
        try:
            from github import Github, InputFileContent

            if gist_obj is None:
                gist_obj = Github(gist_token).get_gist(archive_gist_id)
            gist_obj.edit(files={"delivery_log.json": InputFileContent(encoded)})
        except Exception as exc:
            print(f"Warning: could not persist delivery_log.json to Gist {archive_gist_id}: {exc}")


def main(argv=None):
    parser = argparse.ArgumentParser(description="Generate and send MOCKPOET Daily Email Digest.")
    parser.add_argument(
        "--force-regenerate",
        action="store_true",
        help="Regenerate today's issue content even if it already exists.",
    )
    parser.add_argument(
        "--force-resend",
        action="store_true",
        help="Override one-per-date lock and resend today's digest email.",
    )
    args = parser.parse_args(argv)

    force_regenerate = args.force_regenerate or (
        os.environ.get("FORCE_REGENERATE", "").lower() in ("1", "true", "yes")
    )
    force_resend = args.force_resend or (
        os.environ.get("FORCE_RESEND", "").lower() in ("1", "true", "yes")
    )

    issue, archive_payload = generate_and_publish(
        force=force_regenerate, seed_days=30, use_gemini=True
    )
    issue_date = str(issue.get("date") or datetime.now(IST).strftime("%Y-%m-%d"))
    issue_num = issue.get("issueNumber", 1)
    archive_gist_id = _resolve_archive_gist_id(archive_payload)

    client, firestore_mod = _build_firestore_client()
    subscribers = load_subscribers(sync_stats=True, client=client, firestore_mod=firestore_mod)
    delivery_state = load_delivery_status(
        issue_date, archive_gist_id=archive_gist_id, client=client
    )

    if not force_resend and (delivery_state["completed"] or delivery_state["sentKeys"]):
        print(
            f"Digest for {issue_date} (Issue #{issue_num}) already delivered; "
            "skipping duplicate send."
        )
        return

    if not GMAIL_ADDRESS or not GMAIL_APP_PASSWORD:
        print("Gmail SMTP secrets not configured; generated archive only and skipped email delivery.")
        return

    pending_subscribers = [
        sub
        for sub in subscribers
        if force_resend or canonical_email_key(sub.get("email")) not in delivery_state["sentKeys"]
    ]
    if not pending_subscribers:
        print("No unsent opted-in recipients remaining for today.")
        return

    html_body = build_digest_email_html(issue, site_url=SITE_URL)
    plain_body = build_digest_email_plain(issue, site_url=SITE_URL)
    eng_word = ((issue.get("words") or {}).get("english") or {}).get("word", "")
    date_label = issue.get("dateLabel", issue_date)
    subject = f"MOCKPOET · Issue {issue_num} ({date_label})"
    if eng_word:
        subject = f"MOCKPOET · Issue {issue_num} · {eng_word}"

    newly_sent = []
    with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=30) as server:
        server.login(GMAIL_ADDRESS, GMAIL_APP_PASSWORD)
        for sub in pending_subscribers:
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
                newly_sent.append(recipient)
                print(f"Sent digest Issue #{issue_num} ({issue_date}) to {recipient}")
            except Exception as exc:
                print(f"Warning: failed sending digest Issue #{issue_num} to {recipient}: {exc}")

    if newly_sent:
        record_delivery_status(
            issue_date,
            issue_num,
            newly_sent,
            delivery_state,
            archive_gist_id=archive_gist_id,
            client=client,
        )

    print(
        f"Completed digest delivery for Issue #{issue_num} ({issue_date}): "
        f"{len(newly_sent)}/{len(pending_subscribers)} sent."
    )
    if pending_subscribers and len(newly_sent) == 0:
        raise RuntimeError(f"Failed to deliver digest Issue #{issue_num} to any recipient.")


if __name__ == "__main__":
    main()
