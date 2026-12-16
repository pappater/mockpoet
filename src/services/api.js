import { CONFIG } from '../config';
import { filterStandaloneCollections } from '../utils/collectionFilters';

const BASE_PATH = import.meta.env.BASE_URL || '/';

function joinBasePath(relativePath) {
  const cleanBase = BASE_PATH.endsWith('/') ? BASE_PATH : `${BASE_PATH}/`;
  const cleanRel = relativePath.startsWith('/') ? relativePath.slice(1) : relativePath;
  return `${cleanBase}${cleanRel}`;
}

function isHtmlFallback(text) {
  const trimmed = (text || '').trimStart().toLowerCase();
  return trimmed.startsWith('<!doctype html') || trimmed.startsWith('<html');
}

function parseJsonSafely(text) {
  const raw = String(text || '').trim();
  if (!raw) throw new Error('Empty JSON payload');
  try {
    return JSON.parse(raw);
  } catch {
    const repaired = raw
      .replace(/("|\d|true|false|null)\s*\n(\s*)"/g, '$1,\n$2"')
      .replace(/,\s*([}\]])/g, '$1');
    return JSON.parse(repaired);
  }
}

async function readJsonResponseSafely(res) {
  if (typeof res.text === 'function') {
    const text = await res.text();
    if (isHtmlFallback(text)) {
      throw new Error('Unexpected HTML fallback');
    }
    return parseJsonSafely(text);
  }
  if (typeof res.json === 'function') {
    return await res.json();
  }
  throw new Error('Unsupported response payload');
}

export function normalizeChaptersData(data) {
  if (!data || typeof data !== 'object') return data;
  const chapters = Array.isArray(data.chapters) ? data.chapters : [];
  const totalChapters = chapters.length || Number(data.total_chapters || 0);
  return {
    ...data,
    chapters,
    total_chapters: totalChapters,
  };
}

const DEFAULT_TIMEOUT_MS = 6500;

const CHAPTER_PERSIST_PREFIX = 'mockpoet_chapters_cache_v1_';
const CHAPTER_PERSIST_TTL_MS = 30 * 60 * 1000;
const CONTENT_SESSION_PREFIX = 'mockpoet_content_cache_v1_';
const HOME_SNAPSHOT_KEY = 'mockpoet_home_snapshot_v1';
const HOME_SNAPSHOT_TTL_MS = 30 * 60 * 1000;

const chaptersCache = new Map();
const inFlightChapters = new Map();
const contentCache = new Map();
const inFlightContent = new Map();
const bundleCache = new Map();
const inFlightBundles = new Map();
const cacheResetListeners = new Set();

export function registerCacheReset(fn) {
  if (typeof fn === 'function') {
    cacheResetListeners.add(fn);
  }
  return () => cacheResetListeners.delete(fn);
}

function readPersistentChapterCache(novelKey) {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${CHAPTER_PERSIST_PREFIX}${novelKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.data || !Number.isFinite(parsed.fetchedAt)) return null;
    if (Date.now() - parsed.fetchedAt > CHAPTER_PERSIST_TTL_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writePersistentChapterCache(novelKey, data) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(
      `${CHAPTER_PERSIST_PREFIX}${novelKey}`,
      JSON.stringify({ data, fetchedAt: Date.now() })
    );
  } catch {
    // ignore storage quota limits
  }
}

function readSessionContentCache(contentKey) {
  if (typeof sessionStorage === 'undefined') return null;
  try {
    const val = sessionStorage.getItem(`${CONTENT_SESSION_PREFIX}${contentKey}`);
    return typeof val === 'string' && val.length > 0 ? val : null;
  } catch {
    return null;
  }
}

function writeSessionContentCache(contentKey, text) {
  if (typeof sessionStorage === 'undefined' || typeof text !== 'string' || text.length > 180000) return;
  try {
    sessionStorage.setItem(`${CONTENT_SESSION_PREFIX}${contentKey}`, text);
  } catch {
    // ignore sessionStorage quota limits
  }
}

function clearStorageByPrefix(storage, prefix) {
  if (!storage) return;
  try {
    const keys = [];
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (k && k.startsWith(prefix)) keys.push(k);
    }
    keys.forEach((k) => storage.removeItem(k));
  } catch {
    // ignore
  }
}

