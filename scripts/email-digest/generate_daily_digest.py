#!/usr/bin/env python3
"""
Daily MOCKPOET Digest Archive Generator.
Consolidates all content sources into today's structured digest issue and stores
the archive EXCLUSIVELY on GitHub Gist (DIGEST_ARCHIVE_GIST_ID) as the single
source of truth — never committing digest JSON files into the UI repository.
"""

import argparse
import json
import os
import random
import re
import sys
import tempfile
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPTS_DIR.parent.parent
CACHE_ARCHIVE_PATH = Path(tempfile.gettempdir()) / "mockpoet_digest_cache" / "digest_archive.json"

sys.path.insert(0, str(SCRIPTS_DIR))
from seed_niche_quotes_gist import ensure_niche_quotes_gist  # noqa: E402
from seed_thirukkural_gist import ensure_thirukkural_gist, sync_digest_config_key  # noqa: E402
from sources import (  # noqa: E402
    CURATED_IMAGES_GIST_ID,
    build_daily_bitmap_spec,
    build_daily_word_search_spec,
    build_structured_dispatches,
    derive_apt_picture_title,
    fetch_daily_quote,
    fetch_website_of_the_day,
    fetch_words_movies,
    fetch_world_frontpage_links,
    generate_news_briefs,
    generate_words_of_the_day,
    get_pocket_note_for_date,
    select_curated_images,
    select_kural_of_the_day,
    select_latlong,
)

# Never truncate archive issues; keep all previous editions forever.
IST = timezone(timedelta(hours=5, minutes=30))


def format_ordinal_date(dt):
    day = dt.day
    if 11 <= (day % 100) <= 13:
        suffix = "TH"
    else:
        suffix = {1: "ST", 2: "ND", 3: "RD"}.get(day % 10, "TH")
    return f"{day}{suffix} {dt.strftime('%b %Y').upper()}"


def _read_config_digest_gist_id():
    cfg = ROOT_DIR / "src" / "config.js"
    if not cfg.exists():
        return ""
    m = re.search(
        r"digestArchiveGistId\s*:\s*['\"]([^'\"]*)['\"]",
        cfg.read_text(encoding="utf-8"),
    )
    return m.group(1).strip() if m else ""


def _max_issue_number_from_delivery_dict(raw_log):
    highest = 0
    if not isinstance(raw_log, dict):
        return 0
    sent_dates = raw_log.get("sentDates") or {}
    if isinstance(sent_dates, dict):
        for rec in sent_dates.values():
            if isinstance(rec, dict):
                try:
                    num = int(rec.get("issueNumber") or 0)
                    if num > highest:
                        highest = num
                except (TypeError, ValueError):
                    pass
    return highest


