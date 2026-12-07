#!/usr/bin/env python3
"""
Renders the MOCKPOET Daily Digest issue as both:
  1. Table-based responsive HTML email faithful to the attached 3-page PDF layout.
  2. Clean plain-text fallback.
Includes MOCKPOET masthead, Website of the Day (without "for more ..."),
link-free Daily Desk (Tamil Nadu, India, International, Tech, AI, History/On This Day,
Article of the Day, Fun Facts), and "view all archive on mockpoet" footer link.
"""

import html
from datetime import datetime, timezone


def _e(value):
    return html.escape(str(value or ""))


def _u(value, fallback="#"):
    v = str(value or fallback).strip()
    if not (v.startswith("http://") or v.startswith("https://")):
        return html.escape(fallback, quote=True)
    return html.escape(v, quote=True)


NEWS_FIELD_LABELS = [
    ("tamilNadu", "Tamil Nadu"),
    ("india", "India"),
    ("international", "International"),
    ("tech", "Tech"),
    ("ai", "AI"),
    ("onThisDay", "History · On This Day"),
    ("articleOfTheDay", "Article of the Day"),
    ("funFacts", "Fun Facts"),
]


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
        alt = _e((img_obj or {}).get("title") or "Curated archive artwork")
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
    eng_def = _e(eng.get("definition") or "")
    tam_word = _e(tam.get("word") or "")
    tam_translit = _e(tam.get("transliteration") or "")
    tam_meaning = _e(tam.get("meaning") or "")

    dispatches = issue.get("dispatches") or []
    dispatch_rows = []
    for item in dispatches[:4]:
        num = _e(item.get("number") or "")
        title = _e(item.get("title") or "")
        summary = _e(item.get("summary") or "")
        item_url = _u(item.get("url"), safe_site_url)
        dispatch_rows.append(
            f"""
            <div style="margin:0 0 18px;">
              <p style="margin:0 0 4px; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size:12px; font-weight:700; color:#111113;">
                {num} &middot; {title}
              </p>
              <p style="margin:0; font-family:Georgia, 'Times New Roman', serif; font-size:13.5px; line-height:1.58; color:#27272A;">
                {summary}
                <a href="{item_url}" style="color:#111113; text-decoration:underline; margin-left:4px; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size:12px;">Read more</a>
              </p>
            </div>
            """
        )
    dispatches_html = "\n".join(dispatch_rows)

    triptych = issue.get("triptychImages") or []
    t_cells = []
    for idx in range(3):
        t_img = triptych[idx] if idx < len(triptych) else (hero_left if idx % 2 == 0 else hero_right)
        t_cells.append(
            f'<td width="33.33%" valign="top" style="padding:0 2px;">{img_cell(t_img, height_px=240)}</td>'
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
            f'<img src="{site_shot}" alt="{site_title}" width="100%" style="display:block; width:100%; height:145px; object-fit:cover; border:1px solid #18181B;" />'
            f"</a>"
        )
    else:
        site_preview_html = (
            f'<a href="{site_href}" style="display:block; text-decoration:none; background:#F4F4F0; border:1px solid #18181B; padding:22px 16px;">'
            f'<p style="margin:0 0 8px; font-family:-apple-system, BlinkMacSystemFont, \'Segoe UI\', sans-serif; font-size:10px; letter-spacing:0.16em; text-transform:uppercase; color:#52525B;">WEBSITE OF THE DAY</p>'
            f'<p style="margin:0 0 6px; font-family:-apple-system, BlinkMacSystemFont, \'Segoe UI\', sans-serif; font-size:18px; font-weight:700; letter-spacing:0.04em; text-transform:uppercase; color:#111113;">{site_title}</p>'
            f'<p style="margin:0; font-family:monospace; font-size:11px; color:#52525B;">{site_display}</p>'
            f"</a>"
        )

    ms = issue.get("movieScript") or {}
    bl = issue.get("bookLines") or {}
    qt = issue.get("quote") or {}
    ll = issue.get("latlong") or {}

    news_briefs = issue.get("newsBriefs") or {}
    beat_blocks = []
    for key, label in (
        ("tamilNadu", "Tamil Nadu"),
        ("india", "India"),
        ("international", "International"),
        ("tech", "Tech"),
        ("ai", "AI"),
    ):
        val = news_briefs.get(key)
        if not val:
            continue
        if isinstance(val, str):
            items_html = f'<p style="margin:0; font-size:13px; line-height:1.6; color:#27272A;">{_e(val)}</p>'
        elif isinstance(val, list):
            story_parts = []
            for idx, entry in enumerate(val):
                if isinstance(entry, dict):
                    hl = _e(entry.get("headline") or "")
                    dt = _e(entry.get("detail") or "")
                    if not (hl or dt):
                        continue
                    margin_bottom = "10px" if idx < len(val) - 1 else "0"
                    story_parts.append(
                        f'<div style="margin:0 0 {margin_bottom};">'
                        + (f'<p style="margin:0 0 2px; font-size:13px; font-weight:700; line-height:1.45; color:#111113;">{hl}</p>' if hl else "")
                        + (f'<p style="margin:0; font-size:13px; line-height:1.58; color:#27272A;">{dt}</p>' if dt else "")
                        + "</div>"
                    )
                elif isinstance(entry, str) and entry.strip():
                    story_parts.append(
                        f'<p style="margin:0 0 8px; font-size:13px; line-height:1.58; color:#27272A;">{_e(entry)}</p>'
                    )
            items_html = "".join(story_parts)
        else:
            items_html = ""

        if items_html:
            beat_blocks.append(
                f"""
                <tr>
                  <td style="padding:12px 0; border-bottom:1px solid #E4E4E7;">
                    <p style="margin:0 0 8px; font-size:10.5px; font-weight:700; letter-spacing:0.16em; text-transform:uppercase; color:#111113;">
                      {_e(label)}
                    </p>
                    {items_html}
                  </td>
                </tr>
                """
            )

    on_this_day_val = news_briefs.get("onThisDay")
    if on_this_day_val:
        if isinstance(on_this_day_val, str):
            otd_html = f'<p style="margin:0; font-size:13px; line-height:1.6; color:#27272A;">{_e(on_this_day_val)}</p>'
        elif isinstance(on_this_day_val, list):
            otd_rows = []
            for idx, entry in enumerate(on_this_day_val):
                if isinstance(entry, dict):
                    yr = _e(entry.get("year") or "")
                    dt = _e(entry.get("detail") or "")
                    if not dt:
                        continue
                    mb = "8px" if idx < len(on_this_day_val) - 1 else "0"
                    yr_prefix = f'<strong style="font-family:monospace; color:#111113; margin-right:6px;">{yr}</strong> &mdash; ' if yr else ""
                    otd_rows.append(
                        f'<p style="margin:0 0 {mb}; font-size:13px; line-height:1.58; color:#27272A;">{yr_prefix}{dt}</p>'
                    )
            otd_html = "".join(otd_rows)
        else:
            otd_html = ""
        if otd_html:
            beat_blocks.append(
                f"""
                <tr>
                  <td style="padding:12px 0; border-bottom:1px solid #E4E4E7;">
                    <p style="margin:0 0 8px; font-size:10.5px; font-weight:700; letter-spacing:0.16em; text-transform:uppercase; color:#111113;">
                      HISTORY &middot; ON THIS DAY
                    </p>
                    {otd_html}
                  </td>
                </tr>
                """
            )

    aotd_val = news_briefs.get("articleOfTheDay")
    if aotd_val:
        if isinstance(aotd_val, str):
            aotd_html = f'<p style="margin:0; font-size:13.5px; line-height:1.65; color:#27272A; font-family:Georgia, \'Times New Roman\', serif;">{_e(aotd_val)}</p>'
        elif isinstance(aotd_val, dict):
            a_title = _e(aotd_val.get("title") or "")
            a_sub = _e(aotd_val.get("subtitle") or "")
            a_paras = [p for p in (aotd_val.get("paragraphs") or []) if str(p).strip()]
            a_take = _e(aotd_val.get("keyTakeaway") or "")
            para_html = "".join(
                f'<p style="margin:0 0 10px; font-size:13.5px; line-height:1.68; color:#27272A; font-family:Georgia, \'Times New Roman\', serif;">{_e(p)}</p>'
                for p in a_paras
            )
            takeaway_html = (
                f'<div style="margin-top:10px; padding:10px 12px; background:#F4F4F0; border:1px solid #D4D4D8;">'
                f'<p style="margin:0 0 2px; font-size:10px; font-weight:700; letter-spacing:0.14em; text-transform:uppercase; color:#111113;">KEY TAKEAWAY</p>'
                f'<p style="margin:0; font-size:12.5px; line-height:1.55; color:#27272A;">{a_take}</p>'
                f"</div>"
                if a_take
                else ""
            )
            aotd_html = (
                (f'<p style="margin:0 0 4px; font-size:17px; font-weight:700; line-height:1.3; color:#111113; font-family:Georgia, \'Times New Roman\', serif;">{a_title}</p>' if a_title else "")
                + (f'<p style="margin:0 0 10px; font-size:11.5px; color:#52525B;">{a_sub}</p>' if a_sub else "")
                + para_html
                + takeaway_html
            )
        else:
            aotd_html = ""
        if aotd_html:
            beat_blocks.append(
                f"""
                <tr>
                  <td style="padding:14px 0; border-bottom:1px solid #E4E4E7;">
                    <p style="margin:0 0 8px; font-size:10.5px; font-weight:700; letter-spacing:0.16em; text-transform:uppercase; color:#111113;">
                      ARTICLE OF THE DAY
                    </p>
                    {aotd_html}
                  </td>
                </tr>
                """
            )

    fun_val = news_briefs.get("funFacts")
    if fun_val:
        if isinstance(fun_val, str):
            ff_html = f'<p style="margin:0; font-size:13px; line-height:1.6; color:#27272A;">{_e(fun_val)}</p>'
        elif isinstance(fun_val, list):
            ff_parts = []
            for idx, entry in enumerate(fun_val):
                if isinstance(entry, dict):
                    tp = _e(entry.get("topic") or "")
                    dt = _e(entry.get("detail") or "")
                    if not dt:
                        continue
                    mb = "8px" if idx < len(fun_val) - 1 else "0"
                    prefix = f'<strong style="color:#111113;">{tp}:</strong> ' if tp else ""
                    ff_parts.append(
                        f'<p style="margin:0 0 {mb}; font-size:13px; line-height:1.58; color:#27272A;">{prefix}{dt}</p>'
                    )
            ff_html = "".join(ff_parts)
        else:
            ff_html = ""
        if ff_html:
            beat_blocks.append(
                f"""
                <tr>
                  <td style="padding:12px 0 4px;">
                    <p style="margin:0 0 8px; font-size:10.5px; font-weight:700; letter-spacing:0.16em; text-transform:uppercase; color:#111113;">
                      FUN FACTS
                    </p>
                    {ff_html}
                  </td>
                </tr>
                """
            )

    news_section_html = ""
    if beat_blocks:
        news_section_html = f"""
    <!-- 7B. ALL-IN-ONE LINK-FREE BRIEFING DESK -->
    <tr>
      <td style="padding:6px 24px 26px;">
        <div style="border-top:2px solid #141416; padding-top:16px;">
          <p style="margin:0 0 10px; font-size:11px; font-weight:700; letter-spacing:0.2em; text-transform:uppercase; color:#111113;">
            DAILY BRIEFING &amp; ALMANAC (READ IN FULL &middot; NO LINKS)
          </p>
          <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
            {"".join(beat_blocks)}
          </table>
        </div>
      </td>
    </tr>
        """

    ps = issue.get("posterShowcase") or {}
    movie_poster = ps.get("moviePoster") or hero_left
    album_cover = ps.get("albumCover") or hero_right

    return f"""<!doctype html>
<html>
<body style="margin:0; padding:24px 10px; background:#EAEAE6; color:#141416; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:640px; margin:0 auto; background:#FFFFFF; border:1px solid #18181B;">
    <!-- 1. BLACK MASTHEAD -->
    <tr>
      <td style="background:#000000; color:#FFFFFF; text-align:center; padding:34px 24px 36px;">
        <p style="margin:0 0 14px; font-size:11px; letter-spacing:0.24em; text-transform:uppercase; color:#D4D4D8;">
          {date_label}, ISSUE {issue_num}
        </p>
        <h1 style="margin:0; font-size:38px; font-weight:800; letter-spacing:0.32em; text-transform:uppercase; color:#FFFFFF; line-height:1.1;">
          {masthead}
        </h1>
      </td>
    </tr>

    <!-- 2. HERO 2-UP ARTWORKS -->
    <tr>
      <td style="padding:18px 18px 0;">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td width="50%" valign="top" style="padding-right:6px;">
              {img_cell(hero_left, height_px=250)}
            </td>
            <td width="50%" valign="top" style="padding-left:6px;">
              {img_cell(hero_right, height_px=250)}
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- 3. SPLIT ROW: BLACK WORD SIDEBAR + WHITE 4 DISPATCHES -->
    <tr>
      <td style="padding:18px;">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td width="34%" valign="top" style="background:#000000; color:#FFFFFF; padding:24px 18px;">
              <p style="margin:0 0 10px; font-size:11px; font-weight:600; color:#A1A1AA;">A Word</p>
              <p style="margin:0 0 4px; font-size:15px; font-weight:700; letter-spacing:0.14em; text-transform:uppercase; color:#FFFFFF;">
                {eng_word}
              </p>
              <p style="margin:0 0 12px; font-size:12px; letter-spacing:0.06em; color:#D4D4D8;">
                {eng_ipa}
              </p>
              <p style="margin:0 0 18px; font-size:11px; line-height:1.55; letter-spacing:0.06em; text-transform:uppercase; color:#F4F4F5;">
                {eng_def}
              </p>
              <div style="border-top:1px solid #27272A; margin:16px 0;"></div>
              <p style="margin:0 0 4px; font-size:11px; letter-spacing:0.12em; text-transform:uppercase; color:#A1A1AA;">
                Tamil Word
              </p>
              <p style="margin:0 0 4px; font-size:18px; font-weight:700; color:#FFFFFF;">
                {tam_word}
              </p>
              <p style="margin:0 0 8px; font-size:12px; color:#D4D4D8;">
                {tam_translit}
              </p>
              <p style="margin:0; font-size:12px; line-height:1.5; color:#E4E4E7;">
                {tam_meaning}
              </p>
            </td>
            <td width="66%" valign="top" style="padding:4px 0 0 22px; background:#FFFFFF;">
              {dispatches_html}
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- 4. 3-UP TRIPTYCH GALLERY -->
    <tr>
      <td style="padding:4px 18px 18px;">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            {triptych_row}
          </tr>
        </table>
      </td>
    </tr>

    <!-- 5. FULL-WIDTH BLACK THIRUKKURAL BAND -->
    <tr>
      <td style="background:#000000; color:#FFFFFF; padding:34px 28px;">
        <p style="margin:0 0 10px; font-size:10px; letter-spacing:0.22em; text-transform:uppercase; color:#A1A1AA;">
          THIRUKKURAL &middot; #{k_num}
        </p>
        <p style="margin:0 0 4px; font-size:19px; font-weight:700; line-height:1.55; color:#FFFFFF;">
          {k_line1}
        </p>
        <p style="margin:0 0 14px; font-size:19px; font-weight:700; line-height:1.55; color:#FFFFFF;">
          {k_line2}
        </p>
        <p style="margin:0; font-size:13.5px; line-height:1.6; color:#D4D4D8; font-family:Georgia, 'Times New Roman', serif; font-style:italic;">
          &ldquo;{k_meaning}&rdquo;
        </p>
      </td>
    </tr>

    <!-- 6. WEBSITE OF THE DAY SPLIT ROW -->
    <tr>
      <td style="padding:26px 24px 20px;">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td width="46%" valign="top" style="padding-right:18px;">
              {site_preview_html}
            </td>
            <td width="54%" valign="top" style="padding-top:4px;">
              <p style="margin:0 0 10px; font-size:13.5px; line-height:1.55; color:#27272A;">
                {site_note}
              </p>
              <p style="margin:0; font-size:13px;">
                <a href="{site_href}" style="color:#111113; text-decoration:underline;">{site_display}</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- 7. 2x2 METADATA GRID (MOVIE SCRIPT / BOOK LINES / QUOTE / LATLONG) -->
    <tr>
      <td style="padding:8px 24px 20px;">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td width="50%" valign="top" style="padding:0 16px 20px 0;">
              <p style="margin:0 0 6px; font-size:11px; font-weight:700; letter-spacing:0.18em; text-transform:uppercase; color:#111113;">
                MOVIE SCRIPT
              </p>
              <p style="margin:0; font-size:13px; line-height:1.55; color:#27272A;">
                {_e(ms.get("line"))} &ndash; {_e(ms.get("source"))}
              </p>
            </td>
            <td width="50%" valign="top" style="padding:0 0 20px 16px;">
              <p style="margin:0 0 6px; font-size:11px; font-weight:700; letter-spacing:0.18em; text-transform:uppercase; color:#111113;">
                BOOK LINES
              </p>
              <p style="margin:0; font-size:13px; line-height:1.55; color:#27272A;">
                {_e(bl.get("line"))} &ndash; {_e(bl.get("source"))}
              </p>
            </td>
          </tr>
          <tr>
            <td width="50%" valign="top" style="padding:0 16px 0 0;">
              <p style="margin:0 0 6px; font-size:11px; font-weight:700; letter-spacing:0.18em; text-transform:uppercase; color:#111113;">
                QUOTE
              </p>
              <p style="margin:0; font-size:13px; line-height:1.55; color:#27272A;">
                {_e(qt.get("text"))} &ndash; {_e(qt.get("author"))}
              </p>
            </td>
            <td width="50%" valign="top" style="padding:0 0 0 16px;">
              <p style="margin:0 0 6px; font-size:11px; font-weight:700; letter-spacing:0.18em; text-transform:uppercase; color:#111113;">
                LATLONG
              </p>
              <p style="margin:0 0 2px; font-size:13px; line-height:1.5; color:#27272A;">
                {_e(ll.get("place"))}
              </p>
              <p style="margin:0; font-size:11.5px; color:#52525B; font-family:monospace;">
                {_e(ll.get("latlong"))}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    {news_section_html}

    <!-- 8. BLACK FOOTER SHOWCASE: MOVIE POSTER & ALBUM COVER -->
    <tr>
      <td style="background:#000000; color:#FFFFFF; padding:28px 22px 26px;">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td width="50%" valign="top" style="padding-right:10px; text-align:center;">
              <p style="margin:0 0 12px; font-size:16px; font-weight:700; color:#FFFFFF;">
                Movie Poster
              </p>
              {img_cell(movie_poster, height_px=270, radius_px=12)}
            </td>
            <td width="50%" valign="top" style="padding-left:10px; text-align:center;">
              <p style="margin:0 0 12px; font-size:16px; font-weight:700; color:#FFFFFF;">
                Album Cover
              </p>
              {img_cell(album_cover, height_px=270, radius_px=12)}
            </td>
          </tr>
        </table>

        <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin-top:24px; border-top:1px solid #27272A; padding-top:16px;">
          <tr>
            <td align="left" valign="middle">
              <a href="{safe_archive_url}" style="color:#F4F4F5; font-size:12px; text-decoration:underline;">
                view all archive on mockpoet
              </a>
            </td>
            <td align="right" valign="middle">
              <p style="margin:0; font-size:11.5px; color:#A1A1AA;">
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

    lines = [
        f"{issue.get('dateLabel', issue.get('date', ''))} — ISSUE {issue.get('issueNumber', 1)}",
        "MOCKPOET",
        "",
        f"ENGLISH WORD: {eng.get('word', '')} {eng.get('ipa', '')}",
        f"{eng.get('definition', '')}",
        f"TAMIL WORD: {tam.get('word', '')} ({tam.get('transliteration', '')}) — {tam.get('meaning', '')}",
        "",
    ]
    for item in (issue.get("dispatches") or [])[:4]:
        lines.append(f"{item.get('number')}. {item.get('title')} — {item.get('summary')} ({item.get('url')})")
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
        ]
    )
    if news_briefs:
        lines.extend(["", "DAILY BRIEFING & ALMANAC (READ IN FULL · NO LINKS):"])
        for key, label in NEWS_FIELD_LABELS:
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
                for para in val.get("paragraphs") or []:
                    lines.append(str(para))
                if val.get("keyTakeaway"):
                    lines.append(f"Key Takeaway: {val['keyTakeaway']}")
            elif isinstance(val, list):
                for entry in val:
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
                            dt = entry.get("detail", "")
                            lines.append(f"* {hl}: {dt}" if hl and dt else f"* {hl or dt}")
                    elif isinstance(entry, str):
                        lines.append(f"* {entry}")

    lines.extend(["", f"view all archive on mockpoet: {digest_archive_url}"])
    return "\n".join(lines)
