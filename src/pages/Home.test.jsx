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

  it('renders the hero spotlight and book catalog cleanly', async () => {
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Paper Lantern' })).toBeInTheDocument();
      expect(screen.getByText('Rain on the Veranda')).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: 'Read now' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Random read' })).toBeInTheDocument();
    // Only the single clean bottom subscribe bar remains
    expect(screen.getAllByRole('button', { name: 'Subscribe' })).toHaveLength(1);
  });
});
