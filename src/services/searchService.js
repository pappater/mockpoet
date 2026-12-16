import { fetchChapterContent, getCachedChapterContentSync } from './api';

const plainTextCache = new Map();

export function extractPlainSearchText(markdown) {
  if (!markdown) return '';
  return String(markdown)
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1')
    .replace(/[#*_`>~|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getQueryTokens(query) {
  return String(query || '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
}

export function matchesQueryTerms(haystack, query) {
  const tokens = getQueryTokens(query);
  if (tokens.length === 0) return true;
  const lower = String(haystack || '').toLowerCase();
  const full = tokens.join(' ');
  if (lower.includes(full)) return true;
  return tokens.every((tok) => lower.includes(tok));
}

export function extractMatchSnippet(plainText, query, maxLen = 136) {
  const clean = String(plainText || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';

  const tokens = getQueryTokens(query);
  const lower = clean.toLowerCase();
  const full = tokens.join(' ');
  let matchIdx = full ? lower.indexOf(full) : -1;
  let matchLen = full.length;

  if (matchIdx === -1) {
    for (const tok of tokens) {
      const idx = lower.indexOf(tok);
      if (idx !== -1) {
        matchIdx = idx;
        matchLen = tok.length;
        break;
      }
    }
  }

  if (matchIdx === -1) {
    return clean.length > maxLen ? `${clean.slice(0, maxLen).trim()}…` : clean;
  }

  const contextBefore = Math.floor((maxLen - matchLen) * 0.42);
  let start = Math.max(0, matchIdx - contextBefore);
  let end = Math.min(clean.length, start + maxLen);
  if (end - start < maxLen && start > 0) {
    start = Math.max(0, end - maxLen);
  }

  if (start > 0) {
    const nextSpace = clean.indexOf(' ', start);
    if (nextSpace !== -1 && nextSpace < matchIdx - 2) {
      start = nextSpace + 1;
    }
  }
  if (end < clean.length) {
    const prevSpace = clean.lastIndexOf(' ', end);
    if (prevSpace > matchIdx + matchLen) {
      end = prevSpace;
    }
  }

  const slice = clean.slice(start, end).trim();
  return `${start > 0 ? '…' : ''}${slice}${end < clean.length ? '…' : ''}`;
}

function getEntryCacheKey(novelKey, chapterObj) {
  return `${novelKey}:${chapterObj?.filename || chapterObj?.url || chapterObj?.chapter || ''}`;
}

export function primeEntryTextCache(novelKey, chapterObj, markdown) {
  if (!novelKey || !chapterObj || typeof markdown !== 'string') return '';
  const key = getEntryCacheKey(novelKey, chapterObj);
  const plain = extractPlainSearchText(markdown);
  plainTextCache.set(key, plain);
  return plain;
}

export function getCachedEntryText(novelKey, chapterObj) {
  if (!novelKey || !chapterObj) return '';
  const key = getEntryCacheKey(novelKey, chapterObj);
  if (plainTextCache.has(key)) {
    return plainTextCache.get(key);
  }
  const syncMd = getCachedChapterContentSync(chapterObj.url, chapterObj.filename, novelKey);
  if (typeof syncMd === 'string' && syncMd.length > 0) {
    const plain = extractPlainSearchText(syncMd);
    plainTextCache.set(key, plain);
    return plain;
  }
  return '';
}

export function clearSearchTextCache() {
  plainTextCache.clear();
}

export async function scanCollectionEntries({
  novelKey,
  chapters = [],
  maxEntries = 48,
  concurrency = 4,
  signal = null,
  onBatchComplete = null,
}) {
  if (!novelKey || !Array.isArray(chapters) || chapters.length === 0) return;

  const newestFirst = [...chapters].reverse();
  const candidates = newestFirst
    .filter((ch) => (ch?.url || ch?.filename) && !getCachedEntryText(novelKey, ch))
    .slice(0, maxEntries);

  if (candidates.length === 0) return;

  let nextIdx = 0;
  let completed = 0;
  const workerCount = Math.min(concurrency, candidates.length);

  async function worker() {
    while (nextIdx < candidates.length) {
      if (signal?.aborted) return;
      const idx = nextIdx;
      nextIdx += 1;
      const ch = candidates[idx];
      try {
        const md = await fetchChapterContent(
          ch.url,
          ch.filename,
          novelKey,
          ch.bundle || null
        );
        if (signal?.aborted) return;
        primeEntryTextCache(novelKey, ch, md);
      } catch {
        // Ignore single entry fetch errors during background search
      }
      completed += 1;
      if (onBatchComplete && (completed % 5 === 0 || completed === candidates.length)) {
        onBatchComplete();
      }
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => worker()));
}

export async function scanLibraryContent({
  books = [],
  activeCategory = 'all',
  perBookLimit = 3,
  maxTotalFetches = 48,
  concurrency = 4,
  signal = null,
  onBatchComplete = null,
}) {
  if (!Array.isArray(books) || books.length === 0) return;

  const sortedBooks = [...books].sort((a, b) => {
    const aMatch = activeCategory !== 'all' && a.type === activeCategory ? 0 : 1;
    const bMatch = activeCategory !== 'all' && b.type === activeCategory ? 0 : 1;
    return aMatch - bMatch;
  });

  const queue = [];
  for (let pass = 0; pass < perBookLimit; pass += 1) {
    for (const book of sortedBooks) {
      if (queue.length >= maxTotalFetches) break;
      const chapters = Array.isArray(book.rawChapters) ? book.rawChapters : [];
      if (chapters.length === 0) continue;
      // Pick newest entries first so recent poems/stories/essays/chapters are indexed promptly
      const ch = chapters[chapters.length - 1 - pass];
      if (!ch || !(ch.url || ch.filename)) continue;
      if (!getCachedEntryText(book.key, ch)) {
        queue.push({ novelKey: book.key, chapter: ch });
      }
    }
    if (queue.length >= maxTotalFetches) break;
  }

  if (queue.length === 0) return;

  let nextIdx = 0;
  let completed = 0;
  const workerCount = Math.min(concurrency, queue.length);

  async function worker() {
    while (nextIdx < queue.length) {
      if (signal?.aborted) return;
      const idx = nextIdx;
      nextIdx += 1;
      const { novelKey, chapter } = queue[idx];
      try {
        const md = await fetchChapterContent(
          chapter.url,
          chapter.filename,
          novelKey,
          chapter.bundle || null
        );
        if (signal?.aborted) return;
        primeEntryTextCache(novelKey, chapter, md);
      } catch {
        // Ignore single entry fetch failures
      }
      completed += 1;
      if (onBatchComplete && (completed % 6 === 0 || completed === queue.length)) {
        onBatchComplete();
      }
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => worker()));
}
