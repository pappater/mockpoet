import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Home from './Home';
import * as api from '../services/api';

vi.mock('../services/api', () => ({
  getAvailableNovels: vi.fn(),
  fetchChaptersData: vi.fn(),
  fetchChapterContent: vi.fn(),
}));

describe('Home', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    api.getAvailableNovels.mockReturnValue([
      {
        key: 'paper_lantern',
        title: 'Paper Lantern',
        description: 'Short tales',
        type: 'short_stories',
        language: 'English',
      },
    ]);
    api.fetchChaptersData.mockResolvedValue({
      novel_title: 'Paper Lantern',
      total_chapters: 1,
      completed: true,
      chapters: [
        { chapter: 1, chapter_name: 'Rain on the Veranda', url: '01.md', filename: '01.md' },
      ],
    });
    api.fetchChapterContent.mockResolvedValue('# Rain on the Veranda\n\nSoft drops tapped the tin roof.');
  });

  it('renders Swiss brutalist grid hero with 1-bit bitmap canvas and zero img tags', async () => {
    const { container } = render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Paper Lantern' })).toBeInTheDocument();
      expect(screen.getByText('Rain on the Veranda')).toBeInTheDocument();
    });

    // Zero <img> elements; uses procedural <canvas> 1-bit bitmap graphics instead
    expect(container.querySelectorAll('img')).toHaveLength(0);
    expect(container.querySelectorAll('canvas').length).toBeGreaterThanOrEqual(4);

    expect(screen.getByRole('button', { name: /Read now/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Random read/i })).toBeInTheDocument();
    expect(
      screen.getByRole('region', { name: /Daily editions and puzzles/i })
    ).toBeInTheDocument();
    expect(screen.getByText('THE MORNING BROADSHEET')).toBeInTheDocument();
    expect(screen.getByText('STRAY INK NOTEBOOK')).toBeInTheDocument();
    expect(screen.getByText(/KNOWLEDGE BASE/i)).toBeInTheDocument();
    expect(screen.getAllByText('PUBLISHED ENTRIES').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/SPECIMEN PLATE/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/HALFTONE FIELD STUDY/i)).not.toBeInTheDocument();
    // Only the single clean bottom subscribe bar remains
    expect(screen.getAllByRole('button', { name: 'Subscribe' })).toHaveLength(1);
  });
});
