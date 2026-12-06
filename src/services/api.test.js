import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fetchChaptersData, fetchChapterContent } from './api';

describe('api Gist-only Stray Ink resolution', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('fetches stray_ink catalog and bundled poem directly from GitHub Gist without local docs requests', async () => {
    const fetchMock = vi.fn(async (url) => {
      if (String(url).includes('/raw/chapters.json')) {
        return {
          ok: true,
          json: async () => ({
            novel_title: 'Stray Ink',
            total_chapters: 1,
            chapters: [
              {
                chapter: 1,
                filename: 'poem_0001.md',
                bundle: 'bundle_001.json',
                chapter_name: 'Solstice',
              },
            ],
          }),
        };
      }
      if (String(url).includes('/raw/bundle_001.json')) {
        return {
          ok: true,
          json: async () => ({
            'poem_0001.md': '# Solstice\n\nLight pauses on the sill.',
          }),
        };
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const catalog = await fetchChaptersData('stray_ink');
    expect(catalog.novel_title).toBe('Stray Ink');

    const content = await fetchChapterContent(
      undefined,
      'poem_0001.md',
      'stray_ink',
      'bundle_001.json'
    );
    expect(content).toContain('Light pauses on the sill.');

    const calledUrls = fetchMock.mock.calls.map(([u]) => String(u));
    expect(calledUrls.every((u) => u.startsWith('https://gist.githubusercontent.com/pappater/eee4d7cb1f5b2b0c67473ff483b9d43a/raw/'))).toBe(true);
    expect(calledUrls.some((u) => u.includes('docs/tumblr-poems'))).toBe(false);
  });
});
