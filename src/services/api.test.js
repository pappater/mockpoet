import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  clearApiCaches,
  fetchChaptersData,
  fetchChapterContent,
  getAvailableNovels,
  getStandaloneCollections,
  normalizeChaptersData,
  parseMarkdown,
} from './api';

describe('api Gist single source of truth & catalog count syncing', () => {
  beforeEach(() => {
    clearApiCaches();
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
    expect(
      calledUrls.every((u) =>
        u.startsWith('https://gist.githubusercontent.com/pappater/eee4d7cb1f5b2b0c67473ff483b9d43a/raw/')
      )
    ).toBe(true);
    expect(calledUrls.some((u) => u.includes('docs/tumblr-poems'))).toBe(false);
  });

  it('fetches GitHub Gist FIRST when gist.id is configured even if localPath exists', async () => {
    const fetchMock = vi.fn(async (url) => {
      if (
        String(url) ===
        'https://gist.githubusercontent.com/pappater/df89c0f6cab9fa9f899cfdfdce730c79/raw/chapters.json'
      ) {
        return {
          ok: true,
          text: async () =>
            JSON.stringify({
              novel_title: 'The Paper Lantern',
              chapters: [
                { chapter: 1, filename: 'story_01.md', chapter_name: 'Remote Only Tale', url: 'https://gist.githubusercontent.com/pappater/df89c0f6cab9fa9f899cfdfdce730c79/raw/story_01.md' },
                { chapter: 2, filename: 'story_02.md', chapter_name: 'Second Tale', url: 'https://gist.githubusercontent.com/pappater/df89c0f6cab9fa9f899cfdfdce730c79/raw/story_02.md' },
              ],
            }),
        };
      }
      throw new Error(`Unexpected fallback fetch URL: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const catalog = await fetchChaptersData('paper_lantern');
    expect(catalog.total_chapters).toBe(2);
    expect(catalog.chapters).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain('gist.githubusercontent.com');
  });

  it('repairs malformed Gist JSON (missing comma before chapters) and syncs total_chapters', async () => {
    const malformedJson = `{
  "novel_title": "The Indifferent Shore",
  "total_chapters": 0
  "chapters": [
    { "chapter": 1, "chapter_name": "Arrival", "filename": "chapter_1.md" },
    { "chapter": 2, "chapter_name": "Noon", "filename": "chapter_2.md" }
  ]
}`;
    const fetchMock = vi.fn(async () => ({
      ok: true,
      text: async () => malformedJson,
    }));
    vi.stubGlobal('fetch', fetchMock);

    const catalog = await fetchChaptersData('indifferent_shore');
    expect(catalog.novel_title).toBe('The Indifferent Shore');
    expect(catalog.chapters).toHaveLength(2);
    expect(catalog.total_chapters).toBe(2);
  });

  it('normalizeChaptersData syncs total_chapters to actual chapters length', () => {
    const normalized = normalizeChaptersData({
      novel_title: 'The Quiet Engines',
      total_chapters: 0,
      chapters: [{ chapter: 1 }, { chapter: 2 }, { chapter: 3 }],
    });
    expect(normalized.total_chapters).toBe(3);
  });

  it('registers Before It Had a Name, The World Frontpage, and Thinai Drops in catalog metadata', () => {
    const keys = new Set(getAvailableNovels().map((item) => item.key));
    expect(keys.has('before_it_had_a_name')).toBe(true);
    expect(keys.has('world_frontpage')).toBe(true);
    expect(keys.has('thinai_thuligal')).toBe(true);
  });

  it('renders external markdown links and inline domains safely inside parseMarkdown', () => {
    const rendered = parseMarkdown(
      '# Title\n\n### 1. [SQLite Small Software](https://news.ycombinator.com/item?id=1_2)\n**Category:** Software · `news.ycombinator.com`',
      'essays'
    );
    expect(rendered).toContain(
      '<a href="https://news.ycombinator.com/item?id=1_2" class="prose-external-link" target="_blank" rel="noopener noreferrer">SQLite Small Software</a>'
    );
    expect(rendered).toContain('<code>news.ycombinator.com</code>');
  });

  it('getStandaloneCollections excludes novels, serialized non-fiction, and plays', () => {
    const standalone = getStandaloneCollections();
    const types = new Set(standalone.map((item) => item.type));
    expect(types.has('novel')).toBe(false);
    expect(types.has('non_fiction')).toBe(false);
    expect(types.has('drama')).toBe(false);
    expect(types.has('short_stories')).toBe(true);
    expect(types.has('poems')).toBe(true);
    expect(types.has('essays')).toBe(true);
    expect(types.has('quotes')).toBe(true);
  });
});
