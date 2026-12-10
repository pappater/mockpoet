import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchDigestArchive, deriveAptPictureTitle } from './digestService';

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
    novels: {},
    digest: mockDigestCfg,
  },
}));

describe('digestService', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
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

  it('composes varied non-repeating websites, niche quotes, and structured single+serial dispatches when archive gist is absent', async () => {
    mockDigestCfg.digestArchiveGistId = '';
    globalThis.fetch = vi.fn().mockImplementation(async (url) => {
      if (String(url).includes('curious-ledger') || String(url).includes('tech-essays') || String(url).includes('morning-editorial')) {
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
    expect(data.issues[0].dispatches.length).toBeGreaterThanOrEqual(5);
    expect(data.issues[0].dispatches.map((d) => d.category)).toContain('Tech Essay');
    expect(data.issues[0].dispatches.map((d) => d.category)).toContain('Editorial');
  });
});