export function getCachedChaptersDataSync(novelKey) {
  if (!novelKey) return null;
  const cached = chaptersCache.get(novelKey);
  if (cached && cached.data && Date.now() - cached.fetchedAt < CHAPTER_PERSIST_TTL_MS) {
    return cached.data;
  }
  const persisted = readPersistentChapterCache(novelKey);
  if (persisted?.data) {
    chaptersCache.set(novelKey, persisted);
    return persisted.data;
  }
  return null;
}

export function getCachedChapterContentSync(url, filename, novelKey) {
  if (!novelKey) return null;
  const contentKey = `${novelKey}:${filename || url || ''}`;
  if (contentCache.has(contentKey)) {
    return contentCache.get(contentKey);
  }
  const sessionCached = readSessionContentCache(contentKey);
  if (sessionCached) {
    contentCache.set(contentKey, sessionCached);
    return sessionCached;
  }
  return null;
}

export function getCachedHomeSnapshot(todayIso) {
  if (typeof localStorage === 'undefined' || !todayIso) return null;
  try {
    const raw = localStorage.getItem(HOME_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.date !== todayIso || !Array.isArray(parsed.books)) return null;
    if (!Number.isFinite(parsed.savedAt) || Date.now() - parsed.savedAt > HOME_SNAPSHOT_TTL_MS) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveCachedHomeSnapshot(todayIso, books, dailySpotlight = null) {
  if (typeof localStorage === 'undefined' || !todayIso || !Array.isArray(books)) return;
  try {
    localStorage.setItem(
      HOME_SNAPSHOT_KEY,
      JSON.stringify({
        date: todayIso,
        savedAt: Date.now(),
        books,
        dailySpotlight,
      })
    );
  } catch {
    // ignore storage quota limits
  }
}

export async function mapWithConcurrency(items, concurrency = 6, worker) {
  const list = Array.isArray(items) ? items : [];
  if (list.length === 0) return [];
  const results = new Array(list.length);
  let nextIndex = 0;
  const workerCount = Math.min(Math.max(1, concurrency), list.length);

  async function runWorker() {
    while (nextIndex < list.length) {
      const idx = nextIndex;
      nextIndex += 1;
      results[idx] = await worker(list[idx], idx);
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  return results;
}

export function clearApiCaches() {
  chaptersCache.clear();
  inFlightChapters.clear();
  contentCache.clear();
  inFlightContent.clear();
  bundleCache.clear();
  inFlightBundles.clear();
  if (typeof localStorage !== 'undefined') {
    clearStorageByPrefix(localStorage, CHAPTER_PERSIST_PREFIX);
    try {
      localStorage.removeItem(HOME_SNAPSHOT_KEY);
    } catch {
      // ignore
    }
  }
  if (typeof sessionStorage !== 'undefined') {
    clearStorageByPrefix(sessionStorage, CONTENT_SESSION_PREFIX);
  }
  cacheResetListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  });
}

async function fetchWithTimeout(url, options = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
  if (typeof AbortController === 'undefined') {
    return fetch(url, options);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Get novel configuration by key
 * @param {string} novelKey - The novel key
 * @returns {Object} Novel configuration
 */
export function getNovelConfig(novelKey) {
  if (CONFIG.novels && CONFIG.novels[novelKey]) {
    return CONFIG.novels[novelKey];
  }
  return {
    title: 'The Weight of Promises',
    gist: CONFIG.gist,
    localPath: CONFIG.localPath,
    type: 'novel',
  };
}

/**
 * Get book type by key
 * @param {string} novelKey - The novel key
 * @returns {string} Book type (novel, poems, short_stories, essays, non_fiction, drama, quotes)
 */
export function getBookType(novelKey) {
  const novel = getNovelConfig(novelKey);
  return novel.type || 'novel';
}

/**
 * Get all available works
 * @returns {Array} Array of work metadata objects
 */
export function getAvailableNovels() {
  if (!CONFIG.novels) {
    return [{
      key: 'weight_of_promises',
      title: 'The Weight of Promises',
      type: 'novel',
      subgenre: '',
    }];
  }
  return Object.keys(CONFIG.novels)
    .filter(key => !CONFIG.novels[key].hiddenFromCatalog)
    .map(key => ({
      key,
      title: CONFIG.novels[key].title,
      description: CONFIG.novels[key].description || '',
      type: CONFIG.novels[key].type || 'novel',
      subgenre: CONFIG.novels[key].subgenre || '',
      language: CONFIG.novels[key].language || 'English',
    }));
}

/**
 * Get all standalone (non-serialized) works whose entries end in a single read
 * @returns {Array} Array of standalone work metadata objects
 */
export function getStandaloneCollections() {
  return filterStandaloneCollections(getAvailableNovels());
}

function buildEntriesFromGistFiles(filesObj, gistId) {
  const entries = [];
  const entryPattern = /^(chapter|story|poem|essay|editorial|guide|entry|edition|act|quote)_(\d+)(?:_scene_(\d+))?\.md$/i;
  for (const [fname, fmeta] of Object.entries(filesObj || {})) {
    const match = fname.match(entryPattern);
    if (!match) continue;
    const chapterNum = Number.parseInt(match[2], 10);
    if (!Number.isFinite(chapterNum)) continue;
    const rawContent = fmeta?.content || '';
    const headingMatch = rawContent.match(/^#\s+(.+)$/m);
    const title = headingMatch
      ? headingMatch[1].trim()
      : fname.replace(/\.md$/i, '').replace(/[_-]+/g, ' ');
    entries.push({
      chapter: chapterNum,
      filename: fname,
      url: fmeta?.raw_url || '',
      gist_url: `https://gist.github.com/${gistId}#${fname}`,
      chapter_name: title,
    });
  }
  entries.sort((a, b) => a.chapter - b.chapter);
  return entries;
}

async function fetchGistCatalogFallback(gistId, fallbackTitle = '') {
  if (!gistId) return null;
  try {
    const apiRes = await fetchWithTimeout(`https://api.github.com/gists/${gistId}`, {}, 5000);
    if (!apiRes.ok) return null;
    const meta = await readJsonResponseSafely(apiRes);
    let parsedCatalog = null;
    const rawFile = meta?.files?.['chapters.json'];
    if (rawFile?.content) {
      try {
        parsedCatalog = parseJsonSafely(rawFile.content);
      } catch {
        parsedCatalog = null;
      }
    } else if (rawFile?.raw_url) {
      try {
        const fRes = await fetchWithTimeout(rawFile.raw_url, {}, 5000);
        if (fRes.ok) parsedCatalog = await readJsonResponseSafely(fRes);
      } catch {
        parsedCatalog = null;
      }
    }

    const fileEntries = buildEntriesFromGistFiles(meta?.files, gistId);
    if (parsedCatalog && typeof parsedCatalog === 'object') {
      const existing = Array.isArray(parsedCatalog.chapters) ? parsedCatalog.chapters : [];
      const mergedByNum = new Map();
      for (const ch of existing) {
        if (ch && typeof ch.chapter === 'number') mergedByNum.set(ch.chapter, ch);
      }
      for (const fe of fileEntries) {
        if (!mergedByNum.has(fe.chapter)) {
          mergedByNum.set(fe.chapter, fe);
        }
      }
      const mergedChapters = Array.from(mergedByNum.values()).sort((a, b) => (a.chapter || 0) - (b.chapter || 0));
      return {
        ...parsedCatalog,
        chapters: mergedChapters,
        total_chapters: mergedChapters.length,
      };
    }

    if (fileEntries.length > 0) {
      return {
        novel_title: fallbackTitle || meta?.description || 'Collection',
        gist_id: gistId,
        total_chapters: fileEntries.length,
        chapters: fileEntries,
      };
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Fetch collection catalog using GitHub Gist as the single source of truth,
 * falling back to local seed files only when Gist is not configured or unreachable.
 * @param {string} novelKey - Work key
 * @returns {Promise<Object>} The chapters data
 */
export async function fetchChaptersData(novelKey) {
  const cached = chaptersCache.get(novelKey);
  if (cached && Date.now() - cached.fetchedAt < CHAPTER_PERSIST_TTL_MS) {
    return cached.data;
  }

  const persisted = readPersistentChapterCache(novelKey);
  if (persisted?.data) {
    chaptersCache.set(novelKey, persisted);
    return persisted.data;
  }

  if (inFlightChapters.has(novelKey)) {
    return inFlightChapters.get(novelKey);
  }

  const promise = (async () => {
    const novel = getNovelConfig(novelKey);
    const hasLocalPath = Boolean(
      !novel.gistOnly && novel.localPath && novel.localPath.trim().length > 0
    );
    const localUrl = hasLocalPath ? joinBasePath(`${novel.localPath}/chapters.json`) : null;
    const hasGistId = Boolean(novel.gist?.id && novel.gist.id.trim().length > 0);
    const gistUrl = hasGistId
      ? `https://gist.githubusercontent.com/${novel.gist.username}/${novel.gist.id}/raw/chapters.json`
      : null;

    if (hasGistId && gistUrl) {
      try {
        const response = await fetchWithTimeout(gistUrl, {}, DEFAULT_TIMEOUT_MS);
        if (response.ok) {
          const rawData = await readJsonResponseSafely(response);
          const data = normalizeChaptersData(rawData);
          if (data && Array.isArray(data.chapters)) {
            const entry = { data, fetchedAt: Date.now() };
            chaptersCache.set(novelKey, entry);
            writePersistentChapterCache(novelKey, data);
            return data;
          }
        }
      } catch {
        // Fall back to GitHub Gist REST endpoint
      }

      const apiFallback = await fetchGistCatalogFallback(novel.gist.id, novel.title);
      if (apiFallback) {
        const normalized = normalizeChaptersData(apiFallback);
        const entry = { data: normalized, fetchedAt: Date.now() };
        chaptersCache.set(novelKey, entry);
        writePersistentChapterCache(novelKey, normalized);
        return normalized;
      }
    }

    if (localUrl) {
      try {
        const localRes = await fetchWithTimeout(localUrl, {}, 4500);
        if (localRes.ok) {
          const rawLocal = await readJsonResponseSafely(localRes);
          const localData = normalizeChaptersData(rawLocal);
          if (localData) {
            const entry = { data: localData, fetchedAt: Date.now() };
            chaptersCache.set(novelKey, entry);
            writePersistentChapterCache(novelKey, localData);
            return localData;
          }
        }
      } catch (err) {
        console.warn(`Local catalog load failed for ${novelKey}:`, err);
      }
    }

    throw new Error(`Unable to load "${novel.title || 'this collection'}" right now.`);
  })();

  inFlightChapters.set(novelKey, promise);
  try {
    return await promise;
  } finally {
    inFlightChapters.delete(novelKey);
  }
}

async function loadBundleMap(novel, novelKey, bundle) {
  const cacheKey = `${novelKey}:${bundle}`;
  if (bundleCache.has(cacheKey)) {
    return bundleCache.get(cacheKey);
  }
  if (inFlightBundles.has(cacheKey)) {
    return inFlightBundles.get(cacheKey);
  }

  const run = (async () => {
    if (novel.gist?.id && novel.gist?.username) {
      const remoteBundleUrl = `https://gist.githubusercontent.com/${novel.gist.username}/${novel.gist.id}/raw/${bundle}`;
      try {
        const remoteRes = await fetchWithTimeout(remoteBundleUrl, {}, DEFAULT_TIMEOUT_MS);
        if (remoteRes.ok) {
          const parsed = await readJsonResponseSafely(remoteRes);
          if (parsed && typeof parsed === 'object') {
            bundleCache.set(cacheKey, parsed);
            return parsed;
          }
        }
      } catch {
        // Fall through to offline fallback or single-file lookup
      }
    }

    const hasLocalPath = Boolean(
      !novel.gistOnly && novel.localPath && novel.localPath.trim().length > 0
    );

    if (hasLocalPath) {
      const localBundleUrl = joinBasePath(`${novel.localPath}/${bundle}`);
      try {
        const localRes = await fetchWithTimeout(localBundleUrl, {}, 4500);
        if (localRes.ok) {
          const parsed = await readJsonResponseSafely(localRes);
          if (parsed && typeof parsed === 'object') {
            bundleCache.set(cacheKey, parsed);
            return parsed;
          }
        }
      } catch {
        // Fall through to single-file lookup
      }
    }

    return null;
  })();

  inFlightBundles.set(cacheKey, run);
  try {
    return await run;
  } finally {
    inFlightBundles.delete(cacheKey);
  }
}

async function fetchBundleEntry(novel, novelKey, bundle, filename) {
  const parsed = await loadBundleMap(novel, novelKey, bundle);
  if (parsed && typeof parsed[filename] === 'string') {
    return parsed[filename];
  }
  return null;
}

/**
 * Fetch chapter content using GitHub Gist as primary source of truth,
 * falling back to local static copy only if unconfigured or offline.
 * @param {string} url - Remote Gist raw URL
 * @param {string} filename - Entry filename
 * @param {string} novelKey - Work key
 * @param {string|null} bundle - Optional bundle filename containing entries
 * @returns {Promise<string>} Markdown content
 */
export async function fetchChapterContent(url, filename, novelKey, bundle = null) {
  const contentKey = `${novelKey}:${filename || url || ''}`;
  if (contentCache.has(contentKey)) {
    return contentCache.get(contentKey);
  }

  const sessionCached = readSessionContentCache(contentKey);
  if (sessionCached) {
    contentCache.set(contentKey, sessionCached);
    return sessionCached;
  }

  if (inFlightContent.has(contentKey)) {
    return inFlightContent.get(contentKey);
  }

  const run = (async () => {
    const novel = getNovelConfig(novelKey);

    if (bundle) {
      const bundledText = await fetchBundleEntry(novel, novelKey, bundle, filename);
      if (typeof bundledText === 'string' && bundledText.trim().length > 0) {
        contentCache.set(contentKey, bundledText);
        writeSessionContentCache(contentKey, bundledText);
        return bundledText;
      }
    }

    const candidateUrls = [];
    if (url && url.trim().length > 0) {
      candidateUrls.push(url.trim());
    }
    if (novel.gist?.id && novel.gist?.username && filename) {
      const canonicalRaw = `https://gist.githubusercontent.com/${novel.gist.username}/${novel.gist.id}/raw/${encodeURIComponent(filename)}`;
      if (!candidateUrls.includes(canonicalRaw)) {
        candidateUrls.push(canonicalRaw);
      }
    }

    let lastStatus = null;
    for (const remoteUrl of candidateUrls) {
      try {
        const remoteRes = await fetchWithTimeout(remoteUrl, {}, DEFAULT_TIMEOUT_MS);
        if (remoteRes.ok) {
          const text = await remoteRes.text();
          if (!isHtmlFallback(text) && text.trim().length > 0) {
            contentCache.set(contentKey, text);
            writeSessionContentCache(contentKey, text);
            return text;
          }
        } else {
          lastStatus = remoteRes.status;
        }
      } catch {
        // Try next candidate
      }
    }

    // Fallback to GitHub Gist API when raw URL fails
    if (novel.gist?.id && filename) {
      try {
        const apiRes = await fetchWithTimeout(
          `https://api.github.com/gists/${novel.gist.id}`,
          {},
          DEFAULT_TIMEOUT_MS
        );
        if (apiRes.ok) {
          const meta = await readJsonResponseSafely(apiRes);
          const fileObj = meta?.files?.[filename];
          if (fileObj?.content && !isHtmlFallback(fileObj.content)) {
            contentCache.set(contentKey, fileObj.content);
            writeSessionContentCache(contentKey, fileObj.content);
            return fileObj.content;
          }
          if (fileObj?.raw_url) {
            const rawRes = await fetchWithTimeout(fileObj.raw_url, {}, DEFAULT_TIMEOUT_MS);
            if (rawRes.ok) {
              const text = await rawRes.text();
              if (!isHtmlFallback(text) && text.trim().length > 0) {
                contentCache.set(contentKey, text);
                writeSessionContentCache(contentKey, text);
                return text;
              }
            }
          }
        }
      } catch {
        // Fall through to local fallback if available
      }
    }

    const hasLocalPath = Boolean(
      !novel.gistOnly && novel.localPath && novel.localPath.trim().length > 0
    );
    if (hasLocalPath && filename) {
      const localUrl = joinBasePath(`${novel.localPath}/${filename}`);
      try {
        const localRes = await fetchWithTimeout(localUrl, {}, 4500);
        if (localRes.ok) {
          const text = await localRes.text();
          if (!isHtmlFallback(text) && text.trim().length > 0) {
            contentCache.set(contentKey, text);
            writeSessionContentCache(contentKey, text);
            return text;
          }
        }
      } catch {
        // Fall through to error
      }
    }

    if (lastStatus) {
      throw new Error('Unable to load this entry right now.');
    }
    throw new Error('This entry is temporarily unavailable.');
  })();

  inFlightContent.set(contentKey, run);
  try {
    return await run;
  } finally {
    inFlightContent.delete(contentKey);
  }
}

/**
 * Estimate word count and reading time from markdown/HTML
 */
export function getTextStats(text) {
  const plain = (text || '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#*_`>[\]]/g, ' ')
    .trim();
  if (!plain) return { words: 0, minutes: 1 };
  const words = plain.split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.ceil(words / 210));
  return { words, minutes };
}

/**
 * Parse markdown to clean editorial HTML
 * @param {string} markdown - The markdown content
 * @param {string} bookType - Optional book type for drama formatting
 * @returns {string} HTML content
 */
export function parseMarkdown(markdown, bookType = 'novel') {
  if (!markdown) return '';
  let text = markdown.replace(/<!--[\s\S]*?-->/g, '').trim();

  // Remove the first H1 heading (chapter title) to avoid duplication with header
  text = text.replace(/^# .*$/m, '').trim();

  const escapeHtml = (str) =>
    str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const formatInline = (line) => {
    const preservedLinks = [];
    let tokenized = String(line || '').replace(
      /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
      (_, label, rawUrl) => {
        const idx = preservedLinks.length;
        preservedLinks.push({ label, rawUrl });
        return `@@MP_LINK_${idx}@@`;
      }
    );

    let out = escapeHtml(tokenized);
    out = out.replace(/`([^`]+?)`/g, '<code>$1</code>');
    out = out.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/__(.+?)__/g, '<strong>$1</strong>');
    out = out.replace(/\*([^*]+?)\*/g, '<em>$1</em>');
    out = out.replace(/(^|\s)_([^_]+?)_/g, '$1<em>$2</em>');
    if (bookType === 'drama') {
      out = out.replace(/\[([^\]]+)\]/g, '<span class="stage-direction">[$1]</span>');
    }

    if (preservedLinks.length > 0) {
      out = out.replace(/@@MP_LINK_(\d+)@@/g, (_, idxStr) => {
        const entry = preservedLinks[Number(idxStr)];
        if (!entry) return '';
        const safeHref = escapeHtml(entry.rawUrl).replace(/"/g, '&quot;');
        const safeLabel = escapeHtml(entry.label);
        return `<a href="${safeHref}" class="prose-external-link" target="_blank" rel="noopener noreferrer">${safeLabel}</a>`;
      });
    }
    return out;
  };

  const lines = text.split('\n');
  const html = [];
  let paragraphLines = [];
  let inList = false;

  const flushParagraph = () => {
    if (paragraphLines.length > 0) {
      const joined = bookType === 'poems'
        ? paragraphLines.map(formatInline).join('<br />')
        : paragraphLines.map(formatInline).join(' ');
      html.push(`<p>${joined}</p>`);
      paragraphLines = [];
    }
  };

  const closeList = () => {
    if (inList) {
      html.push('</ul>');
      inList = false;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();

    if (!line) {
      flushParagraph();
      closeList();
      continue;
    }

    if (/^---+$/.test(line)) {
      flushParagraph();
      closeList();
      html.push('<hr class="editorial-rule" />');
      continue;
    }

    if (line.startsWith('### ')) {
      flushParagraph();
      closeList();
      html.push(`<h3>${formatInline(line.slice(4))}</h3>`);
      continue;
    }

    if (line.startsWith('## ')) {
      flushParagraph();
      closeList();
      html.push(`<h2>${formatInline(line.slice(3))}</h2>`);
      continue;
    }

    if (line.startsWith('# ')) {
      flushParagraph();
      closeList();
      html.push(`<h1>${formatInline(line.slice(2))}</h1>`);
      continue;
    }

    if (line.startsWith('> ')) {
      flushParagraph();
      closeList();
      html.push(`<blockquote><p>${formatInline(line.slice(2))}</p></blockquote>`);
      continue;
    }

    if (/^[-*]\s+/.test(line)) {
      flushParagraph();
      if (!inList) {
        html.push('<ul>');
        inList = true;
      }
      html.push(`<li>${formatInline(line.replace(/^[-*]\s+/, ''))}</li>`);
      continue;
    }

    if (bookType === 'drama' && /^[A-Z][A-Z\s.'-]{1,28}$/.test(line) && !line.endsWith('.')) {
      flushParagraph();
      closeList();
      html.push(`<p class="drama-speaker">${escapeHtml(line)}</p>`);
      continue;
    }

    closeList();
    paragraphLines.push(line);
  }

  flushParagraph();
  closeList();

  return html.join('\n');
}
