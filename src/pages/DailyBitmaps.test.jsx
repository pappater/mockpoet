import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import DailyBitmaps from './DailyBitmaps';
import { buildDailyBitmapCatalog, MIN_INITIAL_BITMAPS } from '../services/bitmapCatalogService';
import * as digestService from '../services/digestService';

vi.mock('../services/digestService', async () => {
  const actual = await vi.importActual('../services/digestService');
  return {
    ...actual,
    fetchDigestArchive: vi.fn().mockResolvedValue({ issues: [] }),
  };
});

describe('DailyBitmaps catalog and page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
    digestService.fetchDigestArchive.mockResolvedValue({ issues: [] });
  });

  it('loads at least 30 initial daily bitmap editions and adds one plate per future day', () => {
    const dayOneCatalog = buildDailyBitmapCatalog(new Date('2026-12-07T12:00:00Z'));
    const nextDayCatalog = buildDailyBitmapCatalog(new Date('2026-12-08T12:00:00Z'));

    expect(dayOneCatalog.length).toBeGreaterThanOrEqual(MIN_INITIAL_BITMAPS);
    expect(dayOneCatalog[0].isToday).toBe(true);
    expect(nextDayCatalog.length).toBe(dayOneCatalog.length + 1);
    expect(nextDayCatalog[0].date).toBe('2026-12-08');
  });

  it('renders featured interactive daily illustration stage, zero images, and switches modes/plates cleanly', async () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/bitmaps']}>
        <Routes>
          <Route path="/bitmaps" element={<DailyBitmaps />} />
          <Route path="/bitmaps/:bitmapDate" element={<DailyBitmaps />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'Daily Animated Illustrations' })).toBeInTheDocument();
    expect(container.querySelectorAll('img')).toHaveLength(0);
    expect(screen.queryByText(/Bayer|Dither Matrix|92×76 Buffer|Pulse Matrix|1-bit/i)).not.toBeInTheDocument();

    const cardButtons = container.querySelectorAll('.bitmap-card');
    expect(cardButtons.length).toBeGreaterThanOrEqual(MIN_INITIAL_BITMAPS);

    const reverieBtn = screen.getByRole('button', { name: 'Reverie' });
    fireEvent.click(reverieBtn);
    expect(reverieBtn).toHaveClass('active');

    const pulseBtn = screen.getByRole('button', { name: 'Send Pulse' });
    fireEvent.click(pulseBtn);

    // Filter by category and switch active plate
    const readingTab = screen.getByRole('tab', { name: 'Reading Room' });
    fireEvent.click(readingTab);
    expect(readingTab).toHaveAttribute('aria-selected', 'true');

    const filteredCards = container.querySelectorAll('.bitmap-card');
    expect(filteredCards.length).toBeGreaterThan(0);
    expect(filteredCards.length).toBeLessThan(cardButtons.length);

    if (filteredCards.length > 1) {
      fireEvent.click(filteredCards[1]);
      await waitFor(() => {
        expect(filteredCards[1]).toHaveClass('is-active');
      });
    }
  });
});
