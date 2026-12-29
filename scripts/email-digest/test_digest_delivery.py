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

    def test_email_template_stacks_words_above_articles_and_stays_under_gmail_limit(self):
        import email_template

        issue = {
            "issueNumber": 31,
            "date": "2026-12-17",
            "dateLabel": "17TH DEC 2026",
            "words": {
                "english": {
                    "word": "SYZYGY",
                    "ipa": "/ˈsɪz.ɪ.dʒi/",
                    "partOfSpeech": "noun",
                    "definition": "An alignment of three celestial bodies.",
                    "example": "The eclipse marked a quiet lunar syzygy.",
                },
                "tamil": {
                    "word": "நேயம்",
                    "transliteration": "Neyam",
                    "meaning": "Affection, tenderness, and abiding goodwill.",
                    "tamilMeaning": "அன்பு, பாசம்",
                    "example": "அவர்களின் நேயம் காலத்தை வென்றது.",
                },
            },
            "dispatches": [
                {
                    "number": 1,
                    "category": "Essay",
                    "collection": "The Curious Ledger",
                    "title": "Lantern on the Pier",
                    "summary": "A quiet essay beside winter rain.",
                    "url": "https://pappater.github.io/mockpoet/reader/curious_ledger/lantern_on_the_pier",
                }
            ],
            "kural": {
                "number": 1,
                "line1": "அகர முதல எழுத்தெல்லாம் ஆதி",
                "line2": "பகவன் முதற்றே உலகு",
                "meaning": "As the letter A leads all letters, the primal source leads the world.",
            },
        }
        rendered = email_template.build_digest_email_html(issue)
        self.assertIn(".mp-word-col", rendered)
        self.assertIn("max-width:560px", rendered)
        eng_idx = rendered.index("SYZYGY")
        tam_idx = rendered.index("நேயம்")
        articles_idx = rendered.index("Today&rsquo;s Reading &amp; Articles (1)")
        self.assertLess(eng_idx, articles_idx)
        self.assertLess(tam_idx, articles_idx)
        self.assertLess(len(rendered.encode("utf-8")), email_template.MAX_GMAIL_SAFE_BYTES)

    def test_python_word_search_places_diagonals_in_standard_and_hard_modes(self):
        import sources

        def count_diagonals_on_grid(grid, words):
            size = len(grid)
            diag_dirs = [(1, 1), (-1, 1), (1, -1), (-1, -1)]
            found = 0
            for word in words:
                matched = False
                for r in range(size):
                    if matched:
                        break
                    for c in range(size):
                        if matched:
                            break
                        for dr, dc in diag_dirs:
                            er = r + dr * (len(word) - 1)
                            ec = c + dc * (len(word) - 1)
                            if 0 <= er < size and 0 <= ec < size:
                                spelled = "".join(grid[r + dr * i][c + dc * i] for i in range(len(word)))
                                if spelled == word:
                                    found += 1
                                    matched = True
                                    break
            return found

        words = [
            "KURAL", "MONSOON", "LANTERN", "CHENNAI", "POETRY",
            "HARBOR", "SAARAL", "ANDHI", "RHYTHM", "VESPER",
            "MARINA", "BANYAN",
        ]
        std = sources.build_word_search_puzzle("2026-12-17", words[:10], grid_size=12, difficulty="standard")
        self.assertEqual(std["size"], 12)
        self.assertEqual(std["difficulty"], "standard")
        self.assertGreaterEqual(count_diagonals_on_grid(std["grid"], std["words"]), 4)

        hard = sources.build_word_search_puzzle("2026-12-17", words, grid_size=14, difficulty="hard")
        self.assertEqual(hard["size"], 14)
        self.assertEqual(hard["difficulty"], "hard")
        self.assertEqual(len(hard["words"]), 12)
        self.assertGreaterEqual(count_diagonals_on_grid(hard["grid"], hard["words"]), 7)

    def test_words_of_the_day_expand_bank_and_reject_duplicate_gemini_word(self):
        import random
        import sources

        self.assertGreaterEqual(len(sources.FALLBACK_ENGLISH_WORDS), 60)
        self.assertGreaterEqual(len(sources.FALLBACK_TAMIL_WORDS), 60)

        # Fallback respects full used history across consecutive calls
        rng = random.Random("fresh-words-test")
        seen_eng = set()
        seen_tam = set()
        for _ in range(25):
            used = seen_eng | seen_tam
            picked = sources.generate_words_of_the_day(rng, recent_words=used, use_gemini=False)
            eng_w = picked["english"]["word"].lower()
            tam_w = picked["tamil"]["word"].lower()
            self.assertNotIn(eng_w, seen_eng)
            self.assertNotIn(tam_w, seen_tam)
            seen_eng.add(eng_w)
            seen_tam.add(tam_w)

        # Gemini returning a duplicate on attempt 1 triggers retry; fresh word on attempt 2 is accepted
        dup_resp = json.dumps({
            "english": {"word": "OLDWORD", "definition": "Already used."},
            "tamil": {"word": "பழையது", "transliteration": "Pazhayathu", "meaning": "Old."},
        })
        fresh_resp = json.dumps({
            "english": {"word": "NIDIFICATION", "definition": "The building of a nest."},
            "tamil": {"word": "கூடு", "transliteration": "Koodu", "meaning": "A woven nest."},
        })
        import types

        fake_helper = types.ModuleType("gist_sync_helper")
        mock_gen = MagicMock(side_effect=[dup_resp, fresh_resp])
        fake_helper.generate_text_with_gemini = mock_gen

        with (
            patch.dict("os.environ", {"GEMINI_API_KEY": "fake-key"}, clear=False),
            patch.dict(sys.modules, {"gist_sync_helper": fake_helper}),
        ):
            out = sources.generate_words_of_the_day(
                random.Random("retry-test"),
                recent_words={"oldword", "பழையது", "pazhayathu"},
                use_gemini=True,
            )
            self.assertEqual(mock_gen.call_count, 2)
            self.assertTrue(out["generatedByGemini"])
            self.assertEqual(out["english"]["word"], "NIDIFICATION")
            self.assertEqual(out["tamil"]["word"], "கூடு")

    def test_archive_keeps_all_issues_and_aborts_instead_of_resetting_on_read_failure(self):
        from datetime import timedelta

        base_dt = datetime(2026, 11, 1, 6, 0, 0, tzinfo=generate_daily_digest.IST)
        fifty_issues = [
            {
                "date": (base_dt + timedelta(days=i)).strftime("%Y-%m-%d"),
                "issueNumber": i + 1,
                "words": {"english": {"word": f"W{i}"}},
            }
            for i in range(50)
        ]

        # 1. Keeping all 50 issues (no 45-issue cap) and advancing past highest_seen_num (e.g. 60)
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_archive = Path(tmpdir) / "digest_archive.json"
            with (
                patch.object(generate_daily_digest, "CACHE_ARCHIVE_PATH", tmp_archive),
                patch.object(generate_daily_digest, "ensure_thirukkural_gist", return_value=("k1", None)),
                patch.object(generate_daily_digest, "ensure_niche_quotes_gist", return_value=("q1", None)),
                patch.object(
                    generate_daily_digest,
                    "load_existing_archive",
                    return_value=(None, "arch1", fifty_issues, 60, False),
                ),
                patch.dict("os.environ", {"GIST_TOKEN": ""}, clear=False),
                patch.object(
                    generate_daily_digest,
                    "build_issue_for_date",
                    side_effect=lambda dt, num, ex, use_gemini=True: {
                        "issueNumber": num,
                        "date": dt.strftime("%Y-%m-%d"),
                        "dateLabel": generate_daily_digest.format_ordinal_date(dt),
                        "kural": {"number": 1},
                        "words": {"english": {"word": "ONWARD"}, "tamil": {"word": "நடை"}},
                    },
                ),
            ):
                today_issue, payload = generate_daily_digest.generate_and_publish(
                    force=False, seed_days=30, use_gemini=False
                )
            self.assertGreater(len(payload["issues"]), 45)
            self.assertEqual(payload["totalIssues"], len(payload["issues"]))
            self.assertEqual(today_issue["issueNumber"], 61)
            self.assertEqual(payload["highestIssueNumber"], 61)

        # 2. If existing Gist archive read fails, refuse to wipe/reset with 30 fresh issues
        with (
            patch.object(generate_daily_digest, "ensure_thirukkural_gist", return_value=("k1", None)),
            patch.object(generate_daily_digest, "ensure_niche_quotes_gist", return_value=("q1", None)),
            patch.object(
                generate_daily_digest,
                "load_existing_archive",
                return_value=(None, "arch1", [], 33, True),
            ),
        ):
            with self.assertRaises(RuntimeError):
                generate_daily_digest.generate_and_publish(
                    force=False, seed_days=30, use_gemini=False
                )


if __name__ == "__main__":
    unittest.main()
