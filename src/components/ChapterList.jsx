import { useEffect, useRef, useState, useMemo } from 'react';
import DownloadButtons from './DownloadButtons';
import {
  extractMatchSnippet,
  getCachedEntryText,
  matchesQueryTerms,
  scanCollectionEntries,
} from '../services/searchService';
import './ChapterList.css';

export default function ChapterList({
  novelKey = '',
  chapters,
  currentChapter,
  onChapterSelect,
  isOpen,
  onClose,
  bookType = 'novel',
  bookTitle,
  allChaptersData,
  visitedChapters = [],
  onSelectRandom,
}) {
  const listRef = useRef(null);
  const [filterText, setFilterText] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState('all');
  const [contentVersion, setContentVersion] = useState(0);
  const [scanningContent, setScanningContent] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    const q = filterText.trim();
    if (!isOpen || !novelKey || q.length < 3 || !Array.isArray(chapters) || chapters.length === 0) {
      setScanningContent(false);
      return undefined;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setScanningContent(true);
      try {
        await scanCollectionEntries({
          novelKey,
          chapters,
          maxEntries: 48,
          concurrency: 4,
          signal: controller.signal,
          onBatchComplete: () => {
            if (!controller.signal.aborted) {
              setContentVersion((v) => v + 1);
            }
          },
        });
      } finally {
        if (!controller.signal.aborted) {
          setScanningContent(false);
          setContentVersion((v) => v + 1);
        }
      }
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [isOpen, novelKey, filterText, chapters]);

  const { filteredChapters, snippetsByChapter } = useMemo(() => {
    const q = filterText.trim();
    void contentVersion;
    const snippetMap = new Map();

    const matched = (chapters || []).filter((ch) => {
      if ((bookType === 'essays' || bookType === 'tech_essays') && difficultyFilter !== 'all') {
        if ((ch.difficulty || 'medium') !== difficultyFilter) return false;
      }
      if (!q) return true;
      const meta = `${ch.chapter_name || ''} ${ch.chapter} ${ch.poetry_type || ''} ${ch.author_style || ''} ${ch.topic || ''}`;
      if (matchesQueryTerms(meta, q)) return true;

      if (novelKey) {
        const body = getCachedEntryText(novelKey, ch);
        if (body && matchesQueryTerms(body, q)) {
          snippetMap.set(ch.chapter, extractMatchSnippet(body, q, 110));
          return true;
        }
      }
      return false;
    });

    return { filteredChapters: matched, snippetsByChapter: snippetMap };
  }, [chapters, filterText, difficultyFilter, bookType, novelKey, contentVersion]);

  const handleChapterClick = (chapterNum) => {
    onChapterSelect(chapterNum);
    onClose();
  };

  const getIndexPrefix = (chapterNum) => {
    if (bookType === 'drama') return `${chapterNum}`;
    if (bookType === 'novel' || bookType === 'non_fiction') return `Ch. ${chapterNum}`;
    return `#${chapterNum}`;
  };

  const getDefaultName = (chapterNum) => {
    if (bookType === 'drama') return `Scene ${chapterNum}`;
    if (bookType === 'novel' || bookType === 'non_fiction') return `Chapter ${chapterNum}`;
    return `Entry ${chapterNum}`;
  };

  const readPct = chapters?.length
    ? Math.round((visitedChapters.length / chapters.length) * 100)
    : 0;

  return (
    <>
      {isOpen && (
        <div
          className="chapter-drawer-backdrop"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        ref={listRef}
        className={`chapter-list ${isOpen ? 'open' : ''}`}
        aria-label="Table of contents"
      >
        <div className="chapter-list-header">
          <div className="chapter-list-title-row">
            <div>
              <h2 className="chapter-list-title">Chapters</h2>
              {bookTitle && <div className="chapter-list-book-name">{bookTitle}</div>}
            </div>
            <button
              type="button"
              className="chapter-drawer-close"
              onClick={onClose}
              aria-label="Close table of contents"
            >
              ✕
            </button>
          </div>

          <div className="chapter-drawer-actions">
            {chapters?.length > 0 && (
              <span className="chapter-drawer-progress">
                {visitedChapters.length}/{chapters.length} read ({readPct}%)
              </span>
            )}
            {allChaptersData && (
              <DownloadButtons bookTitle={bookTitle || 'Book'} chapters={allChaptersData} />
            )}
          </div>

          <div className="chapter-filter-box">
            <input
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder={`Search ${chapters?.length || 0} titles & content…`}
              aria-label="Filter chapters"
              className="chapter-search-input"
            />
            {onSelectRandom && (chapters?.length || 0) > 1 && (
              <button
                type="button"
                className="chapter-random-btn"
                onClick={() => {
                  onSelectRandom();
                  onClose();
                }}
                title="Open a random entry"
              >
                Random
              </button>
            )}
          </div>

          {scanningContent && (
            <div className="chapter-search-status">Searching entry content…</div>
          )}

          {(bookType === 'essays' || bookType === 'tech_essays') && (
            <div className="sidebar-difficulty-tabs" role="group" aria-label="Essay difficulty filter">
              {['all', 'low', 'medium', 'high'].map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  className={`sidebar-diff-tab ${difficultyFilter === lvl ? 'active' : ''}`}
                  onClick={() => setDifficultyFilter(lvl)}
                >
                  {lvl === 'all' ? 'All' : lvl.charAt(0).toUpperCase() + lvl.slice(1)}
                </button>
              ))}
            </div>
          )}
        </div>

        <ul className="chapter-list-items">
          {filteredChapters.map((chapter) => {
            const isActive = chapter.chapter === currentChapter;
            const isVisited = visitedChapters.includes(chapter.chapter);
            const snippet = snippetsByChapter.get(chapter.chapter);
            return (
              <li
                key={chapter.chapter}
                className={`chapter-item ${isActive ? 'active' : ''} ${isVisited ? 'visited' : ''}`}
                onClick={() => handleChapterClick(chapter.chapter)}
              >
                <div className="chapter-item-top">
                  <span className="chapter-number">{getIndexPrefix(chapter.chapter)}</span>
                  {(bookType === 'essays' || bookType === 'tech_essays') && chapter.difficulty && (
                    <span className={`chapter-diff-tag diff-${chapter.difficulty}`}>
                      {chapter.difficulty}
                    </span>
                  )}
                  {isVisited && !isActive && (
                    <span className="chapter-read-mark" title="Read" aria-label="Read">✓</span>
                  )}
                </div>
                <span className="chapter-name">
                  {chapter.chapter_name || getDefaultName(chapter.chapter)}
                </span>
                {snippet && <span className="chapter-content-snippet">{snippet}</span>}
              </li>
            );
          })}
          {filteredChapters.length === 0 && (
            <li className="chapter-list-empty">No matching entries found.</li>
          )}
        </ul>
      </aside>
    </>
  );
}
