import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import WordSearch from './WordSearch';
import * as catalogService from '../services/wordSearchCatalogService';
import * as firestoreService from '../services/firestoreService';

vi.mock('../services/wordSearchCatalogService', async () => {
  const actual = await vi.importActual('../services/wordSearchCatalogService');
  return {
    ...actual,
    loadEnrichedWordSearchCatalog: vi.fn(),
  };
});

vi.mock('../services/firestoreService', async () => {
  const actual = await vi.importActual('../services/firestoreService');
  return {
    ...actual,
    loadAllWordSearchProgressFromFirestore: vi.fn(),
    saveWordSearchProgressToFirestore: vi.fn().mockResolvedValue(true),
  };
});

describe('WordSearch page', () => {
  const baseCatalog = catalogService.buildDailyWordSearchCatalog();

  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
    localStorage.clear();
    catalogService.loadEnrichedWordSearchCatalog.mockResolvedValue(baseCatalog);
    firestoreService.loadAllWordSearchProgressFromFirestore.mockResolvedValue({
      [baseCatalog[0].date]: {
        puzzleDate: baseCatalog[0].date,
        foundWords: baseCatalog[0].words,
        totalWords: baseCatalog[0].words.length,
        completed: true,
        elapsedSeconds: 94,
      },
      [baseCatalog[1].date]: {
        puzzleDate: baseCatalog[1].date,
        foundWords: [baseCatalog[1].words[0], baseCatalog[1].words[1]],
        totalWords: baseCatalog[1].words.length,
        completed: false,
        elapsedSeconds: 35,
      },
    });
  });

  it('loads 50+ daily puzzles initially and switches puzzle editions cleanly', async () => {
    render(
      <MemoryRouter initialEntries={['/word-search']}>
        <Routes>
          <Route path="/word-search" element={<WordSearch />} />
          <Route path="/word-search/:puzzleDate" element={<WordSearch />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'Daily Word Search' })).toBeInTheDocument();
    expect(
      screen.getByText(new RegExp(`${baseCatalog.length} daily literary puzzles`, 'i'))
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: new RegExp(`Puzzle Archive \\(${baseCatalog.length} Days\\)`, 'i') })
    ).toBeInTheDocument();

    const archiveCards = screen.getAllByRole('button', { name: /Play →|Active/i });
    expect(archiveCards.length).toBeGreaterThanOrEqual(50);

    // Interactive board is rendered
    expect(screen.getByRole('grid', { name: 'Word search letter grid' })).toBeInTheDocument();

    // Navigate to older puzzle
    fireEvent.click(screen.getByRole('button', { name: /Previous puzzle/i }));
    await waitFor(() => {
      expect(screen.getByText(`Puzzle #${baseCatalog[1].puzzleNumber}`)).toBeInTheDocument();
    });
  });

  it('loads and tracks Firestore progress and streak when user is logged in', async () => {
    const user = { uid: 'ws_user_1', emailVerified: true, email: 'poet@mockpoet.com' };

    render(
      <MemoryRouter initialEntries={['/word-search']}>
        <Routes>
          <Route path="/word-search" element={<WordSearch user={user} />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(firestoreService.loadAllWordSearchProgressFromFirestore).toHaveBeenCalledWith(user);
    });

    expect(screen.getByText(/Signed in · poet@mockpoet\.com/i)).toBeInTheDocument();
    expect(screen.getByText(`1 / ${baseCatalog.length}`)).toBeInTheDocument();
    expect(screen.getByText('1d')).toBeInTheDocument();

    // Filter down to Solved puzzles (only today's solved puzzle #50 should appear in archive)
    fireEvent.click(screen.getByRole('tab', { name: 'Solved' }));
    await waitFor(() => {
      const activeBtns = screen.getAllByRole('button', { name: /Active/i });
      expect(activeBtns).toHaveLength(1);
      expect(screen.queryByRole('button', { name: /Play →/i })).not.toBeInTheDocument();
    });
  });

  it('preserves 11 completed guest puzzles when signing in without losing progress', async () => {
    const guestMap = {};
    for (let i = 0; i < 11; i += 1) {
      const puz = baseCatalog[i];
      guestMap[puz.date] = {
        puzzleDate: puz.date,
        foundWords: puz.words,
        totalWords: puz.words.length,
        completed: true,
        elapsedSeconds: 45 + i,
      };
    }
    localStorage.setItem('mockpoet_word_search_guest_v1', JSON.stringify(guestMap));

    // Even before remote returns (or if remote resolves with merged map), 11 solved must not drop to 0
    firestoreService.loadAllWordSearchProgressFromFirestore.mockResolvedValue(guestMap);

    const { rerender } = render(
      <MemoryRouter initialEntries={['/word-search']}>
        <Routes>
          <Route path="/word-search" element={<WordSearch user={null} authReady={true} />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText(`11 / ${baseCatalog.length}`)).toBeInTheDocument();

    const user = { uid: 'new_signed_in_user', emailVerified: true, email: 'reader@mockpoet.com' };
    rerender(
      <MemoryRouter initialEntries={['/word-search']}>
        <Routes>
          <Route path="/word-search" element={<WordSearch user={user} authReady={true} />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText(`11 / ${baseCatalog.length}`)).toBeInTheDocument();

    await waitFor(() => {
      expect(firestoreService.loadAllWordSearchProgressFromFirestore).toHaveBeenCalledWith(user);
    });
    expect(screen.getByText(`11 / ${baseCatalog.length}`)).toBeInTheDocument();
  });
});
