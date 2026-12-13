import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import NewsWire from './NewsWire';
import * as newsService from '../services/newsService';

describe('NewsWire Page (24h live Twitter-style stream)', () => {
  const sampleItems = Array.from({ length: 18 }, (_, i) => ({
    id: `post-${i}`,
    region: i % 3 === 0 ? 'tamilNadu' : i % 3 === 1 ? 'india' : 'world',
    topic: i % 4 === 0 ? 'civic' : i % 4 === 1 ? 'business' : i % 4 === 2 ? 'tech' : 'science',
    headline: `Live 24h Update #${i}: Port & Grid Telemetry Milestone`,
    summary: i === 0 ? 'Container turnaround fell 18% after digital manifest checks.' : '',
    sourceName: i % 3 === 0 ? 'DT Next' : i % 3 === 1 ? 'BusinessLine' : 'Ars Technica',
    sourceUrl: `https://example.org/story/${i}`,
    publishedAt: new Date(Date.now() - (i + 1) * 15 * 60 * 1000).toISOString(),
  }));

  const sampleFeed = {
    title: 'The Quiet Wire',
    subtitle: 'Live 24h stream.',
    updatedAt: sampleItems[0].publishedAt,
    counts: { all: 18, tamilNadu: 6, india: 6, world: 6 },
    sources: ['DT Next', 'BusinessLine', 'Ars Technica'],
    totalItems: 18,
    items: sampleItems,
  };

  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    vi.spyOn(newsService, 'fetchQuietWireFeed').mockResolvedValue(sampleFeed);
  });

  it('renders chronological 24h posts and progressive load-more without Publications in Feed panel', async () => {
    render(<NewsWire />);
    await waitFor(() => {
      expect(screen.getByText('Live 24h Update #0: Port & Grid Telemetry Milestone')).toBeInTheDocument();
    });

    expect(screen.getByText('24h Stream Pulse')).toBeInTheDocument();
    expect(screen.queryByText('Publications in Feed')).not.toBeInTheDocument();

    // Starts with 15 items; remaining 3 load on click
    expect(screen.queryByText('Live 24h Update #17: Port & Grid Telemetry Milestone')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Load more 24h posts/i }));
    expect(screen.getByText('Live 24h Update #17: Port & Grid Telemetry Milestone')).toBeInTheDocument();
  });

  it('supports bookmarking into Saved tab, dismissing posts, and filtering by region/topic', async () => {
    render(<NewsWire />);
    await waitFor(() => {
      expect(screen.getByText('Live 24h Update #0: Port & Grid Telemetry Milestone')).toBeInTheDocument();
    });

    const saveButtons = screen.getAllByRole('button', { name: 'Save' });
    fireEvent.click(saveButtons[0]);
    expect(screen.getByRole('tab', { name: 'Saved (1)' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Saved (1)' }));
    expect(screen.getByText('Live 24h Update #0: Port & Grid Telemetry Milestone')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'All Feed' }));
    fireEvent.click(screen.getByLabelText('Dismiss Live 24h Update #0: Port & Grid Telemetry Milestone'));
    expect(screen.queryByText('Live 24h Update #0: Port & Grid Telemetry Milestone')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Tamil Nadu' }));
    expect(screen.getByText('Live 24h Update #3: Port & Grid Telemetry Milestone')).toBeInTheDocument();
  });

  it('refreshes live 24h feed on button click', async () => {
    render(<NewsWire />);
    await waitFor(() => {
      expect(screen.getByText('Live 24h Update #1: Port & Grid Telemetry Milestone')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Refresh 24h feed/i }));
    await waitFor(() => {
      expect(newsService.fetchQuietWireFeed).toHaveBeenCalledWith({ forceRefresh: true });
    });
  });
});
