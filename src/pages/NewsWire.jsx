import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  REGION_META,
  TOPIC_META,
  fetchQuietWireFeed,
  getCachedQuietWireSync,
  formatRelativeTimestamp,
} from '../services/newsService';
import './NewsWire.css';

const SAVED_STORAGE_KEY = 'mockpoet_quiet_wire_saved_v1';
const DISMISSED_STORAGE_KEY = 'mockpoet_quiet_wire_dismissed_v1';
const PAGE_SIZE = 15;
const AUTO_POLL_INTERVAL_MS = 10 * 60 * 1000;

function loadStoredArray(key) {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveStoredArray(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
}

export default function NewsWire() {
  const initialWire = useMemo(() => getCachedQuietWireSync(), []);
  const [feed, setFeed] = useState(initialWire);
  const [pendingFeed, setPendingFeed] = useState(null);
  const [loading, setLoading] = useState(!initialWire);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [regionFilter, setRegionFilter] = useState('all');
  const [topicFilter, setTopicFilter] = useState('all');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  const [savedItems, setSavedItems] = useState(() => loadStoredArray(SAVED_STORAGE_KEY));
  const [dismissedIds, setDismissedIds] = useState(() => new Set(loadStoredArray(DISMISSED_STORAGE_KEY).slice(-120)));

  const feedRef = useRef(null);
  feedRef.current = feed;

  const loadFeed = useCallback(async ({ forceRefresh = false } = {}) => {
    if (forceRefresh) {
      setRefreshing(true);
    } else if (!feedRef.current) {
      setLoading(true);
    }
    setError('');
    try {
      const data = await fetchQuietWireFeed({ forceRefresh });
      setFeed(data);
      setPendingFeed(null);
    } catch (err) {
      setError(err?.message || 'Unable to load the 24h live stream right now.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadFeed({ forceRefresh: false });
  }, [loadFeed]);

  // Background check every 10 minutes (only when tab is visible)
  useEffect(() => {
    const timer = setInterval(async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const fresh = await fetchQuietWireFeed({ forceRefresh: true });
        const currentIds = new Set((feedRef.current?.items || []).map((i) => i.id));
        const incomingNew = (fresh?.items || []).filter((i) => !currentIds.has(i.id));
        if (incomingNew.length > 0) {
          setPendingFeed({ data: fresh, newCount: incomingNew.length });
        }
      } catch {
        // silent background check
      }
    }, AUTO_POLL_INTERVAL_MS);

    return () => clearInterval(timer);
  }, []);

  const savedIdSet = useMemo(() => new Set(savedItems.map((it) => it.id)), [savedItems]);

  const activePool = useMemo(() => {
    const base = regionFilter === 'saved' ? savedItems : feed?.items || [];
    return base.filter((item) => {
      if (regionFilter !== 'saved' && dismissedIds.has(item.id)) return false;
      if (regionFilter !== 'all' && regionFilter !== 'saved' && item.region !== regionFilter) {
        return false;
      }
      if (topicFilter !== 'all' && item.topic !== topicFilter) return false;
      return true;
    });
  }, [feed, savedItems, dismissedIds, regionFilter, topicFilter]);

  const visibleItems = useMemo(
    () => activePool.slice(0, visibleLimit),
    [activePool, visibleLimit]
  );

  const remainingCount = Math.max(0, activePool.length - visibleItems.length);

  const handleToggleSave = (item) => {
    setSavedItems((prev) => {
      const exists = prev.some((x) => x.id === item.id);
      const next = exists ? prev.filter((x) => x.id !== item.id) : [item, ...prev].slice(0, 60);
      saveStoredArray(SAVED_STORAGE_KEY, next);
      return next;
    });
  };

  const handleDismiss = (id) => {
    setDismissedIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      saveStoredArray(DISMISSED_STORAGE_KEY, Array.from(next).slice(-120));
      return next;
    });
  };

  const handleApplyPending = () => {
    if (!pendingFeed?.data) return;
    setFeed(pendingFeed.data);
    setPendingFeed(null);
    setVisibleLimit(PAGE_SIZE);
  };

  const handleRegionChange = (key) => {
    setRegionFilter(key);
    setVisibleLimit(PAGE_SIZE);
  };

  const handleTopicChange = (key) => {
    setTopicFilter(key);
    setVisibleLimit(PAGE_SIZE);
  };

  return (
    <main className="wire-page">
      <div className="wire-shell">
        <header className="wire-hero">
          <div className="wire-hero-copy">
            <p className="wire-masthead-kicker">
              LIVE 24H TIMELINE &middot; TAMIL NADU &middot; INDIA &middot; WORLD
            </p>
            <h1 className="wire-title">The Quiet Wire</h1>
            <p className="wire-subtitle">
              Real-time 24-hour dispatches pulled from across Tamil Nadu, Indian, tech, business,
              and science publications&mdash;continuous like a social stream, zero entertainment clutter.
            </p>
          </div>

          <div className="wire-hero-actions">
            <button
              type="button"
              className="wire-action-btn wire-action-btn--primary"
              onClick={() => loadFeed({ forceRefresh: true })}
              disabled={refreshing || loading}
            >
              {refreshing ? 'Pulling live...' : 'Refresh 24h feed \u21BB'}
            </button>
          </div>
        </header>

        <div className="wire-layout">
          <section className="wire-stream-col" aria-label="24-hour live news timeline">
            <div className="wire-sticky-controls">
              <div className="wire-tabs-row" role="tablist" aria-label="Feed region tabs">
                {Object.values(REGION_META).map((region) => (
                  <button
                    key={region.key}
                    type="button"
                    role="tab"
                    aria-selected={regionFilter === region.key}
                    onClick={() => handleRegionChange(region.key)}
                    className={`wire-tab-btn ${regionFilter === region.key ? 'is-active' : ''}`}
                  >
                    {region.label}
                  </button>
                ))}
                <button
                  type="button"
                  role="tab"
                  aria-selected={regionFilter === 'saved'}
                  onClick={() => handleRegionChange('saved')}
                  className={`wire-tab-btn ${regionFilter === 'saved' ? 'is-active' : ''}`}
                >
                  Saved ({savedItems.length})
                </button>
              </div>

              <div className="wire-topics-bar">
                <div className="wire-topic-strip" role="group" aria-label="Filter by topic">
                  {Object.values(TOPIC_META).map((topic) => (
                    <button
                      key={topic.key}
                      type="button"
                      onClick={() => handleTopicChange(topic.key)}
                      className={`wire-topic-btn ${topicFilter === topic.key ? 'is-active' : ''}`}
                      aria-pressed={topicFilter === topic.key}
                    >
                      {topic.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {pendingFeed && (
              <button
                type="button"
                className="wire-new-banner"
                onClick={handleApplyPending}
              >
                Show {pendingFeed.newCount} newer {pendingFeed.newCount === 1 ? 'post' : 'posts'} &uarr;
              </button>
            )}

            {loading && (
              <div className="wire-state-box" role="status">
                Pulling live 24-hour dispatches from Tamil Nadu, India, and global sources...
              </div>
            )}

            {!loading && error && (
              <div className="wire-state-box wire-state-box--error" role="alert">
                <p>{error}</p>
                <button
                  type="button"
                  className="wire-action-btn wire-action-btn--primary"
                  onClick={() => loadFeed({ forceRefresh: true })}
                >
                  Retry live pull
                </button>
              </div>
            )}

            {!loading && !error && visibleItems.length === 0 && (
              <div className="wire-state-box">
                <p>
                  {regionFilter === 'saved'
                    ? 'No bookmarked posts yet. Save anything worth revisiting while browsing.'
                    : 'No posts in the past 24 hours match this filter right now.'}
                </p>
                {(regionFilter !== 'all' || topicFilter !== 'all') && (
                  <button
                    type="button"
                    className="wire-action-btn"
                    onClick={() => {
                      setRegionFilter('all');
                      setTopicFilter('all');
                    }}
                  >
                    Back to All Feed
                  </button>
                )}
              </div>
            )}

            {!loading && !error && visibleItems.length > 0 && (
              <>
                <div className="wire-feed-stream">
                  {visibleItems.map((item) => {
                    const isSaved = savedIdSet.has(item.id);
                    const regionLabel = REGION_META[item.region]?.shortLabel || 'World';
                    const topicLabel = TOPIC_META[item.topic]?.label || 'Civic & Policy';
                    const timeLabel = formatRelativeTimestamp(item.publishedAt);

                    return (
                      <article key={item.id} className="wire-post">
                        <div className="wire-post-header">
                          <div className="wire-post-author">
                            <span className="wire-post-source">{item.sourceName}</span>
                            {item.sourceHandle && (
                              <span className="wire-post-handle">{item.sourceHandle}</span>
                            )}
                          </div>
                          <span className="wire-post-stamp">
                            {regionLabel} &middot; {topicLabel} &middot; {timeLabel}
                          </span>
                        </div>

                        <h2 className="wire-post-body">{item.headline}</h2>

                        {item.summary && (
                          <p className="wire-post-deck">{item.summary}</p>
                        )}

                        <div className="wire-post-footer">
                          {item.sourceUrl ? (
                            <a
                              href={item.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="wire-post-link"
                            >
                              Open story &#8599;
                            </a>
                          ) : (
                            <span />
                          )}

                          <div className="wire-post-utils">
                            <button
                              type="button"
                              className={`wire-post-util-btn ${isSaved ? 'is-saved' : ''}`}
                              onClick={() => handleToggleSave(item)}
                            >
                              {isSaved ? 'Saved' : 'Save'}
                            </button>
                            {regionFilter !== 'saved' && (
                              <button
                                type="button"
                                className="wire-post-util-btn"
                                onClick={() => handleDismiss(item.id)}
                                aria-label={`Dismiss ${item.headline}`}
                              >
                                Dismiss
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {remainingCount > 0 && (
                  <div className="wire-load-more-bar">
                    <button
                      type="button"
                      className="wire-action-btn wire-load-more-btn"
                      onClick={() => setVisibleLimit((n) => n + PAGE_SIZE)}
                    >
                      Load more 24h posts ({remainingCount} left)
                    </button>
                  </div>
                )}
              </>
            )}
          </section>

          <aside className="wire-rail" aria-label="24-hour feed breakdown">
            <div className="wire-rail-block">
              <h2 className="wire-rail-title">24h Stream Pulse</h2>
              {feed ? (
                <dl className="wire-pulse-list">
                  <div className="wire-pulse-row">
                    <dt>Total (last 24h)</dt>
                    <dd>{feed.totalItems}</dd>
                  </div>
                  <div className="wire-pulse-row">
                    <dt>Tamil Nadu</dt>
                    <dd>{feed.counts?.tamilNadu || 0}</dd>
                  </div>
                  <div className="wire-pulse-row">
                    <dt>India</dt>
                    <dd>{feed.counts?.india || 0}</dd>
                  </div>
                  <div className="wire-pulse-row">
                    <dt>World &amp; Tech</dt>
                    <dd>{feed.counts?.world || 0}</dd>
                  </div>
                  <div className="wire-pulse-row">
                    <dt>Latest post</dt>
                    <dd>{formatRelativeTimestamp(feed.updatedAt)}</dd>
                  </div>
                </dl>
              ) : (
                <p className="wire-rail-empty">Waiting for stream...</p>
              )}
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
