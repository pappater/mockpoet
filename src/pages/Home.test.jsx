import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Home from './Home';
import * as api from '../services/api';
import * as newsService from '../services/newsService';

vi.mock('../services/api', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getAvailableNovels: vi.fn(),
    fetchChaptersData: vi.fn(),
    fetchChapterContent: vi.fn(),
  };
});

vi.mock('../services/newsService', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    fetchQuietWireFeed: vi.fn(),
  };
});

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
    newsService.fetchQuietWireFeed.mockResolvedValue({
      items: Array.from({ length: 8 }, (_, idx) => ({
        id: `wire-${idx + 1}`,
        region: idx % 2 === 0 ? 'tamilNadu' : 'world',
        topic: 'civic',
        headline:
          idx === 0
            ? 'Chennai metro phase two reaches coastal junction'
            : `Global dispatch headline number ${idx + 1}`,
        summary: `Concise dispatch note ${idx + 1}.`,
        sourceName: 'The Hindu',
        sourceUrl: `https://example.com/wire-${idx + 1}`,
        publishedAt: new Date().toISOString(),
      })),
    });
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
    expect(screen.getByText('DAILY ILLUSTRATIONS')).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: /Live news wire dispatches/i })).toBeInTheDocument();
    expect(screen.getByText(/Chennai metro phase two reaches coastal junction/i)).toBeInTheDocument();
    expect(screen.getByText(/Global dispatch headline number 8/i)).toBeInTheDocument();
    expect(screen.getByText(/8 POSTS · SCROLL FEED/i)).toBeInTheDocument();
    expect(screen.getByText(/KNOWLEDGE BASE/i)).toBeInTheDocument();
    expect(screen.getAllByText('PUBLISHED ENTRIES').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/SPECIMEN PLATE/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/HALFTONE FIELD STUDY/i)).not.toBeInTheDocument();
    // Clean Colossal-style front: no section index/description/01 COLLECTION clutter
    expect(screen.queryByText(/COLLECTION$/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/30-day archive/i)).not.toBeInTheDocument();
    expect(screen.getByText('Subscribe to the Daily Digest')).toBeInTheDocument();
    // Single prominent subscription form on Home
    expect(screen.getAllByRole('button', { name: 'Subscribe' })).toHaveLength(1);
  });

  it('groups essays, tech essays, editorials, and everyday manual under Essays while rendering Non-Fiction and Unedited Hour', async () => {
    api.getAvailableNovels.mockReturnValue([
      { key: 'quiet_engines', title: 'The Quiet Engines', description: 'History of quiet infrastructure', type: 'non_fiction', subgenre: 'Non-Fiction', language: 'English' },
      { key: 'tech_ledger', title: 'The Silicon Ledger', description: 'Systems & software essays', type: 'essays', subgenre: 'Tech Essays', language: 'English' },
      { key: 'morning_editorial', title: 'The Morning Editorial', description: 'Civic background editorials', type: 'essays', subgenre: 'Editorial', language: 'English' },
      { key: 'everyday_manual', title: 'The Everyday Manual', description: 'Practical daily how-to notes', type: 'essays', subgenre: 'How-To Guide', language: 'English' },
      { key: 'unedited_hour', title: 'The Unedited Hour', description: 'Stream of consciousness notes', type: 'short_stories', subgenre: 'Stream of Consciousness', language: 'English' },
    ]);
    const titles = {
      quiet_engines: 'The Quiet Engines',
      tech_ledger: 'The Silicon Ledger',
      morning_editorial: 'The Morning Editorial',
      everyday_manual: 'The Everyday Manual',
      unedited_hour: 'The Unedited Hour',
    };
    api.fetchChaptersData.mockImplementation(async (key) => ({
      novel_title: titles[key] || key,
      total_chapters: 3,
      completed: false,
      chapters: [
        { chapter: 1, chapter_name: `Entry for ${key}`, url: '01.md', filename: '01.md' },
      ],
    }));

    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 3, name: 'The Quiet Engines' })).toBeInTheDocument();
    });

    expect(screen.getByRole('heading', { level: 3, name: 'The Silicon Ledger' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'The Morning Editorial' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'The Everyday Manual' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'The Unedited Hour' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Essays' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Non-Fiction' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Short Stories' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Tech Essays' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Editorials' })).not.toBeInTheDocument();
  });

  it('syncs card counts to chapters.length even when catalog omits or reports 0 total_chapters', async () => {
    api.getAvailableNovels.mockReturnValue([
      { key: 'tech_ledger', title: 'The Silicon Ledger', description: 'Software essays', type: 'essays', subgenre: 'Tech Essays', language: 'English' },
      { key: 'quiet_engines', title: 'The Quiet Engines', description: 'Non-fiction history', type: 'non_fiction', subgenre: 'Non-Fiction', language: 'English' },
    ]);
    api.fetchChaptersData.mockImplementation(async (key) => ({
      novel_title: key === 'tech_ledger' ? 'The Silicon Ledger' : 'The Quiet Engines',
      total_chapters: 0,
      completed: false,
      chapters: [
        { chapter: 1, chapter_name: 'First', url: '01.md', filename: '01.md' },
        { chapter: 2, chapter_name: 'Second', url: '02.md', filename: '02.md' },
        { chapter: 3, chapter_name: 'Third', url: '03.md', filename: '03.md' },
      ],
    }));

    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 3, name: 'The Silicon Ledger' })).toBeInTheDocument();
    });

    expect(screen.getByText('3 Tech Essays Available')).toBeInTheDocument();
    expect(screen.getByText('3 Chapters Available')).toBeInTheDocument();
    expect(screen.queryByText(/0 .*Available/i)).not.toBeInTheDocument();
  });

  it('excludes continuing novels, serialized non-fiction, and plays from Today\'s Pick and Random read', async () => {
    const serializedWorks = [
      { key: 'weight_of_promises', title: 'The Weight of Promises', description: 'Novel', type: 'novel', language: 'English' },
      { key: 'quiet_engines', title: 'The Quiet Engines', description: 'Serialized history', type: 'non_fiction', language: 'English' },
      { key: 'before_it_had_a_name', title: 'Before It Had a Name', description: 'Serialized history', type: 'non_fiction', language: 'English' },
      { key: 'clockmakers_alibi', title: "The Clockmaker's Alibi", description: 'Ongoing drama', type: 'drama', language: 'English' },
      { key: 'monsoon_street', title: 'Glass Houses on Monsoon Street', description: 'Ongoing drama', type: 'drama', language: 'English' },
      { key: 'paper_lantern', title: 'The Paper Lantern', description: 'Short tales', type: 'short_stories', language: 'English' },
    ];
    api.getAvailableNovels.mockReturnValue(serializedWorks);
    api.fetchChaptersData.mockImplementation(async (key) => ({
      novel_title: serializedWorks.find((w) => w.key === key)?.title || key,
      total_chapters: 1,
      completed: false,
      chapters: [
        { chapter: 1, chapter_name: `Entry for ${key}`, url: `${key}.md`, filename: `${key}.md` },
      ],
    }));

    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Entry for paper_lantern')).toBeInTheDocument();
    });

    const randomBtn = screen.getByRole('button', { name: /Random read/i });
    for (let i = 0; i < 6; i += 1) {
      fireEvent.click(randomBtn);
    }

    const selectedNovels = setItemSpy.mock.calls
      .filter(([storageKey]) => storageKey === 'selectedNovel')
      .map(([, value]) => value);

    expect(selectedNovels.length).toBeGreaterThanOrEqual(6);
    expect(selectedNovels.every((k) => k === 'paper_lantern')).toBe(true);
    setItemSpy.mockRestore();
  });

  it('searches chapter body content and renders matching entry snippet on Home', async () => {
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Rain on the Veranda')).toBeInTheDocument();
    });

    const searchInput = screen.getByLabelText('Search library');
    fireEvent.change(searchInput, { target: { value: 'tin roof' } });

    await waitFor(() => {
      const resultsRegion = screen.getByRole('region', { name: 'Matching entries and content' });
      expect(resultsRegion).toBeInTheDocument();
      expect(within(resultsRegion).getByText(/Soft drops tapped the tin roof/i)).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 3, name: 'Paper Lantern' })).toBeInTheDocument();
    });
  });
});
