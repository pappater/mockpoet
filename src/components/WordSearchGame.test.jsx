import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import WordSearchGame from './WordSearchGame';
import { buildWordSearchPuzzle } from '../utils/wordSearchGenerator';
import * as firestoreService from '../services/firestoreService';

vi.mock('../services/firestoreService', () => ({
  saveWordSearchProgressToFirestore: vi.fn().mockResolvedValue(true),
}));

describe('WordSearchGame', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('lets a logged-in user solve a word via two-click selection and persists progress to Firestore', async () => {
    const words = ['KURAL', 'POETRY'];
    const puzzle = buildWordSearchPuzzle('2026-12-07', words, 12);
    const coords = puzzle.placements.KURAL;
    const start = coords[0];
    const end = coords[coords.length - 1];

    const user = { uid: 'reader_123', emailVerified: true };

    render(
      <WordSearchGame
        issueDate="2026-12-07"
        themeTitle="KURAL & Literary Dispatch"
        targetWords={words}
        user={user}
        progressMap={{}}
        issueDates={['2026-12-07']}
      />
    );

    expect(screen.getByText('0 / 2')).toBeInTheDocument();

    const startBtn = screen.getByRole('gridcell', {
      name: new RegExp(`Row ${start.row + 1} Column ${start.col + 1}:`),
    });
    const endBtn = screen.getByRole('gridcell', {
      name: new RegExp(`Row ${end.row + 1} Column ${end.col + 1}:`),
    });

    fireEvent.pointerDown(startBtn);
    fireEvent.pointerUp(startBtn);
    fireEvent.pointerDown(endBtn);
    fireEvent.pointerUp(endBtn);

    await waitFor(() => {
      expect(screen.getByText('1 / 2')).toBeInTheDocument();
    });

    expect(firestoreService.saveWordSearchProgressToFirestore).toHaveBeenCalledWith(
      '2026-12-07',
      expect.objectContaining({
        puzzleDate: '2026-12-07',
        foundWords: ['KURAL'],
        totalWords: 2,
        completed: false,
      }),
      user
    );
  });

  it('reveals a helpful hint for an unsolved word', () => {
    render(
      <WordSearchGame
        issueDate="2026-12-07"
        themeTitle="Daily Word Search"
        targetWords={['KURAL', 'POETRY']}
        user={null}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Hint' }));
    expect(screen.getByText(/Hint for KURAL: starts at Row/i)).toBeInTheDocument();
  });
});
