#!/usr/bin/env python3
"""
Renders the MOCKPOET Daily Digest issue as both:
  1. Table-based responsive HTML email faithful to the attached 3-page PDF layout.
  2. Clean plain-text fallback.
Includes MOCKPOET masthead, Daily Bayer Bitmap, Words of the Day, Dispatches
(Essay, How-To Guide, Stream of Consciousness, English Poetry, Tamil Poetry,
Field Note, and sequential Serial chapter), Thirukkural, Website of the Day,
2x2 Grid, and a concise non-clipped Almanac (Current Affairs with source links,
Article of the Day, History / On This Day, Curiosity / Fun Facts, Daily Word Search).
"""

import html
import random
import sys
from datetime import datetime, timezone
from pathlib import Path

_SCRIPTS_DIR = Path(__file__).resolve().parent
if str(_SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(_SCRIPTS_DIR))

from sources import (  # noqa: E402
    build_daily_bitmap_spec,
    build_daily_word_search_spec,
    build_word_search_puzzle,
    derive_apt_picture_title,
    render_bayer_bitmap_email_html,
)


def _e(value):
    return html.escape(str(value or ""))


def _u(value, fallback="#"):
    v = str(value or fallback).strip()
    if not (v.startswith("http://") or v.startswith("https://")):
        return html.escape(fallback, quote=True)
    return html.escape(v, quote=True)


EMAIL_ALMANAC_LABELS = [
    ("tamilNadu", "Current Affairs · Tamil Nadu"),
    ("india", "Current Affairs · India"),
    ("international", "Current Affairs · International"),
    ("tech", "Current Affairs · Tech"),
    ("ai", "Current Affairs · AI"),
    ("articleOfTheDay", "Article of the Day"),
    ("onThisDay", "History · On This Day"),
    ("funFacts", "Fun Facts"),
]

NEWS_BEATS_EMAIL = [
    ("tamilNadu", "Tamil Nadu"),
    ("india", "India"),
    ("international", "International"),
    ("tech", "Tech"),
    ("ai", "AI"),
]

# Gmail clips HTML messages strictly at 102,400 bytes (~102 KB).
MAX_GMAIL_SAFE_BYTES = 75000


def _trim_chars(text, max_chars=185):
    s = " ".join(str(text or "").split()).strip()
    if len(s) <= max_chars:
        return s
    cut = s[: max_chars - 1]
    sp = cut.rfind(" ")
    if sp > max_chars // 2:
        cut = cut[:sp]
    return cut.rstrip(" ,;:-") + "…"


