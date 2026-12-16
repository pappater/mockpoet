import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import DigestSubscribeBar from '../components/DigestSubscribeBar';
import BitmapHalftone from '../components/BitmapHalftone';
import { fetchChaptersData, fetchChapterContent, parseMarkdown, getTextStats } from '../services/api';
import { getCachedEntryText, matchesQueryTerms, primeEntryTextCache, scanCollectionEntries } from '../services/searchService';
import './StrayInk.css';

const DISPATCH_PAGE_SIZE = 25;

function parseUtcDate(dateStr) {
  if (!dateStr) return null;
  const normalized = dateStr.replace(' UTC', 'Z').replace(' ', 'T');
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatDurationMinutes(minutes) {
  if (!Number.isFinite(minutes) || minutes <= 0) return '';
  if (minutes < 60) {
    return `${Math.max(1, Math.round(minutes))}m`;
  }
  const totalMinutes = Math.round(minutes);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours < 24) {
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
}

function formatCadenceLabel(minutes) {
  if (!Number.isFinite(minutes) || minutes <= 0) return 'Irregular cadence';
  if (minutes < 45) {
    return `Every ~${Math.max(1, Math.round(minutes))} minutes`;
  }
  if (minutes < 90) {
    return 'Roughly hourly';
  }
  if (minutes < 24 * 60) {
    const hours = Math.round((minutes / 60) * 2) / 2;
    const display = Number.isInteger(hours) ? String(hours) : hours.toFixed(1);
    return `Every ~${display} hours`;
  }
  const days = Math.round((minutes / (24 * 60)) * 2) / 2;
  const display = Number.isInteger(days) ? String(days) : days.toFixed(1);
  return days === 1 ? 'Roughly daily' : `Every ~${display} days`;
}

function computeDynamicCadence(chapters, catalogCadence, catalogFrequency) {
  const list = Array.isArray(chapters) ? chapters : [];
  const timestamps = list
    .map((entry) => parseUtcDate(entry.published_date))
    .filter(Boolean)
    .map((date) => date.getTime())
    .sort((a, b) => a - b);

  if (timestamps.length >= 2) {
    const gaps = [];
    for (let i = 1; i < timestamps.length; i += 1) {
      const diffMinutes = (timestamps[i] - timestamps[i - 1]) / 60000;
      if (diffMinutes >= 0) gaps.push(diffMinutes);
    }
    if (gaps.length > 0) {
      const recent = gaps.slice(-25).sort((a, b) => a - b);
      const mid = Math.floor(recent.length / 2);
      const medianRecent =
        recent.length % 2 === 1
          ? recent[mid]
          : (recent[mid - 1] + recent[mid]) / 2;
      const avgMinutes = gaps.reduce((sum, v) => sum + v, 0) / gaps.length;
      const lastGapMinutes = gaps[gaps.length - 1];
      return {
        label: formatCadenceLabel(medianRecent),
        avgMinutes,
        medianRecentMinutes: medianRecent,
        lastGapMinutes,
      };
    }
  }

  if (catalogCadence?.label) {
    return {
      label: catalogCadence.label,
      avgMinutes: catalogCadence.avg_minutes ?? null,
      medianRecentMinutes: catalogCadence.median_recent_minutes ?? null,
      lastGapMinutes: catalogCadence.last_gap_minutes ?? null,
    };
  }

  return {
    label: catalogFrequency || 'As the ink arrives',
    avgMinutes: null,
    medianRecentMinutes: null,
    lastGapMinutes: null,
  };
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
  return parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function extractPlainBody(markdown) {
  if (!markdown) return '';
  return markdown
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^# .*$/m, '')
    .trim();
}

export default function StrayInk({ user = null, onOpenSettings = null }) {
  const [catalog, setCatalog] = useState(null);
  const [selectedNum, setSelectedNum] = useState(null);
  const [poemHtml, setPoemHtml] = useState('');
  const [poemPlain, setPoemPlain] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingPoem, setLoadingPoem] = useState(false);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [contentVersion, setContentVersion] = useState(0);
  const [visibleCount, setVisibleCount] = useState(DISPATCH_PAGE_SIZE);

  useEffect(() => {
    document.title = 'Stray Ink — mockpoet';
  }, []);

  const loadCatalog = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchChaptersData('stray_ink');
      setCatalog(data);
      const list = Array.isArray(data?.chapters) ? data.chapters : [];
      if (list.length > 0) {
        setSelectedNum((prev) => {
          if (prev && list.some((c) => c.chapter === prev)) return prev;
          return list[list.length - 1].chapter;
        });
      }
    } catch (err) {
      setError(err.message || 'Unable to load Stray Ink');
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

  const cadence = useMemo(
    () =>
      computeDynamicCadence(
        catalog?.chapters,
        catalog?.cadence,
        catalog?.update_frequency
      ),
    [catalog]
  );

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
          'stray_ink',
          selectedEntry.bundle || null
        );
        if (cancelled) return;
        primeEntryTextCache('stray_ink', selectedEntry, raw);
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

  const selectedGapLabel = useMemo(() => {
    if (!selectedEntry || !olderEntry) return '';
    const curr = parseUtcDate(selectedEntry.published_date);
    const prev = parseUtcDate(olderEntry.published_date);
    if (!curr || !prev) return '';
    const diffMinutes = (curr.getTime() - prev.getTime()) / 60000;
    const formatted = formatDurationMinutes(diffMinutes);
    return formatted ? `${formatted} after previous` : '';
  }, [selectedEntry, olderEntry]);

  useEffect(() => {
    const q = searchQuery.trim();
    const chapters = catalog?.chapters;
    if (q.length < 3 || !Array.isArray(chapters) || chapters.length === 0) return undefined;

    const controller = new AbortController();
    const timer = setTimeout(() => {
      scanCollectionEntries({
        novelKey: 'stray_ink',
        chapters,
        maxEntries: 40,
        concurrency: 4,
        signal: controller.signal,
        onBatchComplete: () => {
          if (!controller.signal.aborted) {
            setContentVersion((v) => v + 1);
          }
        },
      }).then(() => {
        if (!controller.signal.aborted) {
          setContentVersion((v) => v + 1);
        }
      });
    }, 240);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, catalog]);

  const filteredDispatches = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return chaptersNewestFirst;
    void contentVersion;
    return chaptersNewestFirst.filter((entry) => {
      const meta = `${entry.chapter_name || ''} ${entry.poetry_type || ''} #${entry.chapter}`;
      if (matchesQueryTerms(meta, q)) return true;
      const body = getCachedEntryText('stray_ink', entry);
      return Boolean(body && matchesQueryTerms(body, q));
    });
  }, [chaptersNewestFirst, searchQuery, contentVersion]);

  const visibleDispatches = useMemo(
    () => filteredDispatches.slice(0, visibleCount),
    [filteredDispatches, visibleCount]
  );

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
    <main className="stray-reader-page">
      <div className="stray-swiss-masthead">
        <div className="stray-masthead-copy">
          <div className="checkerboard-header">
            <span className="checker-tile checker-tile--ink">STRAY INK</span>
            <span className="checker-tile">NOTEBOOK ARCHIVE</span>
            {chaptersNewestFirst.length > 0 && (
              <span className="checker-tile">{chaptersNewestFirst.length} DISPATCHES</span>
            )}
          </div>
          <p className="stray-masthead-cadence">SHORT VERSE DISPATCHES — READ LATEST OR BROWSE ARCHIVE</p>
        </div>

        <div className="stray-masthead-plate" aria-hidden="true">
          <BitmapHalftone
            variant="waves"
            width={180}
            height={64}
            cellSize={4}
            className="stray-masthead-canvas"
            ariaLabel="Animated monochrome wave illustration"
          />
        </div>
      </div>
      {loading && !catalog && (
        <section className="stray-reader-sheet">
          <p className="stray-muted">Opening latest poem…</p>
        </section>
      )}

      {error && !catalog && (
        <section className="stray-reader-sheet">
          <p className="stray-error">{error}</p>
          <button type="button" className="stray-btn-primary" onClick={loadCatalog}>
            Try again
          </button>
        </section>
      )}

      {!loading && !error && chaptersNewestFirst.length === 0 && (
        <section className="stray-reader-sheet">
          <h1 className="stray-reader-title">Poems as they arrive.</h1>
          <p className="stray-empty-copy">
            Dispatches gather here in their own time. Check back soon.
          </p>
          <div className="stray-action-row">
            <button type="button" className="stray-btn-primary" onClick={loadCatalog}>
              Check now
            </button>
            <Link to="/" className="stray-btn-secondary">
              ← Back to Library
            </Link>
          </div>
          <p className="stray-bottom-meta">
            <span>{cadence.label}</span>
          </p>
        </section>
      )}

      {selectedEntry && (
        <article key={selectedEntry.chapter} className="stray-reader-sheet stray-poem-enter">
          <header className="stray-reader-header">
            <h1 className="stray-reader-title">{selectedEntry.chapter_name}</h1>
          </header>

          {loadingPoem ? (
            <p className="stray-muted">Unfolding poem…</p>
          ) : (
            <div
              className="stray-reader-body"
              dangerouslySetInnerHTML={{ __html: poemHtml }}
            />
          )}

          <footer className="stray-reader-footer">
            <div className="stray-footer-controls">
              <div className="stray-action-row">
                <button
                  type="button"
                  className="stray-text-btn"
                  onClick={handleCopy}
                  disabled={!poemPlain}
                >
                  {copied ? 'Copied' : 'Copy poem'}
                </button>
                <button
                  type="button"
                  className="stray-text-btn"
                  onClick={loadCatalog}
                  disabled={loading}
                >
                  {loading ? 'Checking…' : 'Refresh'}
                </button>
              </div>

              {(newerEntry || olderEntry) && (
                <div className="stray-step-nav">
                  <button
                    type="button"
                    className="stray-step-btn"
                    disabled={!newerEntry}
                    onClick={() => newerEntry && handleSelectEntry(newerEntry)}
                  >
                    ← Newer
                  </button>
                  <button
                    type="button"
                    className="stray-step-btn"
                    disabled={!olderEntry}
                    onClick={() => olderEntry && handleSelectEntry(olderEntry)}
                  >
                    Earlier →
                  </button>
                </div>
              )}
            </div>

            <div className="stray-bottom-meta">
              <span>#{String(selectedEntry.chapter).padStart(3, '0')}</span>
              {selectedEntry.poetry_type && (
                <>
                  <span className="stray-sep" aria-hidden="true">·</span>
                  <span>{selectedEntry.poetry_type}</span>
                </>
              )}
              {selectedEntry.published_date && (
                <>
                  <span className="stray-sep" aria-hidden="true">·</span>
                  <time title={selectedEntry.published_date}>
                    {formatRelativeTime(selectedEntry.published_date)}
                  </time>
                </>
              )}
              {selectedGapLabel && (
                <>
                  <span className="stray-sep" aria-hidden="true">·</span>
                  <span>{selectedGapLabel}</span>
                </>
              )}
              {stats.words > 0 && (
                <>
                  <span className="stray-sep" aria-hidden="true">·</span>
                  <span>{stats.words} words</span>
                </>
              )}
              <span className="stray-sep" aria-hidden="true">·</span>
              <span className="stray-cadence">{cadence.label}</span>
            </div>
          </footer>
        </article>
      )}

      <DigestSubscribeBar
        user={user}
        onOpenSettings={onOpenSettings}
        variant="grid"
        className="stray-digest-bar"
      />

      {chaptersNewestFirst.length > 0 && (
        <section className="stray-archive" aria-label="Recent dispatches">
          <div className="stray-archive-header">
            <h2 className="stray-archive-title">Recent Dispatches</h2>
            <span className="stray-archive-count">
              {filteredDispatches.length.toLocaleString()}{' '}
              {filteredDispatches.length === 1 ? 'poem' : 'poems'}
            </span>
          </div>

          {chaptersNewestFirst.length > 5 && (
            <div className="stray-archive-search-wrap">
              <input
                type="search"
                className="stray-archive-search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setVisibleCount(DISPATCH_PAGE_SIZE);
                }}
                placeholder="Filter by title, poetic form, verse content, or #number…"
                aria-label="Filter dispatches"
              />
            </div>
          )}

          <div className="stray-archive-list">
            {visibleDispatches.map((entry) => {
              const isActive = selectedEntry?.chapter === entry.chapter;
              return (
                <button
                  key={entry.chapter}
                  type="button"
                  className={`stray-archive-row ${isActive ? 'active' : ''}`}
                  onClick={() => handleSelectEntry(entry)}
                >
                  <div className="stray-archive-main">
                    <span className="stray-archive-num">
                      #{String(entry.chapter).padStart(3, '0')}
                    </span>
                    <span className="stray-archive-name">{entry.chapter_name}</span>
                  </div>
                  <div className="stray-archive-meta">
                    {entry.poetry_type && (
                      <span className="stray-archive-form">{entry.poetry_type}</span>
                    )}
                    {entry.published_date && (
                      <span className="stray-archive-time">
                        {formatRelativeTime(entry.published_date)}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {filteredDispatches.length > visibleDispatches.length && (
            <div className="stray-archive-more">
              <button
                type="button"
                className="stray-text-btn"
                onClick={() => setVisibleCount((prev) => prev + DISPATCH_PAGE_SIZE)}
              >
                Show more ({(filteredDispatches.length - visibleDispatches.length).toLocaleString()} remaining)
              </button>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
