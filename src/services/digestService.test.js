import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchDigestArchive, deriveAptPictureTitle } from './digestService';
import { clearApiCaches } from './api';

const { mockDigestCfg } = vi.hoisted(() => ({
  mockDigestCfg: {
    masthead: 'MOCKPOET',
    curatedImagesGistId: 'd4a84a46d9339d63be6ce67c9f752105',
    thirukkuralGistId: '',
    nicheQuotesGistId: '',
    digestArchiveGistId: 'test_digest_archive_gist_id',
    gistUsername: 'pappater',
  },
}));

vi.mock('../config', () => ({
  CONFIG: {
    novels: {
      world_frontpage: {
        title: 'The World Frontpage',
        localPath: 'docs/world-frontpage',
        gist: { username: 'pappater', id: '' },
        type: 'essays',
        subgenre: 'Trending Web',
      },
      curious_ledger: {
        title: 'The Curious Ledger',
        localPath: 'docs/curious-ledger',
        gist: { username: 'pappater', id: '' },
        type: 'essays',
        subgenre: 'Essays',
      },
      tech_ledger: {
        title: 'Machines & Meaning',
        localPath: 'docs/tech-essays',
        gist: { username: 'pappater', id: '' },
        type: 'essays',
        subgenre: 'Technology',
      },
      morning_editorial: {
        title: 'The Morning Editorial',
        localPath: 'docs/morning-editorial',
        gist: { username: 'pappater', id: '' },
        type: 'essays',
        subgenre: 'Editorial',
      },
      everyday_manual: {
        title: 'The Everyday Manual',
        localPath: 'docs/everyday-manual',
        gist: { username: 'pappater', id: '' },
        type: 'non_fiction',
        subgenre: 'How-To Guide',
      },
      unedited_hour: {
        title: 'The Unedited Hour',
        localPath: 'docs/unedited-hour',
        gist: { username: 'pappater', id: '' },
        type: 'essays',
        subgenre: 'Stream of Consciousness',
      },
    },
    digest: mockDigestCfg,
  },
}));