def _build_email_almanac_html(
    issue, base_url, issue_date, max_article_paras=3, max_news_chars=185
):
    news_briefs = issue.get("newsBriefs") or {}
    beat_blocks = []

    # Compact Current Affairs (1 concise item per beat with verified source link)
    affairs_rows = []
    for beat_key, beat_label in NEWS_BEATS_EMAIL:
        val = news_briefs.get(beat_key)
        if not val:
            continue
        headline = ""
        detail = ""
        source_name = ""
        source_url = ""
        if isinstance(val, str):
            detail = val
        elif isinstance(val, list) and val:
            first = val[0]
            if isinstance(first, str):
                detail = first
            elif isinstance(first, dict):
                headline = first.get("headline") or ""
                detail = first.get("detail") or ""
                source_name = first.get("sourceName") or ""
                source_url = first.get("sourceUrl") or ""
        if not headline and not detail:
            continue
        short_detail = _trim_chars(detail, max_chars=max_news_chars) if detail else ""
        src_html = ""
        if source_url and str(source_url).startswith(("http://", "https://")):
            lbl = _e(source_name or "Source")
            src_html = (
                f' <a href="{_u(source_url, base_url)}" '
                'style="font-family:\'IBM Plex Mono\',Consolas,monospace;font-size:10.5px;font-weight:600;color:#0E0E0E;text-decoration:underline;white-space:nowrap;">'
                f"{lbl} &rarr;</a>"
            )
        hl_html = f'<strong style="color:#0E0E0E;">{_e(headline)}:</strong> ' if headline else ""
        affairs_rows.append(
            f'<p style="margin:0 0 8px;font-size:12.5px;line-height:1.54;color:#181818;">'
            f'<span style="display:inline-block;font-family:\'IBM Plex Mono\',Consolas,monospace;font-size:9.5px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;background:#0E0E0E;color:#F4F4F0;padding:1px 5px;margin-right:6px;">{_e(beat_label)}</span>'
            f"{hl_html}{_e(short_detail)}{src_html}</p>"
        )

    if affairs_rows:
        beat_blocks.append(
            '<tr><td style="padding:12px 0 6px;border-bottom:1px solid #D2D2CA;">'
            '<p style="margin:0 0 8px;font-family:\'IBM Plex Mono\',Consolas,monospace;font-size:10.5px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#0E0E0E;">CURRENT AFFAIRS &middot; BRIEF &amp; SOURCES</p>'
            + "".join(affairs_rows)
            + "</td></tr>"
        )

    aotd_val = news_briefs.get("articleOfTheDay")
    if aotd_val:
        if isinstance(aotd_val, str):
            aotd_html = (
                f'<p style="margin:0;font-size:13.5px;line-height:1.62;color:#181818;font-family:Georgia,\'Times New Roman\',serif;">'
                f"{_e(aotd_val)}</p>"
            )
        elif isinstance(aotd_val, dict):
            a_title = _e(aotd_val.get("title") or "")
            a_sub = _e(aotd_val.get("subtitle") or "")
            raw_paras = [p for p in (aotd_val.get("paragraphs") or []) if str(p).strip()]
            a_paras = raw_paras[:max_article_paras]
            a_take = _e(aotd_val.get("keyTakeaway") or "")
            para_html = "".join(
                f'<p style="margin:0 0 10px;font-size:13.5px;line-height:1.64;color:#181818;font-family:Georgia,\'Times New Roman\',serif;">{_e(p)}</p>'
                for p in a_paras
            )
            if len(raw_paras) > max_article_paras:
                digest_url = _u(f"{base_url}/digest/{issue_date}" if issue_date else f"{base_url}/digest", base_url)
                para_html += (
                    f'<p style="margin:0 0 10px;font-family:\'IBM Plex Mono\',Consolas,monospace;font-size:11px;">'
                    f'<a href="{digest_url}" style="color:#0E0E0E;text-decoration:underline;">Read full essay &amp; daily desk &rarr;</a></p>'
                )
            takeaway_html = (
                '<div style="margin-top:10px;padding:10px 12px;background:#F4F4F0;border:1px solid #141414;">'
                '<p style="margin:0 0 2px;font-family:\'IBM Plex Mono\',Consolas,monospace;font-size:10px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#0E0E0E;">KEY TAKEAWAY</p>'
                f'<p style="margin:0;font-size:12.5px;line-height:1.55;color:#181818;">{a_take}</p></div>'
                if a_take
                else ""
            )
            aotd_html = (
                (f'<p style="margin:0 0 4px;font-size:17px;font-weight:700;line-height:1.28;color:#0E0E0E;font-family:Georgia,\'Times New Roman\',serif;">{a_title}</p>' if a_title else "")
                + (f'<p style="margin:0 0 10px;font-family:\'IBM Plex Mono\',Consolas,monospace;font-size:11px;color:#70706B;">{a_sub}</p>' if a_sub else "")
                + para_html
                + takeaway_html
            )
        else:
            aotd_html = ""

        if aotd_html:
            beat_blocks.append(
                '<tr><td style="padding:14px 0;border-bottom:1px solid #D2D2CA;">'
                '<p style="margin:0 0 8px;font-family:\'IBM Plex Mono\',Consolas,monospace;font-size:10.5px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#0E0E0E;">ARTICLE OF THE DAY</p>'
                f"{aotd_html}</td></tr>"
            )

    on_this_day_val = news_briefs.get("onThisDay")
    if on_this_day_val:
        if isinstance(on_this_day_val, str):
            otd_html = f'<p style="margin:0;font-size:13px;line-height:1.6;color:#181818;">{_e(on_this_day_val)}</p>'
        elif isinstance(on_this_day_val, list):
            otd_rows = []
            picked_otd = on_this_day_val[:3]
            for idx, entry in enumerate(picked_otd):
                if isinstance(entry, dict):
                    yr = _e(entry.get("year") or "")
                    dt = _e(entry.get("detail") or "")
                    if not dt:
                        continue
                    mb = "8px" if idx < len(picked_otd) - 1 else "0"
                    yr_prefix = f'<strong style="font-family:\'IBM Plex Mono\',Consolas,monospace;color:#0E0E0E;margin-right:6px;">{yr}</strong> &mdash; ' if yr else ""
                    otd_rows.append(
                        f'<p style="margin:0 0 {mb};font-size:13px;line-height:1.58;color:#181818;">{yr_prefix}{dt}</p>'
                    )
            otd_html = "".join(otd_rows)
        else:
            otd_html = ""
        if otd_html:
            beat_blocks.append(
                '<tr><td style="padding:14px 0;border-bottom:1px solid #D2D2CA;">'
                '<p style="margin:0 0 8px;font-family:\'IBM Plex Mono\',Consolas,monospace;font-size:10.5px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#0E0E0E;">HISTORY &middot; ON THIS DAY</p>'
                f"{otd_html}</td></tr>"
            )

    fun_val = news_briefs.get("funFacts")
    if fun_val:
        if isinstance(fun_val, str):
            ff_html = f'<p style="margin:0;font-size:13px;line-height:1.6;color:#181818;">{_e(fun_val)}</p>'
        elif isinstance(fun_val, list):
            ff_parts = []
            picked_ff = fun_val[:2]
            for idx, entry in enumerate(picked_ff):
                if isinstance(entry, dict):
                    tp = _e(entry.get("topic") or "")
                    dt = _e(entry.get("detail") or "")
                    if not dt:
                        continue
                    mb = "8px" if idx < len(picked_ff) - 1 else "0"
                    prefix = f'<strong style="color:#0E0E0E;">{tp}:</strong> ' if tp else ""
                    ff_parts.append(
                        f'<p style="margin:0 0 {mb};font-size:13px;line-height:1.58;color:#181818;">{prefix}{dt}</p>'
                    )
            ff_html = "".join(ff_parts)
        else:
            ff_html = ""
        if ff_html:
            beat_blocks.append(
                '<tr><td style="padding:14px 0;border-bottom:1px solid #D2D2CA;">'
                '<p style="margin:0 0 8px;font-family:\'IBM Plex Mono\',Consolas,monospace;font-size:10.5px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#0E0E0E;">CURIOSITY &middot; FUN FACTS</p>'
                f"{ff_html}</td></tr>"
            )

    word_search = issue.get("wordSearch") or {}
    if not (word_search.get("words") or []):
        fallback_rng = random.Random(f"ws-fallback-{issue_date}")
        word_search = build_daily_word_search_spec(issue_date or "2026-12-08", issue.get("words") or {}, fallback_rng)
    ws_words = [str(w).strip().upper() for w in (word_search.get("words") or [])[:8] if str(w).strip()]
    if ws_words:
        puzzle = build_word_search_puzzle(issue_date or word_search.get("date") or "", ws_words, grid_size=12)
        grid = puzzle["grid"]
        placed_words = puzzle["words"] or ws_words
        ws_url = _u(f"{base_url}/word-search/{issue_date}" if issue_date else f"{base_url}/word-search", base_url)
        ws_theme = _e(word_search.get("theme") or "Daily Literary Puzzle")

        grid_rows = []
        for row_letters in grid:
            cells = "".join(
                f'<td width="23" height="23" align="center">{_e(ch)}</td>'
                for ch in row_letters
            )
            grid_rows.append(f"<tr>{cells}</tr>")
        grid_table = (
            '<table class="ws-g" role="presentation" border="1" bordercolor="#D2D2CA" cellpadding="0" cellspacing="0" '
            'style="border-collapse:collapse;border:1px solid #141414;background:#FAFAF7;margin:0 auto 12px;'
            'font-family:\'IBM Plex Mono\',Consolas,monospace;font-size:12px;font-weight:700;color:#0E0E0E;">'
            + "".join(grid_rows)
            + "</table>"
        )
        word_badges = " &middot; ".join(
            f'<span style="font-family:\'IBM Plex Mono\',Consolas,monospace;font-size:11.5px;font-weight:600;color:#0E0E0E;">{idx + 1:02d}. {_e(w)}</span>'
            for idx, w in enumerate(placed_words)
        )
        beat_blocks.append(
            '<tr><td style="padding:16px 0 4px;">'
            '<p style="margin:0 0 4px;font-family:\'IBM Plex Mono\',Consolas,monospace;font-size:10.5px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#0E0E0E;">DAILY WORD SEARCH &middot; 12&times;12 PUZZLE</p>'
            f'<p style="margin:0 0 12px;font-size:12.5px;line-height:1.5;color:#4D4D49;"><strong>{ws_theme}</strong> &mdash; Find all {len(placed_words)} words hidden across, down, or diagonally.</p>'
            f"{grid_table}"
            f'<p style="margin:0 0 10px;text-align:center;line-height:1.8;">{word_badges}</p>'
            f'<p style="margin:0;text-align:center;"><a href="{ws_url}" style="font-family:\'IBM Plex Mono\',Consolas,monospace;font-size:11px;font-weight:600;color:#0E0E0E;text-decoration:underline;">Solve interactively &amp; save streak on mockpoet &rarr;</a></p>'
            "</td></tr>"
        )

    if not beat_blocks:
        return ""

    return (
        '<tr><td style="padding:20px 24px 24px;border-bottom:1px solid #141414;background:#FAFAF7;">'
        '<p style="margin:0 0 8px;font-family:\'IBM Plex Mono\',Consolas,monospace;font-size:11px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:#0E0E0E;">DAILY ALMANAC &amp; FEATURED READ</p>'
        '<table role="presentation" cellpadding="0" cellspacing="0" width="100%">'
        + "".join(beat_blocks)
        + "</table></td></tr>"
    )


