import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import ChapterList from '../components/ChapterList';
import ChapterContent from '../components/ChapterContent';
import {
  fetchChaptersData,
  fetchChapterContent,
  parseMarkdown,
  getBookType,
  getCachedChaptersDataSync,
  getCachedChapterContentSync,
} from '../services/api';
import { findChapterBySlug, getChapterSlug } from '../utils/slugify';
import { recordReadingProgress, getReadingProgress } from '../utils/readingState';
import { primeEntryTextCache } from '../services/searchService';
import './Reader.css';

function pickInitialChapter(data, slug, type, key) {
  const chapters = Array.isArray(data?.chapters) ? data.chapters : [];
  if (chapters.length === 0) return null;
  if (slug) {
    return findChapterBySlug(chapters, slug) || chapters[0];
  }
  const saved = getReadingProgress()[key];
  if (
    type === 'poems' ||
    type === 'short_stories' ||
    type === 'essays' ||
    type === 'tech_essays' ||
    type === 'editorial' ||
    type === 'quotes'
  ) {
    return chapters[chapters.length - 1];
  }
  if (saved?.chapterNum) {
    return chapters.find((c) => c.chapter === saved.chapterNum) || chapters[0];
  }
  return chapters[0];
}

export default function Reader({ user = null, onOpenSettings = null }) {
  const { novelKey: urlNovelKey, chapterSlug } = useParams();
  const navigate = useNavigate();

  const novelKey = urlNovelKey || sessionStorage.getItem('selectedNovel') || 'weight_of_promises';
  const bookType = getBookType(novelKey);

  const initialCache = (() => {
    const data = getCachedChaptersDataSync(novelKey);
    if (!data) return null;
    const ch = pickInitialChapter(data, chapterSlug, bookType, novelKey);
    const md = ch ? getCachedChapterContentSync(ch.url, ch.filename, novelKey) : null;
    return {
      data,
      chapterNum: ch?.chapter ?? null,
      html: md ? parseMarkdown(md, bookType) : '',
    };
  })();

  const [chaptersData, setChaptersData] = useState(() => initialCache?.data || null);
  const [currentChapter, setCurrentChapter] = useState(() => initialCache?.chapterNum ?? null);
  const [chapterContent, setChapterContent] = useState(() => initialCache?.html || '');
  const [loading, setLoading] = useState(() => !(initialCache?.html));
  const [error, setError] = useState(null);
  const [retryToken, setRetryToken] = useState(0);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isFocusMode, setIsFocusMode] = useState(false);
  const [visitedChapters, setVisitedChapters] = useState(() => getReadingProgress()[novelKey]?.visitedChapters || []);

  const chapterSlugRef = useRef(chapterSlug);
  chapterSlugRef.current = chapterSlug;
  const loadedChapterRef = useRef({
    key: initialCache?.html ? `${novelKey}:${initialCache.chapterNum}` : '',
    content: initialCache?.html || '',
  });
  const loadSeqRef = useRef(0);

  useEffect(() => {
    if (!urlNovelKey && novelKey) {
      navigate(`/reader/${novelKey}`, { replace: true });
    }
  }, [urlNovelKey, novelKey, navigate]);

  const navigateToChapter = useCallback(
    (chapterObj, replace = true) => {
      if (!chapterObj) return;
      const slug = getChapterSlug(chapterObj);
      navigate(`/reader/${novelKey}/${encodeURIComponent(slug)}`, { replace });
    },
    [navigate, novelKey]
  );

  // Sync URL chapterSlug changes with loaded chaptersData without re-fetching metadata
  useEffect(() => {
    if (!chaptersData?.chapters?.length) return;
    if (chapterSlug) {
      const matched = findChapterBySlug(chaptersData.chapters, chapterSlug);
      if (matched) {
        setCurrentChapter((prev) => (prev === matched.chapter ? prev : matched.chapter));
      } else {
        const fallback = chaptersData.chapters[0];
        setCurrentChapter(fallback.chapter);
        navigateToChapter(fallback, true);
      }
    }
  }, [chapterSlug, chaptersData, navigateToChapter]);

  // Load work metadata once per novelKey (or explicit retry)
  useEffect(() => {
    let cancelled = false;
    const cachedSyncData = retryToken === 0 ? getCachedChaptersDataSync(novelKey) : null;

    if (cachedSyncData) {
      const ch = pickInitialChapter(cachedSyncData, chapterSlugRef.current, bookType, novelKey);
      const cachedMd = ch ? getCachedChapterContentSync(ch.url, ch.filename, novelKey) : null;
      const savedSync = getReadingProgress()[novelKey];
      setVisitedChapters(savedSync?.visitedChapters || []);
      setChaptersData(cachedSyncData);
      document.title = `${cachedSyncData.novel_title} — mockpoet`;
      if (ch) {
        setCurrentChapter(ch.chapter);
        if (cachedMd) {
          const parsedHtml = parseMarkdown(cachedMd, bookType);
          loadedChapterRef.current = { key: `${novelKey}:${ch.chapter}`, content: parsedHtml };
          setChapterContent(parsedHtml);
          setLoading(false);
        }
        if (!chapterSlugRef.current) {
          navigateToChapter(ch, true);
        }
      } else {
        setLoading(false);
      }
      return () => {
        cancelled = true;
      };
    }

    setChaptersData(null);
    setCurrentChapter(null);
    setChapterContent('');
    loadedChapterRef.current = { key: '', content: '' };

    async function loadChaptersData() {
      try {
        setLoading(true);
        setError(null);
        const data = await fetchChaptersData(novelKey);
        if (cancelled) return;

        const saved = getReadingProgress()[novelKey];
        if (saved?.visitedChapters) {
          setVisitedChapters(saved.visitedChapters);
        } else {
          setVisitedChapters([]);
        }

        const selectedChapter = pickInitialChapter(data, chapterSlugRef.current, bookType, novelKey);

        setChaptersData(data);
        document.title = `${data.novel_title} — mockpoet`;

        if (selectedChapter) {
          setCurrentChapter(selectedChapter.chapter);
          if (!chapterSlugRef.current) {
            navigateToChapter(selectedChapter, true);
          }
        } else {
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Unable to open this collection.');
          setLoading(false);
        }
      }
    }

    loadChaptersData();
    return () => {
      cancelled = true;
    };
  }, [novelKey, bookType, navigateToChapter, retryToken]);

  useEffect(() => {
    const handleToggle = () => setIsMenuOpen((prev) => !prev);
    window.addEventListener('toggleChapterList', handleToggle);
    return () => window.removeEventListener('toggleChapterList', handleToggle);
  }, []);

  useEffect(() => {
    document.body.classList.toggle('reader-zen-mode', isFocusMode);
    return () => {
      document.body.classList.remove('reader-zen-mode');
    };
  }, [isFocusMode]);

  // Load current entry markdown & record reading progress safely with sequence guard
  useEffect(() => {
    if (!chaptersData || !chaptersData.chapters?.length || currentChapter == null) return undefined;

    let cancelled = false;
    const reqSeq = ++loadSeqRef.current;

    async function loadChapter() {
      const chapterData =
        chaptersData.chapters.find((ch) => ch.chapter === currentChapter) ||
        chaptersData.chapters[0];

      if (!chapterData) {
        if (!cancelled && reqSeq === loadSeqRef.current) {
          setError('Entry not found');
          setLoading(false);
        }
        return;
      }

      const targetKey = `${novelKey}:${chapterData.chapter}`;
      const alreadyDisplayed =
        loadedChapterRef.current.key === targetKey && Boolean(loadedChapterRef.current.content);
      const syncMd = !alreadyDisplayed
        ? getCachedChapterContentSync(chapterData.url, chapterData.filename, novelKey)
        : null;

      try {
        if (syncMd) {
          const cachedHtml = parseMarkdown(syncMd, bookType);
          loadedChapterRef.current = { key: targetKey, content: cachedHtml };
          setChapterContent(cachedHtml);
          setLoading(false);
        } else if (!alreadyDisplayed) {
          setLoading(true);
        }
        setError(null);

        const content = syncMd || (await fetchChapterContent(
          chapterData.url,
          chapterData.filename,
          novelKey,
          chapterData.bundle || null
        ));
        if (cancelled || reqSeq !== loadSeqRef.current) return;
        primeEntryTextCache(novelKey, chapterData, content);

        const html = parseMarkdown(content, bookType);
        loadedChapterRef.current = { key: targetKey, content: html };
        setChapterContent(html);
        setError(null);

        recordReadingProgress({
          novelKey,
          bookTitle: chaptersData.novel_title,
          chapterNum: chapterData.chapter,
          chapterName: chapterData.chapter_name || `Entry ${chapterData.chapter}`,
          bookType,
          totalChapters: chaptersData.total_chapters,
        });
        const updatedProgress = getReadingProgress()[novelKey];
        if (updatedProgress?.visitedChapters) {
          setVisitedChapters([...updatedProgress.visitedChapters]);
        }

        setLoading(false);

        // Quietly warm up next entry for instant page turns
        const idx = chaptersData.chapters.findIndex((ch) => ch.chapter === chapterData.chapter);
        const upcoming = idx >= 0 ? chaptersData.chapters[idx + 1] : null;
        if (upcoming && (upcoming.url || upcoming.filename)) {
          fetchChapterContent(
            upcoming.url,
            upcoming.filename,
            novelKey,
            upcoming.bundle || null
          ).catch(() => {});
        }
      } catch (err) {
        if (cancelled || reqSeq !== loadSeqRef.current) return;
        // Never tear down an entry that is already open on screen unless user explicitly switched away
        if (loadedChapterRef.current.key === targetKey && loadedChapterRef.current.content) {
          setLoading(false);
          return;
        }
        setChapterContent('');
        setError(err.message || 'Unable to load this entry right now.');
        setLoading(false);
      }
    }

    loadChapter();
    return () => {
      cancelled = true;
    };
  }, [currentChapter, chaptersData, novelKey, bookType, retryToken]);

  const handleRetry = useCallback(() => {
    setError(null);
    setRetryToken((prev) => prev + 1);
  }, []);

  const handleChapterSelect = useCallback(
    (chapterNum) => {
      setCurrentChapter(chapterNum);
      if (chaptersData) {
        const chapter = chaptersData.chapters.find((ch) => ch.chapter === chapterNum);
        if (chapter) {
          navigateToChapter(chapter, false);
        }
      }
    },
    [chaptersData, navigateToChapter]
  );

  const handleRandomChapter = useCallback(() => {
    if (!chaptersData || chaptersData.chapters.length <= 1) return;
    const candidates = chaptersData.chapters.filter((ch) => ch.chapter !== currentChapter);
    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    if (picked) {
      handleChapterSelect(picked.chapter);
    }
  }, [chaptersData, currentChapter, handleChapterSelect]);

  const activeChapterNum = currentChapter ?? chaptersData?.chapters?.[0]?.chapter ?? 1;
  const currentIndex = chaptersData
    ? chaptersData.chapters.findIndex((ch) => ch.chapter === activeChapterNum)
    : -1;
  const prevChapterObj = currentIndex > 0 ? chaptersData.chapters[currentIndex - 1] : null;
  const nextChapterObj =
    chaptersData && currentIndex >= 0 && currentIndex < chaptersData.chapters.length - 1
      ? chaptersData.chapters[currentIndex + 1]
      : null;

  const formatTitle = (chapterData, fallbackNum) => {
    const isChapterBook = bookType === 'novel' || bookType === 'non_fiction';
    if (chapterData?.chapter_name) {
      if (isChapterBook) {
        return `Chapter ${chapterData.chapter}: ${chapterData.chapter_name}`;
      }
      return chapterData.chapter_name;
    }
    if (bookType === 'drama') return `Scene ${fallbackNum}`;
    return isChapterBook ? `Chapter ${fallbackNum}` : `Entry ${fallbackNum}`;
  };

  if (!chaptersData && loading) {
    return (
      <div className="reader-layout">
        <ChapterContent title="Loading..." loading={true} />
      </div>
    );
  }

  if (error && !chaptersData) {
    return (
      <div className="reader-layout">
        <ChapterContent title="Error" error={error} onRetry={handleRetry} />
      </div>
    );
  }

  const currentMeta =
    chaptersData?.chapters.find((ch) => ch.chapter === activeChapterNum) || null;

  const getAllChaptersForDownload = async () => {
    if (!chaptersData) return [];
    const results = [];
    const batchSize = 8;

    for (let i = 0; i < chaptersData.chapters.length; i += batchSize) {
      const batch = chaptersData.chapters.slice(i, i + batchSize);
      const batchResults = await Promise.all(
        batch.map(async (chapter) => {
          try {
            const content = await fetchChapterContent(
              chapter.url,
              chapter.filename,
              novelKey,
              chapter.bundle || null
            );
            const html = parseMarkdown(content, bookType);
            return {
              title: formatTitle(chapter, chapter.chapter),
              content: html,
              publishedDate: chapter.published_date || null,
            };
          } catch (err) {
            console.error(`Failed to load entry ${chapter.chapter}:`, err);
            return null;
          }
        })
      );
      results.push(...batchResults.filter(Boolean));
    }
    return results;
  };

  return (
    <div className={`reader-layout ${isFocusMode ? 'focus-mode' : ''}`}>
      <ChapterList
        novelKey={novelKey}
        chapters={chaptersData?.chapters || []}
        currentChapter={activeChapterNum}
        onChapterSelect={handleChapterSelect}
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        bookType={bookType}
        bookTitle={chaptersData?.novel_title}
        allChaptersData={chaptersData ? getAllChaptersForDownload : null}
        visitedChapters={visitedChapters}
        onSelectRandom={handleRandomChapter}
      />

      <ChapterContent
        novelKey={novelKey}
        bookTitle={chaptersData?.novel_title || ''}
        bookType={bookType}
        chapterNum={activeChapterNum}
        totalChapters={chaptersData?.total_chapters || chaptersData?.chapters?.length || 1}
        currentPosition={currentIndex >= 0 ? currentIndex + 1 : 1}
        chapterMeta={currentMeta}
        title={formatTitle(currentMeta, activeChapterNum)}
        content={chapterContent}
        loading={loading}
        error={error}
        onRetry={handleRetry}
        isLastChapter={Boolean(
          chaptersData &&
            currentIndex >= 0 &&
            (currentIndex === chaptersData.chapters.length - 1 ||
              activeChapterNum === chaptersData.total_chapters)
        )}
        isBookComplete={Boolean(chaptersData?.completed)}
        publishedDate={currentMeta?.published_date || null}
        hasPrev={Boolean(prevChapterObj)}
        hasNext={Boolean(nextChapterObj)}
        prevTitle={prevChapterObj ? formatTitle(prevChapterObj, prevChapterObj.chapter) : ''}
        nextTitle={nextChapterObj ? formatTitle(nextChapterObj, nextChapterObj.chapter) : ''}
        onPrev={() => prevChapterObj && handleChapterSelect(prevChapterObj.chapter)}
        onNext={() => nextChapterObj && handleChapterSelect(nextChapterObj.chapter)}
        onRandomChapter={chaptersData?.chapters?.length > 1 ? handleRandomChapter : null}
        onOpenContents={() => setIsMenuOpen(true)}
        allChaptersData={chaptersData ? getAllChaptersForDownload : null}
        isFocusMode={isFocusMode}
        onToggleFocus={() => setIsFocusMode((prev) => !prev)}
        user={user}
        onOpenSettings={onOpenSettings}
      />
    </div>
  );
}
