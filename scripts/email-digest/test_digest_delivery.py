import json
import sys
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import MagicMock, patch

SCRIPTS_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPTS_DIR))

import generate_daily_digest  # noqa: E402
import send_daily_digest  # noqa: E402


class DigestScheduleAndDedupTests(unittest.TestCase):
    def test_canonical_email_key_deduplicates_gmail_dots_and_case(self):
        self.assertEqual(
            send_daily_digest.canonical_email_key("Pratheesh.Eswaran+tag@Gmail.com"),
            "pratheesheswaran@gmail.com",
        )
        self.assertEqual(
            send_daily_digest.canonical_email_key("reader@Example.ORG "),
            "reader@example.org",
        )

    def test_generate_uses_ist_date_and_deduplicates_archive_by_date(self):
        # 2026-12-16 22:30 UTC == 2026-12-17 04:00 IST (must produce 2026-12-17, not 2026-12-16)
        fake_now_utc = datetime(2026, 12, 16, 22, 30, 0, tzinfo=timezone.utc)
        fake_now_ist = fake_now_utc.astimezone(generate_daily_digest.IST)
        self.assertEqual(fake_now_ist.strftime("%Y-%m-%d"), "2026-12-17")

        duplicate_issues = [
            {"date": "2026-12-16", "issueNumber": 16, "words": {"english": {"word": "OLD"}}},
            {"date": "2026-12-16", "issueNumber": 17, "words": {"english": {"word": "NEW"}}},
            {"date": "2026-12-15", "issueNumber": 15, "words": {"english": {"word": "PREV"}}},
        ]

        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_archive = Path(tmpdir) / "digest_archive.json"
            with (
                patch.object(generate_daily_digest, "CACHE_ARCHIVE_PATH", tmp_archive),
                patch.object(generate_daily_digest, "ensure_thirukkural_gist", return_value=("k1", None)),
                patch.object(generate_daily_digest, "ensure_niche_quotes_gist", return_value=("q1", None)),
                patch.object(
                    generate_daily_digest,
                    "load_existing_archive",
                    return_value=(None, "arch1", duplicate_issues),
                ),
                patch.object(generate_daily_digest, "GIST_TOKEN", "", create=True),
                patch.dict("os.environ", {"GIST_TOKEN": ""}, clear=False),
                patch.object(
                    generate_daily_digest,
                    "build_issue_for_date",
                    side_effect=lambda dt, num, ex, use_gemini=True: {
                        "issueNumber": num,
                        "date": dt.strftime("%Y-%m-%d"),
                        "dateLabel": generate_daily_digest.format_ordinal_date(dt),
                        "kural": {"number": 1},
                        "words": {"english": {"word": "SUNRISE"}, "tamil": {"word": "ஒளி"}},
                    },
                ),
                patch.object(generate_daily_digest, "datetime") as mock_dt,
            ):
                mock_dt.now.side_effect = lambda tz=None: (
                    fake_now_ist if tz == generate_daily_digest.IST else fake_now_utc
                )
                today_issue, payload = generate_daily_digest.generate_and_publish(
                    force=False, seed_days=0, use_gemini=False
                )

            self.assertEqual(today_issue["date"], "2026-12-17")
            dates = [iss["date"] for iss in payload["issues"]]
            self.assertEqual(len(dates), len(set(dates)))
            dec16 = next(i for i in payload["issues"] if i["date"] == "2026-12-16")
            self.assertEqual(dec16["issueNumber"], 17)

    def test_send_daily_digest_sends_once_per_ist_date_and_skips_repeat(self):
        sample_issue = {
            "issueNumber": 20,
            "date": "2026-12-17",
            "dateLabel": "17TH DEC 2026",
            "words": {"english": {"word": "APRICITY", "definition": "Winter sun warmth"}, "tamil": {"word": "ஒளி"}},
            "dispatches": [],
            "kural": {"number": 1, "line1": "a", "line2": "b"},
        }
        smtp_instance = MagicMock()
        smtp_ctx = MagicMock()
        smtp_ctx.__enter__.return_value = smtp_instance
        smtp_ctx.__exit__.return_value = False

        with tempfile.TemporaryDirectory() as tmpdir:
            log_path = Path(tmpdir) / "delivery_log.json"
            with (
                patch.object(send_daily_digest, "CACHE_DELIVERY_LOG_PATH", log_path),
                patch.object(send_daily_digest, "GMAIL_ADDRESS", "bot@gmail.com"),
                patch.object(send_daily_digest, "GMAIL_APP_PASSWORD", "app-secret"),
                patch.object(send_daily_digest, "DIGEST_RECIPIENTS", "User.Name@gmail.com, username@gmail.com"),
                patch.object(send_daily_digest, "GIST_TOKEN", ""),
                patch.object(send_daily_digest, "_resolve_archive_gist_id", return_value=""),
                patch.object(send_daily_digest, "generate_and_publish", return_value=(sample_issue, {"archiveGistId": ""})),
                patch.object(send_daily_digest, "_build_firestore_client", return_value=(None, None)),
                patch.object(send_daily_digest, "build_digest_email_html", return_value="<html><body>digest</body></html>"),
                patch.object(send_daily_digest, "build_digest_email_plain", return_value="digest"),
                patch("smtplib.SMTP_SSL", return_value=smtp_ctx) as mock_smtp,
            ):
                # First run sends exactly 1 email (Gmail dot alias deduplicated)
                send_daily_digest.main([])
                self.assertEqual(smtp_instance.sendmail.call_count, 1)
                saved = json.loads(log_path.read_text(encoding="utf-8"))
                self.assertTrue(saved["sentDates"]["2026-12-17"]["completed"])

                # Second run on the same IST date (even with --force-regenerate) must NOT resend
                smtp_instance.sendmail.reset_mock()
                mock_smtp.reset_mock()
                send_daily_digest.main(["--force-regenerate"])
                self.assertEqual(smtp_instance.sendmail.call_count, 0)
                self.assertEqual(mock_smtp.call_count, 0)

                # Explicit --force-resend overrides lock when needed
                send_daily_digest.main(["--force-resend"])
                self.assertEqual(smtp_instance.sendmail.call_count, 1)


if __name__ == "__main__":
    unittest.main()
