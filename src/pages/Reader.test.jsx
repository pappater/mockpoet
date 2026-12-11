import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Reader from './Reader';
import * as api from '../services/api';

vi.mock('../services/api', async () => {
  const actual = await vi.importActual('../services/api');
  return {
    ...actual,
    fetchChaptersData: vi.fn(),
    fetchChapterContent: vi.fn(),
  };
});

describe('Reader reliability and email deep-link navigation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
  });

  it('opens a specific chapter slug directly from an email digest deep link cleanly', async () => {
    api.fetchChaptersData.mockResolvedValue({
      novel_title: 'The Curious Ledger',
      total_chapters: 2,
      completed: false,
      chapters: [
        { chapter: 1, chapter_name: 'First Entry', filename: 'essay_001.md', url: 'essay_001.md' },
        { chapter: 2, chapter_name: 'Deep Dive Link', filename: 'essay_002.md', url: 'essay_002.md' },
      ],
    });
    api.fetchChapterContent.mockImplementation(async (_url, filename) => {
      if (filename === 'essay_002.md') {
        return '# Deep Dive Link\n\nSecond paragraph loaded reliably from digest link.';
      }
      return '# First Entry\n\nIntro paragraph.';
    });

    render(
      <MemoryRouter initialEntries={['/reader/curious_ledger/deep_dive_link']}>
        <Routes>
          <Route path="/reader/:novelKey/:chapterSlug" element={<Reader />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Second paragraph loaded reliably from digest link/i)).toBeInTheDocument();
    });
    expect(screen.getAllByRole('heading', { name: 'Deep Dive Link' }).length).toBeGreaterThanOrEqual(1);
  });

  it('recovers smoothly when the user clicks Try again after an initial transient failure', async () => {
    api.fetchChaptersData
      .mockRejectedValueOnce(new Error('Network timeout while loading catalog'))
      .mockResolvedValueOnce({
        novel_title: 'The Everyday Manual',
        total_chapters: 1,
        completed: false,
        chapters: [
          { chapter: 1, chapter_name: 'How to Mend a Hinge', filename: 'guide_001.md', url: 'guide_001.md' },
        ],
      });

    api.fetchChapterContent.mockResolvedValue('# How to Mend a Hinge\n\nUse wooden toothpicks dipped in glue.');

    render(
      <MemoryRouter initialEntries={['/reader/everyday_manual/how_to_mend_a_hinge']}>
        <Routes>
          <Route path="/reader/:novelKey/:chapterSlug" element={<Reader />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Network timeout while loading catalog/i)).toBeInTheDocument();
    });

    const retryBtn = screen.getByRole('button', { name: /Retry loading/i });
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(screen.getByText(/Use wooden toothpicks dipped in glue/i)).toBeInTheDocument();
    });
  });

  it('preserves displayed chapter content if background next-chapter prefetch rejects', async () => {
    api.fetchChaptersData.mockResolvedValue({
      novel_title: 'The Unedited Hour',
      total_chapters: 2,
      completed: false,
      chapters: [
        { chapter: 1, chapter_name: 'Morning Platform', filename: 'entry_001.md', url: 'entry_001.md' },
        { chapter: 2, chapter_name: 'Night Bus', filename: 'entry_002.md', url: 'entry_002.md' },
      ],
    });

    api.fetchChapterContent.mockImplementation(async (_url, filename) => {
      if (filename === 'entry_001.md') {
        return '# Morning Platform\n\nTea steam rising near the yellow line.';
      }
      throw new Error('Prefetch aborted');
    });

    render(
      <MemoryRouter initialEntries={['/reader/unedited_hour/morning_platform']}>
        <Routes>
          <Route path="/reader/:novelKey/:chapterSlug" element={<Reader />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Tea steam rising near the yellow line/i)).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /Retry loading/i })).not.toBeInTheDocument();
  });
});