def _fetch_raw_gist_json(archive_gist_id, filename):
    import urllib.request

    raw_url = f"https://gist.githubusercontent.com/pappater/{archive_gist_id}/raw/{filename}"
    req = urllib.request.Request(
        raw_url,
        headers={"Accept": "application/json", "User-Agent": "mockpoet-digest-generator"},
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def load_existing_archive():
    gist_token = (os.environ.get("GIST_TOKEN") or "").strip()
    archive_gist_id = (
        os.environ.get("DIGEST_ARCHIVE_GIST_ID") or _read_config_digest_gist_id()
    ).strip()

    gist_obj = None
    issues = []
    highest_seen_num = 0
    loaded_ok = False

    if archive_gist_id:
        if gist_token:
            for attempt in range(3):
                try:
                    from github import Github

                    gist_obj = Github(gist_token).get_gist(archive_gist_id)
                    if "digest_archive.json" in gist_obj.files:
                        raw = json.loads(gist_obj.files["digest_archive.json"].content or "{}")
                        if isinstance(raw.get("issues"), list):
                            issues = raw["issues"]
                            loaded_ok = True
                        try:
                            highest_seen_num = max(
                                highest_seen_num, int(raw.get("highestIssueNumber") or 0)
                            )
                        except (TypeError, ValueError):
                            pass
                    if "delivery_log.json" in gist_obj.files:
                        try:
                            dlog = json.loads(gist_obj.files["delivery_log.json"].content or "{}")
                            highest_seen_num = max(
                                highest_seen_num, _max_issue_number_from_delivery_dict(dlog)
                            )
                        except Exception:
                            pass
                    break
                except Exception as exc:
                    print(
                        f"WARNING: Attempt {attempt + 1}/3 failed to read archive from Gist API ({exc})."
                    )
                    if attempt < 2:
                        time.sleep(1.5 * (attempt + 1))

        if not loaded_ok:
            for attempt in range(2):
                try:
                    raw = _fetch_raw_gist_json(archive_gist_id, "digest_archive.json")
                    if isinstance(raw.get("issues"), list):
                        issues = raw["issues"]
                        loaded_ok = True
                    try:
                        highest_seen_num = max(
                            highest_seen_num, int(raw.get("highestIssueNumber") or 0)
                        )
                    except (TypeError, ValueError):
                        pass
                    break
                except Exception as exc:
                    print(
                        f"WARNING: Attempt {attempt + 1}/2 failed to read raw archive from Gist ({exc})."
                    )
                    if attempt == 0:
                        time.sleep(1.5)

        if highest_seen_num == 0 or not gist_token:
            try:
                dlog = _fetch_raw_gist_json(archive_gist_id, "delivery_log.json")
                highest_seen_num = max(
                    highest_seen_num, _max_issue_number_from_delivery_dict(dlog)
                )
            except Exception:
                pass

    if not issues and CACHE_ARCHIVE_PATH.exists():
        try:
            raw = json.loads(CACHE_ARCHIVE_PATH.read_text(encoding="utf-8"))
            if isinstance(raw.get("issues"), list):
                issues = raw["issues"]
                loaded_ok = True
            try:
                highest_seen_num = max(
                    highest_seen_num, int(raw.get("highestIssueNumber") or 0)
                )
            except (TypeError, ValueError):
                pass
        except Exception:
            pass

    for iss in issues:
        try:
            highest_seen_num = max(highest_seen_num, int(iss.get("issueNumber") or 0))
        except (TypeError, ValueError):
            pass

    load_failed = bool(archive_gist_id and not loaded_ok)
    return gist_obj, archive_gist_id, issues, highest_seen_num, load_failed


def _collect_recent_used(existing_issues):
    sorted_all = sorted(
        existing_issues,
        key=lambda x: (x.get("date", ""), int(x.get("issueNumber") or 0)),
        reverse=True,
    )
    recent = sorted_all[:30]
    recent_sites = sorted_all[:45]
    used_images = set()
    used_kurals = set()
    used_words = set()
    used_websites = set()
    used_lines = set()
    used_titles = set()
    used_urls = set()
    used_quotes = set()
    used_places = set()

    for iss in sorted_all:
        words = iss.get("words") or {}
        eng_w = (words.get("english") or {}).get("word")
        if eng_w:
            used_words.add(str(eng_w).strip().upper())
        tam_obj = words.get("tamil") or {}
        if tam_obj.get("word"):
            used_words.add(str(tam_obj["word"]).strip())
        if tam_obj.get("transliteration"):
            used_words.add(str(tam_obj["transliteration"]).strip().lower())

    for iss in recent:
        for img in iss.get("heroImages") or []:
            if img.get("imageUrl"):
                used_images.add(img["imageUrl"])
        for img in iss.get("triptychImages") or []:
            if img.get("imageUrl"):
                used_images.add(img["imageUrl"])
        ps = iss.get("posterShowcase") or {}
        for key in ("moviePoster", "albumCover"):
            if (ps.get(key) or {}).get("imageUrl"):
                used_images.add(ps[key]["imageUrl"])

        kural_num = (iss.get("kural") or {}).get("number")
        if kural_num is not None:
            used_kurals.add(kural_num)

    for iss in recent_sites:
        site_url = (iss.get("websiteOfTheDay") or {}).get("url")
        if site_url:
            used_websites.add(site_url)

    for iss in recent:
        ms = (iss.get("movieScript") or {}).get("line")
        if ms:
            used_lines.add(ms)
        bl = (iss.get("bookLines") or {}).get("line")
        if bl:
            used_lines.add(bl)

        for d in iss.get("dispatches") or []:
            if d.get("title"):
                used_titles.add(d["title"])
            if d.get("url"):
                used_urls.add(d["url"])

        qt = (iss.get("quote") or {}).get("text")
        if qt:
            used_quotes.add(qt)

        pl = (iss.get("latlong") or {}).get("place")
        if pl:
            used_places.add(pl)

    return {
        "images": used_images,
        "kurals": used_kurals,
        "words": used_words,
        "websites": used_websites,
        "lines": used_lines,
        "titles": used_titles,
        "urls": used_urls,
        "quotes": used_quotes,
        "places": used_places,
    }


def _get_previous_cursor_for_date(existing_issues, target_date_str):
    prior = [
        iss for iss in existing_issues
        if (iss.get("date") or "") < target_date_str
    ]
    if not prior:
        return None
    prior.sort(
        key=lambda x: (x.get("date", ""), int(x.get("issueNumber") or 0)),
        reverse=True,
    )
    prev_iss = prior[0]
    if isinstance(prev_iss.get("serialCursor"), dict) and prev_iss["serialCursor"].get("seriesKey"):
        return prev_iss["serialCursor"]
    for d in reversed(prev_iss.get("dispatches") or []):
        if d.get("novelKey") and isinstance(d.get("chapterNumber"), int):
            return {
                "seriesKey": d["novelKey"],
                "chapterNum": d["chapterNumber"],
            }
    return None


def build_issue_for_date(dt, issue_number, existing_issues, use_gemini=True):
    date_str = dt.strftime("%Y-%m-%d")
    seed_val = f"mockpoet-digest-{date_str}-{issue_number}"
    rng = random.Random(seed_val)
    used = _collect_recent_used(existing_issues)

    curated = select_curated_images(rng, exclude_urls=used["images"])
    words = generate_words_of_the_day(
        rng, recent_words=used["words"], use_gemini=use_gemini
    )
    previous_cursor = _get_previous_cursor_for_date(existing_issues, date_str)
    dispatches, serial_cursor = build_structured_dispatches(
        rng,
        used_titles=used["titles"],
        previous_cursor=previous_cursor,
        used_urls=used["urls"],
    )
    kural = select_kural_of_the_day(rng, used_numbers=used["kurals"])
    website = fetch_website_of_the_day(rng, used_urls=used["websites"])
    website.pop("moreUrl", None)
    wm = fetch_words_movies(rng, used_lines=used["lines"])
    quote = fetch_daily_quote(rng, used_quotes=used["quotes"])
    latlong = select_latlong(rng, used_places=used["places"])
    news_briefs = generate_news_briefs(rng, date_str, use_gemini=use_gemini)
    trending_web = fetch_world_frontpage_links(rng, limit=6)
    word_search = build_daily_word_search_spec(date_str, words, rng)
    daily_bitmap = build_daily_bitmap_spec(date_str, issue_number)
    pocket_note = get_pocket_note_for_date(date_str)

    return {
        "issueNumber": issue_number,
        "date": date_str,
        "dateLabel": format_ordinal_date(dt),
        "masthead": "MOCKPOET",
        "dailyBitmap": daily_bitmap,
        "pocketNote": pocket_note,
        "heroImages": curated["heroImages"],
        "words": {
            "english": words["english"],
            "tamil": words["tamil"],
        },
        "dispatches": dispatches,
        "trendingWeb": trending_web,
        "serialCursor": serial_cursor,
        "triptychImages": curated["triptychImages"],
        "kural": kural,
        "websiteOfTheDay": website,
        "movieScript": wm["movieScript"],
        "bookLines": wm["bookLines"],
        "quote": quote,
        "latlong": latlong,
        "newsBriefs": news_briefs,
        "wordSearch": word_search,
        "posterShowcase": curated["posterShowcase"],
        "sources": {
            "curatedImagesGist": CURATED_IMAGES_GIST_ID,
            "kuralNumber": kural.get("number"),
            "websiteSource": website.get("source", "curated-fallback"),
            "quoteSource": quote.get("source", "niche"),
            "notesIncluded": any(d.get("category") == "Field Note" for d in dispatches),
            "worldFrontpageCount": len(trending_web),
            "wordsGeneratedByGemini": bool(words.get("generatedByGemini")),
        },
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC"),
    }


def save_archive_to_gist(
    issues,
    gist_obj=None,
    archive_gist_id="",
    thirukkural_gist_id="",
    niche_quotes_gist_id="",
    latest_issue=None,
    highest_issue_number=0,
):
    sorted_candidates = sorted(
        issues,
        key=lambda x: (x.get("date", ""), int(x.get("issueNumber") or 0)),
        reverse=True,
    )
    ordered = []
    seen_dates = set()
    for iss in sorted_candidates:
        d = (iss.get("date") or "").strip()
        if d:
            if d in seen_dates:
                continue
            seen_dates.add(d)
        ordered.append(iss)

    for iss in ordered:
        iss["masthead"] = "MOCKPOET"
        if not isinstance(iss.get("pocketNote"), dict) or not iss["pocketNote"].get("text"):
            iss["pocketNote"] = get_pocket_note_for_date(iss.get("date", ""))
        if isinstance(iss.get("websiteOfTheDay"), dict):
            iss["websiteOfTheDay"].pop("moreUrl", None)
        for img_list_key in ("heroImages", "triptychImages"):
            for img in iss.get(img_list_key) or []:
                if isinstance(img, dict) and img.get("title"):
                    img["title"] = derive_apt_picture_title(
                        img.get("title"),
                        creator=img.get("creator", ""),
                        source_label=img.get("sourceLabel", ""),
                        image_url=img.get("imageUrl", ""),
                    )
        ps = iss.get("posterShowcase") or {}
        if isinstance(ps, dict):
            for key in ("moviePoster", "albumCover"):
                img = ps.get(key)
                if isinstance(img, dict) and img.get("title"):
                    img["title"] = derive_apt_picture_title(
                        img.get("title"),
                        creator=img.get("creator", ""),
                        source_label=img.get("sourceLabel", ""),
                        image_url=img.get("imageUrl", ""),
                    )

    computed_highest = max(
        [int(highest_issue_number or 0)]
        + [int(iss.get("issueNumber") or 0) for iss in ordered]
    )

    payload = {
        "title": "mockpoet Daily Digest Archive",
        "masthead": "MOCKPOET",
        "totalIssues": len(ordered),
        "highestIssueNumber": computed_highest,
        "archiveGistId": archive_gist_id,
        "thirukkuralGistId": thirukkural_gist_id,
        "nicheQuotesGistId": niche_quotes_gist_id,
        "curatedImagesGistId": CURATED_IMAGES_GIST_ID,
        "updatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC"),
        "issues": ordered,
    }
    encoded = json.dumps(payload, indent=2, ensure_ascii=False)

    CACHE_ARCHIVE_PATH.parent.mkdir(parents=True, exist_ok=True)
    CACHE_ARCHIVE_PATH.write_text(encoded, encoding="utf-8")

    gist_token = (os.environ.get("GIST_TOKEN") or "").strip()
    if gist_token:
        try:
            from github import Github, InputFileContent

            gh = Github(gist_token)
            archive_unchanged = False
            if gist_obj is not None and "digest_archive.json" in gist_obj.files:
                try:
                    existing_raw = json.loads(gist_obj.files["digest_archive.json"].content or "{}")
                    if existing_raw.get("issues") == ordered:
                        archive_unchanged = True
                except Exception:
                    archive_unchanged = False

            if archive_unchanged:
                print(f"INFO: Digest archive on Gist {archive_gist_id} unchanged; skipping Gist write.")
            else:
                files = {
                    "digest_archive.json": InputFileContent(encoded),
                    "README.md": InputFileContent(
                        "# MOCKPOET Daily Digest Archive\n\n"
                        f"Single source of truth Gist holding all {len(ordered)} daily editions for mockpoet.\n"
                    ),
                }
                if latest_issue and latest_issue.get("date"):
                    files[f"issue_{latest_issue['date']}.json"] = InputFileContent(
                        json.dumps(latest_issue, indent=2, ensure_ascii=False)
                    )

                if gist_obj is not None:
                    gist_obj.edit(
                        description=f"MOCKPOET Daily Digest Archive ({len(ordered)} issues)",
                        files=files,
                    )
                else:
                    created = gh.get_user().create_gist(
                        public=True,
                        files=files,
                        description=f"MOCKPOET Daily Digest Archive ({len(ordered)} issues)",
                    )
                    archive_gist_id = created.id
                    sync_digest_config_key("digestArchiveGistId", archive_gist_id)
                    payload["archiveGistId"] = archive_gist_id
                    encoded = json.dumps(payload, indent=2, ensure_ascii=False)
                    CACHE_ARCHIVE_PATH.write_text(encoded, encoding="utf-8")
                    created.edit(files={"digest_archive.json": InputFileContent(encoded)})
                    print(f"Created public Digest Archive Gist: {archive_gist_id}")
        except Exception as exc:
            print(f"WARNING: Could not update Digest Archive Gist ({exc}); cached only in temp dir.")
    else:
        print(f"INFO: GIST_TOKEN not set; wrote preview archive to {CACHE_ARCHIVE_PATH} (repo clean).")

    return payload


