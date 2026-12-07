import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchDigestArchive } from './digestService';

vi.mock('../config', () => ({
  CONFIG: {
    novels: {},
    digest: {
      masthead: 'MOCKPOET',
      curatedImagesGistId: 'd4a84a46d9339d63be6ce67c9f752105',
      thirukkuralGistId: '',
      nicheQuotesGistId: '',
      digestArchiveGistId: 'test_digest_archive_gist_id',
      gistUsername: 'pappater',
    },
  },
}));

describe('digestService', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('loads digest issues directly from GitHub Gist as single source of truth with MOCKPOET branding', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        title: 'mockpoet Daily Digest Archive',
        masthead: 'PAPPATER',
        issues: [
          { issueNumber: 1, date: '2026-12-01', websiteOfTheDay: { url: 'https://example.com', moreUrl: 'https://awwwards.com' } },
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
    expect(data.issues[0].wordSearch.words.length).toBeGreaterThanOrEqual(4);
    expect(data.issues[0].newsBriefs.tamilNadu[0].headline).toBe('Coast Report');
    expect(Array.isArray(data.issues[1].newsBriefs.tamilNadu)).toBe(true);
    expect(data.issues[1].newsBriefs.tamilNadu.length).toBeGreaterThanOrEqual(3);
    expect(data.issues[1].newsBriefs.articleOfTheDay.paragraphs.length).toBeGreaterThanOrEqual(2);
  });
});
