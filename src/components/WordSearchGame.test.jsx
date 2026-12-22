import { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import WordSearchGame from './WordSearchGame';
import { buildWordSearchPuzzle } from '../utils/wordSearchGenerator';
import * as firestoreService from '../services/firestoreService';

vi.mock('../services/firestoreService', () => ({
  saveWordSearchProgressToFirestore: vi.fn().mockResolvedValue(true),
}));

describe('WordSearchGame end-to-end gameplay', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('highlights the clicked source letter clearly and solves via two-tap mode while saving to Firestore', async () => {
    const words = ['KURAL', 'POETRY'];
    const puzzle = buildWordSearchPuzzle('2026-12-07', words, 12);
    const coords = puzzle.placements.KURAL;
    const start = coords[0];
    const end = coords[coords.length - 1];

    const user = { uid: 'reader_123', emailVerified: true };

    function ControlledWrapper() {
      const [progressMap, setProgressMap] = useState({});
      return (
        <WordSearchGame
          issueDate="2026-12-07"
          themeTitle="KURAL & Literary Dispatch"
          targetWords={words}
          wordMeanings={{
            KURAL: 'Classical Tamil two-line poetic couplet.',
            POETRY: 'Verse shaped by rhythm, sound, and compression.',
          }}
          user={user}
          progressMap={progressMap}
          onProgressUpdated={(d, payload) =>
            setProgressMap((prev) => ({ ...prev, [d]: payload }))
          }
          issueDates={['2026-12-07']}
        />
      );
    }

    render(<ControlledWrapper />);

    expect(screen.getByText('0 / 2')).toBeInTheDocument();

    const startBtn = screen.getByRole('gridcell', {
      name: new RegExp(`Row ${start.row + 1} Column ${start.col + 1}:`),
    });
    const endBtn = screen.getByRole('gridcell', {
      name: new RegExp(`Row ${end.row + 1} Column ${end.col + 1}:`),
    });

    // Click source letter -> must stay visibly highlighted with anchor & selected classes
    fireEvent.pointerDown(startBtn, { button: 0 });
    fireEvent.pointerUp(startBtn);

    expect(startBtn).toHaveClass('ws-cell--selected');
    expect(startBtn).toHaveClass('ws-cell--anchor');
    expect(startBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/selected — tap or drag to the last letter/i)).toBeInTheDocument();

    // Tap end letter -> completes word and keeps "Found KURAL" status message + spotlights meaning
    fireEvent.pointerDown(endBtn, { button: 0 });
    fireEvent.pointerUp(endBtn);

    await waitFor(() => {
      expect(screen.getByText('1 / 2')).toBeInTheDocument();
    });

    expect(screen.getByText('Found KURAL')).toBeInTheDocument();
    expect(screen.getByText('Classical Tamil two-line poetic couplet.')).toBeInTheDocument();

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

  it('toggles source highlight off when the same source letter is tapped twice', () => {
    const words = ['KURAL', 'POETRY'];
    const puzzle = buildWordSearchPuzzle('2026-12-07', words, 12);
    const start = puzzle.placements.KURAL[0];

    render(
      <WordSearchGame
        issueDate="2026-12-07"
        themeTitle="Test"
        targetWords={words}
        user={null}
      />
    );

    const startBtn = screen.getByRole('gridcell', {
      name: new RegExp(`Row ${start.row + 1} Column ${start.col + 1}:`),
    });

    fireEvent.pointerDown(startBtn, { button: 0 });
    fireEvent.pointerUp(startBtn);
    expect(startBtn).toHaveClass('ws-cell--anchor');

    fireEvent.pointerDown(startBtn, { button: 0 });
    expect(startBtn).not.toHaveClass('ws-cell--anchor');
    expect(startBtn).not.toHaveClass('ws-cell--selected');
  });

  it('solves words when touch drag implicitly captures pointerUp on the origin button (mobile Safari behavior)', async () => {
    const words = ['MONSOON', 'LANTERN'];
    const puzzle = buildWordSearchPuzzle('2026-12-08', words, 12);
    const coords = puzzle.placements.MONSOON;
    const start = coords[0];
    const mid = coords[Math.floor(coords.length / 2)];
    const end = coords[coords.length - 1];

    render(
      <WordSearchGame
        issueDate="2026-12-08"
        themeTitle="Madras Monsoon"
        targetWords={words}
        user={null}
      />
    );

    const grid = screen.getByRole('grid', { name: 'Word search letter grid' });
    const startBtn = screen.getByRole('gridcell', {
      name: new RegExp(`Row ${start.row + 1} Column ${start.col + 1}:`),
    });
    const midBtn = screen.getByRole('gridcell', {
      name: new RegExp(`Row ${mid.row + 1} Column ${mid.col + 1}:`),
    });
    const endBtn = screen.getByRole('gridcell', {
      name: new RegExp(`Row ${end.row + 1} Column ${end.col + 1}:`),
    });

    const originalElementFromPoint = document.elementFromPoint;
    document.elementFromPoint = vi
      .fn()
      .mockReturnValueOnce(midBtn)
      .mockReturnValueOnce(endBtn);

    fireEvent.pointerDown(startBtn, { button: 0 });
    fireEvent.pointerMove(grid, { clientX: 50, clientY: 50 });
    fireEvent.pointerMove(grid, { clientX: 120, clientY: 50 });
    // Even if mobile Safari delivers pointerUp back on startBtn, dragMoved + hoverCell resolves to endBtn!
    fireEvent.pointerUp(startBtn);

    document.elementFromPoint = originalElementFromPoint;

    await waitFor(() => {
      expect(screen.getByText('1 / 2')).toBeInTheDocument();
    });
    expect(screen.getByText('Found MONSOON')).toBeInTheDocument();
  });

  it('lets guests play, finish all words, inspect word meanings, reveal hints, and reset board', async () => {
    const words = ['SAARAL', 'ANDHI'];
    const puzzle = buildWordSearchPuzzle('2026-12-09', words, 12);

    render(
      <WordSearchGame
        issueDate="2026-12-09"
        themeTitle="Monsoon Dusk"
        targetWords={words}
        user={null}
      />
    );

    // Click second word in the word bank to inspect its meaning
    fireEvent.click(screen.getByRole('button', { name: /ANDHI/i }));
    expect(screen.getByText(/Quiet twilight hour/i)).toBeInTheDocument();

    // Open all meanings panel
    fireEvent.click(screen.getByRole('button', { name: 'All meanings' }));
    expect(screen.getByText(/cool wind-blown drizzle/i)).toBeInTheDocument();

    // Reveal hint and ensure clicking the hinted cell STILL highlights as selected anchor!
    fireEvent.click(screen.getByRole('button', { name: 'Hint' }));
    expect(screen.getByText(/Hint for SAARAL: starts at Row/i)).toBeInTheDocument();

    const sCoords = puzzle.placements.SAARAL;
    const sStart = screen.getByRole('gridcell', {
      name: new RegExp(`Row ${sCoords[0].row + 1} Column ${sCoords[0].col + 1}:`),
    });
    expect(sStart).toHaveClass('ws-cell--hint');

    fireEvent.pointerDown(sStart, { button: 0 });
    fireEvent.pointerUp(sStart);
    expect(sStart).toHaveClass('ws-cell--anchor');
    expect(sStart).toHaveClass('ws-cell--selected');

    const sEnd = screen.getByRole('gridcell', {
      name: new RegExp(
        `Row ${sCoords[sCoords.length - 1].row + 1} Column ${sCoords[sCoords.length - 1].col + 1}:`
      ),
    });
    fireEvent.pointerDown(sEnd, { button: 0 });
    fireEvent.pointerUp(sEnd);

    // Complete second word cleanly via keyboard Enter
    const aCoords = puzzle.placements.ANDHI;
    const aStart = screen.getByRole('gridcell', {
      name: new RegExp(`Row ${aCoords[0].row + 1} Column ${aCoords[0].col + 1}:`),
    });
    const aEnd = screen.getByRole('gridcell', {
      name: new RegExp(
        `Row ${aCoords[aCoords.length - 1].row + 1} Column ${aCoords[aCoords.length - 1].col + 1}:`
      ),
    });
    fireEvent.keyDown(aStart, { key: 'Enter' });
    expect(aStart).toHaveClass('ws-cell--anchor');
    fireEvent.keyDown(aEnd, { key: 'Enter' });

    await waitFor(() => {
      expect(screen.getByText('2 / 2')).toBeInTheDocument();
      expect(screen.getByText('Edition Puzzle Complete')).toBeInTheDocument();
    });

    // Reset board clears found count back to 0 / 2
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByText('0 / 2')).toBeInTheDocument();
  });

  it('preserves active guest board progress when transitioning from guest to signed-in user', async () => {
    const words = ['KURAL', 'POETRY'];
    const puzzle = buildWordSearchPuzzle('2026-12-10', words, 12);
    const coords = puzzle.placements.KURAL;
    const start = coords[0];
    const end = coords[coords.length - 1];

    const { rerender } = render(
      <WordSearchGame
        issueDate="2026-12-10"
        themeTitle="Sign-In Preservation"
        targetWords={words}
        user={null}
      />
    );

    const startBtn = screen.getByRole('gridcell', {
      name: new RegExp(`Row ${start.row + 1} Column ${start.col + 1}:`),
    });
    const endBtn = screen.getByRole('gridcell', {
      name: new RegExp(`Row ${end.row + 1} Column ${end.col + 1}:`),
    });

    fireEvent.pointerDown(startBtn, { button: 0 });
    fireEvent.pointerUp(startBtn);
    fireEvent.pointerDown(endBtn, { button: 0 });
    fireEvent.pointerUp(endBtn);

    await waitFor(() => {
      expect(screen.getByText('1 / 2')).toBeInTheDocument();
    });

    const signedInUser = { uid: 'uid_signin_1', emailVerified: true, email: 'reader@mockpoet.com' };
    rerender(
      <WordSearchGame
        issueDate="2026-12-10"
        themeTitle="Sign-In Preservation"
        targetWords={words}
        user={signedInUser}
        progressMap={{}}
      />
    );

    expect(screen.getByText('1 / 2')).toBeInTheDocument();
  });

  it('switches to Hard 14x14 mode and stores Hard progress locally without sending invalid keys to Firestore', async () => {
    const { expandWordsForHardMode } = await import('../utils/wordSearchGenerator');
    const { EXTRA_UNIQUE_ENTRIES } = await import('../data/wordSearchGlossary');

    const baseWords = ['KURAL', 'POETRY'];
    const expanded = expandWordsForHardMode('2026-12-17', baseWords, EXTRA_UNIQUE_ENTRIES, 12);
    const hardPuzzle = buildWordSearchPuzzle('2026-12-17', expanded.words, 14, 'hard');
    const coords = hardPuzzle.placements.KURAL;
    const start = coords[0];
    const end = coords[coords.length - 1];

    const user = { uid: 'uid_hard_1', emailVerified: true, email: 'reader@mockpoet.com' };

    render(
      <WordSearchGame
        issueDate="2026-12-17"
        themeTitle="Hard Mode Test"
        targetWords={baseWords}
        user={user}
        progressMap={{}}
        issueDates={['2026-12-17']}
      />
    );

    expect(screen.getAllByRole('gridcell')).toHaveLength(144);

    fireEvent.click(screen.getByRole('button', { name: 'Hard' }));

    await waitFor(() => {
      expect(screen.getAllByRole('gridcell')).toHaveLength(196);
    });

    const startBtn = screen.getByRole('gridcell', {
      name: new RegExp(`Row ${start.row + 1} Column ${start.col + 1}:`),
    });
    const endBtn = screen.getByRole('gridcell', {
      name: new RegExp(`Row ${end.row + 1} Column ${end.col + 1}:`),
    });

    fireEvent.pointerDown(startBtn, { button: 0 });
    fireEvent.pointerUp(startBtn);
    fireEvent.pointerDown(endBtn, { button: 0 });
    fireEvent.pointerUp(endBtn);

    await waitFor(() => {
      expect(screen.getByText('Found KURAL')).toBeInTheDocument();
    });

    const savedHard = JSON.parse(localStorage.getItem('mockpoet_word_search_hard_v1') || '{}');
    expect(savedHard['2026-12-17']?.foundWords).toContain('KURAL');
    expect(savedHard['2026-12-17']?.totalWords).toBe(12);
    expect(firestoreService.saveWordSearchProgressToFirestore).not.toHaveBeenCalled();
  });
});
