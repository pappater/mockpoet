import { describe, it, expect } from 'vitest';
import { getAvailableNovels } from '../services/api';
import {
  isStandaloneCollection,
  filterStandaloneCollections,
  getTodaysPickCandidates,
  TODAYS_PICK_POOL_KEYS,
} from './collectionFilters';

describe('collectionFilters', () => {
  it('excludes all novels, serialized non-fiction, and plays from standalone collections', () => {
    const allWorks = getAvailableNovels();
    const standalone = filterStandaloneCollections(allWorks);
    const standaloneKeys = new Set(standalone.map((w) => w.key));

    // Continuing/serialized works must never appear
    for (const excludedKey of [
      'weight_of_promises',
      'indifferent_shore',
      'moonbound_devotion',
      'sun_also_rises_again',
      'clueless_mind',
      'bureaucratic_odyssey',
      'quiet_engines',
      'before_it_had_a_name',
      'clockmakers_alibi',
      'monsoon_street',
      'absurd_ascent',
    ]) {
      expect(standaloneKeys.has(excludedKey)).toBe(false);
    }

    // Standalone self-contained collections must remain eligible
    for (const includedKey of [
      'paper_lantern',
      'unedited_hour',
      'flying_banana',
      'salt_and_amber',
      'tamil_poetry',
      'thinai_thuligal',
      'hydrogen_jukebox',
      'of_old_man',
      'wandering_minstrel',
      'curious_ledger',
      'tech_ledger',
      'morning_editorial',
      'everyday_manual',
      'world_frontpage',
      'pocket_wisdom',
    ]) {
      expect(standaloneKeys.has(includedKey)).toBe(true);
    }
  });

  it('rejects any work marked serialized, hasContinuity, or hiddenFromCatalog even if short stories', () => {
    expect(
      isStandaloneCollection({ key: 'serial_stories', type: 'short_stories', hasContinuity: true })
    ).toBe(false);
    expect(
      isStandaloneCollection({ key: 'serial_essays', type: 'essays', serialized: true })
    ).toBe(false);
    expect(
      isStandaloneCollection({ key: 'stray_ink', type: 'poems', hiddenFromCatalog: true })
    ).toBe(false);
  });

  it('never includes serialized series or dramas in TODAYS_PICK_POOL_KEYS or getTodaysPickCandidates', () => {
    expect(TODAYS_PICK_POOL_KEYS).not.toContain('quiet_engines');
    expect(TODAYS_PICK_POOL_KEYS).not.toContain('before_it_had_a_name');
    expect(TODAYS_PICK_POOL_KEYS).not.toContain('clockmakers_alibi');
    expect(TODAYS_PICK_POOL_KEYS).not.toContain('monsoon_street');
    expect(TODAYS_PICK_POOL_KEYS).not.toContain('absurd_ascent');

    const candidates = getTodaysPickCandidates([
      { key: 'quiet_engines', type: 'non_fiction', rawChapters: [{ chapter: 1 }] },
      { key: 'before_it_had_a_name', type: 'non_fiction', rawChapters: [{ chapter: 1 }] },
      { key: 'clockmakers_alibi', type: 'drama', rawChapters: [{ chapter: 1 }] },
      { key: 'monsoon_street', type: 'drama', rawChapters: [{ chapter: 1 }] },
      { key: 'weight_of_promises', type: 'novel', rawChapters: [{ chapter: 1 }] },
      { key: 'paper_lantern', type: 'short_stories', rawChapters: [{ chapter: 1 }] },
      { key: 'world_frontpage', type: 'essays', rawChapters: [{ chapter: 1 }] },
    ]);

    expect(candidates.map((c) => c.key)).toEqual(['paper_lantern', 'world_frontpage']);
  });
});
