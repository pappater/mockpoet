import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { fetchChaptersData, fetchChapterContent, parseMarkdown, getTextStats } from '../services/api';
import { getChapterSlug } from '../utils/slugify';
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
  const navigate = useNavigate();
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

  const gistCollectionUrl = catalog?.gist_id
    ? `https://gist.github.com/${catalog.gist_id}`
    : null;

  return (
    <main className="hourly-container">
      <div className="hourly-wire-bar">
        <div className="hourly-wire-status">
          <span className="hourly-live-dot" aria-hidden="true" />
          <span className="hourly-wire-name">Hourly Ink</span>
          <span className="hourly-sep" aria-hidden="true">·</span>
          <span className="hourly-countdown">Next poem in {formatCountdown(secondsLeft)}</span>
        </div>

        <div className="hourly-wire-actions">
          <button
            type="button"
            className="hourly-text-btn"
            onClick={loadCatalog}
            disabled={loading}
          >
            {loading ? 'Checking…' : 'Refresh'}
          </button>
          {gistCollectionUrl && (
            <a
              href={gistCollectionUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hourly-text-btn"
            >
              Gist ↗
            </a>
          )}
        </div>
      </div>

      {loading && !catalog && (
        <section className="hourly-empty-card">
          <p className="hourly-muted">Checking the wire…</p>
        </section>
      )}

      {error && !catalog && (
        <section className="hourly-empty-card">
          <p className="hourly-error">{error}</p>
          <button type="button" className="hourly-btn-primary" onClick={loadCatalog}>
            Try again
          </button>
        </section>
      )}

      {!loading && !error && chaptersNewestFirst.length === 0 && (
        <section className="hourly-empty-card">
          <div className="hourly-meta-line">
            <span>Dispatch #001</span>
            <span aria-hidden="true">·</span>
            <span>Arrives at the top of the hour</span>
          </div>
          <h1 className="hourly-title">Fresh ink on the hour.</h1>
          <p className="hourly-empty-copy">
            Every hour, a new poem is written for Tumblr, archived to GitHub Gist, and
            posted right here for a quiet check-in. The first edition lands when the next
            hour turns.
          </p>
          <div className="hourly-action-row">
            <a
              href="https://mockpoet.tumblr.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="hourly-btn-primary"
            >
              Visit @mockpoet on Tumblr ↗
            </a>
            <Link to="/" className="hourly-btn-secondary">
              ← Back to Library
            </Link>
          </div>
        </section>
      )}

      {selectedEntry && (
        <article className="hourly-stage">
          <header className="hourly-poem-header">
            <div className="hourly-meta-line">
              <span>#{String(selectedEntry.chapter).padStart(3, '0')}</span>
              {selectedEntry.poetry_type && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{selectedEntry.poetry_type}</span>
                </>
              )}
              {selectedEntry.published_date && (
                <>
                  <span aria-hidden="true">·</span>
                  <time title={selectedEntry.published_date}>
                    {formatRelativeTime(selectedEntry.published_date)}
                  </time>
                </>
              )}
              {stats.words > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{stats.words} words</span>
                </>
              )}
            </div>
            <h1 className="hourly-title">{selectedEntry.chapter_name}</h1>
          </header>

          {loadingPoem ? (
            <p className="hourly-muted">Unfolding poem…</p>
          ) : (
            <div
              className="hourly-poem-body"
              dangerouslySetInnerHTML={{ __html: poemHtml }}
            />
          )}

          <footer className="hourly-poem-footer">
            <div className="hourly-action-row">
              <button
                type="button"
                className="hourly-text-btn"
                onClick={handleCopy}
                disabled={!poemPlain}
              >
                {copied ? 'Copied' : 'Copy poem'}
              </button>
              <a
                href={selectedEntry.tumblr_url || 'https://mockpoet.tumblr.com/'}
                target="_blank"
                rel="noopener noreferrer"
                className="hourly-text-btn"
              >
                Tumblr ↗
              </a>
              {selectedEntry.gist_url && (
                <a
                  href={selectedEntry.gist_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hourly-text-btn"
                >
                  Source Gist ↗
                </a>
              )}
              <button
                type="button"
                className="hourly-text-btn"
                onClick={() => {
                  sessionStorage.setItem('selectedNovel', 'hourly_ink');
                  navigate(`/reader/hourly_ink/${getChapterSlug(selectedEntry)}`);
                }}
              >
                Open in reader →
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
          </footer>
        </article>
      )}

      {chaptersNewestFirst.length > 0 && (
        <section className="hourly-archive" aria-label="Hourly poem archive">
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
