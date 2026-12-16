import { fetchChaptersData, fetchChapterContent } from './api';
import { getChapterSlug } from '../utils/slugify';
import { POCKET_NOTES } from '../data/pocketNotes';

const SOURCE_MAP = {
  quotes: [
    { key: 'pocket_wisdom', language: 'both' },
    { key: 'pocket_notes', language: 'english', virtual: 'pocketNotes' },
  ],
  poems: [
    { key: 'tamil_poetry', language: 'tamil' },
    { key: 'thinai_thuligal', language: 'tamil' },
    { key: 'salt_and_amber', language: 'english' },
    { key: 'hydrogen_jukebox', language: 'english' },
    { key: 'of_old_man', language: 'english' },
    { key: 'wandering_minstrel', language: 'english' },
    { key: 'stray_ink', language: 'both' },
  ],
  short_stories: [
    { key: 'paper_lantern', language: 'english' },
    { key: 'flying_banana', language: 'english' },
    { key: 'unedited_hour', language: 'english' },
  ],
  essays: [
    { key: 'curious_ledger', language: 'english' },
    { key: 'tech_ledger', language: 'english' },
    { key: 'morning_editorial', language: 'english' },
    { key: 'everyday_manual', language: 'english' },
  ],
};

function extractQuoteFromMarkdown(markdown, fallbackTitle) {
  if (!markdown) return fallbackTitle || 'Quiet reflection from mockpoet.';

  // Check explicit quote comment metadata first
  const commentMatch = markdown.match(/<!--\s*Quote:\s*(.+?)\s*-->/);
  if (commentMatch && commentMatch[1]) {
    return commentMatch[1].trim();
  }

  // Check blockquote line
  const lines = markdown
    .replace(/<!--[\s\S]*?-->/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const bq = lines.find((l) => l.startsWith('> '));
  if (bq) {
    return bq.replace(/^>\s*/, '').replace(/^["“]|["”]$/g, '').trim();
  }

  // Otherwise pick first 1-2 crisp lines after H1
  const bodyLines = lines.filter((l) => !l.startsWith('#') && !l.startsWith('---'));
  const snippet = bodyLines.slice(0, 2).join(' ').replace(/[*_`]/g, '').trim();
  if (!snippet) return fallbackTitle || 'A fresh reading awaits on mockpoet.';
  return snippet.length > 180 ? `${snippet.slice(0, 177).trim()}…` : snippet;
}

/**
 * Fetch a real short quote / stanza / story gist matching the user's language and content preferences
 */
export async function getQuoteForNotification({
  language = 'both',
  contentTypes = ['quotes', 'poems', 'short_stories', 'essays'],
} = {}) {
  const activeTypes = contentTypes.length > 0 ? contentTypes : ['quotes', 'poems'];
  let candidates = [];

  for (const type of activeTypes) {
    const sources = SOURCE_MAP[type] || [];
    for (const src of sources) {
      if (language === 'tamil' && src.language === 'english') continue;
      if (language === 'english' && src.language === 'tamil') continue;
      candidates.push({ ...src, type });
    }
  }

  if (candidates.length === 0) {
    candidates = [{ key: 'pocket_wisdom', language: 'both', type: 'quotes' }];
  }

  const chosen = candidates[Math.floor(Math.random() * candidates.length)];

  if (chosen.virtual === 'pocketNotes' && POCKET_NOTES.length > 0) {
    const note = POCKET_NOTES[Math.floor(Math.random() * POCKET_NOTES.length)];
    return {
      title: `Pocket Note · ${note.title}`,
      body: note.text,
      novelKey: 'pocket_notes',
      pocketNoteId: note.id,
    };
  }

  const meta = await fetchChaptersData(chosen.key);
  let chapters = meta.chapters || [];

  // Filter bilingual Pocket Wisdom by exact selected language
  if (chosen.key === 'pocket_wisdom' && language !== 'both') {
    const filtered = chapters.filter(
      (c) => (c.language || '').toLowerCase() === language.toLowerCase()
    );
    if (filtered.length > 0) chapters = filtered;
  }

  if (chapters.length === 0) {
    return {
      title: meta.novel_title || 'mockpoet',
      body: 'A new literary edition is waiting in your reading room.',
      novelKey: chosen.key,
    };
  }

  const entry = chapters[Math.floor(Math.random() * chapters.length)];
  let quoteText = entry.quote || '';
  if (!quoteText) {
    const md = await fetchChapterContent(entry.url, entry.filename, chosen.key);
    quoteText = extractQuoteFromMarkdown(md, entry.chapter_name);
  }

  return {
    title: `${meta.novel_title} · ${entry.chapter_name || `Entry ${entry.chapter}`}`,
    body: quoteText,
    novelKey: chosen.key,
    chapter: entry,
  };
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function cleanParagraphs(md) {
  const stripped = (md || '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^#\s+.*$/m, '')
    .trim();
  return stripped
    .split(/\n\s*\n/)
    .map((block) =>
      block
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line && line !== '---')
        .join(' ')
        .replace(/^>+\s*/, '')
        .replace(/[*_`]/g, '')
        .trim()
    )
    .filter(Boolean);
}

