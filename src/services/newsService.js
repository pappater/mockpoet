import { CONFIG } from '../config';
import { fetchDigestArchive } from './digestService';
import { registerCacheReset } from './api';

export const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
export const MAX_PER_SOURCE = 3;
export const MAX_STREAM_ITEMS = 48;

export const REGION_META = {
  all: { key: 'all', label: 'All Feed', shortLabel: 'All' },
  tamilNadu: { key: 'tamilNadu', label: 'Tamil Nadu', shortLabel: 'Tamil Nadu' },
  india: { key: 'india', label: 'India', shortLabel: 'India' },
  world: { key: 'world', label: 'World', shortLabel: 'World' },
};

export const TOPIC_META = {
  all: { key: 'all', label: 'Everything' },
  civic: { key: 'civic', label: 'Civic & Policy' },
  business: { key: 'business', label: 'Business' },
  tech: { key: 'tech', label: 'Tech' },
  science: { key: 'science', label: 'Science' },
};

const ENTERTAINMENT_OR_NOISE_RE = new RegExp(
  '\\b(' +
    [
      'kollywood',
      'bollywood',
      'hollywood',
      'tollywood',
      'mollywood',
      'cinema',
      'movie',
      'movies',
      'film',
      'films',
      'actor',
      'actress',
      'filmmaker',
      'trailer',
      'teaser',
      'box office',
      'ott release',
      'netflix',
      'prime video',
      'hotstar',
      'zee5',
      'sonyliv',
      'celebrity',
      'paparazzi',
      'red carpet',
      'bigg boss',
      'reality show',
      'tv show',
      'soap opera',
      'web series',
      'webseries',
      'music video',
      'album launch',
      'soundtrack',
      'grammy',
      'oscar',
      'oscars',
      'emmy',
      'cannes',
      'k-?pop',
      'concert tour',
      'fan club',
      'star kid',
      'wedding photos',
      'divorce',
      'dating rumour',
      'gossip',
      'rumour',
      'rumor',
      'horoscope',
      'astrology',
      'zodiac',
      'tarot',
      'vaastu',
      'fashion week',
      'beauty pageant',
      'miss world',
      'miss universe',
      'makeup',
      'viral video',
      'meme',
      'memes',
      'influencer',
      'youtuber',
      'instagram reel',
      'tiktok',
      'sponsored',
      'advertorial',
      'shopping deal',
      'coupon',
      'airdrop',
      'crypto giveaway',
      'nft drop',
      'dream11',
      'fantasy cricket',
      'ipl auction',
      'ipl live',
      'bbl opener',
      "you won't believe",
      'shocking truth',
      'jaw-dropping',
    ].join('|') +
    ')\\b',
  'i'
);

const SCIENCE_TOPIC_RE =
  /\b(isro|nasa|space|rocket|satellite|moon|mars|orbit|quantum|genome|dna|climate|monsoon|cyclone|reservoir|glacier|ecology|wildlife|conservation|research|study finds|scientists|physics|biology|vaccine|hospital|medical|astronomy|telescope|solar flare|ocean|wetland|forest|tiger)\b/i;

const TECH_TOPIC_RE =
  /\b(ai|artificial intelligence|software|semiconductor|chip|chips|fab|cyber|cloud|linux|open[- ]source|data centre|data center|telecom|5g|6g|broadband|startup|saas|robotics|ev battery|electric vehicle|digital public|upi|gpu|compute|algorithm|browser|encryption|developer|llm|sqlite|gemma|python|rust)\b/i;

const BUSINESS_TOPIC_RE =
  /\b(economy|economic|rbi|inflation|gdp|export|exports|import|trade|tariff|port|shipping|industrial|manufacturing|msme|investment|mou|factory|plant|rupee|fiscal|tax|gst|budget|banking|credit|fdi|agriculture|crop|msp|textile|handloom|auto sector|market|stock|bond|pharma|acquisition)\b/i;

