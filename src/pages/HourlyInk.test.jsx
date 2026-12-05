import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import HourlyInk from './HourlyInk';
import * as api from '../services/api';

describe('HourlyInk', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.scrollTo = vi.fn();
  });

  it('excludes hourly_ink from traditional getAvailableNovels catalog', () => {
    const works = api.getAvailableNovels();
    expect(works.some((w) => w.key === 'hourly_ink')).toBe(false);
  });

  it('shows calm waiting state without Tumblr or Gist links when empty', async () => {
    vi.spyOn(api, 'fetchChaptersData').mockResolvedValue({
      novel_title: 'Hourly Ink',
      total_chapters: 0,
      chapters: [],
      gist_id: '',
    });

    render(
      <BrowserRouter>
        <HourlyInk />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Fresh ink on the hour.')).toBeInTheDocument();
    });
    expect(screen.queryByText(/Tumblr/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Gist/i)).not.toBeInTheDocument();
  });

  it('displays the newest poem in reader mode with metadata and dispatches below, without Tumblr or Gist links', async () => {
    vi.spyOn(api, 'fetchChaptersData').mockResolvedValue({
      novel_title: 'Hourly Ink',
      total_chapters: 2,
      gist_id: 'abc123gist',
      chapters: [
        {
          chapter: 1,
          filename: 'poem_001.md',
          chapter_name: 'First Bell',
          poetry_type: 'Haiku',
          published_date: '2026-12-05 20:00:00 UTC',
          tumblr_url: 'https://mockpoet.tumblr.com/post/1',
          gist_url: 'https://gist.github.com/abc123gist#poem_001.md',
          url: 'https://example.com/poem_001.md',
        },
        {
          chapter: 2,
          filename: 'poem_002.md',
          chapter_name: 'Rain on Glass',
          poetry_type: 'Sonnet',
          published_date: '2026-12-05 21:00:00 UTC',
          tumblr_url: 'https://mockpoet.tumblr.com/post/2',
          gist_url: 'https://gist.github.com/abc123gist#poem_002.md',
          url: 'https://example.com/poem_002.md',
        },
      ],
    });

    vi.spyOn(api, 'fetchChapterContent').mockImplementation(async (_url, filename) => {
      if (filename === 'poem_001.md') {
        return '# First Bell\n\nSilver bells ring soft\nOver quiet city stones.';
      }
      return '# Rain on Glass\n\nTwo lines of rain stay warm\nAgainst the midnight pane.';
    });

    render(
      <BrowserRouter>
        <HourlyInk />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Rain on Glass' })).toBeInTheDocument();
      expect(screen.getByText(/Two lines of rain stay warm/)).toBeInTheDocument();
    });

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
