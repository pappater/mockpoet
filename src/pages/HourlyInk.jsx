import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { fetchChaptersData, fetchChapterContent, parseMarkdown, getTextStats } from '../services/api';
import './HourlyInk.css';

function getSecondsToNextHour() {
  const now = new Date();
  const nextHour = new Date(now);
  nextHour.setUTCHours(now.getUTCHours() + 1, 0, 0, 0);
  return Math.max(0, Math.floor((nextHour.getTime() - now.getTime()) / 1000));
}

function formatCountdown(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

function parseUtcDate(dateStr) {
  if (!dateStr) return null;
  const normalized = dateStr.replace(' UTC', 'Z').replace(' ', 'T');
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatRelativeTime(dateStr) {
  const parsed = parseUtcDate(dateStr);
  if (!parsed) return dateStr || '';
  const diffMs = Date.now() - parsed.getTime();
  if (diffMs < 0) return 'Just now';
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function extractPlainBody(markdown) {
  if (!markdown) return '';
  return markdown
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^# .*$/m, '')
    .trim();
}

export default function HourlyInk() {
  const [catalog, setCatalog] = useState(null);
  const [selectedNum, setSelectedNum] = useState(null);
  const [poemHtml, setPoemHtml] = useState('');
  const [poemPlain, setPoemPlain] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingPoem, setLoadingPoem] = useState(false);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(() => getSecondsToNextHour());

  useEffect(() => {
    document.title = 'Hourly Ink — mockpoet';
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsLeft(getSecondsToNextHour());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const loadCatalog = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchChaptersData('hourly_ink');
      setCatalog(data);
      const list = Array.isArray(data?.chapters) ? data.chapters : [];
      if (list.length > 0) {
        setSelectedNum((prev) => {
          if (prev && list.some((c) => c.chapter === prev)) return prev;
          return list[list.length - 1].chapter;
        });
      }
    } catch (err) {
      setError(err.message || 'Unable to load Hourly Ink');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const chaptersNewestFirst = useMemo(() => {
    const list = Array.isArray(catalog?.chapters) ? catalog.chapters : [];
    return [...list].reverse();
  }, [catalog]);

  const selectedEntry = useMemo(() => {
    if (!chaptersNewestFirst.length) return null;
    return (
      chaptersNewestFirst.find((ch) => ch.chapter === selectedNum) ||
      chaptersNewestFirst[0]
    );
  }, [chaptersNewestFirst, selectedNum]);

  useEffect(() => {
    let cancelled = false;
    async function loadSelectedPoem() {
      if (!selectedEntry) {
        setPoemHtml('');
        setPoemPlain('');
        return;
      }
      try {
        setLoadingPoem(true);
        const raw = await fetchChapterContent(
          selectedEntry.url,
          selectedEntry.filename,
          'hourly_ink'
        );
        if (cancelled) return;
        setPoemPlain(extractPlainBody(raw));
        setPoemHtml(parseMarkdown(raw, 'poems'));
      } catch {
        if (!cancelled) {
          setPoemPlain('');
          setPoemHtml('<p>Unable to load this poem right now.</p>');
        }
      } finally {
        if (!cancelled) setLoadingPoem(false);
      }
    }
    loadSelectedPoem();
    return () => {
      cancelled = true;
    };
  }, [selectedEntry]);

  const selectedIndexNewestFirst = useMemo(() => {
    if (!selectedEntry) return -1;
    return chaptersNewestFirst.findIndex((c) => c.chapter === selectedEntry.chapter);
  }, [chaptersNewestFirst, selectedEntry]);

  const newerEntry =
    selectedIndexNewestFirst > 0 ? chaptersNewestFirst[selectedIndexNewestFirst - 1] : null;
  const olderEntry =
    selectedIndexNewestFirst >= 0 && selectedIndexNewestFirst < chaptersNewestFirst.length - 1
      ? chaptersNewestFirst[selectedIndexNewestFirst + 1]
      : null;

  const stats = useMemo(() => getTextStats(poemPlain), [poemPlain]);

  const handleCopy = async () => {
    if (!selectedEntry || !poemPlain) return;
    const text = `${selectedEntry.chapter_name}\n\n${poemPlain}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleSelectEntry = (entry) => {
    setSelectedNum(entry.chapter);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <main className="hourly-reader-page">
      {loading && !catalog && (
        <section className="hourly-reader-sheet">
          <p className="hourly-muted">Opening latest poem…</p>
        </section>
      )}

      {error && !catalog && (
        <section className="hourly-reader-sheet">
          <p className="hourly-error">{error}</p>
          <button type="button" className="hourly-btn-primary" onClick={loadCatalog}>
            Try again
          </button>
        </section>
      )}

      {!loading && !error && chaptersNewestFirst.length === 0 && (
        <section className="hourly-reader-sheet">
          <h1 className="hourly-reader-title">Fresh ink on the hour.</h1>
          <p className="hourly-empty-copy">
            A new poem arrives here every hour. Check back when the clock turns.
          </p>
          <div className="hourly-action-row">
            <button type="button" className="hourly-btn-primary" onClick={loadCatalog}>
              Check now
            </button>
            <Link to="/" className="hourly-btn-secondary">
              ← Back to Library
            </Link>
          </div>
          <p className="hourly-bottom-meta">
            Next poem in {formatCountdown(secondsLeft)}
          </p>
        </section>
      )}

      {selectedEntry && (
        <article className="hourly-reader-sheet">
          <header className="hourly-reader-header">
            <h1 className="hourly-reader-title">{selectedEntry.chapter_name}</h1>
          </header>

          {loadingPoem ? (
            <p className="hourly-muted">Unfolding poem…</p>
          ) : (
            <div
              className="hourly-reader-body"
              dangerouslySetInnerHTML={{ __html: poemHtml }}
            />
          )}

          <footer className="hourly-reader-footer">
            <div className="hourly-footer-controls">
              <div className="hourly-action-row">
                <button
                  type="button"
                  className="hourly-text-btn"
                  onClick={handleCopy}
                  disabled={!poemPlain}
                >
                  {copied ? 'Copied' : 'Copy poem'}
                </button>
                <button
                  type="button"
                  className="hourly-text-btn"
                  onClick={loadCatalog}
                  disabled={loading}
                >
                  {loading ? 'Checking…' : 'Refresh'}
                </button>
              </div>

              {(newerEntry || olderEntry) && (
                <div className="hourly-step-nav">
                  <button
                    type="button"
                    className="hourly-step-btn"
                    disabled={!newerEntry}
                    onClick={() => newerEntry && handleSelectEntry(newerEntry)}
                  >
                    ← Newer
                  </button>
                  <button
                    type="button"
                    className="hourly-step-btn"
                    disabled={!olderEntry}
                    onClick={() => olderEntry && handleSelectEntry(olderEntry)}
                  >
                    Earlier →
                  </button>
                </div>
              )}
            </div>

            <div className="hourly-bottom-meta">
              <span className="hourly-live-dot" aria-hidden="true" />
              <span>#{String(selectedEntry.chapter).padStart(3, '0')}</span>
              {selectedEntry.poetry_type && (
                <>
                  <span className="hourly-sep" aria-hidden="true">·</span>
                  <span>{selectedEntry.poetry_type}</span>
                </>
              )}
              {selectedEntry.published_date && (
                <>
                  <span className="hourly-sep" aria-hidden="true">·</span>
                  <time title={selectedEntry.published_date}>
                    {formatRelativeTime(selectedEntry.published_date)}
                  </time>
                </>
              )}
              {stats.words > 0 && (
                <>
                  <span className="hourly-sep" aria-hidden="true">·</span>
                  <span>{stats.words} words</span>
                </>
              )}
              <span className="hourly-sep" aria-hidden="true">·</span>
              <span className="hourly-countdown">Next poem in {formatCountdown(secondsLeft)}</span>
            </div>
          </footer>
        </article>
      )}

      {chaptersNewestFirst.length > 0 && (
        <section className="hourly-archive" aria-label="Recent dispatches">
          <div className="hourly-archive-header">
            <h2 className="hourly-archive-title">Recent Dispatches</h2>
            <span className="hourly-archive-count">
              {chaptersNewestFirst.length} {chaptersNewestFirst.length === 1 ? 'poem' : 'poems'}
            </span>
          </div>

          <div className="hourly-archive-list">
            {chaptersNewestFirst.map((entry) => {
              const isActive = selectedEntry?.chapter === entry.chapter;
              return (
                <button
                  key={entry.chapter}
                  type="button"
                  className={`hourly-archive-row ${isActive ? 'active' : ''}`}
                  onClick={() => handleSelectEntry(entry)}
                >
                  <div className="hourly-archive-main">
                    <span className="hourly-archive-num">
                      #{String(entry.chapter).padStart(3, '0')}
                    </span>
                    <span className="hourly-archive-name">{entry.chapter_name}</span>
                  </div>
                  <div className="hourly-archive-meta">
                    {entry.poetry_type && (
                      <span className="hourly-archive-form">{entry.poetry_type}</span>
                    )}
                    {entry.published_date && (
                      <span className="hourly-archive-time">
                        {formatRelativeTime(entry.published_date)}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </main>
  );
}
