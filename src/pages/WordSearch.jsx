import { useState, useEffect, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import WordSearchGame from '../components/WordSearchGame';
import {
  buildDailyWordSearchCatalog,
  loadEnrichedWordSearchCatalog,
} from '../services/wordSearchCatalogService';
import {
  WORD_SEARCH_PROGRESS_EVENT,
  getCachedWordSearchProgress,
  loadAllWordSearchProgressFromFirestore,
  mergeWordSearchProgressMaps,
} from '../services/firestoreService';
import { computeWordSearchStreak } from '../utils/wordSearchGenerator';
import './WordSearch.css';

const FILTER_OPTIONS = [
  { key: 'all', label: 'All' },
  { key: 'unsolved', label: 'Unsolved' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'solved', label: 'Solved' },
];

const LOCAL_GUEST_KEY = 'mockpoet_word_search_guest_v1';

function readGuestProgressMap() {
  try {
    const raw = localStorage.getItem(LOCAL_GUEST_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function formatShortTime(totalSec) {
  const sec = Math.max(0, Math.floor(Number(totalSec) || 0));
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export default function WordSearch({ user = null, authReady = true, onOpenSettings = null }) {
  const { puzzleDate } = useParams();
  const navigate = useNavigate();

  const [puzzles, setPuzzles] = useState(() => buildDailyWordSearchCatalog());
  const [progressMap, setProgressMap] = useState(() =>
    user?.uid ? getCachedWordSearchProgress(user) : readGuestProgressMap()
  );
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    let cancelled = false;
    loadEnrichedWordSearchCatalog()
      .then((enriched) => {
        if (!cancelled && Array.isArray(enriched) && enriched.length) {
          setPuzzles(enriched);
        }
      })
      .catch(() => {
        // Fallback deterministic catalog already rendered immediately
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const uid = user?.uid;

    if (!uid) {
      if (authReady) {
        setProgressMap(readGuestProgressMap());
      }
      return undefined;
    }

    const immediateCached = getCachedWordSearchProgress(user);
    setProgressMap((prev) => mergeWordSearchProgressMaps(prev, immediateCached));

    if (authReady || !user?.isCachedHint) {
      loadAllWordSearchProgressFromFirestore(user)
        .then((map) => {
          if (!cancelled && map) {
            setProgressMap((prev) => mergeWordSearchProgressMaps(map, prev));
          }
        })
        .catch(() => {
          // Error surfaced cleanly via firestoreService
        });
    }

    return () => {
      cancelled = true;
    };
  }, [user, authReady]);

  useEffect(() => {
    const onProgressChanged = (evt) => {
      const eventUid = evt?.detail?.uid || null;
      const eventMap = evt?.detail?.map;
      if (!eventMap) return;
      if (!user?.uid && !eventUid) {
        setProgressMap((prev) => mergeWordSearchProgressMaps(eventMap, prev));
      } else if (user?.uid && eventUid === user.uid) {
        setProgressMap((prev) => mergeWordSearchProgressMaps(eventMap, prev));
      }
    };
    window.addEventListener(WORD_SEARCH_PROGRESS_EVENT, onProgressChanged);
    return () => window.removeEventListener(WORD_SEARCH_PROGRESS_EVENT, onProgressChanged);
  }, [user?.uid]);

  const puzzleDates = useMemo(() => puzzles.map((p) => p.date), [puzzles]);

  const activeIndex = useMemo(() => {
    if (!puzzles.length) return -1;
    if (puzzleDate) {
      const idx = puzzles.findIndex((p) => p.date === puzzleDate);
      if (idx !== -1) return idx;
    }
    return 0;
  }, [puzzles, puzzleDate]);

  const activePuzzle = activeIndex >= 0 ? puzzles[activeIndex] : null;

  useEffect(() => {
    if (activePuzzle) {
      document.title = `Word Search #${activePuzzle.puzzleNumber} (${activePuzzle.date}) — mockpoet`;
    } else {
      document.title = 'Word Search — mockpoet';
    }
  }, [activePuzzle]);

  const selectPuzzle = (targetDate) => {
    navigate(`/word-search/${targetDate}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOlder = () => {
    if (activeIndex >= 0 && activeIndex < puzzles.length - 1) {
      selectPuzzle(puzzles[activeIndex + 1].date);
    }
  };

  const handleNewer = () => {
    if (activeIndex > 0) {
      selectPuzzle(puzzles[activeIndex - 1].date);
    }
  };

  const handleProgressUpdated = (dateStr, payload) => {
    setProgressMap((prev) => ({
      ...prev,
      [dateStr]: payload,
    }));
  };

  const { solvedCount, streak } = useMemo(
    () => computeWordSearchStreak(progressMap, puzzleDates),
    [progressMap, puzzleDates]
  );

  const inProgressCount = useMemo(() => {
    let count = 0;
    for (const p of puzzles) {
      const entry = progressMap?.[p.date];
      if (entry && !entry.completed && (entry.foundWords?.length || 0) > 0) {
        count += 1;
      }
    }
    return count;
  }, [puzzles, progressMap]);

  const filteredPuzzles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return puzzles.filter((p) => {
      const entry = progressMap?.[p.date];
      const isSolved = Boolean(entry?.completed);
      const isPartial = Boolean(!isSolved && (entry?.foundWords?.length || 0) > 0);

      if (statusFilter === 'solved' && !isSolved) return false;
      if (statusFilter === 'in_progress' && !isPartial) return false;
      if (statusFilter === 'unsolved' && isSolved) return false;

      if (!q) return true;
      return (
        p.theme.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.date.includes(q) ||
        String(p.puzzleNumber).includes(q) ||
        p.words.some((w) => w.toLowerCase().includes(q))
      );
    });
  }, [puzzles, progressMap, statusFilter, searchQuery]);

  return (
    <main className="ws-page">
      <div className="ws-page-shell">
        <header className="ws-page-header">
          <div className="ws-page-intro">
            <h1 className="ws-page-title">Daily Word Search</h1>
            <p className="ws-page-subtitle">
              {puzzles.length} daily literary puzzles with a fresh board added every day.
              {user
                ? ' Progress and streak sync automatically to your account.'
                : ' Sign in to save solved boards and streaks across devices.'}
            </p>
          </div>

          <div className="ws-page-auth-box">
            {user ? (
              <span className="ws-auth-synced">
                Signed in &middot; {user.email || 'Account synced'}
              </span>
            ) : (
              onOpenSettings && (
                <button
                  type="button"
                  className="ws-auth-signin-btn"
                  onClick={onOpenSettings}
                >
                  Sign in to save progress
                </button>
              )
            )}
          </div>
        </header>

        <section className="ws-summary-strip" aria-label="Word Search progress summary">
          <div className="ws-summary-cell">
            <span className="ws-summary-label">Puzzles</span>
            <strong className="ws-summary-val">{puzzles.length}</strong>
          </div>
          <div className="ws-summary-cell">
            <span className="ws-summary-label">Solved</span>
            <strong className="ws-summary-val">
              {solvedCount} / {puzzles.length}
            </strong>
          </div>
          <div className="ws-summary-cell">
            <span className="ws-summary-label">In Progress</span>
            <strong className="ws-summary-val">{inProgressCount}</strong>
          </div>
          <div className="ws-summary-cell">
            <span className="ws-summary-label">Daily Streak</span>
            <strong className="ws-summary-val">{streak}d</strong>
          </div>
        </section>

        {activePuzzle && (
          <>
            <div className="ws-edition-toolbar" aria-label="Puzzle date navigation">
              <div className="ws-edition-label">
                <span>Puzzle #{activePuzzle.puzzleNumber}</span>
                <span aria-hidden="true">&middot;</span>
                <span>{activePuzzle.isToday ? `Today (${activePuzzle.date})` : activePuzzle.dateLabel}</span>
                <span aria-hidden="true">&middot;</span>
                <span>{activePuzzle.category}</span>
              </div>

              <div className="ws-edition-actions">
                <button
                  type="button"
                  className="ws-nav-btn"
                  onClick={handleOlder}
                  disabled={activeIndex < 0 || activeIndex >= puzzles.length - 1}
                >
                  &larr; Previous puzzle
                </button>

                <select
                  className="ws-nav-select"
                  aria-label="Choose Word Search date"
                  value={activePuzzle.date}
                  onChange={(e) => selectPuzzle(e.target.value)}
                >
                  {puzzles.map((p) => (
                    <option key={p.date} value={p.date}>
                      #{p.puzzleNumber} · {p.date}{p.isToday ? ' (Today)' : ''}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  className="ws-nav-btn"
                  onClick={handleNewer}
                  disabled={activeIndex <= 0}
                >
                  Next puzzle &rarr;
                </button>
              </div>
            </div>

            <WordSearchGame
              issueDate={activePuzzle.date}
              themeTitle={activePuzzle.theme}
              targetWords={activePuzzle.words}
              wordMeanings={activePuzzle.wordMeanings}
              user={user}
              onOpenSettings={onOpenSettings}
              progressMap={progressMap}
              onProgressUpdated={handleProgressUpdated}
              issueDates={puzzleDates}
            />
          </>
        )}

        <section className="ws-archive-section" aria-label="All Daily Word Search Puzzles">
          <div className="ws-archive-top">
            <div>
              <h2 className="ws-archive-heading">
                Puzzle Archive ({puzzles.length} Days)
              </h2>
              <p className="ws-archive-sub">
                Select any date to play or resume. A new edition unlocks automatically each calendar day.
              </p>
            </div>

            <div className="ws-archive-controls">
              <div className="ws-filter-tabs" role="tablist" aria-label="Filter puzzles by status">
                {FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    role="tab"
                    aria-selected={statusFilter === opt.key}
                    className={`ws-filter-tab ${statusFilter === opt.key ? 'active' : ''}`}
                    onClick={() => setStatusFilter(opt.key)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search theme, date, or word…"
                aria-label="Search Word Search puzzles"
                className="ws-archive-search"
              />
            </div>
          </div>

          {filteredPuzzles.length === 0 ? (
            <div className="ws-archive-empty">
              <p>No puzzles match your current filter.</p>
              <button
                type="button"
                className="ws-auth-signin-btn"
                onClick={() => {
                  setStatusFilter('all');
                  setSearchQuery('');
                }}
              >
                Show all {puzzles.length} puzzles
              </button>
            </div>
          ) : (
            <div className="ws-archive-grid">
              {filteredPuzzles.map((puz) => {
                const entry = progressMap?.[puz.date];
                const foundCount = entry?.foundWords?.length || 0;
                const total = entry?.totalWords || puz.words.length;
                const solved = Boolean(entry?.completed);
                const isSelected = puz.date === activePuzzle?.date;

                let statusLabel = 'Unplayed';
                if (solved) {
                  statusLabel = `Solved · ${formatShortTime(entry?.elapsedSeconds)}`;
                } else if (foundCount > 0) {
                  statusLabel = `${foundCount} / ${total} words`;
                }

                return (
                  <button
                    key={puz.date}
                    type="button"
                    onClick={() => selectPuzzle(puz.date)}
                    className={`ws-archive-card ${isSelected ? 'is-active' : ''} ${solved ? 'is-solved' : ''}`}
                    aria-current={isSelected ? 'date' : undefined}
                  >
                    <div className="ws-card-meta">
                      <span className="ws-card-num">#{puz.puzzleNumber}</span>
                      <span className="ws-card-date">
                        {puz.isToday ? 'Today' : puz.date}
                      </span>
                      <span className="ws-card-cat">{puz.category}</span>
                    </div>
                    <strong className="ws-card-theme">{puz.theme}</strong>
                    <div className="ws-card-footer">
                      <span className="ws-card-status">{statusLabel}</span>
                      <span className="ws-card-cta">{isSelected ? 'Active' : 'Play →'}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
