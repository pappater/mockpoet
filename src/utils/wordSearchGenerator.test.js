import { describe, it, expect } from 'vitest';
import {
  buildWordSearchPuzzle,
  getLineCells,
  resolveSelectedWord,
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
});
