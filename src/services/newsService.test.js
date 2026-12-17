import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  MAX_PER_SOURCE,
  TWENTY_FOUR_HOURS_MS,
  classifyTopic,
  clearQuietWireCache,
  curate24HourStream,
  fetchQuietWireFeed,
  formatRelativeTimestamp,
  isEntertainmentOrNoise,
  isWithinLast24Hours,
  resolveSourceLabel,
  splitAggregatorHeadline,
} from './newsService';
import { fetchDigestArchive } from './digestService';

vi.mock('./digestService', async () => {
  const actual = await vi.importActual('./digestService');
  return {
    ...actual,
    fetchDigestArchive: vi.fn((...args) => actual.fetchDigestArchive(...args)),
  };
});

describe('newsService (24h Twitter-style live stream)', () => {
  afterEach(() => {
    clearQuietWireCache();
    vi.restoreAllMocks();
  });

  it('rejects entertainment, celebrity gossip, and promo spam', () => {
    expect(isEntertainmentOrNoise('Kollywood actor trailer drops on OTT', '')).toBe(true);
    expect(isEntertainmentOrNoise('Bigg Boss promo goes viral on Instagram Reel', '')).toBe(true);
    expect(isEntertainmentOrNoise('Weekly Horoscope and Zodiac Guide', '')).toBe(true);
    expect(
      isEntertainmentOrNoise(
        'Ennore Port commissions automated electric gantry crane',
        'Port trust cuts container turnaround delays across coastal cargo.'
      )
    ).toBe(false);
  });

  it('splits aggregator headlines into clean headline and real outlet name without Wire Source fallback', () => {
    expect(
      splitAggregatorHeadline('Coimbatore Metro depot land survey finishes - The Hindu', 'Tamil Nadu Press')
    ).toEqual({
      headline: 'Coimbatore Metro depot land survey finishes',
      sourceName: 'The Hindu',
    });

    expect(resolveSourceLabel('https://www.dtnext.in/news/tamilnadu/example', 'Wire Source')).toBe('DT Next');
    expect(resolveSourceLabel('https://www.thehindu.com/news/tn/item', '')).toBe('The Hindu');
  });

  it('enforces strict 24-hour window and per-source diversity caps', () => {
    const now = Date.UTC(2026, 11, 12, 12, 0, 0);
    expect(isWithinLast24Hours(now - 2 * 3600 * 1000, now)).toBe(true);
    expect(isWithinLast24Hours(now - (TWENTY_FOUR_HOURS_MS + 60 * 1000), now)).toBe(false);

    const raw = [];
    for (let i = 0; i < 6; i += 1) {
      raw.push({
        id: `nasa-${i}`,
        region: 'world',
        topic: 'science',
        headline: `Orbital telemetry milestone #${i}`,
        summary: 'Rocket test details.',
        sourceName: 'NASASpaceflight',
        sourceUrl: `https://nasaspaceflight.com/${i}`,
        publishedAt: new Date(now - i * 600 * 1000).toISOString(),
        _ts: now - i * 600 * 1000,
      });
    }
    raw.push({
      id: 'tn-fresh',
      region: 'tamilNadu',
      topic: 'civic',
      headline: 'Chennai groundwater recharge wells mapped across Adyar basin',
      summary: '',
      sourceName: 'The Hindu',
      sourceUrl: 'https://www.thehindu.com/chennai/groundwater',
      publishedAt: new Date(now - 15 * 60 * 1000).toISOString(),
      _ts: now - 15 * 60 * 1000,
    });
    raw.push({
      id: 'old-stale',
      region: 'tamilNadu',
      topic: 'civic',
      headline: 'Yesterday stale item over 24 hours old',
      summary: '',
      sourceName: 'DT Next',
      sourceUrl: 'https://www.dtnext.in/stale',
      publishedAt: new Date(now - 26 * 3600 * 1000).toISOString(),
      _ts: now - 26 * 3600 * 1000,
    });

    const curated = curate24HourStream(raw, now);
    expect(curated.filter((x) => x.sourceName === 'NASASpaceflight')).toHaveLength(MAX_PER_SOURCE);
    expect(curated.some((x) => x.id === 'tn-fresh')).toBe(true);
    expect(curated.some((x) => x.id === 'old-stale')).toBe(false);
  });

  it('classifies topics and formats concise timestamps', () => {
    expect(classifyTopic('ISRO qualifies cryogenic stage sensor', '')).toBe('science');
    expect(classifyTopic('Hosur EV semiconductor testing hub expands', '')).toBe('tech');
    expect(classifyTopic('Export orders rebound across Tiruppur knitwear mills', '')).toBe('business');

    const now = Date.UTC(2026, 11, 12, 12, 0, 0);
    expect(formatRelativeTimestamp(new Date(now - 30 * 1000).toISOString(), now)).toBe('Just now');
    expect(formatRelativeTimestamp(new Date(now - 45 * 60 * 1000).toISOString(), now)).toBe('45m ago');
    expect(formatRelativeTimestamp(new Date(now - 4 * 3600 * 1000).toISOString(), now)).toBe('4h ago');
  });

  it('merges live multi-source RSS, HN, DEV.to, Mastodon, and capped Spaceflight in past 24h', async () => {
    const recentIso = new Date(Date.now() - 35 * 60 * 1000).toISOString();
    const recentRfc = new Date(Date.now() - 25 * 60 * 1000).toUTCString();

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const target = String(url);
      if (target.includes('allorigins.win')) {
        return {
          ok: true,
          text: async () => `<?xml version="1.0" encoding="UTF-8"?>
            <rss version="2.0"><channel>
              <item>
                <title>Thoothukudi port green hydrogen jetty clears tender - DT Next</title>
                <link>https://www.dtnext.in/port-jetty</link>
                <pubDate>${recentRfc}</pubDate>
                <source>DT Next</source>
              </item>
            </channel></rss>`,
        };
      }
      if (target.includes('rss2json.com') && target.includes('thehindu')) {
        return {
          ok: true,
          json: async () => ({
            status: 'ok',
            items: [
              {
                title: 'Chennai Reservoir Levels Steady After Coastal Showers',
                description: 'Chembarambakkam and Red Hills storage stay above seasonal median.',
                link: 'https://www.thehindu.com/chennai/reservoirs',
                pubDate: recentIso,
              },
            ],
          }),
        };
      }
      if (target.includes('dev.to')) {
        return {
          ok: true,
          json: async () => [
            {
              id: 777,
              title: 'Zero-Allocation JSON Parsers in Modern TypeScript',
              description: 'How streaming byte scanners keep browser memory flat.',
              url: 'https://dev.to/engineer/zero-alloc',
              published_at: recentIso,
              user: { username: 'syseng' },
            },
          ],
        };
      }
      if (target.includes('mastodon.social')) {
        return {
          ok: true,
          json: async () => [
            {
              id: 'm1',
              language: 'en',
              in_reply_to_id: null,
              reblog: null,
              sensitive: false,
              content: '<p>Researchers just published open tidal gauge telemetry covering 40 years along the Bay of Bengal coast.</p>',
              url: 'https://mastodon.social/@ocean/m1',
              created_at: recentIso,
              account: { display_name: 'Ocean Telemetry', acct: 'ocean@mastodon.social' },
            },
          ],
        };
      }
      return { ok: false };
    });

    const feed = await fetchQuietWireFeed();
    expect(feed.items.some((it) => it.sourceName === 'DT Next')).toBe(true);
    expect(feed.items.some((it) => it.sourceName === 'DEV Community')).toBe(true);
    expect(feed.items.some((it) => it.sourceName === 'Ocean Telemetry')).toBe(true);
    expect(feed.items.every((it) => it.sourceName !== 'Wire Source')).toBe(true);
    expect(feed.sources.length).toBeGreaterThanOrEqual(3);
  });

  it('assigns unique IDs across world digest brief sections and disambiguates duplicate input IDs', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-16T12:00:00Z'));
    const todayIso = '2026-12-16';
    vi.mocked(fetchDigestArchive).mockResolvedValueOnce({
      issues: [
        {
          date: todayIso,
          newsBriefs: {
            international: [
              { headline: 'North Sea wind grid link commissioned', sourceName: 'Reuters', sourceUrl: 'https://reuters.com/grid-1' },
              { headline: 'Alpine rail tunnel opens freight bore', sourceName: 'AP News', sourceUrl: 'https://apnews.com/rail-2' },
              { headline: 'Baltic port installs shore power berth', sourceName: 'BBC News', sourceUrl: 'https://bbc.com/port-3' },
            ],
            tech: [
              { headline: 'RISC-V workstation board enters mass run', sourceName: 'Ars Technica', sourceUrl: 'https://arstechnica.com/riscv-1' },
              { headline: 'Open font foundry releases variable serif', sourceName: 'DEV Community', sourceUrl: 'https://dev.to/type-2' },
              { headline: 'Browser engine ships faster WebGPU shaders', sourceName: 'Hacker News', sourceUrl: 'https://news.ycombinator.com/gpu-3' },
            ],
            ai: [
              { headline: 'Lightweight local transcription model open-sourced', sourceName: 'MIT Tech Review', sourceUrl: 'https://technologyreview.com/asr-1' },
              { headline: 'Compiler verifier catches tensor shape bugs', sourceName: 'ACM Queue', sourceUrl: 'https://queue.acm.org/shape-2' },
              { headline: 'Weather ensemble benchmark cuts forecast latency', sourceName: 'Nature', sourceUrl: 'https://nature.com/weather-3' },
            ],
          },
        },
      ],
    });

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: false });

    const feed = await fetchQuietWireFeed({ forceRefresh: true });
    const ids = feed.items.map((it) => it.id);
    expect(ids.length).toBeGreaterThanOrEqual(9);
    expect(new Set(ids).size).toBe(ids.length);

    const now = Date.now();
    const curated = curate24HourStream(
      [
        {
          id: 'dup-id-1',
          region: 'world',
          topic: 'tech',
          headline: 'First unique story with colliding id',
          sourceName: 'Source One',
          sourceUrl: 'https://example.com/1',
          publishedAt: new Date(now - 1000).toISOString(),
          _ts: now - 1000,
        },
        {
          id: 'dup-id-1',
          region: 'world',
          topic: 'science',
          headline: 'Second unique story with colliding id',
          sourceName: 'Source Two',
          sourceUrl: 'https://example.com/2',
          publishedAt: new Date(now - 2000).toISOString(),
          _ts: now - 2000,
        },
      ],
      now
    );
    expect(curated).toHaveLength(2);
    expect(new Set(curated.map((it) => it.id)).size).toBe(2);
  });
});
