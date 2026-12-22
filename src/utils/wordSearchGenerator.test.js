import { describe, it, expect } from 'vitest';
import {
  buildWordSearchPuzzle,
  computeWordSearchStreak,
  describePlacementDirection,
  expandWordsForHardMode,
  getLineCells,
  resolveSelectedWord,
  WORD_SEARCH_DIFFICULTIES,
} from './wordSearchGenerator';

describe('wordSearchGenerator', () => {
  it('generates a deterministic 12x12 puzzle containing every target word', () => {
    const words = ['KURAL', 'MONSOON', 'LANTERN', 'CHENNAI', 'POETRY'];
    const p1 = buildWordSearchPuzzle('2026-12-07', words, 12);
    const p2 = buildWordSearchPuzzle('2026-12-07', words, 12);

    expect(p1.grid).toEqual(p2.grid);
    expect(p1.words).toEqual(words);

    for (const word of words) {
      const coords = p1.placements[word];
      expect(coords).toHaveLength(word.length);
      const spelled = coords.map(({ row, col }) => p1.grid[row][col]).join('');
      expect(spelled).toBe(word);
    }
  });

  it('computes straight horizontal, vertical, and diagonal line cells and matches forward or reverse', () => {
    const diag = getLineCells(1, 2, 4, 5);
    expect(diag).toEqual([
      { row: 1, col: 2 },
      { row: 2, col: 3 },
      { row: 3, col: 4 },
      { row: 4, col: 5 },
    ]);

    const puzzle = buildWordSearchPuzzle('2026-12-07', ['KURAL', 'POETRY'], 12);
    const coords = puzzle.placements.KURAL;
    const forwardCells = getLineCells(
      coords[0].row,
      coords[0].col,
      coords[coords.length - 1].row,
      coords[coords.length - 1].col
    );
    expect(resolveSelectedWord(puzzle.grid, forwardCells, ['KURAL'])).toBe('KURAL');

    const reverseCells = [...forwardCells].reverse();
    expect(resolveSelectedWord(puzzle.grid, reverseCells, ['KURAL'])).toBe('KURAL');
  });

  it('guarantees balanced diagonal placement in standard mode and heavier diagonals on 14x14 hard mode', () => {
    const baseWords = [
      'KURAL',
      'MONSOON',
      'LANTERN',
      'CHENNAI',
      'POETRY',
      'HARBOR',
      'SAARAL',
      'ANDHI',
      'RHYTHM',
      'VESPER',
    ];
    const extraCandidates = [
      { word: 'MARINA', meaning: 'Coastal stretch' },
      { word: 'BANYAN', meaning: 'Shade tree' },
      { word: 'TEMPLE', meaning: 'Stone shrine' },
      { word: 'JASMINE', meaning: 'Evening blossom' },
    ];

    const countDiagonals = (puzzle) =>
      Object.values(puzzle.placements).filter((coords) => {
        const dr = coords[1].row - coords[0].row;
        const dc = coords[1].col - coords[0].col;
        return dr !== 0 && dc !== 0;
      }).length;

    const standard = buildWordSearchPuzzle('2026-12-17', baseWords, 12, 'standard');
    expect(standard.size).toBe(12);
    expect(standard.difficulty).toBe('standard');
    const stdMinDiags = Math.ceil(
      standard.words.length * WORD_SEARCH_DIFFICULTIES.standard.minDiagonalRatio
    );
    expect(countDiagonals(standard)).toBeGreaterThanOrEqual(stdMinDiags);

    const expanded = expandWordsForHardMode('2026-12-17', baseWords, extraCandidates, 12);
    expect(expanded.words).toHaveLength(12);
    expect(new Set(expanded.words).size).toBe(12);
    expect(Object.keys(expanded.extraMeanings).length).toBeGreaterThanOrEqual(2);

    const hard1 = buildWordSearchPuzzle('2026-12-17', expanded.words, 14, 'hard');
    const hard2 = buildWordSearchPuzzle('2026-12-17', expanded.words, 14, 'hard');
    expect(hard1.size).toBe(14);
    expect(hard1.difficulty).toBe('hard');
    expect(hard1.grid).toEqual(hard2.grid);
    expect(hard1.words).toHaveLength(12);

    const hardMinDiags = Math.ceil(
      hard1.words.length * WORD_SEARCH_DIFFICULTIES.hard.minDiagonalRatio
    );
    expect(countDiagonals(hard1)).toBeGreaterThanOrEqual(hardMinDiags);

    for (const word of hard1.words) {
      const coords = hard1.placements[word];
      expect(coords.map(({ row, col }) => hard1.grid[row][col]).join('')).toBe(word);
    }

    expect(describePlacementDirection([{ row: 0, col: 0 }, { row: 1, col: 1 }])).toBe('Diagonal ↘');
    expect(describePlacementDirection([{ row: 2, col: 2 }, { row: 1, col: 1 }])).toBe('Diagonal ↖');
  });

  it('ignores suffixed keys when computing daily word search streaks', () => {
    const { solvedCount, streak } = computeWordSearchStreak(
      {
        '2026-12-17': { completed: true },
        '2026-12-17__hard': { completed: true },
        '2026-12-16': { completed: true },
      },
      ['2026-12-17', '2026-12-16']
    );
    expect(solvedCount).toBe(2);
    expect(streak).toBe(2);
  });
});