def _build_email_world_frontpage_html(issue, base_url, max_items=5, max_summary_chars=155):
    items = [it for it in (issue.get("trendingWeb") or []) if isinstance(it, dict) and it.get("url")]
    if not items:
        return ""

    shown = items[:max_items]
    rows_html = []
    for idx, it in enumerate(shown):
        title = _e(it.get("title") or "")
        url = _u(it.get("url"), base_url)
        domain = _e(it.get("domain") or "")
        cat = _e(it.get("category") or "Open Web")
        summary = _e(_trim_chars(it.get("summary") or "", max_chars=max_summary_chars))
        border_bottom = "border-bottom:1px solid #D2D2CA;padding-bottom:10px;margin-bottom:10px;" if idx < len(shown) - 1 else "margin-bottom:0;"
        rows_html.append(
            f'<div style="{border_bottom}">'
            f'<p style="margin:0 0 3px;font-family:\'IBM Plex Mono\',Consolas,monospace;font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#4D4D49;">'
            f'<span style="display:inline-block;background:#0E0E0E;color:#F4F4F0;padding:1px 5px;margin-right:6px;">{cat}</span>'
            f'{idx + 1:02d}. {domain}</p>'
            f'<p style="margin:0 0 4px;font-family:\'Archivo\',-apple-system,BlinkMacSystemFont,sans-serif;font-size:14.5px;font-weight:700;line-height:1.3;">'
            f'<a href="{url}" style="color:#0E0E0E;text-decoration:underline;">{title} &rarr;</a></p>'
            f'<p style="margin:0;font-family:Georgia,\'Times New Roman\',serif;font-size:12.5px;line-height:1.5;color:#2E2E2B;">{summary}</p>'
            '</div>'
        )

    frontpage_url = _u(f"{base_url}/reader/world_frontpage", base_url)
    return (
        '<tr><td style="padding:22px 24px;border-bottom:1px solid #141414;background:#FAFAF7;">'
        '<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin-bottom:12px;"><tr>'
        '<td align="left"><p style="margin:0;font-family:\'IBM Plex Mono\',Consolas,monospace;font-size:11px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:#0E0E0E;">THE WORLD FRONTPAGE &middot; TRENDING ACROSS THE WEB</p></td>'
        f'<td align="right"><a href="{frontpage_url}" style="font-family:\'IBM Plex Mono\',Consolas,monospace;font-size:10.5px;font-weight:600;color:#0E0E0E;text-decoration:underline;">Full index &rarr;</a></td>'
        '</tr></table>'
        + "".join(rows_html)
        + '</td></tr>'
    )


