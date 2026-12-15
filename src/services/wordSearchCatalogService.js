import { buildWordSearchSpecForIssue, fetchDigestArchive } from './digestService';
import { registerCacheReset } from './api';
import {
  CURATED_WORD_BANKS,
  EXTRA_UNIQUE_ENTRIES,
  lookupWordMeaning,
} from '../data/wordSearchGlossary';

export const WORD_SEARCH_EPOCH_DATE = '2026-10-19';
export const MIN_INITIAL_PUZZLES = 50;

function sanitizeWord(raw) {
  return String(raw || '')
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase();
}

function parseUtcDate(dateStr) {
  const [y, m, d] = String(dateStr || '').split('-').map(Number);
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
}

function formatIsoDateUtc(dt) {
  return dt.toISOString().slice(0, 10);
}

function formatReadableDate(dateStr) {
  const dt = parseUtcDate(dateStr);
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function getTodayUtcDateStr(now = new Date()) {
  const dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return formatIsoDateUtc(dt);
}

function takeUniqueWords(candidates, globalUsed, count = 8, extraMeanings = {}) {
  const chosen = [];
  const meanings = {};
  const localSeen = new Set();

  for (const item of candidates) {
    const rawWord = typeof item === 'string' ? item : item?.word;
    const rawMeaning = typeof item === 'string' ? '' : item?.meaning;
    const clean = sanitizeWord(rawWord);
    if (clean.length < 3 || clean.length > 11) continue;
    if (localSeen.has(clean) || globalUsed.has(clean)) continue;
    localSeen.add(clean);
    globalUsed.add(clean);
    chosen.push(clean);
    const meaning = (rawMeaning && String(rawMeaning).trim()) || lookupWordMeaning(clean, extraMeanings);
    if (meaning) meanings[clean] = meaning;
    if (chosen.length >= count) break;
  }

  return { chosen, meanings };
}

function fillRemainingUniqueWords(words, meanings, globalUsed, reservePool, count = 8, extraMeanings = {}) {
  const nextWords = [...words];
  const nextMeanings = { ...meanings };

  if (nextWords.length < count) {
    const { chosen, meanings: filledMeanings } = takeUniqueWords(
      reservePool,
      globalUsed,
      count - nextWords.length,
      extraMeanings
    );
    nextWords.push(...chosen);
    Object.assign(nextMeanings, filledMeanings);
  }

  for (const w of nextWords) {
    if (!nextMeanings[w]) {
      const m = lookupWordMeaning(w, extraMeanings);
      if (m) nextMeanings[w] = m;
    }
  }

  return { words: nextWords, wordMeanings: nextMeanings };
}

/**
 * Generates the daily Word Search catalog up to today's date.
 * - Starts with at least 50 initial puzzles ending on today (using epoch 2026-10-19).
 * - Guarantees globally unique words across all daily puzzles (no repeats across puzzles).
 * - Automatically grows by +1 new daily puzzle for each new calendar day.
 */
export function buildDailyWordSearchCatalog(now = new Date()) {
  const todayStr = getTodayUtcDateStr(now);
  const todayUtc = parseUtcDate(todayStr);
  const epochUtc = parseUtcDate(WORD_SEARCH_EPOCH_DATE);

  const diffDays = Math.floor((todayUtc.getTime() - epochUtc.getTime()) / 86400000) + 1;
  const totalPuzzles = Math.max(MIN_INITIAL_PUZZLES, diffDays);

  const reservePool = [
    ...EXTRA_UNIQUE_ENTRIES,
    ...CURATED_WORD_BANKS.flatMap((b) => b.entries),
  ];

  const globalUsed = new Set();
  const chronological = [];

  // Build oldest-first (#1 -> #totalPuzzles) so historical puzzle words remain stable as days grow
  for (let idx = 0; idx < totalPuzzles; idx += 1) {
    const puzzleNumber = idx + 1;
    const dt = new Date(todayUtc.getTime() - (totalPuzzles - puzzleNumber) * 86400000);
    const dateStr = formatIsoDateUtc(dt);
    const bank = CURATED_WORD_BANKS[idx % CURATED_WORD_BANKS.length];

    const { chosen, meanings } = takeUniqueWords(bank.entries, globalUsed, 8);
    const filled = fillRemainingUniqueWords(chosen, meanings, globalUsed, reservePool, 8);

    chronological.push({
      puzzleNumber,
      date: dateStr,
      dateLabel: formatReadableDate(dateStr),
      theme: bank.theme,
      category: bank.category,
      words: filled.words,
      wordMeanings: filled.wordMeanings,
      isToday: puzzleNumber === totalPuzzles,
    });
  }

  // Return newest-first (index 0 = today, last index = #1)
  return chronological.reverse();
}

let cachedEnrichedCatalog = null;
let inFlightEnrichedLoad = null;

export function clearWordSearchCatalogCache() {
  cachedEnrichedCatalog = null;
  inFlightEnrichedLoad = null;
}

if (typeof registerCacheReset === 'function') {
  registerCacheReset(clearWordSearchCatalogCache);
}

/**
 * Merges optional digest edition wordSearch specs into the 50+ daily catalog while
 * enforcing zero repeated words across the entire archive and attaching full word meanings.
 */
export async function loadEnrichedWordSearchCatalog(now = null) {
  const effectiveNow = now instanceof Date ? now : new Date();
  const todayStr = getTodayUtcDateStr(effectiveNow);
  const isCustomDate = now instanceof Date;

  if (
    !isCustomDate &&
    cachedEnrichedCatalog &&
    cachedEnrichedCatalog.dateStr === todayStr &&
    Date.now() - cachedEnrichedCatalog.fetchedAt < 10 * 60 * 1000
  ) {
    return cachedEnrichedCatalog.data;
  }

  if (!isCustomDate && inFlightEnrichedLoad) {
    return inFlightEnrichedLoad;
  }

  const run = (async () => {
    const base = buildDailyWordSearchCatalog(effectiveNow);
    try {
      const archive = await fetchDigestArchive();
      const byDate = new Map();
      for (const iss of archive?.issues || []) {
        if (!iss?.date) continue;
        const spec = buildWordSearchSpecForIssue(iss);
        if (spec?.words?.length >= 4) {
          byDate.set(iss.date, {
            theme: spec.theme,
            words: spec.words,
            wordMeanings: spec.wordMeanings || {},
          });
        }
      }
      if (!byDate.size) {
        if (!isCustomDate) {
          cachedEnrichedCatalog = { dateStr: todayStr, data: base, fetchedAt: Date.now() };
        }
        return base;
      }

      const reservePool = [
        ...EXTRA_UNIQUE_ENTRIES,
        ...CURATED_WORD_BANKS.flatMap((b) => b.entries),
      ];
      const globalUsed = new Set();
      const chronological = [...base].reverse();

      // Reserve priority issue words first (newest digest dates keep precedence if duplicate occurred in gist)
      const enrichedWordsByDate = new Map();
      const enrichedEntries = [...chronological]
        .reverse()
        .filter((p) => byDate.has(p.date));

      for (const puz of enrichedEntries) {
        const match = byDate.get(puz.date);
        const { chosen, meanings } = takeUniqueWords(
          match.words,
          globalUsed,
          8,
          match.wordMeanings
        );
        enrichedWordsByDate.set(puz.date, {
          theme: match.theme || puz.theme,
          chosen,
          meanings,
          extraMeanings: match.wordMeanings,
        });
      }

      const dedupedChronological = chronological.map((puz) => {
        const enriched = enrichedWordsByDate.get(puz.date);
        if (enriched) {
          const filled = fillRemainingUniqueWords(
            enriched.chosen,
            enriched.meanings,
            globalUsed,
            reservePool,
            8,
            enriched.extraMeanings
          );
          return {
            ...puz,
            theme: enriched.theme,
            words: filled.words,
            wordMeanings: filled.wordMeanings,
          };
        }

        const { chosen, meanings } = takeUniqueWords(
          puz.words,
          globalUsed,
          8,
          puz.wordMeanings
        );
        const filled = fillRemainingUniqueWords(
          chosen,
          meanings,
          globalUsed,
          reservePool,
          8,
          puz.wordMeanings
        );
        return {
          ...puz,
          words: filled.words,
          wordMeanings: filled.wordMeanings,
        };
      });

      const finalCatalog = dedupedChronological.reverse();
      if (!isCustomDate) {
        cachedEnrichedCatalog = { dateStr: todayStr, data: finalCatalog, fetchedAt: Date.now() };
      }
      return finalCatalog;
    } catch {
      return base;
    }
  })();

  if (!isCustomDate) {
    inFlightEnrichedLoad = run;
  }
  try {
    return await run;
  } finally {
    if (!isCustomDate) {
      inFlightEnrichedLoad = null;
    }
  }
}
