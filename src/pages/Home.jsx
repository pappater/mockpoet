import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import BookCard from '../components/BookCard';
import DigestSubscribeBar from '../components/DigestSubscribeBar';
import { getAvailableNovels, fetchChaptersData, fetchChapterContent } from '../services/api';
import { getUserSettings } from '../services/gistSettingsService';
import { getChapterSlug } from '../utils/slugify';
import {
  getReadingProgress,
  getMostRecentRead,
  getBookmarks,
} from '../utils/readingState';

import './Home.css';

const SECTION_ORDER = ['novel', 'short_stories', 'poems', 'essays', 'drama', 'quotes'];

const SECTION_TITLES = {
  novel: 'Novels',
  short_stories: 'Short Stories',
  poems: 'Poetry',
  essays: 'Essays',
  drama: 'Drama',
  quotes: 'Quotes',
};

const CATEGORY_TABS = [
  { key: 'all', label: 'All' },
  { key: 'novel', label: 'Novels' },
  { key: 'short_stories', label: 'Short Stories' },
  { key: 'poems', label: 'Poetry' },
  { key: 'essays', label: 'Essays' },
  { key: 'drama', label: 'Drama' },
  { key: 'quotes', label: 'Quotes' },
];

export default function Home({ user = null, onOpenSettings = null }) {
  const navigate = useNavigate();
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [dailySpotlight, setDailySpotlight] = useState(null);
  const [showBookmarks, setShowBookmarks] = useState(false);
  const [showHeroSubscribe, setShowHeroSubscribe] = useState(false);
  const [isDigestSubscribed, setIsDigestSubscribed] = useState(() => {
    const s = getUserSettings(user);
    return Boolean(s?.emailDigest?.optedIn && (user?.email || s?.emailDigest?.email));
  });

  const [progressMap, setProgressMap] = useState({});
  const [recentRead, setRecentRead] = useState(null);
  const [bookmarks, setBookmarks] = useState([]);

  useEffect(() => {
    document.title = 'mockpoet — Reading Room';
    setProgressMap(getReadingProgress());
    setRecentRead(getMostRecentRead());
    setBookmarks(getBookmarks());
  }, []);

  useEffect(() => {
    const syncSubscribed = () => {
      const s = getUserSettings(user);
      setIsDigestSubscribed(
        Boolean(s?.emailDigest?.optedIn && (user?.email || s?.emailDigest?.email))
      );
    };
    syncSubscribed();
    window.addEventListener('mockpoetSettingsChanged', syncSubscribed);
    return () => window.removeEventListener('mockpoetSettingsChanged', syncSubscribed);
  }, [user]);

  useEffect(() => {
    async function loadBooks() {
      try {
        setLoading(true);
        const novels = getAvailableNovels();
        const results = await Promise.all(
          novels.map(async (novel) => {
            try {
              const data = await fetchChaptersData(novel.key);
              return {
                key: novel.key,
                title: data.novel_title || novel.title,
                description: novel.description || '',
                chapters: data.total_chapters || 0,
                plannedChapters: data.planned_chapters || null,
                lastUpdated: data.last_updated,
                type: novel.type || 'novel',
                isShortStories: novel.type === 'short_stories',
                isPoems: novel.type === 'poems',
                isEssays: novel.type === 'essays',
                isDrama: novel.type === 'drama',
                isQuotes: novel.type === 'quotes',
                genre: data.genre,
                subgenre: data.subgenre,
                language: data.language || novel.language || 'English',
                completed: Boolean(data.completed),
                rawChapters: Array.isArray(data.chapters) ? data.chapters : [],
              };
            } catch (err) {
              console.error(`Failed to load data for ${novel.title}:`, err);
              return null;
            }
          })
        );

        const bookData = results.filter(Boolean);
        if (bookData.length === 0) {
          throw new Error('No literary collections could be loaded');
        }
        setBooks(bookData);

        const spotlightPool = bookData.filter(
          (b) =>
            ['paper_lantern', 'salt_and_amber', 'tamil_poetry', 'curious_ledger', 'clockmakers_alibi', 'monsoon_street', 'pocket_wisdom'].includes(b.key) &&
            b.rawChapters.length > 0
        );
        if (spotlightPool.length > 0) {
          const daySeed = Math.floor(Date.now() / 86400000);
          const pickedBook = spotlightPool[daySeed % spotlightPool.length];
          const pickedChapter = pickedBook.rawChapters[pickedBook.rawChapters.length - 1];
          let excerpt = pickedBook.description;
          try {
            const md = await fetchChapterContent(pickedChapter.url, pickedChapter.filename, pickedBook.key);
            const cleaned = md
              .replace(/<!--[\s\S]*?-->/g, '')
              .replace(/^#.*$/gm, '')
              .replace(/[*_`>#]/g, '')
              .trim();
            if (cleaned) {
              excerpt = cleaned.slice(0, 180).trim() + (cleaned.length > 180 ? '…' : '');
            }
          } catch {
            // fallback to description
          }
          setDailySpotlight({
            book: pickedBook,
            chapter: pickedChapter,
            excerpt,
          });
        }
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }

    loadBooks();
  }, []);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return books.filter((book) => {
      if (activeCategory !== 'all' && book.type !== activeCategory) {
        return false;
      }
      if (!q) return true;
      return (
        book.title.toLowerCase().includes(q) ||
        (book.description || '').toLowerCase().includes(q) ||
        (book.subgenre || '').toLowerCase().includes(q) ||
        (book.language || '').toLowerCase().includes(q)
      );
    });
  }, [books, activeCategory, searchQuery]);

  const groupedBooks = useMemo(() => {
    return SECTION_ORDER.reduce((acc, type) => {
      const items = filteredBooks.filter((b) => b.type === type);
      if (items.length > 0) {
        acc.push({ type, items });
      }
      return acc;
    }, []);
  }, [filteredBooks]);

  const handleSurpriseMe = () => {
    const eligible = books.filter((b) => b.rawChapters.length > 0);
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
    <main className="home-container">
      {/* Calm Opening */}
      <section className="hero-section">
        {dailySpotlight ? (
          <div className="hero-opening">
            <div className="hero-meta-line">
              <span>Today&apos;s pick</span>
              <span aria-hidden="true">·</span>
              <span>{dailySpotlight.book.title}</span>
            </div>
            <h1 className="hero-title">{dailySpotlight.chapter.chapter_name}</h1>
            <p className="hero-excerpt">{dailySpotlight.excerpt}</p>
            <div className="hero-actions">
              <button
                type="button"
                className="btn-primary"
                onClick={() => openChapter(dailySpotlight.book.key, dailySpotlight.chapter)}
              >
                Read now
              </button>
              <button type="button" className="btn-text-action" onClick={handleSurpriseMe}>
                Random read
              </button>
              {bookmarks.length > 0 && (
                <button
                  type="button"
                  className="btn-text-action"
                  onClick={() => setShowBookmarks((prev) => !prev)}
                >
                  Saved ({bookmarks.length})
                </button>
              )}
              <button
                type="button"
                className="btn-text-action"
                aria-expanded={showHeroSubscribe}
                onClick={() => setShowHeroSubscribe((prev) => !prev)}
              >
                {isDigestSubscribed ? 'Subscribed' : 'Subscribe'}
              </button>
            </div>
            {showHeroSubscribe && (
              <DigestSubscribeBar
                user={user}
                onOpenSettings={onOpenSettings}
                variant="compact"
              />
            )}
          </div>
        ) : (
          <div className="hero-opening">
            <h1 className="hero-title">Stories, poetry, essays &amp; plays.</h1>
            <div className="hero-actions">
              <button type="button" className="btn-primary" onClick={handleSurpriseMe}>
                Start reading
              </button>
              {bookmarks.length > 0 && (
                <button
                  type="button"
                  className="btn-text-action"
                  onClick={() => setShowBookmarks((prev) => !prev)}
                >
                  Saved ({bookmarks.length})
                </button>
              )}
              <button
                type="button"
                className="btn-text-action"
                aria-expanded={showHeroSubscribe}
                onClick={() => setShowHeroSubscribe((prev) => !prev)}
              >
                {isDigestSubscribed ? 'Subscribed' : 'Subscribe'}
              </button>
            </div>
            {showHeroSubscribe && (
              <DigestSubscribeBar
                user={user}
                onOpenSettings={onOpenSettings}
                variant="compact"
              />
            )}
          </div>
        )}
      </section>

      {/* Continue Reading & Bookmarks */}
      {(recentRead || (showBookmarks && bookmarks.length > 0)) && (
        <section className="returning-strip" aria-label="Your reading activity">
          {recentRead && (
            <button type="button" className="returning-link-btn" onClick={handleContinueReading}>
              <span className="returning-label">Continue reading</span>
              <span className="returning-sep" aria-hidden="true">·</span>
              <strong>{recentRead.bookTitle}</strong>
              <span className="returning-sep" aria-hidden="true">·</span>
              <span>{recentRead.chapterName} →</span>
            </button>
          )}

          {showBookmarks && bookmarks.length > 0 && (
            <div className="bookmarks-drawer">
              <div className="bookmarks-drawer-header">
                <h3>Saved</h3>
                <button type="button" className="bookmarks-close" onClick={() => setShowBookmarks(false)}>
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
            </div>
          )}
        </section>
      )}

      {/* Filter & Search */}
      <section className="catalog-controls" aria-label="Filter library">
        <div className="category-tabs" role="tablist" aria-label="Filter by genre">
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={activeCategory === tab.key}
              className={`category-tab ${activeCategory === tab.key ? 'active' : ''}`}
              onClick={() => setActiveCategory(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="search-wrap">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search library…"
            aria-label="Search library"
            className="catalog-search-input"
          />
        </div>
      </section>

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

      {!loading && !error && groupedBooks.length === 0 && (
        <div className="empty-filter-state">
          <p>No editions match &ldquo;{searchQuery}&rdquo;.</p>
          <button
            type="button"
            className="btn-text-action"
            onClick={() => {
              setSearchQuery('');
              setActiveCategory('all');
            }}
          >
            Reset filters
          </button>
        </div>
      )}

      {!loading && !error && (
        <div className="sections-stack">
          {groupedBooks.map(({ type, items }) => (
            <section key={type} id={`section-${type}`} className="library-section">
              <h2 className="book-group-title">{SECTION_TITLES[type] || 'Library'}</h2>

              <div className="book-list">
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
                      isShortStories={book.isShortStories}
                      isPoems={book.isPoems}
                      isEssays={book.isEssays}
                      isDrama={book.isDrama}
                      isQuotes={book.isQuotes}
                      language={book.language}
                      completed={book.completed}
                      progressCount={visited}
                    />
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      <DigestSubscribeBar user={user} onOpenSettings={onOpenSettings} />
    </main>
  );
}
