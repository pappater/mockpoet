import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  buildDailyWordSearchCatalog,
  loadEnrichedWordSearchCatalog,
  MIN_INITIAL_PUZZLES,
} from './wordSearchCatalogService';
import { buildWordSearchPuzzle } from '../utils/wordSearchGenerator';
import * as digestService from './digestService';

vi.mock('./digestService', async () => {
  const actual = await vi.importActual('./digestService');
  return {
    ...actual,
    fetchDigestArchive: vi.fn(),
  };
});

describe('wordSearchCatalogService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('generates at least 50 deterministic puzzles starting up to today with zero repeated words across puzzles', () => {
    const baseDate = new Date(Date.UTC(2026, 11, 12)); // 2026-12-12
    const catalog = buildDailyWordSearchCatalog(baseDate);

    expect(catalog.length).toBeGreaterThanOrEqual(MIN_INITIAL_PUZZLES);
    expect(catalog[0].date).toBe('2026-12-12');
    expect(catalog[0].isToday).toBe(true);
    expect(catalog[0].puzzleNumber).toBe(catalog.length);
    expect(catalog[catalog.length - 1].puzzleNumber).toBe(1);

    const globalSeen = new Set();
    for (const puz of catalog) {
      expect(puz.words.length).toBe(8);
      expect(puz.theme.length).toBeGreaterThan(0);

      // Every word across all 55+ puzzles must be strictly unique and carry a clear meaning
      for (const word of puz.words) {
        expect(globalSeen.has(word)).toBe(false);
        globalSeen.add(word);
        expect(typeof puz.wordMeanings?.[word]).toBe('string');
        expect(puz.wordMeanings[word].length).toBeGreaterThan(8);
      }

      // Every word must place cleanly on the 12x12 grid
      const board = buildWordSearchPuzzle(puz.date, puz.words, 12);
      expect(board.words).toHaveLength(8);
    }
  });

  it('automatically adds a new puzzle for each new calendar day', () => {
    const dayOne = new Date(Date.UTC(2026, 11, 7));
    const dayTwo = new Date(Date.UTC(2026, 11, 8));
    const dayTen = new Date(Date.UTC(2026, 11, 16));

    const c1 = buildDailyWordSearchCatalog(dayOne);
    const c2 = buildDailyWordSearchCatalog(dayTwo);
    const c10 = buildDailyWordSearchCatalog(dayTen);

    expect(c2.length).toBe(c1.length + 1);
    expect(c2[0].date).toBe('2026-12-08');
    expect(c2[0].puzzleNumber).toBe(c1[0].puzzleNumber + 1);

    expect(c10.length).toBe(c1.length + 9);
    expect(c10[0].date).toBe('2026-12-16');
  });

  it('merges Gist digest words onto matching dates while preventing duplicate words across all puzzles', async () => {
    digestService.fetchDigestArchive.mockResolvedValue({
      issues: [
        {
          date: '2026-12-07',
          words: {
            english: { word: 'VESPER', definition: 'An evening bell or twilight prayer hour.' },
            tamil: { transliteration: 'Andhi', meaning: 'The amber evening twilight hour.' },
          },
          kural: { line1: 'test' },
          websiteOfTheDay: { title: 'Test Site' },
        },
        {
          date: '2026-12-06',
          words: {
            english: { word: 'VESPER', definition: 'Duplicate digest word should be deduplicated.' },
            tamil: { transliteration: 'Andhi', meaning: 'Twilight' },
          },
          kural: { line1: 'test' },
          websiteOfTheDay: { title: 'Test Site 2' },
        },
      ],
    });

    const catalog = await loadEnrichedWordSearchCatalog(new Date(Date.UTC(2026, 11, 7)));
    expect(catalog.length).toBeGreaterThanOrEqual(50);
    expect(catalog[0].words).toContain('VESPER');
    expect(catalog[0].words).toContain('ANDHI');
    expect(catalog[0].wordMeanings.VESPER).toBe('An evening bell or twilight prayer hour.');
    expect(catalog[0].wordMeanings.ANDHI).toBe('The amber evening twilight hour.');

    // Even when Gist returns duplicate words on consecutive days, final catalog has zero repeats
    const seen = new Set();
    for (const puz of catalog) {
      expect(puz.words).toHaveLength(8);
      for (const word of puz.words) {
        expect(seen.has(word)).toBe(false);
        seen.add(word);
      }
    }
  });
});
