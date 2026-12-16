import { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import BookCard from '../components/BookCard';
import DigestSubscribeBar from '../components/DigestSubscribeBar';
import BitmapHalftone from '../components/BitmapHalftone';
import {
  getAvailableNovels,
  fetchChaptersData,
  fetchChapterContent,
  getCachedHomeSnapshot,
  saveCachedHomeSnapshot,
  mapWithConcurrency,
} from '../services/api';
import {
  buildDailyBitmapForDate,
  createUniqueVisitSeed,
} from '../services/bitmapCatalogService';
import {
  fetchQuietWireFeed,
  getCachedQuietWireSync,
  formatRelativeTimestamp,
  REGION_META,
} from '../services/newsService';
import {
  extractMatchSnippet,
  getCachedEntryText,
  matchesQueryTerms,
  primeEntryTextCache,
  scanLibraryContent,
} from '../services/searchService';
import { POCKET_NOTES } from '../data/pocketNotes';
import { getChapterSlug } from '../utils/slugify';
import {
  getReadingProgress,
  getMostRecentRead,
  getBookmarks,
} from '../utils/readingState';
import {
  filterStandaloneCollections,
  getTodaysPickCandidates,
  TODAYS_PICK_POOL_KEYS,
} from '../utils/collectionFilters';

import './Home.css';

const SECTION_ORDER = [
  'novel',
  'non_fiction',
  'short_stories',
  'poems',
  'essays',
  'drama',
  'quotes',
];

const SECTION_META = {
  novel: {
    index: '01',
    title: 'Novels',
    note: 'Long-form psychological, coastal, and satirical works.',
  },
  non_fiction: {
    index: '02',
    title: 'Non-Fiction',
    note: 'Serialized histories of craft, infrastructure, and everyday mechanisms.',
  },
  short_stories: {
    index: '03',
    title: 'Short Stories',
    note: 'Daily tales, stream-of-consciousness voices, and complete story archives.',
  },
  poems: {
    index: '04',
    title: 'Poetry',
    note: 'Sangam landscapes, Tamil couplets, and formal verse.',
  },
  essays: {
    index: '05',
    title: 'Essays',
    note: 'Reflective essays, technology essays, newspaper editorials, and everyday practical guides.',
  },
  drama: {
    index: '06',
    title: 'Drama',
    note: 'Three-act chamber mysteries, comedies, and farce.',
  },
  quotes: {
    index: '07',
    title: 'Quotes',
    note: 'Daily bilingual aphorisms, Kurals, and contemplative notes.',
  },
};

const CATEGORY_TABS = [
  { key: 'all', label: 'All' },
  { key: 'novel', label: 'Novels' },
  { key: 'non_fiction', label: 'Non-Fiction' },
  { key: 'short_stories', label: 'Short Stories' },
  { key: 'poems', label: 'Poetry' },
  { key: 'essays', label: 'Essays' },
  { key: 'drama', label: 'Drama' },
  { key: 'quotes', label: 'Quotes' },
];

export default function Home({ user = null, onOpenSettings = null }) {
  const navigate = useNavigate();
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const initialSnapshot = useMemo(() => getCachedHomeSnapshot(todayIso), [todayIso]);
  const initialWire = useMemo(() => getCachedQuietWireSync(), []);

  const [books, setBooks] = useState(() => initialSnapshot?.books || []);
  const [loading, setLoading] = useState(() => !(initialSnapshot?.books?.length > 0));
  const [error, setError] = useState(null);
  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [dailySpotlight, setDailySpotlight] = useState(() => initialSnapshot?.dailySpotlight || null);
  const [showBookmarks, setShowBookmarks] = useState(false);

  const [progressMap, setProgressMap] = useState({});
  const [recentRead, setRecentRead] = useState(null);
  const [bookmarks, setBookmarks] = useState([]);
  const [specimenVisitSeed, setSpecimenVisitSeed] = useState(() => createUniqueVisitSeed(41));
  const [wireItems, setWireItems] = useState(() => (Array.isArray(initialWire?.items) ? initialWire.items : []));
  const [wireLoading, setWireLoading] = useState(() => !initialWire);
  const [wireRegion, setWireRegion] = useState('all');
  const [contentSearchVersion, setContentSearchVersion] = useState(0);
  const [isScanningContent, setIsScanningContent] = useState(false);
  const catalogCount = useMemo(() => getAvailableNovels().length, []);

  useEffect(() => {
    document.title = 'mockpoet — Reading Room';
    setProgressMap(getReadingProgress());
    setRecentRead(getMostRecentRead());
    setBookmarks(getBookmarks());
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadBooks() {
      try {
        if (!initialSnapshot?.books?.length) {
          setLoading(true);
        }
        const rawNovels = getAvailableNovels();
        // Prioritize Today's Pick eligible standalone collections first so spotlight resolves early
        const novels = [...rawNovels].sort((a, b) => {
          const aPri = TODAYS_PICK_POOL_KEYS.includes(a.key) ? 0 : 1;
          const bPri = TODAYS_PICK_POOL_KEYS.includes(b.key) ? 0 : 1;
          return aPri - bPri;
        });

        const toBookRecord = async (novel) => {
          try {
            const data = await fetchChaptersData(novel.key);
            const rawChapters = Array.isArray(data.chapters) ? data.chapters : [];
            const syncedCount = rawChapters.length || Number(data.total_chapters || 0);
            return {
              key: novel.key,
              title: data.novel_title || novel.title,
              description: novel.description || '',
              chapters: syncedCount,
              plannedChapters: data.planned_chapters || null,
              lastUpdated: data.last_updated,
              type: novel.type || 'novel',
              isNonFiction: novel.type === 'non_fiction',
              isShortStories: novel.type === 'short_stories',
              isPoems: novel.type === 'poems',
              isEssays: novel.type === 'essays',
              isDrama: novel.type === 'drama',
              isQuotes: novel.type === 'quotes',
              genre: data.genre,
              subgenre: data.subgenre || novel.subgenre || '',
              language: data.language || novel.language || 'English',
              completed: Boolean(data.completed),
              rawChapters,
            };
          } catch (err) {
            console.error(`Failed to load data for ${novel.title}:`, err);
            return null;
          }
        };

        const results = await mapWithConcurrency(novels, 6, toBookRecord);
        if (cancelled) return;

        const bookData = results.filter(Boolean);
        if (bookData.length === 0) {
          throw new Error('No literary collections could be loaded');
        }
        setBooks(bookData);

        let nextSpotlight = null;
        const spotlightPool = getTodaysPickCandidates(bookData);
        if (spotlightPool.length > 0) {
          const daySeed = Math.floor(Date.now() / 86400000);
          const pickedBook = spotlightPool[daySeed % spotlightPool.length];
          const pickedChapter = pickedBook.rawChapters[pickedBook.rawChapters.length - 1];
          let excerpt = pickedBook.description;
          try {
            const md = await fetchChapterContent(
              pickedChapter.url,
              pickedChapter.filename,
              pickedBook.key,
              pickedChapter.bundle || null
            );
            primeEntryTextCache(pickedBook.key, pickedChapter, md);
            const cleaned = md
              .replace(/<!--[\s\S]*?-->/g, '')
              .replace(/^#.*$/gm, '')
              .replace(/[*_`>#]/g, '')
              .trim();
            if (cleaned) {
              excerpt = cleaned.slice(0, 220).trim() + (cleaned.length > 220 ? '…' : '');
            }
          } catch {
            // fallback to description
          }
          nextSpotlight = {
            book: pickedBook,
            chapter: pickedChapter,
            excerpt,
          };
          if (!cancelled) {
            setDailySpotlight(nextSpotlight);
          }
        }
        saveCachedHomeSnapshot(todayIso, bookData, nextSpotlight);
      } catch (err) {
        if (!cancelled && !initialSnapshot?.books?.length) {
          setError(err.message);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadBooks();
    return () => {
      cancelled = true;
    };
  }, [initialSnapshot, todayIso]);

  useEffect(() => {
    let cancelled = false;
    fetchQuietWireFeed()
      .then((feed) => {
        if (!cancelled) {
          setWireItems(Array.isArray(feed?.items) ? feed.items : []);
          setWireLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled && !initialWire) {
          setWireItems([]);
          setWireLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [initialWire]);

  const filteredWireItems = useMemo(() => {
    if (wireRegion === 'all') return wireItems;
    return wireItems.filter((item) => item.region === wireRegion);
  }, [wireItems, wireRegion]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 3 || loading || books.length === 0) {
      setIsScanningContent(false);
      return undefined;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsScanningContent(true);
      try {
        await scanLibraryContent({
          books,
          activeCategory,
          perBookLimit: 4,
          maxTotalFetches: 56,
          concurrency: 4,
          signal: controller.signal,
          onBatchComplete: () => {
            if (!controller.signal.aborted) {
              setContentSearchVersion((v) => v + 1);
            }
          },
        });
      } finally {
        if (!controller.signal.aborted) {
          setIsScanningContent(false);
          setContentSearchVersion((v) => v + 1);
        }
      }
    }, 280);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, loading, books, activeCategory]);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim();
    void contentSearchVersion;
    return books.filter((book) => {
      if (activeCategory !== 'all' && book.type !== activeCategory) {
        return false;
      }
      if (!q) return true;
      const collectionMeta = `${book.title} ${book.description || ''} ${book.subgenre || ''} ${book.language || ''}`;
      if (matchesQueryTerms(collectionMeta, q)) return true;

      const chapters = Array.isArray(book.rawChapters) ? book.rawChapters : [];
      return chapters.some((ch) => {
        const entryMeta = `${ch.chapter_name || ''} ${ch.poetry_type || ''} ${ch.author_style || ''} ${ch.topic || ''}`;
        if (matchesQueryTerms(entryMeta, q)) return true;
        const body = getCachedEntryText(book.key, ch);
        return Boolean(body && matchesQueryTerms(body, q));
      });
    });
  }, [books, activeCategory, searchQuery, contentSearchVersion]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      return { entries: [], notes: [], wire: [] };
    }
    void contentSearchVersion;

    const entries = [];
    for (const book of books) {
      if (activeCategory !== 'all' && book.type !== activeCategory) continue;
      const chapters = Array.isArray(book.rawChapters) ? book.rawChapters : [];
      for (let i = chapters.length - 1; i >= 0; i -= 1) {
        const ch = chapters[i];
        const entryMeta = `${ch.chapter_name || ''} ${ch.poetry_type || ''} ${ch.author_style || ''} ${ch.topic || ''}`;
        const cachedText = getCachedEntryText(book.key, ch);
        const contentMatched = Boolean(cachedText && matchesQueryTerms(cachedText, q));
        const metaMatched = matchesQueryTerms(entryMeta, q);
        if (!contentMatched && !metaMatched) continue;

        const fallbackMeta = [ch.author_style, ch.poetry_type, ch.topic]
          .filter(Boolean)
          .join(' · ');
        entries.push({
          bookKey: book.key,
          bookTitle: book.title,
          chapter: ch,
          snippet: contentMatched ? extractMatchSnippet(cachedText, q, 140) : fallbackMeta,
          matchedInContent: contentMatched,
        });
        if (entries.length >= 16) break;
      }
      if (entries.length >= 16) break;
    }

    const notes =
      activeCategory === 'all' || activeCategory === 'quotes'
        ? POCKET_NOTES.filter((note) =>
            matchesQueryTerms(`${note.title} ${note.category} ${note.text} ${note.reflection}`, q)
          ).slice(0, 3)
        : [];

    const wire =
      activeCategory === 'all'
        ? wireItems
            .filter((item) =>
              matchesQueryTerms(`${item.headline || ''} ${item.summary || ''} ${item.sourceName || ''}`, q)
            )
            .slice(0, 3)
        : [];

    return { entries: entries.slice(0, 12), notes, wire };
  }, [books, activeCategory, searchQuery, contentSearchVersion, wireItems]);

  const groupedBooks = useMemo(() => {
    return SECTION_ORDER.reduce((acc, type) => {
      const items = filteredBooks.filter((b) => b.type === type);
      if (items.length > 0) {
        acc.push({ type, items });
      }
      return acc;
    }, []);
  }, [filteredBooks]);

  const totalWorksCount = useMemo(
    () => books.reduce((sum, b) => sum + (b.chapters || 0), 0),
    [books]
  );

  const kbStats = useMemo(() => {
    const counts = {
      novel: 0,
      non_fiction: 0,
      short_stories: 0,
      poems: 0,
      essays: 0,
      drama: 0,
      quotes: 0,
      completed: 0,
      ongoing: 0,
      tamil: 0,
    };
    let latestBook = null;
    let latestTs = 0;

    for (const b of books) {
      if (b.type && Object.hasOwn(counts, b.type)) {
        counts[b.type] += 1;
      }
      if (b.completed) counts.completed += 1;
      else counts.ongoing += 1;
      if ((b.language || '').toLowerCase().includes('tamil')) {
        counts.tamil += 1;
      }
      if (b.lastUpdated) {
        const ts = Date.parse(String(b.lastUpdated).replace(' UTC', 'Z').replace(' ', 'T')) || 0;
        if (ts > latestTs) {
          latestTs = ts;
          latestBook = b;
        }
      }
    }

    return {
      ...counts,
      latestTitle: latestBook?.title || dailySpotlight?.book?.title || 'The Paper Lantern',
    };
  }, [books, dailySpotlight]);

  const todayBitmap = useMemo(() => buildDailyBitmapForDate(), []);

  const handleSurpriseMe = () => {
    const eligible = filterStandaloneCollections(books).filter(
      (b) => b.rawChapters.length > 0
    );
    if (eligible.length === 0) return;
    const book = eligible[Math.floor(Math.random() * eligible.length)];
    const chapter = book.rawChapters[Math.floor(Math.random() * book.rawChapters.length)];
    const slug = getChapterSlug(chapter);
    sessionStorage.setItem('selectedNovel', book.key);
    navigate(`/reader/${book.key}/${slug}`);
  };

  const openChapter = (novelKey, chapterObj) => {
    sessionStorage.setItem('selectedNovel', novelKey);
    const slug = getChapterSlug(chapterObj);
    navigate(`/reader/${novelKey}/${slug}`);
  };

  const openBookmark = (bm) => {
    sessionStorage.setItem('selectedNovel', bm.novelKey);
    const book = books.find((b) => b.key === bm.novelKey);
    const chapterObj = book?.rawChapters.find((c) => c.chapter === bm.chapterNum);
    if (chapterObj) {
      navigate(`/reader/${bm.novelKey}/${getChapterSlug(chapterObj)}`);
    } else {
      navigate(`/reader/${bm.novelKey}`);
    }
  };

  const handleContinueReading = () => {
    if (!recentRead) return;
    const book = books.find((b) => b.key === recentRead.novelKey);
    const chapterObj = book?.rawChapters.find((c) => c.chapter === recentRead.chapterNum);
    sessionStorage.setItem('selectedNovel', recentRead.novelKey);
    if (chapterObj) {
      navigate(`/reader/${recentRead.novelKey}/${getChapterSlug(chapterObj)}`);
    } else {
      navigate(`/reader/${recentRead.novelKey}`);
    }
  };

  return (
    <main className="swiss-frame">
      {/* Vertical Left Margin Colophon Spine (Soviet Mass Housing inspired) */}
      <aside className="swiss-margin-spine" aria-hidden="true">
        <span>MOCKPOET READING ROOM · {todayIso}</span>
        <span>ENGLISH &amp; TAMIL PRESS</span>
        <span>INDEX OF WORKS</span>
      </aside>

      <div className="swiss-main-canvas">
        {/* Top Exposed Grid Metadata Strip (Polymer Lab Archive inspired) */}
        <div className="polymer-meta-strip">
          <div className="polymer-meta-cell">
            <span className="polymer-kicker">PUBLICATION</span>
            <strong>MOCKPOET ARCHIVE</strong>
          </div>
          <div className="polymer-meta-cell">
            <span className="polymer-kicker">SERIES / VOLUME</span>
            <strong>{books.length || catalogCount} COLLECTIONS</strong>
          </div>
          <div className="polymer-meta-cell">
            <span className="polymer-kicker">PUBLISHED ENTRIES</span>
            <strong>{totalWorksCount > 0 ? totalWorksCount.toLocaleString() : '—'}</strong>
          </div>
          <div className="polymer-meta-cell">
            <span className="polymer-kicker">EDITION · {todayIso}</span>
            <strong>PUBLIC DOMAIN &amp; ORIGINAL</strong>
          </div>
        </div>

        {/* Hero Checkerboard / Brutalist Split + Halftone Specimen */}
        <section className="swiss-hero-grid" aria-label="Featured edition">
          <div className="swiss-hero-lead">
            {dailySpotlight ? (
              <>
                <div className="checkerboard-header">
                  <span className="checker-tile checker-tile--ink">TODAY&apos;S EDITION</span>
                  <span className="checker-tile">{dailySpotlight.book.title}</span>
                  {dailySpotlight.book.language && (
                    <span className="checker-tile">{dailySpotlight.book.language}</span>
                  )}
                </div>

                <h1 className="swiss-hero-title">{dailySpotlight.chapter.chapter_name}</h1>

                <p className="swiss-hero-excerpt">{dailySpotlight.excerpt}</p>

                <div className="swiss-hero-actions">
                  <button
                    type="button"
                    className="swiss-btn-solid"
                    onClick={() => openChapter(dailySpotlight.book.key, dailySpotlight.chapter)}
                  >
                    Read now ↗
                  </button>
                  <button type="button" className="swiss-btn-wire" onClick={handleSurpriseMe}>
                    Random read
                  </button>
                </div>
              </>
            ) : loading ? (
              <div className="swiss-hero-skeleton" aria-busy="true" aria-label="Preparing today's edition">
                <div className="checkerboard-header">
                  <span className="checker-tile checker-tile--ink">TODAY&apos;S EDITION</span>
                  <span className="checker-tile">{todayIso}</span>
                </div>
                <div className="swiss-skeleton-bar swiss-skeleton-bar--title" />
                <div className="swiss-skeleton-bar swiss-skeleton-bar--line" />
                <div className="swiss-skeleton-bar swiss-skeleton-bar--line short" />
              </div>
            ) : (
              <>
                <div className="checkerboard-header">
                  <span className="checker-tile checker-tile--ink">TODAY&apos;S EDITION</span>
                  <span className="checker-tile">ENGLISH &amp; TAMIL</span>
                </div>
                <h1 className="swiss-hero-title">mockpoet Reading Room</h1>
                <p className="swiss-hero-excerpt">
                  Browse today&apos;s editions, daily illustrations, essays, and bilingual verse below.
                </p>
                <div className="swiss-hero-actions">
                  <button type="button" className="swiss-btn-solid" onClick={handleSurpriseMe}>
                    Start reading ↗
                  </button>
                  <button type="button" className="swiss-btn-wire" onClick={handleSurpriseMe}>
                    Random read
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Right Knowledge Base & Daily Animated Illustration Column */}
          <div className="swiss-hero-specimen">
            <div className="specimen-top-bar">
              <div>
                <span className="polymer-kicker">
                  DAILY ILLUSTRATION · PLATE #{String(todayBitmap.plateNumber).padStart(2, '0')} · {todayBitmap.date}
                </span>
                <Link
                  to={`/bitmaps/${todayBitmap.date}`}
                  className="specimen-subtitle specimen-link"
                >
                  {todayBitmap.title} ↗
                </Link>
              </div>
              <div className="specimen-top-actions">
                <button
                  type="button"
                  className="specimen-mini-btn"
                  onClick={() => setSpecimenVisitSeed(createUniqueVisitSeed(specimenVisitSeed))}
                  aria-label="Generate a unique illustration variation"
                  title="New unique variation"
                >
                  New ↻
                </button>
                <Link
                  to="/bitmaps"
                  className="specimen-all-link"
                  title="Browse all 30+ daily animated illustrations"
                  aria-label="Open all 30+ daily animated illustrations"
                >
                  <svg
                    className="polymer-crosshair"
                    viewBox="0 0 48 48"
                    width="30"
                    height="30"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.2"
                    aria-hidden="true"
                  >
                    <circle cx="24" cy="24" r="18" />
                    <circle cx="19" cy="19" r="7" />
                    <line x1="24" y1="2" x2="24" y2="46" />
                    <line x1="2" y1="24" x2="46" y2="24" />
                  </svg>
                </Link>
              </div>
            </div>

            <div className="specimen-canvas-wrap">
              <Link
                to={`/bitmaps/${todayBitmap.date}`}
                className="specimen-canvas-link"
                aria-label={`Open ${todayBitmap.title} in Daily Artwork Studio`}
              >
                <BitmapHalftone
                  scene={todayBitmap.sceneKey}
                  seed={todayBitmap.seed + specimenVisitSeed}
                  printMode={todayBitmap.printModeDefault}
                  width={420}
                  height={230}
                  className="specimen-bitmap-canvas"
                  ariaLabel={`${todayBitmap.title} — daily animated monochrome ink illustration`}
                />
              </Link>
            </div>

            <div className="specimen-footer-numeral">
              <div className="specimen-specs-col">
                <span className="polymer-kicker">KNOWLEDGE BASE · {books.length || catalogCount} WORKS</span>
                <span>
                  {kbStats.novel + kbStats.non_fiction} BOOKS · {kbStats.short_stories} STORIES · {kbStats.poems} POETRY · {kbStats.drama + kbStats.essays + kbStats.quotes} ESSAYS &amp; STAGE
                </span>
                <span>
                  {kbStats.completed} COMPLETED · {kbStats.ongoing} ONGOING · {kbStats.tamil} TAMIL EDITIONS
                </span>
                <span>LATEST UPDATE: {kbStats.latestTitle}</span>
              </div>
              <div className="specimen-numeral-box">
                <div className="specimen-big-num">
                  {totalWorksCount > 0 ? totalWorksCount.toLocaleString() : String(books.length || catalogCount)}
                </div>
                <span className="specimen-num-caption">
                  {totalWorksCount > 0 ? 'PUBLISHED ENTRIES' : 'COLLECTIONS'}
                </span>
              </div>
            </div>
          </div>

          {/* Third Column: Live 24-Hour News Wire Dispatch Rail */}
          <aside className="swiss-hero-wire" aria-label="Live news wire dispatches">
            <div className="wire-rail-frame">
              <div className="wire-rail-top">
                <div>
                  <span className="polymer-kicker">LIVE WIRE · 24H STREAM</span>
                  <Link to="/wire" className="specimen-subtitle specimen-link">
                    The Quiet Wire ↗
                  </Link>
                </div>
                <div className="wire-rail-filters" aria-label="Filter live news region">
                  {[
                    { key: 'all', label: 'All' },
                    { key: 'tamilNadu', label: 'TN' },
                    { key: 'india', label: 'India' },
                    { key: 'world', label: 'World' },
                  ].map((r) => (
                    <button
                      key={r.key}
                      type="button"
                      aria-pressed={wireRegion === r.key}
                      className={`wire-rail-filter-btn ${wireRegion === r.key ? 'active' : ''}`}
                      onClick={() => setWireRegion(r.key)}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="wire-rail-list" tabIndex={0} aria-label="Scrollable live dispatches">
                {wireLoading && wireItems.length === 0 ? (
                  <div className="wire-rail-empty">
                    <span>Gathering 24-hour dispatches across Tamil Nadu, India &amp; World…</span>
                  </div>
                ) : filteredWireItems.length === 0 ? (
                  <div className="wire-rail-empty">
                    <span>
                      Zero noise, zero entertainment — browse full 24h regional headlines inside The Quiet Wire.
                    </span>
                    <Link to="/wire" className="wire-rail-open-link">
                      Open Full Wire ↗
                    </Link>
                  </div>
                ) : (
                  filteredWireItems.map((item) => {
                    const regionLabel = REGION_META[item.region]?.shortLabel || 'World';
                    const timeLabel = formatRelativeTimestamp(item.publishedAt);
                    const content = (
                      <>
                        <span className="wire-rail-headline">{item.headline}</span>
                        {item.summary && (
                          <span className="wire-rail-summary">{item.summary}</span>
                        )}
                        <span className="wire-rail-meta">
                          <span>{regionLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.sourceName}</span>
                          <span aria-hidden="true">·</span>
                          <span>{timeLabel}</span>
                        </span>
                      </>
                    );

                    return item.sourceUrl ? (
                      <a
                        key={item.id}
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="wire-rail-item"
                      >
                        {content}
                      </a>
                    ) : (
                      <Link key={item.id} to="/wire" className="wire-rail-item">
                        {content}
                      </Link>
                    );
                  })
                )}
              </div>

              <div className="wire-rail-footer">
                <span className="polymer-kicker">
                  {filteredWireItems.length > 0
                    ? `${filteredWireItems.length} POSTS · SCROLL FEED`
                    : 'CIVIC · BUSINESS · TECH · SCIENCE'}
                </span>
                <Link to="/wire" className="wire-rail-open-link">
                  Full Wire →
                </Link>
              </div>
            </div>
          </aside>
        </section>

        {/* Modular Resume & Quick Desk Bar */}
        <section className="swiss-desk-strip" aria-label="Reading room dispatches and resume">
          <div className="swiss-desk-main">
            {recentRead ? (
              <button type="button" className="swiss-resume-btn" onClick={handleContinueReading}>
                <span className="checker-tile checker-tile--ink">RESUME</span>
                <strong>{recentRead.bookTitle}</strong>
                <span>{recentRead.chapterName} →</span>
              </button>
            ) : (
              <a href="#library-catalog" className="swiss-resume-btn">
                <span className="checker-tile checker-tile--ink">INDEX</span>
                <strong>Browse all {books.length || catalogCount} literary collections</strong>
                <span>Scroll catalog ↓</span>
              </a>
            )}
          </div>

          {bookmarks.length > 0 && (
            <button
              type="button"
              className="swiss-saved-btn"
              onClick={() => setShowBookmarks((prev) => !prev)}
            >
              Saved ({bookmarks.length})
            </button>
          )}
        </section>

        {showBookmarks && bookmarks.length > 0 && (
          <section className="swiss-bookmarks-drawer" aria-label="Saved chapters">
            <div className="bookmarks-drawer-header">
              <h3>Saved chapters</h3>
              <button
                type="button"
                className="bookmarks-close"
                onClick={() => setShowBookmarks(false)}
              >
                Close
              </button>
            </div>
            <div className="bookmarks-list">
              {bookmarks.map((bm) => (
                <button
                  key={`${bm.novelKey}:${bm.chapterNum}`}
                  type="button"
                  className="bookmark-item"
                  onClick={() => openBookmark(bm)}
                >
                  <span className="bookmark-chapter">{bm.chapterName}</span>
                  <span className="bookmark-book">{bm.bookTitle}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Asymmetric Modular Dispatch Wings (Bauhaus / Swiss Exhibition Style) */}
        <section className="swiss-wings-grid" aria-label="Daily editions and puzzles">
          <Link to="/digest" className="swiss-wing-tile">
            <div className="wing-tile-top">
              <span className="wing-tile-num">01</span>
              <span className="wing-tile-arrow">↗</span>
            </div>
            <div className="wing-tile-body">
              <strong>THE MORNING BROADSHEET</strong>
              <span>English &amp; Tamil words, Thirukkural couplets &amp; 30-day archive</span>
            </div>
            <BitmapHalftone
              variant="broadsheet"
              seed={specimenVisitSeed + 101}
              width={320}
              height={92}
              className="wing-tile-canvas"
              ariaLabel="Animated broadsheet monochrome ink illustration"
            />
          </Link>

          <Link to="/word-search" className="swiss-wing-tile swiss-wing-tile--inverted">
            <div className="wing-tile-top">
              <span className="wing-tile-num">02</span>
              <span className="wing-tile-arrow">↗</span>
            </div>
            <div className="wing-tile-body">
              <strong>DAILY WORD SEARCH</strong>
              <span>50+ literary grids · Fresh daily puzzle &amp; saved reading streak</span>
            </div>
            <BitmapHalftone
              variant="grid"
              seed={specimenVisitSeed + 202}
              inverted
              width={320}
              height={92}
              className="wing-tile-canvas"
              ariaLabel="Animated puzzle monochrome ink grid"
            />
          </Link>

          <Link to="/stray-ink" className="swiss-wing-tile">
            <div className="wing-tile-top">
              <span className="wing-tile-num">03</span>
              <span className="wing-tile-arrow">↗</span>
            </div>
            <div className="wing-tile-body">
              <strong>STRAY INK NOTEBOOK</strong>
              <span>Live verse, marginalia &amp; coastal notes as they arrive</span>
            </div>
            <BitmapHalftone
              variant="waves"
              seed={specimenVisitSeed + 303}
              width={320}
              height={92}
              className="wing-tile-canvas"
              ariaLabel="Animated monochrome ink wave illustration"
            />
          </Link>

          <Link to="/bitmaps" className="swiss-wing-tile swiss-wing-tile--inverted">
            <div className="wing-tile-top">
              <span className="wing-tile-num">04</span>
              <span className="wing-tile-arrow">↗</span>
            </div>
            <div className="wing-tile-body">
              <strong>DAILY ILLUSTRATIONS</strong>
              <span>Unique animated plates · Non-repeating monochrome ink studies</span>
            </div>
            <BitmapHalftone
              scene="bayer_lighthouse"
              seed={specimenVisitSeed + 404}
              inverted
              width={320}
              height={92}
              className="wing-tile-canvas"
              ariaLabel="Animated harbour beacon monochrome ink illustration"
            />
          </Link>
        </section>

        {/* Ruler Tick Divider + Filter & Search Toolbar */}
        <section id="library-catalog" className="swiss-filter-bar" aria-label="Filter library">
          <div className="swiss-category-tabs" role="tablist" aria-label="Filter by genre">
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={activeCategory === tab.key}
                className={`swiss-cat-tab ${activeCategory === tab.key ? 'active' : ''}`}
                onClick={() => setActiveCategory(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="swiss-search-group">
            {!loading && !error && (
              <span className="swiss-edition-total" aria-live="polite">
                {String(filteredBooks.length).padStart(2, '0')} EDITIONS
              </span>
            )}
            <div className="swiss-search-box">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search titles, entries, content…"
                aria-label="Search library"
                className="swiss-search-input"
              />
            </div>
          </div>
        </section>

        {searchQuery.trim().length >= 2 &&
          (searchMatches.entries.length > 0 ||
            searchMatches.notes.length > 0 ||
            searchMatches.wire.length > 0 ||
            isScanningContent) && (
            <section className="swiss-content-results" aria-label="Matching entries and content">
              <div className="swiss-content-results-head">
                <span className="polymer-kicker">
                  CONTENT &amp; ENTRY MATCHES FOR &ldquo;{searchQuery.trim()}&rdquo;
                </span>
                {isScanningContent && (
                  <span className="swiss-search-scanning">Searching recent entries…</span>
                )}
              </div>

              {searchMatches.entries.length > 0 && (
                <div className="swiss-content-results-grid">
                  {searchMatches.entries.map((hit) => (
                    <button
                      key={`${hit.bookKey}:${hit.chapter.chapter}`}
                      type="button"
                      className="swiss-content-hit"
                      onClick={() => openChapter(hit.bookKey, hit.chapter)}
                    >
                      <span className="swiss-content-hit-meta">
                        {hit.bookTitle} · #{hit.chapter.chapter}
                      </span>
                      <strong className="swiss-content-hit-title">
                        {hit.chapter.chapter_name || `Entry ${hit.chapter.chapter}`}
                      </strong>
                      {hit.snippet && (
                        <span className="swiss-content-hit-snippet">{hit.snippet}</span>
                      )}
                    </button>
                  ))}
                </div>
              )}

              {(searchMatches.notes.length > 0 || searchMatches.wire.length > 0) && (
                <div className="swiss-content-secondary-hits">
                  {searchMatches.notes.map((note) => (
                    <button
                      key={note.id}
                      type="button"
                      className="swiss-content-hit"
                      onClick={() =>
                        note.relatedKey ? navigate(`/reader/${note.relatedKey}`) : navigate('/digest')
                      }
                    >
                      <span className="swiss-content-hit-meta">
                        Pocket Note {note.roman} · {note.category}
                      </span>
                      <strong className="swiss-content-hit-title">{note.title}</strong>
                      <span className="swiss-content-hit-snippet">
                        {extractMatchSnippet(`${note.text} ${note.reflection}`, searchQuery, 120)}
                      </span>
                    </button>
                  ))}
                  {searchMatches.wire.map((item) => (
                    <a
                      key={item.id}
                      href={item.sourceUrl || '/wire'}
                      target={item.sourceUrl ? '_blank' : undefined}
                      rel={item.sourceUrl ? 'noopener noreferrer' : undefined}
                      className="swiss-content-hit"
                    >
                      <span className="swiss-content-hit-meta">
                        The Quiet Wire · {item.sourceName}
                      </span>
                      <strong className="swiss-content-hit-title">{item.headline}</strong>
                      {item.summary && (
                        <span className="swiss-content-hit-snippet">
                          {extractMatchSnippet(item.summary, searchQuery, 120)}
                        </span>
                      )}
                    </a>
                  ))}
                </div>
              )}
            </section>
          )}

        {loading && (
          <div className="loading-message">
            <p>Loading library…</p>
          </div>
        )}

        {error && (
          <div className="error-message">
            <p>Unable to load book catalog: {error}</p>
          </div>
        )}

        {!loading &&
          !error &&
          groupedBooks.length === 0 &&
          searchMatches.entries.length === 0 &&
          searchMatches.notes.length === 0 &&
          searchMatches.wire.length === 0 &&
          !isScanningContent && (
            <div className="empty-filter-state">
              <p>No editions or content match &ldquo;{searchQuery}&rdquo;.</p>
              <button
                type="button"
                className="swiss-btn-wire"
                onClick={() => {
                  setSearchQuery('');
                  setActiveCategory('all');
                }}
              >
                Reset filters
              </button>
            </div>
          )}

        {/* Exposed Grid Genre Sections */}
        {!loading && !error && (
          <div className="swiss-catalog-stack">
            {groupedBooks.map(({ type, items }) => {
              const meta = SECTION_META[type] || { index: '00', title: 'Library', note: '' };
              return (
                <section key={type} id={`section-${type}`} className="swiss-genre-band">
                  <header className="swiss-genre-banner">
                    <div className="swiss-genre-banner-head">
                      <div className="swiss-genre-index-box">{meta.index}</div>
                      <h2 className="swiss-genre-title-mega">{meta.title}</h2>
                    </div>

                    <div className="swiss-genre-banner-meta">
                      {meta.note && <p className="swiss-genre-note">{meta.note}</p>}
                      <div className="swiss-genre-meta-foot">
                        <div className="swiss-ruler-ticks" aria-hidden="true">
                          <span />
                          <span />
                          <span />
                          <span />
                          <span />
                          <span />
                          <span />
                          <span />
                        </div>
                        <span className="swiss-genre-count">
                          {String(items.length).padStart(2, '0')}{' '}
                          {items.length === 1 ? 'COLLECTION' : 'COLLECTIONS'}
                        </span>
                      </div>
                    </div>
                  </header>

                  <div className="swiss-book-grid">
                    {items.map((book) => {
                      const visited = progressMap[book.key]?.visitedChapters?.length || 0;
                      return (
                        <BookCard
                          key={book.key}
                          novelKey={book.key}
                          title={book.title}
                          description={book.description}
                          chapters={book.chapters}
                          plannedChapters={book.plannedChapters}
                          lastUpdated={book.lastUpdated}
                          isNonFiction={book.isNonFiction}
                          isShortStories={book.isShortStories}
                          isPoems={book.isPoems}
                          isEssays={book.isEssays}
                          isDrama={book.isDrama}
                          isQuotes={book.isQuotes}
                          subgenre={book.subgenre}
                          language={book.language}
                          completed={book.completed}
                          progressCount={visited}
                        />
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}

        {/* Bottom Monochrome Subscription Strip */}
        <div className="swiss-subscribe-footer">
          <DigestSubscribeBar user={user} onOpenSettings={onOpenSettings} variant="grid" />
        </div>
      </div>
    </main>
  );
}