const DOMAIN_DISPLAY_MAP = {
  'thehindu.com': 'The Hindu',
  'thehindubusinessline.com': 'BusinessLine',
  'newindianexpress.com': 'New Indian Express',
  'dtnext.in': 'DT Next',
  'thenewsminute.com': 'The News Minute',
  'indianexpress.com': 'Indian Express',
  'livemint.com': 'Mint',
  'economictimes.indiatimes.com': 'Economic Times',
  'timesofindia.indiatimes.com': 'Times of India',
  'deccanherald.com': 'Deccan Herald',
  'bbc.co.uk': 'BBC News',
  'bbc.com': 'BBC News',
  'arstechnica.com': 'Ars Technica',
  'dev.to': 'DEV Community',
  'news.ycombinator.com': 'Hacker News',
  'en.wikipedia.org': 'Wikipedia',
  'spaceflightnow.com': 'Spaceflight Now',
  'scroll.in': 'Scroll.in',
  'reuters.com': 'Reuters',
  'apnews.com': 'AP News',
};

export function cleanEditorialText(raw) {
  return String(raw || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\bwww\.[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]+/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function sanitizeHttpUrl(url) {
  const clean = String(url || '').trim();
  if (/^https?:\/\//i.test(clean)) return clean;
  return '';
}

export function resolveSourceLabel(url, fallback = '') {
  const cleanFallback = cleanEditorialText(fallback);
  if (cleanFallback && !/^wire source$/i.test(cleanFallback)) {
    return cleanFallback;
  }
  const safeUrl = sanitizeHttpUrl(url);
  if (safeUrl) {
    try {
      const host = new URL(safeUrl).hostname.replace(/^www\./i, '').toLowerCase();
      if (DOMAIN_DISPLAY_MAP[host]) return DOMAIN_DISPLAY_MAP[host];
      if (host && host !== 'news.google.com') return host;
    } catch {
      // ignore URL parse error
    }
  }
  return 'News Desk';
}

export function splitAggregatorHeadline(rawTitle, fallbackSource = 'News Desk') {
  const cleaned = cleanEditorialText(rawTitle);
  const idx = cleaned.lastIndexOf(' - ');
  if (idx > 12) {
    const candidateSource = cleaned.slice(idx + 3).trim();
    if (candidateSource.length >= 2 && candidateSource.length <= 48) {
      return {
        headline: cleaned.slice(0, idx).trim(),
        sourceName: candidateSource,
      };
    }
  }
  return { headline: cleaned, sourceName: fallbackSource };
}

export function isEntertainmentOrNoise(headline, summary = '') {
  const text = `${headline || ''} ${summary || ''}`.trim();
  if (!text) return true;
  return ENTERTAINMENT_OR_NOISE_RE.test(text);
}

export function classifyTopic(headline, summary = '', fallbackTopic = 'civic') {
  const combined = `${headline || ''} ${summary || ''}`;
  if (SCIENCE_TOPIC_RE.test(combined)) return 'science';
  if (TECH_TOPIC_RE.test(combined)) return 'tech';
  if (BUSINESS_TOPIC_RE.test(combined)) return 'business';
  return ['civic', 'business', 'tech', 'science'].includes(fallbackTopic) ? fallbackTopic : 'civic';
}

export function normalizeHeadlineKey(headline) {
  return String(headline || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 10)
    .join(' ');
}

export function parseTimestampMs(rawDate) {
  if (!rawDate) return NaN;
  const text = String(rawDate).trim();
  if (!text) return NaN;
  // Normalize "YYYY-MM-DD HH:MM:SS" from rss2json (UTC)
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(text)) {
    const utc = Date.parse(`${text.replace(' ', 'T')}Z`);
    if (Number.isFinite(utc)) return utc;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const utc = Date.parse(`${text}T06:00:00Z`);
    if (Number.isFinite(utc)) return utc;
  }
  const parsed = Date.parse(text);
  return Number.isFinite(parsed) ? parsed : NaN;
}

export function isWithinLast24Hours(publishedMs, nowMs = Date.now()) {
  if (!Number.isFinite(publishedMs)) return false;
  if (publishedMs > nowMs + 15 * 60 * 1000) return false;
  return nowMs - publishedMs <= TWENTY_FOUR_HOURS_MS;
}

export function formatRelativeTimestamp(isoString, nowMs = Date.now()) {
  const ts = parseTimestampMs(isoString);
  if (!Number.isFinite(ts)) return 'Today';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 90) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return '24h ago';
}

function cleanDistinctSummary(rawSummary, headline) {
  const clean = cleanEditorialText(rawSummary);
  const head = cleanEditorialText(headline);
  if (!clean) return '';
  if (clean.toLowerCase() === head.toLowerCase()) return '';
  if (head.length >= 24 && clean.toLowerCase().startsWith(head.slice(0, 24).toLowerCase())) {
    return '';
  }
  const sentences = clean.split(/(?<=[.!?])\s+/).filter(Boolean);
  const concise = sentences.slice(0, 2).join(' ');
  return concise.length > 220 ? `${concise.slice(0, 217).replace(/[,;:\s-]+$/, '')}...` : concise;
}

async function fetchJsonWithTimeout(url, timeoutMs = 8000) {
  let timer = null;
  let controller = null;
  try {
    if (typeof AbortController !== 'undefined') {
      controller = new AbortController();
      timer = setTimeout(() => controller.abort(), timeoutMs);
    }
    const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function normalizeNewsItem(raw, fallbackRegion = 'world', fallbackTopic = 'civic', nowMs = Date.now()) {
  if (!raw || typeof raw !== 'object') return null;
  const headline = cleanEditorialText(raw.headline || raw.title || '');
  const summary = cleanDistinctSummary(raw.summary || raw.detail || '', headline);
  const sourceUrl = sanitizeHttpUrl(raw.sourceUrl || raw.url || raw.link || '');
  if (!headline || isEntertainmentOrNoise(headline, summary)) return null;

  const publishedMs = parseTimestampMs(raw.publishedAt || raw.published_at || raw.pubDate || raw.created_at);
  if (!isWithinLast24Hours(publishedMs, nowMs)) return null;

  const region = ['tamilNadu', 'india', 'world'].includes(raw.region)
    ? raw.region
    : fallbackRegion;
  const topic = classifyTopic(headline, summary, raw.topic || fallbackTopic);
  const sourceName = resolveSourceLabel(sourceUrl, raw.sourceName || raw.news_site || '');

  return {
    id: String(raw.id || `${region}-${normalizeHeadlineKey(headline)}`).slice(0, 80),
    region,
    topic,
    headline,
    summary,
    sourceName,
    sourceHandle: raw.sourceHandle || '',
    metaNote: raw.metaNote || '',
    sourceUrl,
    publishedAt: new Date(publishedMs).toISOString(),
    _ts: publishedMs,
  };
}

async function fetchGistLiveNews(forceRefresh = false, nowMs = Date.now()) {
  const cfg = CONFIG.newsWire?.gist || {};
  const gistId = String(cfg.id || '').trim();
  const username = String(cfg.username || 'pappater').trim();
  if (!gistId) return null;

  const bust = forceRefresh ? `?t=${Date.now()}` : '';
  const rawUrl = `https://gist.githubusercontent.com/${username}/${gistId}/raw/live-news.json${bust}`;
  let data = await fetchJsonWithTimeout(rawUrl, 8000);
  if (!data || !Array.isArray(data.items)) {
    const apiData = await fetchJsonWithTimeout(`https://api.github.com/gists/${gistId}`, 8000);
    const content = apiData?.files?.['live-news.json']?.content;
    if (content) {
      try {
        data = JSON.parse(content);
      } catch {
        data = null;
      }
    }
  }
  if (!data || !Array.isArray(data.items)) return null;
  return {
    updatedAt: data.updatedAt,
    items: data.items
      .map((row) => normalizeNewsItem(row, row.region || 'world', row.topic || 'civic', nowMs))
      .filter(Boolean),
  };
}

const RSS_STREAM_FEEDS = [
  {
    key: 'gnews-tn',
    region: 'tamilNadu',
    defaultTopic: 'civic',
    isAggregator: true,
    fallbackSource: 'Tamil Nadu Press',
    rssUrl: 'https://news.google.com/rss/search?q=Tamil+Nadu+OR+Chennai+OR+Coimbatore+OR+Madurai+when:1d&hl=en-IN&gl=IN&ceid=IN:en',
  },
  {
    key: 'thehindu-tn',
    region: 'tamilNadu',
    defaultTopic: 'civic',
    isAggregator: false,
    fallbackSource: 'The Hindu · Tamil Nadu',
    rssUrl: 'https://www.thehindu.com/news/national/tamil-nadu/feeder/default.rss',
  },
  {
    key: 'thehindu-chennai',
    region: 'tamilNadu',
    defaultTopic: 'civic',
    isAggregator: false,
    fallbackSource: 'The Hindu · Chennai',
    rssUrl: 'https://www.thehindu.com/news/cities/chennai/feeder/default.rss',
  },
  {
    key: 'gnews-india',
    region: 'india',
    defaultTopic: 'business',
    isAggregator: true,
    fallbackSource: 'India Press',
    rssUrl: 'https://news.google.com/rss/search?q=India+(economy+OR+RBI+OR+ISRO+OR+science+OR+semiconductor)+when:1d&hl=en-IN&gl=IN&ceid=IN:en',
  },
  {
    key: 'businessline',
    region: 'india',
    defaultTopic: 'business',
    isAggregator: false,
    fallbackSource: 'BusinessLine',
    rssUrl: 'https://www.thehindubusinessline.com/news/feeder/default.rss',
  },
  {
    key: 'bbc-world',
    region: 'world',
    defaultTopic: 'civic',
    isAggregator: false,
    fallbackSource: 'BBC News',
    rssUrl: 'https://feeds.bbci.co.uk/news/world/rss.xml',
  },
  {
    key: 'ars-tech',
    region: 'world',
    defaultTopic: 'tech',
    isAggregator: false,
    fallbackSource: 'Ars Technica',
    rssUrl: 'https://feeds.arstechnica.com/arstechnica/index',
  },
  {
    key: 'gnews-world-tech',
    region: 'world',
    defaultTopic: 'tech',
    isAggregator: true,
    fallbackSource: 'Global Tech & Science',
    rssUrl: 'https://news.google.com/rss/search?q=(artificial+intelligence+OR+semiconductor+OR+climate+science)+when:1d&hl=en-US&gl=US&ceid=US:en',
  },
];

function parseRssXmlItems(xmlText) {
  if (!xmlText || typeof xmlText !== 'string') return [];
  if (typeof DOMParser !== 'undefined') {
    try {
      const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
      const nodes = Array.from(doc.querySelectorAll('item')).slice(0, 14);
      return nodes.map((node) => ({
        title: node.querySelector('title')?.textContent || '',
        description: node.querySelector('description')?.textContent || '',
        link: node.querySelector('link')?.textContent || '',
        pubDate: node.querySelector('pubDate')?.textContent || '',
        source: node.querySelector('source')?.textContent || '',
      }));
    } catch {
      return [];
    }
  }
  return [];
}

async function fetchRawTextWithTimeout(url, timeoutMs = 8000) {
  let timer = null;
  let controller = null;
  try {
    if (typeof AbortController !== 'undefined') {
      controller = new AbortController();
      timer = setTimeout(() => controller.abort(), timeoutMs);
    }
    const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function fetchRssStreamFeed(feedCfg, nowMs = Date.now()) {
  let rows = [];

  if (feedCfg.preferXmlProxy) {
    const xmlUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(feedCfg.rssUrl)}`;
    const xmlText = await fetchRawTextWithTimeout(xmlUrl, 8500);
    rows = parseRssXmlItems(xmlText);
    if (!rows.length) {
      const data = await fetchJsonWithTimeout(
        `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(feedCfg.rssUrl)}`,
        8000
      );
      rows = Array.isArray(data?.items) ? data.items : [];
    }
  } else {
    const data = await fetchJsonWithTimeout(
      `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(feedCfg.rssUrl)}`,
      8000
    );
    rows = Array.isArray(data?.items) ? data.items : [];
    if (!rows.length) {
      const xmlUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(feedCfg.rssUrl)}`;
      rows = parseRssXmlItems(await fetchRawTextWithTimeout(xmlUrl, 8500));
    }
  }

  return rows
    .slice(0, 12)
    .map((item, idx) => {
      let headline = cleanEditorialText(item?.title || '');
      let sourceName = cleanEditorialText(item?.source || '') || feedCfg.fallbackSource;
      let summary = item?.description || '';

      if (feedCfg.isAggregator) {
        const split = splitAggregatorHeadline(item?.title || '', sourceName);
        headline = split.headline;
        sourceName = cleanEditorialText(item?.source || '') || split.sourceName;
        // Google News RSS descriptions duplicate headline + outlet name
        summary = '';
      }

      return normalizeNewsItem(
        {
          id: `${feedCfg.key}-${idx}-${normalizeHeadlineKey(headline).slice(0, 18)}`,
          region: feedCfg.region,
          topic: feedCfg.defaultTopic,
          headline,
          summary,
          sourceName,
          sourceUrl: item?.link || '',
          publishedAt: item?.pubDate || '',
        },
        feedCfg.region,
        feedCfg.defaultTopic,
        nowMs
      );
    })
    .filter(Boolean);
}

async function fetchLiveHn24hStories(nowMs = Date.now()) {
  const cutoffSec = Math.floor((nowMs - TWENTY_FOUR_HOURS_MS) / 1000);
  const url = `https://hn.algolia.com/api/v1/search_by_date?tags=story&numericFilters=points>30,created_at_i>${cutoffSec}&hitsPerPage=14`;
  const data = await fetchJsonWithTimeout(url, 7500);
  const hits = Array.isArray(data?.hits) ? data.hits : [];
  return hits
    .map((hit) => {
      const articleUrl = sanitizeHttpUrl(hit.url || '');
      if (!articleUrl) return null;
      const sourceName = resolveSourceLabel(articleUrl, 'Hacker News');
      const points = Number(hit.points || 0);
      const comments = Number(hit.num_comments || 0);
      return normalizeNewsItem(
        {
          id: `hn-${hit.objectID}`,
          region: 'world',
          topic: 'tech',
          headline: hit.title,
          summary: `${points} pts · ${comments} replies on Hacker News`,
          metaNote: `${points} pts · ${comments} replies`,
          sourceName,
          sourceUrl: articleUrl,
          publishedAt: hit.created_at,
        },
        'world',
        'tech',
        nowMs
      );
    })
    .filter(Boolean);
}

async function fetchLiveDevTo24h(nowMs = Date.now()) {
  const rows = await fetchJsonWithTimeout('https://dev.to/api/articles?top=1&per_page=8', 7000);
  if (!Array.isArray(rows)) return [];
  return rows
    .map((row) =>
      normalizeNewsItem(
        {
          id: `devto-${row.id}`,
          region: 'world',
          topic: 'tech',
          headline: row.title,
          summary: row.description || '',
          sourceName: 'DEV Community',
          sourceHandle: row.user?.username ? `@${row.user.username}` : '',
          metaNote: row.reading_time_minutes ? `${row.reading_time_minutes} min read` : '',
          sourceUrl: row.url,
          publishedAt: row.published_at || row.published_timestamp,
        },
        'world',
        'tech',
        nowMs
      )
    )
    .filter(Boolean);
}

async function fetchLiveMastodonTag(tag, region, defaultTopic, nowMs = Date.now()) {
  const rows = await fetchJsonWithTimeout(
    `https://mastodon.social/api/v1/timelines/tag/${encodeURIComponent(tag)}?limit=8`,
    7000
  );
  if (!Array.isArray(rows)) return [];
  return rows
    .map((status) => {
      if (!status || status.in_reply_to_id || status.reblog || status.sensitive) return null;
      if (status.language && status.language !== 'en' && status.language !== 'ta') return null;

      // Strip trailing hashtag clusters while keeping natural prose
      const rawText = cleanEditorialText(status.content || '');
      const cleanThought = rawText.replace(/(?:\s+#[A-Za-z0-9_]+){2,}$/g, '').trim();
      if (cleanThought.length < 48 || cleanThought.startsWith('@')) return null;

      const splitIdx = cleanThought.search(/[.!?]\s+/);
      const headline =
        splitIdx > 24 && splitIdx <= 140
          ? cleanThought.slice(0, splitIdx + 1).trim()
          : cleanThought.slice(0, 140).trim();
      const summary =
        splitIdx > 24 && splitIdx <= 140 ? cleanThought.slice(splitIdx + 1).trim() : '';

      const displayAuthor = cleanEditorialText(status.account?.display_name || '');
      const acct = status.account?.acct ? `@${status.account.acct}` : '';
      return normalizeNewsItem(
        {
          id: `masto-${status.id}`,
          region,
          topic: defaultTopic,
          headline,
          summary,
          sourceName: displayAuthor || acct || 'Mastodon',
          sourceHandle: acct,
          sourceUrl: status.url,
          publishedAt: status.created_at,
        },
        region,
        defaultTopic,
        nowMs
      );
    })
    .filter(Boolean);
}

async function fetchLiveSpaceflight24h(nowMs = Date.now()) {
  const data = await fetchJsonWithTimeout('https://api.spaceflightnewsapi.net/v4/articles/?limit=4', 7000);
  const rows = Array.isArray(data?.results) ? data.results : [];
  return rows
    .slice(0, 2)
    .map((row) =>
      normalizeNewsItem(
        {
          id: `snapi-${row.id}`,
          region: 'world',
          topic: 'science',
          headline: row.title,
          summary: row.summary,
          sourceName: row.news_site || 'Spaceflight News',
          sourceUrl: row.url,
          publishedAt: row.published_at,
        },
        'world',
        'science',
        nowMs
      )
    )
    .filter(Boolean);
}

async function fetchLiveWikiCurrentEvents24h(nowMs = Date.now()) {
  const now = new Date(nowMs);
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  const data = await fetchJsonWithTimeout(
    `https://en.wikipedia.org/api/rest_v1/feed/featured/${yyyy}/${mm}/${dd}`,
    7000
  );
  const rows = Array.isArray(data?.news) ? data.news : [];
  return rows
    .slice(0, 4)
    .map((nw, idx) => {
      const story = cleanEditorialText(nw?.story || '');
      if (!story) return null;
      const firstSentence = story.split('. ')[0].trim();
      const firstLink = sanitizeHttpUrl(nw?.links?.[0]?.content_urls?.desktop?.page || '');
      return normalizeNewsItem(
        {
          id: `wiki-${yyyy}${mm}${dd}-${idx}`,
          region: 'world',
          topic: 'civic',
          headline: firstSentence.slice(0, 128),
          summary: story.slice(firstSentence.length + 1).trim(),
          sourceName: 'Wikipedia Current Events',
          sourceUrl: firstLink || 'https://en.wikipedia.org/wiki/Portal:Current_events',
          publishedAt: `${yyyy}-${mm}-${dd}T06:00:00Z`,
        },
        'world',
        'civic',
        nowMs
      );
    })
    .filter(Boolean);
}

async function fetchRecentDigestBriefs24h(nowMs = Date.now()) {
  try {
    const archive = await fetchDigestArchive();
    const latest = archive?.issues?.[0];
    const briefs = latest?.newsBriefs;
    if (!briefs || !latest?.date) return [];

    const out = [];
    const pushList = (arr, region, topic, sectionKey) => {
      for (let i = 0; i < (arr || []).length; i += 1) {
        const entry = arr[i];
        const norm = normalizeNewsItem(
          {
            id: `digest-${sectionKey}-${latest.date}-${i}`,
            region,
            topic,
            headline: entry?.headline,
            summary: entry?.detail,
            sourceName: entry?.sourceName,
            sourceUrl: entry?.sourceUrl,
            publishedAt: `${latest.date}T06:00:00Z`,
          },
          region,
          topic,
          nowMs
        );
        if (norm) out.push(norm);
      }
    };

    pushList(briefs.tamilNadu, 'tamilNadu', 'civic', 'tn');
    pushList(briefs.india, 'india', 'civic', 'india');
    pushList(briefs.international, 'world', 'civic', 'intl');
    pushList(briefs.tech, 'world', 'tech', 'tech');
    pushList(briefs.ai, 'world', 'tech', 'ai');
    return out;
  } catch {
    return [];
  }
}

export function curate24HourStream(rawItems, nowMs = Date.now(), options = {}) {
  const maxPerSource = options.maxPerSource ?? MAX_PER_SOURCE;
  const maxTotal = options.maxTotal ?? MAX_STREAM_ITEMS;

  const seenIds = new Set();
  const seenUrls = new Set();
  const seenTitles = new Set();
  const sourceCounts = new Map();

  // Strictly newest first across all 24h posts
  const sorted = [...(rawItems || [])].sort((a, b) => (b._ts || 0) - (a._ts || 0));
  const out = [];

  for (const item of sorted) {
    if (out.length >= maxTotal) break;
    if (!item || !isWithinLast24Hours(item._ts, nowMs)) continue;

    const srcKey = String(item.sourceName || '').trim().toLowerCase();
    const srcUsed = sourceCounts.get(srcKey) || 0;
    if (srcUsed >= maxPerSource) continue;

    const urlKey = (item.sourceUrl || '').split('?')[0].replace(/\/$/, '').toLowerCase();
    const titleKey = normalizeHeadlineKey(item.headline);
    if (!titleKey || seenTitles.has(titleKey)) continue;
    if (urlKey && seenUrls.has(urlKey)) continue;

    if (urlKey) seenUrls.add(urlKey);
    seenTitles.add(titleKey);
    sourceCounts.set(srcKey, srcUsed + 1);

    const baseId = String(item.id || `${item.region || 'world'}-${titleKey}`).slice(0, 80);
    let uniqueId = baseId;
    let suffix = 2;
    while (seenIds.has(uniqueId)) {
      uniqueId = `${baseId}-${suffix}`;
      suffix += 1;
    }
    seenIds.add(uniqueId);

    const { _ts, ...clean } = item;
    void _ts;
    out.push({ ...clean, id: uniqueId });
  }

  return out;
}

const QUIET_WIRE_CACHE_KEY = 'mockpoet_quiet_wire_feed_v2';
const QUIET_WIRE_TTL_MS = 10 * 60 * 1000;
const GIST_LIVE_FRESH_MS = 30 * 60 * 1000;

let cachedQuietWire = null;
let inFlightQuietWire = null;

export function clearQuietWireCache() {
  cachedQuietWire = null;
  inFlightQuietWire = null;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(QUIET_WIRE_CACHE_KEY);
    } catch {
      // ignore
    }
  }
}

if (typeof registerCacheReset === 'function') {
  registerCacheReset(clearQuietWireCache);
}

function readPersistentQuietWireCache() {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(QUIET_WIRE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.data || !Number.isFinite(parsed.fetchedAt)) return null;
    if (Date.now() - parsed.fetchedAt > QUIET_WIRE_TTL_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getCachedQuietWireSync() {
  if (cachedQuietWire && Date.now() - cachedQuietWire.fetchedAt < QUIET_WIRE_TTL_MS) {
    return cachedQuietWire.data;
  }
  const persisted = readPersistentQuietWireCache();
  if (persisted?.data) {
    cachedQuietWire = persisted;
    return persisted.data;
  }
  return null;
}

function writePersistentQuietWireCache(data) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(
      QUIET_WIRE_CACHE_KEY,
      JSON.stringify({ data, fetchedAt: Date.now() })
    );
  } catch {
    // ignore quota issues
  }
}

export async function fetchQuietWireFeed({ forceRefresh = false } = {}) {
  if (!forceRefresh) {
    const syncHit = getCachedQuietWireSync();
    if (syncHit) {
      return syncHit;
    }
    if (inFlightQuietWire) {
      return inFlightQuietWire;
    }
  }

  const run = (async () => {
    const nowMs = Date.now();
    const gistPayload = await fetchGistLiveNews(forceRefresh, nowMs);
    const gistUpdatedMs = parseTimestampMs(gistPayload?.updatedAt);
    const gistIsFreshAndRich = Boolean(
      !forceRefresh &&
      Array.isArray(gistPayload?.items) &&
      gistPayload.items.length >= 12 &&
      Number.isFinite(gistUpdatedMs) &&
      nowMs - gistUpdatedMs < GIST_LIVE_FRESH_MS
    );

    let combined = [...(gistPayload?.items || [])];
    if (gistIsFreshAndRich) {
      const digestItems = await fetchRecentDigestBriefs24h(nowMs);
      combined.push(...digestItems);
    } else {
      const [
        rssResults,
        hnItems,
        devtoItems,
        mastoSci,
        mastoTech,
        mastoChennai,
        spaceItems,
        wikiItems,
        digestItems,
      ] = await Promise.all([
        Promise.all(RSS_STREAM_FEEDS.map((cfg) => fetchRssStreamFeed(cfg, nowMs))),
        fetchLiveHn24hStories(nowMs),
        fetchLiveDevTo24h(nowMs),
        fetchLiveMastodonTag('science', 'world', 'science', nowMs),
        fetchLiveMastodonTag('technology', 'world', 'tech', nowMs),
        fetchLiveMastodonTag('chennai', 'tamilNadu', 'civic', nowMs),
        fetchLiveSpaceflight24h(nowMs),
        fetchLiveWikiCurrentEvents24h(nowMs),
        fetchRecentDigestBriefs24h(nowMs),
      ]);

      combined = [
        ...combined,
        ...rssResults.flat(),
        ...hnItems,
        ...devtoItems,
        ...mastoChennai,
        ...mastoTech,
        ...mastoSci,
        ...spaceItems,
        ...wikiItems,
        ...digestItems,
      ];
    }

    const items = curate24HourStream(combined, nowMs);

    const counts = {
      all: items.length,
      tamilNadu: items.filter((it) => it.region === 'tamilNadu').length,
      india: items.filter((it) => it.region === 'india').length,
      world: items.filter((it) => it.region === 'world').length,
    };

    const uniqueSources = Array.from(new Set(items.map((it) => it.sourceName))).slice(0, 18);
    const newestItemMs = items.reduce((maxMs, it) => {
      const ts = parseTimestampMs(it.publishedAt);
      return Number.isFinite(ts) && ts > maxMs ? ts : maxMs;
    }, 0);

    const payload = {
      title: 'The Quiet Wire',
      subtitle: 'Live 24-hour Tamil Nadu, India, and world awareness stream—pulled from diverse publications with zero entertainment.',
      updatedAt: newestItemMs ? new Date(newestItemMs).toISOString() : new Date(nowMs).toISOString(),
      fetchedAt: new Date(nowMs).toISOString(),
      counts,
      sources: uniqueSources,
      totalItems: items.length,
      items,
    };

    cachedQuietWire = { data: payload, fetchedAt: Date.now() };
    writePersistentQuietWireCache(payload);
    return payload;
  })();

  inFlightQuietWire = run;
  try {
    return await run;
  } finally {
    inFlightQuietWire = null;
  }
}
