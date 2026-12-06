import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import StrayInk from './StrayInk';
import * as api from '../services/api';

describe('StrayInk', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.scrollTo = vi.fn();
  });

  it('excludes stray_ink from traditional getAvailableNovels catalog', () => {
    const works = api.getAvailableNovels();
    expect(works.some((w) => w.key === 'stray_ink')).toBe(false);
  });

  it('shows calm waiting state without Tumblr or Gist links when empty', async () => {
    vi.spyOn(api, 'fetchChaptersData').mockResolvedValue({
      novel_title: 'Stray Ink',
      total_chapters: 0,
      chapters: [],
      gist_id: '',
    });

    render(
      <BrowserRouter>
        <StrayInk />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Poems as they arrive.')).toBeInTheDocument();
    });
    expect(screen.queryByText(/Tumblr/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Gist/i)).not.toBeInTheDocument();
  });

  it('displays the newest poem in reader mode with dynamic cadence and dispatches below, without Tumblr or Gist links', async () => {
    vi.spyOn(api, 'fetchChaptersData').mockResolvedValue({
      novel_title: 'Stray Ink',
      total_chapters: 2,
      gist_id: 'abc123gist',
      chapters: [
        {
          chapter: 1,
          filename: 'poem_0001.md',
          bundle: 'bundle_001.json',
          chapter_name: 'First Bell',
          poetry_type: 'Haiku',
          published_date: '2026-12-05 16:00:00 UTC',
          tumblr_url: 'https://mockpoet.tumblr.com/post/1',
          gist_url: 'https://gist.github.com/abc123gist#bundle_001.json',
        },
        {
          chapter: 2,
          filename: 'poem_0002.md',
          bundle: 'bundle_001.json',
          chapter_name: 'Rain on Glass',
          poetry_type: 'Sonnet',
          published_date: '2026-12-05 21:00:00 UTC',
          tumblr_url: 'https://mockpoet.tumblr.com/post/2',
          gist_url: 'https://gist.github.com/abc123gist#bundle_001.json',
        },
      ],
    });

    const contentSpy = vi.spyOn(api, 'fetchChapterContent').mockImplementation(async (_url, filename) => {
      if (filename === 'poem_0001.md') {
        return '# First Bell\n\nSilver bells ring soft\nOver quiet city stones.';
      }
      return '# Rain on Glass\n\nTwo lines of rain stay warm\nAgainst the midnight pane.';
    });

    render(
      <BrowserRouter>
        <StrayInk />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Rain on Glass' })).toBeInTheDocument();
      expect(screen.getByText(/Two lines of rain stay warm/)).toBeInTheDocument();
    });

    expect(contentSpy).toHaveBeenCalledWith(undefined, 'poem_0002.md', 'stray_ink', 'bundle_001.json');
    expect(screen.getByText('5h after previous')).toBeInTheDocument();
    expect(screen.getByText('Every ~5 hours')).toBeInTheDocument();
    expect(screen.queryByText(/Tumblr/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Gist/i)).not.toBeInTheDocument();
    expect(screen.getByText('Recent Dispatches')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /First Bell/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'First Bell' })).toBeInTheDocument();
      expect(screen.getByText(/Silver bells ring soft/)).toBeInTheDocument();
    });
  });
});