def build_digest_email_html(issue, site_url="https://pappater.github.io/mockpoet/"):
    base_url = site_url.rstrip("/")
    digest_archive_url = f"{base_url}/digest"
    safe_archive_url = _u(digest_archive_url, base_url)
    safe_site_url = _u(base_url, "https://pappater.github.io/mockpoet/")

    raw_masthead = str(issue.get("masthead") or "MOCKPOET").strip()
    masthead = _e("MOCKPOET" if raw_masthead.upper() == "PAPPATER" else raw_masthead)
    issue_date = issue.get("date", "")
    date_label = _e(issue.get("dateLabel") or issue_date.upper())
    issue_num = _e(issue.get("issueNumber") or 1)
    year_str = (
        str(issue_date[:4])
        if len(issue_date) >= 4
        else str(datetime.now(timezone.utc).year)
    )

    hero_images = issue.get("heroImages") or []
    hero_left = hero_images[0] if len(hero_images) > 0 else {}
    hero_right = hero_images[1] if len(hero_images) > 1 else hero_left

    def img_cell(img_obj, height_px=250, radius_px=0):
        src = _u((img_obj or {}).get("imageUrl"), "")
        apt_title = derive_apt_picture_title(
            (img_obj or {}).get("title") or "",
            creator=(img_obj or {}).get("creator") or "",
            source_label=(img_obj or {}).get("sourceLabel") or "",
            image_url=(img_obj or {}).get("imageUrl") or "",
        )
        alt = _e(apt_title or "Curated archive artwork")
        if not src:
            return (
                f'<div style="height:{height_px}px; background:#18181B; color:#FAFAF8; '
                f'display:block; padding:20px; border-radius:{radius_px}px; font-size:13px;">{alt}</div>'
            )
        return (
            f'<img src="{src}" alt="{alt}" width="100%" '
            f'style="display:block; width:100%; height:{height_px}px; object-fit:cover; border-radius:{radius_px}px; border:0;" />'
        )

    words = issue.get("words") or {}
    eng = words.get("english") or {}
    tam = words.get("tamil") or {}

    eng_word = _e(eng.get("word") or "")
    eng_ipa = _e(eng.get("ipa") or "")
    eng_pos = _e(eng.get("partOfSpeech") or "")
    eng_def = _e(eng.get("definition") or "")
    eng_example = _e(eng.get("example") or "")
    tam_word = _e(tam.get("word") or "")
    tam_translit = _e(tam.get("transliteration") or "")
    tam_meaning = _e(tam.get("meaning") or "")
    tam_subdef = _e(tam.get("tamilMeaning") or "")
    tam_example = _e(tam.get("example") or "")

    dispatches = issue.get("dispatches") or []
    dispatch_rows = []
    shown_dispatches = dispatches[:9]
    for idx, item in enumerate(shown_dispatches):
        num = _e(item.get("number") or (idx + 1))
        cat = _e(item.get("category") or "")
        coll = _e(item.get("collection") or "")
        title = _e(item.get("title") or "")
        summary = _e(item.get("summary") or "")
        item_url = _u(item.get("url"), safe_site_url)
        border_bottom = "border-bottom:1px solid #D2D2CA; padding-bottom:12px;" if idx < len(shown_dispatches) - 1 else ""
        cat_badge = (
            f'<span style="display:inline-block;background:#0E0E0E;color:#F4F4F0;padding:1px 6px;margin-right:6px;font-size:9.5px;letter-spacing:0.08em;">{cat}</span>'
            if cat
            else ""
        )
        head_label = f"{coll} &middot; {title}" if coll and coll != title else title
        dispatch_rows.append(
            f"""
            <div style="margin:0 0 13px; {border_bottom}">
              <p style="margin:0 0 4px; font-family:'IBM Plex Mono', Consolas, monospace; font-size:10.5px; font-weight:700; letter-spacing:0.05em; text-transform:uppercase; color:#0E0E0E;">
                {cat_badge}{num}. {head_label}
              </p>
              <p style="margin:0; font-family:Georgia, 'Times New Roman', serif; font-size:13.5px; line-height:1.58; color:#181818;">
                {summary}
                <a href="{item_url}" style="color:#0E0E0E; text-decoration:underline; margin-left:4px; font-family:'IBM Plex Mono', Consolas, monospace; font-size:11px; font-weight:600;">Read more &rarr;</a>
              </p>
            </div>
            """
        )
    dispatches_html = "\n".join(dispatch_rows)

    triptych = issue.get("triptychImages") or []
    t_cells = []
    for idx in range(3):
        t_img = triptych[idx] if idx < len(triptych) else (hero_left if idx % 2 == 0 else hero_right)
        border_right = "border-right:1px solid #141414;" if idx < 2 else ""
        t_cells.append(
            f'<td width="33.33%" valign="top" style="padding:0; {border_right}">{img_cell(t_img, height_px=240)}</td>'
        )
    triptych_row = "\n".join(t_cells)

    kural = issue.get("kural") or {}
    k_line1 = _e(kural.get("line1") or "")
    k_line2 = _e(kural.get("line2") or "")
    k_meaning = _e(kural.get("meaning") or "")
    k_num = _e(kural.get("number") or "")

    website = issue.get("websiteOfTheDay") or {}
    site_title = _e(website.get("title") or "Featured Website")
    site_href = _u(website.get("url"), "https://www.awwwards.com/")
    site_display = _e(website.get("displayUrl") or website.get("url") or "")
    site_note = _e(website.get("note") or "")
    site_shot = _u(website.get("screenshotUrl"), "")

    if site_shot:
        site_preview_html = (
            f'<a href="{site_href}" style="display:block; text-decoration:none;">'
            f'<img src="{site_shot}" alt="{site_title}" width="100%" style="display:block; width:100%; height:145px; object-fit:cover; border:1px solid #141414;" />'
            f"</a>"
        )
    else:
        site_preview_html = (
            f'<a href="{site_href}" style="display:block; text-decoration:none; background:#F4F4F0; border:1px solid #141414; padding:22px 16px;">'
            f'<p style="margin:0 0 8px; font-family:\'IBM Plex Mono\', Consolas, monospace; font-size:10px; letter-spacing:0.16em; text-transform:uppercase; color:#70706B;">WEBSITE OF THE DAY</p>'
            f'<p style="margin:0 0 6px; font-family:\'Archivo\', -apple-system, BlinkMacSystemFont, sans-serif; font-size:18px; font-weight:700; letter-spacing:-0.01em; text-transform:uppercase; color:#0E0E0E;">{site_title}</p>'
            f'<p style="margin:0; font-family:\'IBM Plex Mono\', Consolas, monospace; font-size:11px; color:#4D4D49;">{site_display}</p>'
            f"</a>"
        )

    ms = issue.get("movieScript") or {}
    bl = issue.get("bookLines") or {}
    qt = issue.get("quote") or {}
    ll = issue.get("latlong") or {}

    ps = issue.get("posterShowcase") or {}
    movie_poster = ps.get("moviePoster") or hero_left
    album_cover = ps.get("albumCover") or hero_right

    def showcase_caption_html(img_obj):
        apt = _e(
            derive_apt_picture_title(
                (img_obj or {}).get("title") or "",
                creator=(img_obj or {}).get("creator") or "",
                source_label=(img_obj or {}).get("sourceLabel") or "",
                image_url=(img_obj or {}).get("imageUrl") or "",
            )
        )
        credit_parts = [p for p in ((img_obj or {}).get("creator"), (img_obj or {}).get("sourceLabel")) if p]
        credit_line = (
            f'<p style="margin:3px 0 0; font-family:\'IBM Plex Mono\', Consolas, monospace; font-size:10px; color:#A2A29B;">{_e(" · ".join(credit_parts))}</p>'
            if credit_parts
            else ""
        )
        return (
            f'<p style="margin:10px 0 0; font-family:Georgia, \'Times New Roman\', serif; font-size:13px; font-weight:600; color:#F4F4F0; line-height:1.35;">{apt}</p>'
            + credit_line
        )

    poster_caption_html = showcase_caption_html(movie_poster)
    album_caption_html = showcase_caption_html(album_cover)

    bitmap_spec = issue.get("dailyBitmap") or build_daily_bitmap_spec(
        issue_date or datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        issue.get("issueNumber") or 1,
    )
    bitmap_row_html = render_bayer_bitmap_email_html(bitmap_spec, site_url=base_url)

    from sources import get_pocket_note_for_date

    pocket_note = issue.get("pocketNote")
    if not isinstance(pocket_note, dict) or not pocket_note.get("text"):
        pocket_note = get_pocket_note_for_date(issue_date)

    pn_roman = _e(pocket_note.get("roman") or "I")
    pn_category = _e(pocket_note.get("category") or "Pocket Note")
    pn_title = _e(pocket_note.get("title") or "Quiet Reading Note")
    pn_text = _e(pocket_note.get("text") or "")
    pn_reflection = _e(pocket_note.get("reflection") or "")
    pn_related_key = str(pocket_note.get("relatedKey") or "").strip()
    pn_related_label = _e(pocket_note.get("relatedLabel") or "Library")
    pn_related_url = _u(f"{base_url}/reader/{pn_related_key}" if pn_related_key else base_url, safe_site_url)

    pocket_note_html = (
        '<tr><td style="padding:22px 24px;border-bottom:1px solid #141414;background:#FAFAF7;">'
        '<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin-bottom:8px;"><tr>'
        f'<td align="left" style="font-family:\'IBM Plex Mono\',Consolas,monospace;font-size:10.5px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#0E0E0E;">POCKET NOTE &middot; NO. {pn_roman} &middot; {pn_category}</td>'
        f'<td align="right"><a href="{pn_related_url}" style="font-family:\'IBM Plex Mono\',Consolas,monospace;font-size:10.5px;font-weight:600;color:#0E0E0E;text-decoration:underline;">{pn_related_label} &rarr;</a></td>'
        '</tr></table>'
        f'<p style="margin:0 0 8px;font-family:\'Archivo\',-apple-system,BlinkMacSystemFont,sans-serif;font-size:18px;font-weight:700;letter-spacing:-0.015em;color:#0E0E0E;">{pn_title}</p>'
        f'<p style="margin:0 0 10px;padding-left:14px;border-left:2px solid #0E0E0E;font-family:Georgia,\'Times New Roman\',serif;font-size:14.5px;line-height:1.65;color:#141414;">&ldquo;{pn_text}&rdquo;</p>'
        + (f'<p style="margin:0;font-family:Georgia,\'Times New Roman\',serif;font-size:12.5px;line-height:1.55;color:#4D4D49;">{pn_reflection}</p>' if pn_reflection else '')
        + '</td></tr>'
    )

    eng_pos_html = f' &middot; {eng_pos}' if eng_pos else ''
    eng_example_html = (
        f'<p style="margin:8px 0 0; font-family:Georgia, \'Times New Roman\', serif; font-style:italic; font-size:12.5px; line-height:1.5; color:#C8C8C0;">&ldquo;{eng_example}&rdquo;</p>'
        if eng_example
        else ''
    )
    tam_subdef_html = (
        f'<p style="margin:6px 0 0; font-size:12px; line-height:1.48; color:#C8C8C0;">{tam_subdef}</p>'
        if tam_subdef
        else ''
    )
    tam_example_html = (
        f'<p style="margin:6px 0 0; font-size:12px; line-height:1.48; font-style:italic; color:#B4B4AC;">&ldquo;{tam_example}&rdquo;</p>'
        if tam_example
        else ''
    )

    def render_document(almanac_html, frontpage_html):
        raw_doc = f"""<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>.ws-g td{{width:23px;height:23px;border:1px solid #D2D2CA;text-align:center;vertical-align:middle;font-family:'IBM Plex Mono',Consolas,monospace;font-size:12px;font-weight:700;color:#0E0E0E;padding:0;line-height:23px;}}@media only screen and (max-width:560px){{.mp-word-col{{display:block !important;width:100% !important;box-sizing:border-box !important;border-right:0 !important;border-bottom:1px solid #363631 !important;padding:18px 18px !important;}}.mp-word-col--last{{border-bottom:0 !important;}}.mp-pad-mobile{{padding:18px 16px !important;}}}}</style>
</head>
<body style="margin:0; padding:24px 10px; background:#F4F4F0; color:#181818; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:640px; margin:0 auto; background:#FAFAF7; border:1px solid #141414;">
    <!-- 0. ARCHIVE SPEC BAR -->
    <tr>
      <td style="padding:10px 18px; border-bottom:1px solid #141414; background:#F4F4F0;">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td align="left" style="font-family:'IBM Plex Mono', Consolas, monospace; font-size:10px; font-weight:600; letter-spacing:0.1em; text-transform:uppercase; color:#4D4D49;">
              MOCKPOET ARCHIVE
            </td>
            <td align="right" style="font-family:'IBM Plex Mono', Consolas, monospace; font-size:10px; font-weight:600; letter-spacing:0.1em; text-transform:uppercase; color:#4D4D49;">
              ISSUE #{issue_num} &middot; {date_label}
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- 1. INK MASTHEAD -->
    <tr>
      <td style="background:#0E0E0E; color:#F4F4F0; text-align:center; padding:34px 24px 36px; border-bottom:1px solid #141414;">
        <p style="margin:0 0 12px; font-family:'IBM Plex Mono', Consolas, monospace; font-size:11px; letter-spacing:0.22em; text-transform:uppercase; color:#D2D2CA;">
          {date_label}, ISSUE {issue_num}
        </p>
        <h1 style="margin:0; font-family:'Archivo', -apple-system, BlinkMacSystemFont, sans-serif; font-size:38px; font-weight:700; letter-spacing:0.24em; text-transform:uppercase; color:#F4F4F0; line-height:1.08;">
          {masthead}
        </h1>
      </td>
    </tr>

    <!-- 1B. DAILY BAYER 4x4 BITMAP PLATE -->
    {bitmap_row_html}

    <!-- 2. HERO 2-UP ARTWORKS (HAIRLINE GRID) -->
    <tr>
      <td style="padding:0; border-bottom:1px solid #141414;">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td width="50%" valign="top" style="padding:0; border-right:1px solid #141414;">
              {img_cell(hero_left, height_px=250)}
            </td>
            <td width="50%" valign="top" style="padding:0;">
              {img_cell(hero_right, height_px=250)}
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- 3A. FULL-WIDTH TOP BAND: ENGLISH & TAMIL WORDS OF THE DAY (STACKS CLEANLY ON MOBILE) -->
    <tr>
      <td style="padding:0; background:#0E0E0E; color:#F4F4F0; border-bottom:1px solid #141414;">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td class="mp-word-col" width="50%" valign="top" style="background:#0E0E0E; color:#F4F4F0; padding:22px 22px; border-right:1px solid #363631;">
              <p style="margin:0 0 8px; font-family:'IBM Plex Mono', Consolas, monospace; font-size:10px; font-weight:600; letter-spacing:0.14em; text-transform:uppercase; color:#D2D2CA;">English Word of the Day</p>
              <p style="margin:0 0 4px; font-family:'Archivo', -apple-system, BlinkMacSystemFont, sans-serif; font-size:19px; font-weight:700; letter-spacing:0.1em; text-transform:uppercase; color:#F4F4F0;">
                {eng_word}
              </p>
              <p style="margin:0 0 10px; font-family:'IBM Plex Mono', Consolas, monospace; font-size:11.5px; letter-spacing:0.04em; color:#D2D2CA;">
                {eng_ipa}{eng_pos_html}
              </p>
              <p style="margin:0; font-size:13px; line-height:1.58; color:#F4F4F0;">
                {eng_def}
              </p>
              {eng_example_html}
            </td>
            <td class="mp-word-col mp-word-col--last" width="50%" valign="top" style="background:#0E0E0E; color:#F4F4F0; padding:22px 22px;">
              <p style="margin:0 0 8px; font-family:'IBM Plex Mono', Consolas, monospace; font-size:10px; font-weight:600; letter-spacing:0.14em; text-transform:uppercase; color:#D2D2CA;">Tamil Word of the Day</p>
              <p style="margin:0 0 4px; font-size:21px; font-weight:700; color:#F4F4F0;">
                {tam_word}
              </p>
              <p style="margin:0 0 10px; font-family:'IBM Plex Mono', Consolas, monospace; font-size:11.5px; color:#D2D2CA;">
                {tam_translit}
              </p>
              <p style="margin:0; font-size:13px; line-height:1.55; color:#EAEAE4;">
                {tam_meaning}
              </p>
              {tam_subdef_html}
              {tam_example_html}
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- 3B. FULL-WIDTH ARTICLES & DISPATCH LIST BELOW -->
    <tr>
      <td class="mp-pad-mobile" style="padding:24px 24px; background:#FAFAF7; border-bottom:1px solid #141414;">
        <p style="margin:0 0 14px; font-family:'IBM Plex Mono', Consolas, monospace; font-size:10px; font-weight:700; letter-spacing:0.16em; text-transform:uppercase; color:#4D4D49; border-bottom:1px solid #D2D2CA; padding-bottom:8px;">
          Today&rsquo;s Reading &amp; Articles ({len(shown_dispatches)})
        </p>
        {dispatches_html}
      </td>
    </tr>

    <!-- 4. 3-UP TRIPTYCH GALLERY -->
    <tr>
      <td style="padding:0; border-bottom:1px solid #141414;">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            {triptych_row}
          </tr>
        </table>
      </td>
    </tr>

    <!-- 5. FULL-WIDTH INVERTED THIRUKKURAL BAND -->
    <tr>
      <td style="background:#0E0E0E; color:#F4F4F0; padding:34px 28px; border-bottom:1px solid #141414;">
        <p style="margin:0 0 10px; font-family:'IBM Plex Mono', Consolas, monospace; font-size:10px; letter-spacing:0.2em; text-transform:uppercase; color:#D2D2CA;">
          THIRUKKURAL &middot; #{k_num}
        </p>
        <p style="margin:0 0 4px; font-size:19px; font-weight:700; line-height:1.55; color:#F4F4F0;">
          {k_line1}
        </p>
        <p style="margin:0 0 14px; font-size:19px; font-weight:700; line-height:1.55; color:#F4F4F0;">
          {k_line2}
        </p>
        <p style="margin:0; font-size:13.5px; line-height:1.62; color:#DFDFD8; font-family:Georgia, 'Times New Roman', serif; font-style:italic;">
          &ldquo;{k_meaning}&rdquo;
        </p>
      </td>
    </tr>

    <!-- 6. WEBSITE OF THE DAY SPLIT ROW -->
    <tr>
      <td style="padding:24px; border-bottom:1px solid #141414; background:#FAFAF7;">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td width="46%" valign="top" style="padding-right:18px;">
              {site_preview_html}
            </td>
            <td width="54%" valign="top" style="padding-top:4px;">
              <p style="margin:0 0 10px; font-family:Georgia, 'Times New Roman', serif; font-size:14px; line-height:1.58; color:#181818;">
                {site_note}
              </p>
              <p style="margin:0; font-family:'IBM Plex Mono', Consolas, monospace; font-size:12px;">
                <a href="{site_href}" style="color:#0E0E0E; text-decoration:underline;">{site_display}</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- 6B. THE WORLD FRONTPAGE (TRENDING ACROSS THE WEB) -->
    {frontpage_html}

    <!-- 7. 2x2 EXPOSED SWISS GRID (MOVIE SCRIPT / BOOK LINES / QUOTE / LATLONG) -->
    <tr>
      <td style="padding:0; border-bottom:1px solid #141414; background:#FAFAF7;">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td width="50%" valign="top" style="padding:20px 22px; border-right:1px solid #141414; border-bottom:1px solid #141414;">
              <p style="margin:0 0 6px; font-family:'IBM Plex Mono', Consolas, monospace; font-size:10px; font-weight:700; letter-spacing:0.18em; text-transform:uppercase; color:#0E0E0E;">
                MOVIE SCRIPT
              </p>
              <p style="margin:0; font-family:Georgia, 'Times New Roman', serif; font-size:13.5px; line-height:1.58; color:#181818;">
                {_e(ms.get("line"))} &ndash; {_e(ms.get("source"))}
              </p>
            </td>
            <td width="50%" valign="top" style="padding:20px 22px; border-bottom:1px solid #141414;">
              <p style="margin:0 0 6px; font-family:'IBM Plex Mono', Consolas, monospace; font-size:10px; font-weight:700; letter-spacing:0.18em; text-transform:uppercase; color:#0E0E0E;">
                BOOK LINES
              </p>
              <p style="margin:0; font-family:Georgia, 'Times New Roman', serif; font-size:13.5px; line-height:1.58; color:#181818;">
                {_e(bl.get("line"))} &ndash; {_e(bl.get("source"))}
              </p>
            </td>
          </tr>
          <tr>
            <td width="50%" valign="top" style="padding:20px 22px; border-right:1px solid #141414;">
              <p style="margin:0 0 6px; font-family:'IBM Plex Mono', Consolas, monospace; font-size:10px; font-weight:700; letter-spacing:0.18em; text-transform:uppercase; color:#0E0E0E;">
                QUOTE
              </p>
              <p style="margin:0; font-family:Georgia, 'Times New Roman', serif; font-size:13.5px; line-height:1.58; color:#181818;">
                {_e(qt.get("text"))} &ndash; {_e(qt.get("author"))}
              </p>
            </td>
            <td width="50%" valign="top" style="padding:20px 22px;">
              <p style="margin:0 0 6px; font-family:'IBM Plex Mono', Consolas, monospace; font-size:10px; font-weight:700; letter-spacing:0.18em; text-transform:uppercase; color:#0E0E0E;">
                LATLONG
              </p>
              <p style="margin:0 0 2px; font-family:Georgia, 'Times New Roman', serif; font-size:13.5px; line-height:1.5; color:#181818;">
                {_e(ll.get("place"))}
              </p>
              <p style="margin:0; font-size:11.5px; color:#70706B; font-family:'IBM Plex Mono', Consolas, monospace;">
                {_e(ll.get("latlong"))}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- 7B. POCKET NOTE OF THE DAY -->
    {pocket_note_html}

    {almanac_html}

    <!-- 8. INVERTED FOOTER SHOWCASE (SHARP 0PX CORNERS, APT PICTURE TITLES) -->
    <tr>
      <td style="background:#0E0E0E; color:#F4F4F0; padding:28px 22px 26px;">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td width="50%" valign="top" style="padding-right:10px; text-align:left;">
              {img_cell(movie_poster, height_px=270, radius_px=0)}
              {poster_caption_html}
            </td>
            <td width="50%" valign="top" style="padding-left:10px; text-align:left;">
              {img_cell(album_cover, height_px=270, radius_px=0)}
              {album_caption_html}
            </td>
          </tr>
        </table>

        <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin-top:24px; border-top:1px solid #363631; padding-top:16px;">
          <tr>
            <td align="left" valign="middle">
              <a href="{safe_archive_url}" style="color:#F4F4F0; font-family:'IBM Plex Mono', Consolas, monospace; font-size:11.5px; text-decoration:underline;">
                view all archive on mockpoet
              </a>
            </td>
            <td align="right" valign="middle">
              <p style="margin:0; font-family:'IBM Plex Mono', Consolas, monospace; font-size:11px; color:#A2A29B;">
                Copyright &copy; {year_str} mockpoet, All rights reserved.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""
        return "\n".join(
            line.lstrip()
            for line in raw_doc.splitlines()
            if line.strip() and not line.lstrip().startswith("<!--")
        )

    almanac_html = _build_email_almanac_html(
        issue, base_url, issue_date, max_article_paras=3, max_news_chars=185
    )
    frontpage_html = _build_email_world_frontpage_html(
        issue, base_url, max_items=5, max_summary_chars=155
    )
    html_out = render_document(almanac_html, frontpage_html)
    if len(html_out.encode("utf-8")) > MAX_GMAIL_SAFE_BYTES:
        almanac_html = _build_email_almanac_html(
            issue, base_url, issue_date, max_article_paras=1, max_news_chars=130
        )
        frontpage_html = _build_email_world_frontpage_html(
            issue, base_url, max_items=4, max_summary_chars=110
        )
        html_out = render_document(almanac_html, frontpage_html)
    return html_out


def build_digest_email_plain(issue, site_url="https://pappater.github.io/mockpoet/"):
    base_url = site_url.rstrip("/")
    digest_archive_url = f"{base_url}/digest"
    words = issue.get("words") or {}
    eng = words.get("english") or {}
    tam = words.get("tamil") or {}
    kural = issue.get("kural") or {}
    site = issue.get("websiteOfTheDay") or {}
    ms = issue.get("movieScript") or {}
    bl = issue.get("bookLines") or {}
    qt = issue.get("quote") or {}
    ll = issue.get("latlong") or {}
    news_briefs = issue.get("newsBriefs") or {}
    issue_date = issue.get("date", "")
    bitmap_spec = issue.get("dailyBitmap") or build_daily_bitmap_spec(
        issue_date or datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        issue.get("issueNumber") or 1,
    )
    bitmap_url = f"{base_url}/bitmaps/{issue_date}" if issue_date else f"{base_url}/bitmaps"

    lines = [
        f"{issue.get('dateLabel', issue.get('date', ''))} — ISSUE {issue.get('issueNumber', 1)}",
        "MOCKPOET",
        "",
        f"DAILY ILLUSTRATION: Plate #{bitmap_spec.get('plateNumber')} · {bitmap_spec.get('title')} ({bitmap_url})",
        "",
        f"ENGLISH WORD: {eng.get('word', '')} {eng.get('ipa', '')}",
        f"{eng.get('definition', '')}",
        f"TAMIL WORD: {tam.get('word', '')} ({tam.get('transliteration', '')}) — {tam.get('meaning', '')}",
        "",
    ]
    for item in (issue.get("dispatches") or [])[:9]:
        cat_label = f"[{item['category']}] " if item.get("category") else ""
        lines.append(f"{item.get('number')}. {cat_label}{item.get('collection', '')} — {item.get('title')} — {item.get('summary')} ({item.get('url')})")
    trending_web = [it for it in (issue.get("trendingWeb") or []) if isinstance(it, dict) and it.get("url")]
    if trending_web:
        lines.extend(["", "THE WORLD FRONTPAGE · TRENDING ACROSS THE WEB:"])
        for idx, it in enumerate(trending_web[:5], start=1):
            lines.append(
                f"{idx:02d}. [{it.get('category', 'Web')}] {it.get('title', '')} ({it.get('domain', '')}) — {it.get('url', '')}"
            )
    lines.extend(
        [
            "",
            f"THIRUKKURAL #{kural.get('number', '')}:",
            kural.get("line1", ""),
            kural.get("line2", ""),
            f"Meaning: {kural.get('meaning', '')}",
            "",
            f"WEBSITE OF THE DAY: {site.get('title', '')} — {site.get('url', '')}",
            f"MOVIE SCRIPT: {ms.get('line', '')} - {ms.get('source', '')}",
            f"BOOK LINES: {bl.get('line', '')} - {bl.get('source', '')}",
            f"QUOTE: {qt.get('text', '')} - {qt.get('author', '')}",
            f"LATLONG: {ll.get('place', '')} ({ll.get('latlong', '')})",
            "",
            f"POCKET NOTE ({(issue.get('pocketNote') or {}).get('title', 'Note')}): {(issue.get('pocketNote') or {}).get('text', '')}",
            (issue.get("pocketNote") or {}).get("reflection", ""),
        ]
    )
    if news_briefs:
        lines.extend(["", "DAILY ALMANAC & FEATURED READ:"])
        for key, label in EMAIL_ALMANAC_LABELS:
            val = news_briefs.get(key)
            if not val:
                continue
            lines.append("")
            lines.append(f"[{label.upper()}]")
            if isinstance(val, str):
                lines.append(val)
            elif key == "articleOfTheDay" and isinstance(val, dict):
                if val.get("title"):
                    lines.append(val["title"])
                if val.get("subtitle"):
                    lines.append(val["subtitle"])
                for para in (val.get("paragraphs") or [])[:3]:
                    lines.append(str(para))
                if val.get("keyTakeaway"):
                    lines.append(f"Key Takeaway: {val['keyTakeaway']}")
            elif isinstance(val, list):
                limit = 3 if key == "onThisDay" else (1 if key in ("tamilNadu", "india", "international", "tech", "ai") else 2)
                for entry in val[:limit]:
                    if isinstance(entry, dict):
                        if "year" in entry:
                            yr = entry.get("year")
                            prefix = f"{yr} — " if yr else ""
                            lines.append(f"* {prefix}{entry.get('detail', '')}")
                        elif "topic" in entry:
                            tp = entry.get("topic")
                            prefix = f"{tp}: " if tp else ""
                            lines.append(f"* {prefix}{entry.get('detail', '')}")
                        else:
                            hl = entry.get("headline", "")
                            dt = _trim_chars(entry.get("detail", ""), 185)
                            src_u = entry.get("sourceUrl", "")
                            src_n = entry.get("sourceName", "Source")
                            src_suffix = f" ({src_n}: {src_u})" if src_u else ""
                            lines.append(
                                (f"* {hl}: {dt}{src_suffix}" if hl and dt else f"* {hl or dt}{src_suffix}")
                            )
                    elif isinstance(entry, str):
                        lines.append(f"* {entry}")

    word_search = issue.get("wordSearch") or {}
    if not (word_search.get("words") or []):
        fallback_rng = random.Random(f"ws-fallback-{issue_date}")
        word_search = build_daily_word_search_spec(issue_date or "2026-12-08", words, fallback_rng)
    ws_words = [str(w).strip().upper() for w in (word_search.get("words") or [])[:8] if str(w).strip()]
    if ws_words:
        puzzle = build_word_search_puzzle(issue_date or word_search.get("date") or "", ws_words, grid_size=12)
        ws_url = f"{base_url}/word-search/{issue_date}" if issue_date else f"{base_url}/word-search"
        grid_lines = [" ".join(row) for row in puzzle["grid"]]
        lines.extend(
            [
                "",
                f"DAILY WORD SEARCH ({word_search.get('theme') or 'Daily Literary Puzzle'}):",
                *grid_lines,
                "",
                "Find: " + ", ".join(puzzle["words"] or ws_words),
                f"Play puzzle: {ws_url}",
            ]
        )

    lines.extend(["", f"view all archive on mockpoet: {digest_archive_url}"])
    return "\n".join(lines)