def generate_and_publish(force=False, seed_days=0, use_gemini=True):
    thirukkural_gist_id, _ = ensure_thirukkural_gist()
    niche_quotes_gist_id, _ = ensure_niche_quotes_gist()
    loaded = load_existing_archive()
    if len(loaded) == 5:
        gist_obj, archive_gist_id, existing, highest_seen_num, load_failed = loaded
    else:
        gist_obj, archive_gist_id, existing = loaded
        highest_seen_num = max([int(i.get("issueNumber") or 0) for i in existing] or [0])
        load_failed = False

    if load_failed and not existing:
        raise RuntimeError(
            f"Refusing to overwrite existing Digest Archive Gist ({archive_gist_id}) "
            "because the current archive could not be read. Aborting to preserve issue history."
        )

    now_ist = datetime.now(IST)
    issues = list(existing)
    running_max_num = max(
        [int(highest_seen_num or 0)] + [int(i.get("issueNumber") or 0) for i in issues]
    )

    if seed_days > 0 and len(issues) < seed_days:
        existing_dates = {i.get("date") for i in issues}
        needed_dates = []
        for offset in range(seed_days - 1, 0, -1):
            dt = now_ist - timedelta(days=offset)
            dstr = dt.strftime("%Y-%m-%d")
            if dstr not in existing_dates:
                needed_dates.append(dt)
        next_num = running_max_num + 1
        for dt in needed_dates:
            iss = build_issue_for_date(dt, next_num, issues, use_gemini=False)
            issues.insert(0, iss)
            running_max_num = max(running_max_num, next_num)
            next_num += 1

    today_str = now_ist.strftime("%Y-%m-%d")
    existing_today = next((i for i in issues if i.get("date") == today_str), None)

    if existing_today and not force:
        print(f"Issue for {today_str} (IST) already exists (#{existing_today.get('issueNumber')}).")
        today_issue = existing_today
    else:
        if existing_today and existing_today.get("issueNumber"):
            try:
                running_max_num = max(running_max_num, int(existing_today["issueNumber"]))
            except (TypeError, ValueError):
                pass
        issues = [i for i in issues if i.get("date") != today_str]
        next_issue_num = running_max_num + 1
        today_issue = build_issue_for_date(
            now_ist, next_issue_num, issues, use_gemini=use_gemini
        )
        running_max_num = max(running_max_num, next_issue_num)
        issues.insert(0, today_issue)
        print(
            f"Generated MOCKPOET Digest Issue #{next_issue_num} ({today_str} IST) "
            f"[Kural #{today_issue['kural'].get('number')}, Word: {today_issue['words']['english'].get('word')}]"
        )

    archive_payload = save_archive_to_gist(
        issues,
        gist_obj=gist_obj,
        archive_gist_id=archive_gist_id,
        thirukkural_gist_id=thirukkural_gist_id,
        niche_quotes_gist_id=niche_quotes_gist_id,
        latest_issue=today_issue,
        highest_issue_number=running_max_num,
    )
    return today_issue, archive_payload


def main():
    parser = argparse.ArgumentParser(description="Generate and archive MOCKPOET Daily Digest.")
    parser.add_argument("--force", action="store_true", help="Regenerate today's issue if present.")
    parser.add_argument(
        "--seed-days",
        type=int,
        default=30,
        help="Ensure at least N days exist in archive on bootstrap.",
    )
    parser.add_argument("--no-gemini", action="store_true", help="Disable Gemini API calls.")
    args = parser.parse_args()

    force_env = os.environ.get("FORCE_REGENERATE", "").lower() in ("1", "true", "yes")
    generate_and_publish(
        force=args.force or force_env,
        seed_days=args.seed_days,
        use_gemini=not args.no_gemini,
    )


if __name__ == "__main__":
    main()
