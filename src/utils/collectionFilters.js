/**
 * Helpers for separating self-contained standalone collections (short stories,
 * poems, essays, editorials, guides, and quotes that end in a single read)
 * from serialized or continuing works (novels, serialized non-fiction, and plays).
 */

export const STANDALONE_BOOK_TYPES = new Set([
  'short_stories',
  'poems',
  'essays',
  'quotes',
]);

export const TODAYS_PICK_POOL_KEYS = [
  'paper_lantern',
  'unedited_hour',
  'salt_and_amber',
  'tamil_poetry',
  'thinai_thuligal',
  'curious_ledger',
  'tech_ledger',
  'morning_editorial',
  'everyday_manual',
  'world_frontpage',
  'pocket_wisdom',
];

export function isStandaloneCollection(work) {
  if (!work || typeof work !== 'object') return false;
  if (work.hiddenFromCatalog) return false;
  if (work.hasContinuity || work.serialized) return false;
  const type = work.type || 'novel';
  return STANDALONE_BOOK_TYPES.has(type);
}

export function filterStandaloneCollections(works) {
  if (!Array.isArray(works)) return [];
  return works.filter(isStandaloneCollection);
}

export function getTodaysPickCandidates(books) {
  if (!Array.isArray(books)) return [];
  const standaloneWithEntries = books.filter(
    (book) =>
      isStandaloneCollection(book) &&
      Array.isArray(book.rawChapters) &&
      book.rawChapters.length > 0
  );
  const preferred = standaloneWithEntries.filter((book) =>
    TODAYS_PICK_POOL_KEYS.includes(book.key)
  );
  return preferred.length > 0 ? preferred : standaloneWithEntries;
}
