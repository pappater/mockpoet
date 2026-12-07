import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  buildDailyWordSearchCatalog,
  loadEnrichedWordSearchCatalog,
  MIN_INITIAL_PUZZLES,
} from './wordSearchCatalogService';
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

  it('generates at least 50 deterministic puzzles starting up to today', () => {
    const baseDate = new Date(Date.UTC(2026, 11, 7)); // 2026-12-07
    const catalog = buildDailyWordSearchCatalog(baseDate);

    expect(catalog.length).toBeGreaterThanOrEqual(MIN_INITIAL_PUZZLES);
    expect(catalog[0].date).toBe('2026-12-07');
    expect(catalog[0].isToday).toBe(true);
    expect(catalog[0].puzzleNumber).toBe(catalog.length);
    expect(catalog[catalog.length - 1].puzzleNumber).toBe(1);

    // Every puzzle should have valid 8-word array
    for (const puz of catalog) {
      expect(puz.words.length).toBeGreaterThanOrEqual(4);
      expect(puz.theme.length).toBeGreaterThan(0);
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

  it('merges Gist digest words onto matching catalog dates without breaking 50+ count', async () => {
    digestService.fetchDigestArchive.mockResolvedValue({
      issues: [
        {
          date: '2026-12-07',
          words: {
            english: { word: 'VESPER' },
            tamil: { transliteration: 'Andhi' },
          },
          kural: { line1: 'test' },
          websiteOfTheDay: { title: 'Test Site' },
        },
      ],
    });

    const catalog = await loadEnrichedWordSearchCatalog(new Date(Date.UTC(2026, 11, 7)));
    expect(catalog.length).toBeGreaterThanOrEqual(50);
    expect(catalog[0].words).toContain('VESPER');
    expect(catalog[0].words).toContain('ANDHI');
  });
});