function fitStoryInEmailBody(paragraphs, maxChars = 1800) {
  if (!paragraphs.length) return { selected: [], wasTruncated: false };
  const selected = [];
  let total = 0;
  let wasTruncated = false;

  for (let i = 0; i < paragraphs.length; i += 1) {
    const para = paragraphs[i];
    const nextLen = para.length + (selected.length ? 2 : 0);
    if (total + nextLen <= maxChars) {
      selected.push(para);
      total += nextLen;
    } else {
      if (i === 0) {
        const sliced = para.slice(0, maxChars - 1);
        const lastSpace = sliced.lastIndexOf(' ');
        const clean = lastSpace > maxChars / 2 ? sliced.slice(0, lastSpace) : sliced;
        selected.push(`${clean.replace(/[,;:\-\s]+$/, '')}…`);
      } else {
        selected[selected.length - 1] = `${selected[selected.length - 1].replace(/\.$/, '')}…`;
      }
      wasTruncated = true;
      break;
    }
  }

  return { selected, wasTruncated };
}

/**
 * Build a daily digest featuring a random short story (trimmed cleanly with a link if longer) and quote
 */
export async function buildDailyEmailDigestContent({ language = 'both' } = {}) {
  const siteUrl = 'https://pappater.github.io/mockpoet/';
  let storyTitle = 'Daily Short Fiction';
  let storyParagraphs = ['Explore a quiet literary short story on mockpoet.'];
  let wasTruncated = false;
  let storyUrl = siteUrl;

  try {
    const storyKeys = ['paper_lantern', 'flying_banana'];
    const chosenKey = storyKeys[Math.floor(Math.random() * storyKeys.length)];
    const storyMeta = await fetchChaptersData(chosenKey);
    const chapters = storyMeta?.chapters || [];
    if (chapters.length > 0) {
      const picked = chapters[Math.floor(Math.random() * chapters.length)];
      storyTitle = picked.chapter_name || storyTitle;
      storyUrl = `${siteUrl}reader/${chosenKey}/${getChapterSlug(picked)}`;
      const md = await fetchChapterContent(picked.url, picked.filename, chosenKey);
      const paragraphs = cleanParagraphs(md);
      if (paragraphs.length > 0) {
        const fitted = fitStoryInEmailBody(paragraphs);
        storyParagraphs = fitted.selected;
        wasTruncated = fitted.wasTruncated;
      }
    }
  } catch {
    // fallback already set
  }

  const quote = await getQuoteForNotification({
    language,
    contentTypes: ['quotes', 'poems'],
  });

  const subject = `mockpoet · ${storyTitle}`;
  const storyBodyText = storyParagraphs.join('\n\n');
  const plainText = [
    storyTitle,
    '',
    storyBodyText,
    wasTruncated ? `\nContinue reading full story: ${storyUrl}` : '',
    '',
    `QUOTE (${quote.title})`,
    `"${quote.body}"`,
    '',
    `Visit mockpoet: ${siteUrl}`,
  ]
    .filter(Boolean)
    .join('\n');

  const safeStoryTitle = escapeHtml(storyTitle);
  const safeParagraphsHtml = storyParagraphs
    .map(
      (p) =>
        `<p style="margin:0 0 16px; font-size:16px; line-height:1.78; color:#242428;">${escapeHtml(p)}</p>`
    )
    .join('\n');
  const ctaLabel = wasTruncated ? 'Continue reading full story &rarr;' : 'Open story on mockpoet &rarr;';
  const safeQuoteTitle = escapeHtml(quote.title);
  const safeQuoteBody = escapeHtml(quote.body);

  const htmlBody = `
    <div style="background:#FAFAF8; color:#242428; padding:32px 16px; font-family: Georgia, 'Times New Roman', serif;">
      <div style="max-width:600px; margin:0 auto; background:#FFFFFF; border:1px solid #E3E3DD; border-radius:10px; padding:32px 28px;">
        <p style="font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size:11px; letter-spacing:0.12em; text-transform:uppercase; color:#74747D; margin:0 0 18px;">
          mockpoet &middot; Daily Literary Digest
        </p>
        <h1 style="margin:0 0 18px; font-size:26px; font-weight:600; line-height:1.22; letter-spacing:-0.015em; color:#141416;">
          ${safeStoryTitle}
        </h1>
        ${safeParagraphsHtml}
        <div style="margin:20px 0 8px;">
          <a href="${escapeHtml(storyUrl)}" style="display:inline-block; background:#18181B; color:#FAFAF8; text-decoration:none; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size:13px; font-weight:500; padding:10px 18px; border-radius:6px;">
            ${ctaLabel}
          </a>
        </div>
        <hr style="border:none; border-top:1px solid #E3E3DD; margin:24px 0;" />
        <p style="font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size:11px; letter-spacing:0.08em; text-transform:uppercase; color:#74747D; margin:0 0 10px;">
          ${safeQuoteTitle}
        </p>
        <blockquote style="margin:0 0 24px; padding:2px 0 2px 16px; border-left:2px solid #18181B; font-style:italic; font-size:17px; line-height:1.7; color:#141416;">
          &ldquo;${safeQuoteBody}&rdquo;
        </blockquote>
        <div style="padding-top:16px; border-top:1px solid #E3E3DD;">
          <a href="${siteUrl}" style="font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size:12px; color:#52525A; text-decoration:none;">
            Visit mockpoet &rarr;
          </a>
        </div>
      </div>
    </div>
  `;

  return { subject, plainText, htmlBody, storyTitle, storyUrl, wasTruncated, quote };
}
