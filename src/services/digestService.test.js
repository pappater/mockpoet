import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchDigestArchive } from './digestService';

describe('digestService', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('loads and sorts daily issues newest-first from local archive JSON', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      text: async () =>
        JSON.stringify({
          title: 'Pappater Daily Digest Archive',
          masthead: 'PAPPATER',
          issues: [
            { issueNumber: 1, date: '2026-12-01' },
            { issueNumber: 2, date: '2026-12-06' },
          ],
        }),
    });

    const data = await fetchDigestArchive();
    expect(data.masthead).toBe('PAPPATER');
    expect(data.issues).toHaveLength(2);
    expect(data.issues[0].date).toBe('2026-12-06');
    expect(data.issues[1].date).toBe('2026-12-01');
  });
});