describe('digestService', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    clearApiCaches();
    mockDigestCfg.digestArchiveGistId = 'test_digest_archive_gist_id';
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('cleans noisy alt-text and URLs into apt picture titles', () => {
    expect(
      deriveAptPictureTitle('The animation that shows a harbor train https://example.com #cinema')
    ).toBe('Harbor train');
    expect(deriveAptPictureTitle('', 'Hokusai', 'The Met')).toBe('Study by Hokusai');
  });

  it('loads digest issues directly from GitHub Gist as single source of truth with MOCKPOET branding', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        title: 'mockpoet Daily Digest Archive',
        masthead: 'PAPPATER',
        issues: [
          {
            issueNumber: 1,
            date: '2026-12-01',
            websiteOfTheDay: { url: 'https://example.com', moreUrl: 'https://awwwards.com' },
            posterShowcase: {
              moviePoster: { title: 'Photograph of a silent cinema facade https://t.co/xyz', imageUrl: 'https://example.com/a.jpg' },
              albumCover: { title: 'Vinyl Groove Study', imageUrl: 'https://example.com/b.jpg' },
            },
          },
          {
            issueNumber: 2,
            date: '2026-12-07',
            websiteOfTheDay: { url: 'https://example.org' },
            newsBriefs: {
              tamilNadu: [
                {
                  headline: 'Coast Report https://spam.example.com',
                  detail: 'Wetland teams tracked migratory birds cleanly.',
                },
              ],
            },
          },
        ],
      }),
    });

    const data = await fetchDigestArchive();
    expect(globalThis.fetch).toHaveBeenCalledWith(
      'https://gist.githubusercontent.com/pappater/test_digest_archive_gist_id/raw/digest_archive.json'
    );
    expect(data.masthead).toBe('MOCKPOET');
    expect(data.issues).toHaveLength(2);
    expect(data.issues[0].date).toBe('2026-12-07');
    expect(data.issues[0].masthead).toBe('MOCKPOET');
    expect(data.issues[1].websiteOfTheDay.moreUrl).toBeUndefined();
    expect(data.issues[1].posterShowcase.moviePoster.title).toBe('Silent cinema facade');
    expect(data.issues[0].wordSearch.words.length).toBeGreaterThanOrEqual(4);
    expect(data.issues[0].newsBriefs.tamilNadu[0].headline).toBe('Coast Report');
    expect(Array.isArray(data.issues[1].newsBriefs.tamilNadu)).toBe(true);
    expect(data.issues[1].newsBriefs.tamilNadu.length).toBeGreaterThanOrEqual(3);
    expect(data.issues[1].newsBriefs.articleOfTheDay.paragraphs.length).toBeGreaterThanOrEqual(2);
  });

  it('composes varied non-repeating websites, niche quotes, source-linked news, unified essays, how-to, stream, World Frontpage, and anonymous field note when archive gist is absent', async () => {
    mockDigestCfg.digestArchiveGistId = '';
    globalThis.fetch = vi.fn().mockImplementation(async (url) => {
      const target = String(url);
      if (target.includes('world-frontpage')) {
        return {
          ok: true,
          json: async () => ({
            chapters: [
              {
                chapter: 1,
                chapter_name: 'Worldwide Trending Index — Edition 1',
                filename: 'edition_001.md',
                url: 'edition_001.md',
                items: [
                  {
                    title: 'How Cities Cool Without AC',
                    url: 'https://worksinprogress.co/cool-cities',
                    domain: 'worksinprogress.co',
                    category: 'Architecture',
                    summary: 'Courtyards and thermal mass keep Mediterranean quarters cool.',
                  },
                ],
              },
            ],
          }),
        };
      }
      if (
        target.includes('curious-ledger') ||
        target.includes('tech-essays') ||
        target.includes('morning-editorial') ||
        target.includes('everyday-manual') ||
        target.includes('unedited-hour')
      ) {
        return {
          ok: true,
          json: async () => ({
            chapters: [
              { chapter: 1, chapter_name: 'Piece One', filename: '01.md', url: '01.md' },
              { chapter: 2, chapter_name: 'Piece Two', filename: '02.md', url: '02.md' },
            ],
          }),
        };
      }
      return { ok: false, json: async () => ({}) };
    });

    const data = await fetchDigestArchive();
    expect(data.issues).toHaveLength(30);
    const uniqueSites = new Set(data.issues.map((iss) => iss.websiteOfTheDay?.url));
    expect(uniqueSites.size).toBeGreaterThanOrEqual(25);
    expect(data.issues[0].quote?.source).toBe('niche');
    const categories = data.issues[0].dispatches.map((d) => d.category);
    expect(categories).toContain('Essay');
    expect(categories).toContain('How-To Guide');
    expect(categories).toContain('Stream of Consciousness');
    expect(categories).toContain('World Frontpage');
    expect(categories).toContain('Field Note');
    expect(categories).not.toContain('Tech Essay');
    expect(categories).not.toContain('Editorial');
    expect(data.issues[0].trendingWeb).toEqual([
      {
        title: 'How Cities Cool Without AC',
        url: 'https://worksinprogress.co/cool-cities',
        domain: 'worksinprogress.co',
        category: 'Architecture',
        summary: 'Courtyards and thermal mass keep Mediterranean quarters cool.',
      },
    ]);

    const fieldNote = data.issues[0].dispatches.find((d) => d.category === 'Field Note');
    expect(fieldNote).toBeDefined();
    expect(fieldNote.collection).toBe('Selected Note');
    expect(fieldNote.url).toMatch(/^https:\/\/pappater\.github\.io\/notes\//);
    expect(`${fieldNote.title} ${fieldNote.collection} ${fieldNote.summary}`.toLowerCase()).not.toContain('pappater');

    expect(data.issues[0].newsBriefs.tamilNadu[0].sourceUrl).toMatch(/^https?:\/\//);
  });

  it('preserves all previous issues beyond 45 and exposes highestIssueNumber', async () => {
    const start = Date.UTC(2026, 9, 1);
    const sixtyIssues = Array.from({ length: 60 }, (_, idx) => ({
      issueNumber: idx + 1,
      date: new Date(start + idx * 86400000).toISOString().slice(0, 10),
      words: { english: { word: `WORD${idx + 1}` } },
    }));
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        title: 'mockpoet Daily Digest Archive',
        highestIssueNumber: 65,
        issues: sixtyIssues,
      }),
    });

    const data = await fetchDigestArchive({ forceRefresh: true });
    expect(data.issues).toHaveLength(60);
    expect(data.totalIssues).toBe(60);
    expect(data.highestIssueNumber).toBe(65);
    expect(data.issues[0].issueNumber).toBe(60);
    expect(data.issues[59].issueNumber).toBe(1);
  });
});
