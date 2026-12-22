import { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import DigestSubscribeBar from '../components/DigestSubscribeBar';
import WordSearchGame from '../components/WordSearchGame';
import BitmapHalftone from '../components/BitmapHalftone';
import { fetchDigestArchive, buildWordSearchSpecForIssue, deriveAptPictureTitle } from '../services/digestService';
import { buildDailyBitmapForDate } from '../services/bitmapCatalogService';
import {
  WORD_SEARCH_PROGRESS_EVENT,
  getCachedWordSearchProgress,
  loadAllWordSearchProgressFromFirestore,
  mergeWordSearchProgressMaps,
  readGuestWordSearchProgress,
} from '../services/firestoreService';
import './Digest.css';

const NEWS_BEATS = [
  { key: 'tamilNadu', label: 'Tamil Nadu' },
  { key: 'india', label: 'India' },
  { key: 'international', label: 'International' },
  { key: 'tech', label: 'Tech' },
  { key: 'ai', label: 'AI' },
];

function hasRichContent(val) {
  if (!val) return false;
  if (typeof val === 'string') return Boolean(val.trim());
  if (Array.isArray(val)) return val.length > 0;
  if (typeof val === 'object') {
    return Boolean(val.title || val.paragraphs?.length || val.keyTakeaway);
  }
  return false;
}

function ArtworkFrame({ image, aspect = 'square', label = '', alwaysShowCaption = false }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [image?.imageUrl]);

  const rawUrl = image?.imageUrl || '';
  const cleanUrl = rawUrl.split('?')[0].split('#')[0].toLowerCase();
  const url = /\.(mp4|webm|mov|m4v)$/.test(cleanUrl) ? '' : rawUrl;
  const title =
    deriveAptPictureTitle(image?.title, image?.creator, image?.sourceLabel) ||
    label ||
    'Archival Visual Study';
  const credit = [image?.creator, image?.sourceLabel].filter(Boolean).join(' · ');

  return (
    <figure className={`digest-plate digest-plate--${aspect} ${alwaysShowCaption ? 'digest-plate--static-cap' : ''}`}>
      <div className="digest-plate-media">
        {url && !failed ? (
          <img
            src={url}
            alt={title}
            className="digest-plate-img"
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setFailed(true)}
          />
        ) : (
          <div className="digest-plate-fallback" aria-label={title}>
            <span className="digest-plate-fallback-kicker">{label || 'Curated Archive'}</span>
            <strong className="digest-plate-fallback-title">{title}</strong>
            {credit && <span className="digest-plate-fallback-credit">{credit}</span>}
          </div>
        )}
        {!alwaysShowCaption && (image?.sourceLabel || image?.creator) && (
          <figcaption className="digest-plate-caption">
            {image?.sourceUrl ? (
              <a href={image.sourceUrl} target="_blank" rel="noopener noreferrer">
                {title}
                {credit ? ` — ${credit}` : ''}
              </a>
            ) : (
              <span>
                {title}
                {credit ? ` — ${credit}` : ''}
              </span>
            )}
          </figcaption>
        )}
      </div>

      {alwaysShowCaption && (
        <figcaption className="digest-plate-below-caption">
          <strong className="digest-plate-below-title">{title}</strong>
          {credit && (
            <span className="digest-plate-below-credit">
              {image?.sourceUrl ? (
                <a href={image.sourceUrl} target="_blank" rel="noopener noreferrer">
                  {credit}
                </a>
              ) : (
                credit
              )}
            </span>
          )}
        </figcaption>
      )}
    </figure>
  );
}

function getDispatchLinkTarget(item) {
  if (item?.path && item.path.startsWith('/')) {
    return { internal: item.path, external: null };
  }
  const raw = item?.url || '';
  if (raw.includes('/reader/')) {
    return { internal: `/reader/${raw.split('/reader/')[1]}`, external: null };
  }
  if (raw.includes('/stray-ink')) {
    return { internal: '/stray-ink', external: null };
  }
  return { internal: null, external: raw || null };
}

export default function Digest({
  user = null,
  authReady = true,
  onOpenSettings = null,
  onOpenPocketNotes = null,
}) {
  const { issueDate } = useParams();
  const navigate = useNavigate();

  const [archive, setArchive] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [wsProgressMap, setWsProgressMap] = useState(() =>
    user?.uid ? getCachedWordSearchProgress(user) : readGuestWordSearchProgress()
  );
  const [bitmapMode, setBitmapMode] = useState('crisp');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setError('');
        const data = await fetchDigestArchive();
        if (!cancelled) {
          setArchive(data);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err?.message || 'Unable to load daily digest issues right now.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const uid = user?.uid;
    if (!uid) {
      if (authReady) {
        setWsProgressMap(readGuestWordSearchProgress());
      }
      return undefined;
    }

    const immediateCached = getCachedWordSearchProgress(user);
    setWsProgressMap((prev) => mergeWordSearchProgressMaps(prev, immediateCached));

    if (authReady || !user?.isCachedHint) {
      loadAllWordSearchProgressFromFirestore(user)
        .then((map) => {
          if (!cancelled && map) {
            setWsProgressMap((prev) => mergeWordSearchProgressMaps(map, prev));
          }
        })
        .catch(() => {
          // Handled cleanly in firestoreService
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
        setWsProgressMap((prev) => mergeWordSearchProgressMaps(eventMap, prev));
      } else if (user?.uid && eventUid === user.uid) {
        setWsProgressMap((prev) => mergeWordSearchProgressMaps(eventMap, prev));
      }
    };
    window.addEventListener(WORD_SEARCH_PROGRESS_EVENT, onProgressChanged);
    return () => window.removeEventListener(WORD_SEARCH_PROGRESS_EVENT, onProgressChanged);
  }, [user?.uid]);

  const issues = useMemo(() => archive?.issues || [], [archive]);
  const issueDates = useMemo(() => issues.map((iss) => iss.date).filter(Boolean), [issues]);

  const activeIndex = useMemo(() => {
    if (!issues.length) return -1;
    if (issueDate) {
      const found = issues.findIndex((iss) => iss.date === issueDate);
      if (found !== -1) return found;
    }
    return 0;
  }, [issues, issueDate]);

  const activeIssue = activeIndex >= 0 ? issues[activeIndex] : null;

  useEffect(() => {
    if (activeIssue) {
      document.title = `MOCKPOET · Issue ${activeIssue.issueNumber} (${activeIssue.date}) — mockpoet`;
    } else {
      document.title = 'Email Digest — MOCKPOET · mockpoet';
    }
  }, [activeIssue]);

  const selectIssue = (targetDate) => {
    navigate(`/digest/${targetDate}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNewer = () => {
    if (activeIndex > 0) {
      selectIssue(issues[activeIndex - 1].date);
    }
  };

  const handleOlder = () => {
    if (activeIndex >= 0 && activeIndex < issues.length - 1) {
      selectIssue(issues[activeIndex + 1].date);
    }
  };

  const handleWordSearchProgressUpdated = (dateStr, payload) => {
    setWsProgressMap((prev) => ({
      ...prev,
      [dateStr]: payload,
    }));
  };

  const yearLabel = activeIssue?.date?.slice(0, 4) || String(new Date().getFullYear());
  const heroLeft = activeIssue?.heroImages?.[0] || null;
  const heroRight = activeIssue?.heroImages?.[1] || heroLeft;
  const triptych = activeIssue?.triptychImages || [];
  const englishWord = activeIssue?.words?.english || {};
  const tamilWord = activeIssue?.words?.tamil || {};
  const kural = activeIssue?.kural || {};
  const website = activeIssue?.websiteOfTheDay || {};
  const dispatches = activeIssue?.dispatches || [];
  const trendingWeb = Array.isArray(activeIssue?.trendingWeb) ? activeIssue.trendingWeb : [];
  const movieScript = activeIssue?.movieScript || {};
  const bookLines = activeIssue?.bookLines || {};
  const quote = activeIssue?.quote || {};
  const latlong = activeIssue?.latlong || {};
  const newsBriefs = activeIssue?.newsBriefs || {};
  const pocketNote = activeIssue?.pocketNote || null;
  const posterShowcase = activeIssue?.posterShowcase || {};
  const wordSearchSpec = useMemo(
    () => (activeIssue ? buildWordSearchSpecForIssue(activeIssue) : null),
    [activeIssue]
  );
  const bitmapSpec = useMemo(() => {
    if (!activeIssue) return null;
    const base = buildDailyBitmapForDate(activeIssue.date, activeIssue.issueNumber);
    const custom = activeIssue.dailyBitmap || {};
    return {
      ...base,
      ...custom,
      sceneKey: custom.sceneKey || base.sceneKey,
      title: custom.title || base.title,
      caption: custom.caption || base.caption,
      seed: custom.seed ?? base.seed,
    };
  }, [activeIssue]);

  useEffect(() => {
    if (bitmapSpec?.printModeDefault) {
      setBitmapMode(bitmapSpec.printModeDefault);
    }
  }, [bitmapSpec?.date, bitmapSpec?.printModeDefault]);

  const visibleBeats = NEWS_BEATS.filter(({ key }) => hasRichContent(newsBriefs?.[key]));
  const onThisDayVal = newsBriefs?.onThisDay;
  const hasOnThisDay = hasRichContent(onThisDayVal);
  const articleVal = newsBriefs?.articleOfTheDay;
  const hasArticle = hasRichContent(articleVal);
  const funFactsVal = newsBriefs?.funFacts;
  const hasFunFacts = hasRichContent(funFactsVal);
  const hasBriefingDesk = visibleBeats.length > 0 || hasOnThisDay || hasArticle || hasFunFacts;

  return (
    <main className="digest-page">
      <div className="digest-shell">
        <div className="digest-top-utility">
          <div className="digest-top-copy">
            <h1 className="digest-page-heading">MOCKPOET Email Digest</h1>
            <p className="digest-page-sub">
              Daily edition consolidating mockpoet writings, Tamil &amp; English words, Thirukkural, famous quotes, world briefs, and a daily Word Search puzzle.
            </p>
          </div>

          <div className="digest-nav-controls" aria-label="Digest issue navigation">
            {activeIssue && (
              <Link
                to={`/word-search/${activeIssue.date}`}
                className="digest-step-btn digest-puzzle-jump"
              >
                Word Search Archive &rarr;
              </Link>
            )}
            <button
              type="button"
              className="digest-step-btn"
              onClick={handleOlder}
              disabled={activeIndex < 0 || activeIndex >= issues.length - 1}
            >
              &larr; Previous day
            </button>
            <label className="digest-select-wrap">
              <span className="digest-select-label">Edition</span>
              <select
                className="digest-issue-select"
                aria-label="Select daily digest edition"
                value={activeIssue?.date || ''}
                onChange={(e) => selectIssue(e.target.value)}
                disabled={!issues.length}
              >
                {issues.map((iss) => (
                  <option key={iss.date} value={iss.date}>
                    Issue {iss.issueNumber} · {iss.date}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="digest-step-btn"
              onClick={handleNewer}
              disabled={activeIndex <= 0}
            >
              Next day &rarr;
            </button>
          </div>
        </div>

        <DigestSubscribeBar
          user={user}
          onOpenSettings={onOpenSettings}
          variant="grid"
          className="digest-top-subscribe"
        />

        {loading && (
          <div className="digest-state-box">
            <p>Loading today&rsquo;s edition and past 30-day archive&hellip;</p>
          </div>
        )}

        {!loading && error && (
          <div className="digest-state-box digest-state-box--error" role="alert">
            <p>{error}</p>
          </div>
        )}

        {!loading && !error && activeIssue && (
          <>
            <article
              key={activeIssue.date}
              className="broadsheet broadsheet-enter"
              aria-label={`MOCKPOET Issue ${activeIssue.issueNumber}`}
            >
              {/* 1. Masthead */}
              <header className="broadsheet-masthead">
                <p className="broadsheet-dateline">
                  {activeIssue.dateLabel || activeIssue.date}, ISSUE {activeIssue.issueNumber}
                </p>
                <h2 className="broadsheet-wordmark">
                  {activeIssue.masthead === 'PAPPATER' || !activeIssue.masthead
                    ? 'MOCKPOET'
                    : activeIssue.masthead}
                </h2>
              </header>

              {/* 1B. Daily Animated Illustration Study */}
              {bitmapSpec && (
                <section className="broadsheet-bitmap-band" aria-label="Daily animated illustration">
                  <div className="broadsheet-bitmap-viewport">
                    <div className="broadsheet-bitmap-bar">
                      <span>PLATE #{String(bitmapSpec.plateNumber).padStart(2, '0')} · {bitmapSpec.date}</span>
                      <span>INK STUDY · {bitmapSpec.sceneLabel}</span>
                    </div>
                    <BitmapHalftone
                      scene={bitmapSpec.sceneKey}
                      seed={bitmapSpec.seed}
                      printMode={bitmapMode}
                      interactive
                      className="broadsheet-bitmap-canvas"
                    />
                  </div>
                  <div className="broadsheet-bitmap-info">
                    <div>
                      <p className="broadsheet-bitmap-kicker">
                        Daily Illustration · {bitmapSpec.category}
                      </p>
                      <h3 className="broadsheet-bitmap-title">{bitmapSpec.title}</h3>
                      <p className="broadsheet-bitmap-caption">{bitmapSpec.caption}</p>
                    </div>
                    <div className="broadsheet-bitmap-controls">
                      <div className="broadsheet-bitmap-modes" role="group" aria-label="Ink print style">
                        {['crisp', 'reverie', 'boil'].map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            className={`broadsheet-bitmap-mode-btn ${bitmapMode === mode ? 'active' : ''}`}
                            onClick={() => setBitmapMode(mode)}
                            aria-pressed={bitmapMode === mode}
                          >
                            {mode}
                          </button>
                        ))}
                      </div>
                      <div className="broadsheet-bitmap-links">
                        <Link
                          to={`/bitmaps/${activeIssue.date}`}
                          className="broadsheet-inline-link"
                        >
                          Explore 30+ daily illustrations &rarr;
                        </Link>
                        {bitmapSpec.collectionKey && (
                          <Link
                            to={`/reader/${bitmapSpec.collectionKey}`}
                            className="broadsheet-inline-link"
                          >
                            {bitmapSpec.collectionTitle}
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {/* 2. Hero Two-Up Artwork */}
              <section className="broadsheet-hero-grid" aria-label="Featured visual plates">
                <ArtworkFrame image={heroLeft} aspect="square" label="Plate I" />
                <ArtworkFrame image={heroRight} aspect="square" label="Plate II" />
              </section>

              {/* 3. Stacked Band: Full-Width Words of the Day on Top + Article List Below */}
              <section className="broadsheet-split-band" aria-label="Word of the Day and Reading Dispatches">
                <aside className="broadsheet-word-col">
                  {englishWord.word && (
                    <div className="broadsheet-word-block">
                      <p className="broadsheet-word-kicker">English Word of the Day</p>
                      <h3 className="broadsheet-eng-word">{englishWord.word}</h3>
                      {englishWord.ipa && (
                        <p className="broadsheet-eng-ipa">{englishWord.ipa}</p>
                      )}
                      <p className="broadsheet-eng-def">{englishWord.definition}</p>
                      {englishWord.example && (
                        <p className="broadsheet-eng-example">&ldquo;{englishWord.example}&rdquo;</p>
                      )}
                    </div>
                  )}

                  {tamilWord.word && (
                    <div className="broadsheet-tamil-block">
                      <p className="broadsheet-tamil-kicker">Tamil Word of the Day</p>
                      <h3 className="broadsheet-tamil-word" lang="ta">
                        {tamilWord.word}
                      </h3>
                      {tamilWord.transliteration && (
                        <p className="broadsheet-tamil-translit">{tamilWord.transliteration}</p>
                      )}
                      <p className="broadsheet-tamil-def">{tamilWord.meaning}</p>
                      {tamilWord.tamilMeaning && (
                        <p className="broadsheet-tamil-subdef" lang="ta">
                          {tamilWord.tamilMeaning}
                        </p>
                      )}
                    </div>
                  )}
                </aside>

                <div className="broadsheet-dispatches-col">
                  <p className="broadsheet-dispatches-heading">
                    Today&rsquo;s Reading &amp; Articles ({dispatches.length})
                  </p>
                  {dispatches.map((item) => {
                    const target = getDispatchLinkTarget(item);
                    return (
                      <div key={`${item.number}-${item.title}`} className="broadsheet-dispatch-item">
                        <div className="broadsheet-dispatch-head">
                          <span className="broadsheet-dispatch-num">{item.number}</span>
                          {item.category && (
                            <span className="broadsheet-dispatch-category">{item.category}</span>
                          )}
                          <span className="broadsheet-dispatch-collection">
                            {item.collection && item.collection !== item.title
                              ? `${item.collection} · ${item.title}`
                              : item.title}
                          </span>
                        </div>
                        <p className="broadsheet-dispatch-body">
                          {item.summary}{' '}
                          {target.internal ? (
                            <Link to={target.internal} className="broadsheet-inline-link">
                              Read on mockpoet
                            </Link>
                          ) : target.external ? (
                            <a
                              href={target.external}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="broadsheet-inline-link"
                            >
                              Read more
                            </a>
                          ) : null}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* 4. Three-Column Triptych */}
              <section className="broadsheet-triptych" aria-label="Editorial triptych">
                {[0, 1, 2].map((idx) => (
                  <ArtworkFrame
                    key={triptych[idx]?.imageUrl || idx}
                    image={triptych[idx] || (idx % 2 === 0 ? heroLeft : heroRight)}
                    aspect="portrait"
                    label={`Gallery ${idx + 1}`}
                  />
                ))}
              </section>

              {/* 5. Full-Width Black Thirukkural Band */}
              <section className="broadsheet-kural-band" aria-label="Daily Thirukkural">
                <p className="broadsheet-kural-meta">
                  Thirukkural #{kural.number}
                  {kural.adikaram ? ` · ${kural.adikaram}` : ''}
                  {kural.adikaramTranslation ? ` (${kural.adikaramTranslation})` : ''}
                </p>
                <blockquote className="broadsheet-kural-lines" lang="ta">
                  <span>{kural.line1}</span>
                  <span>{kural.line2}</span>
                </blockquote>
                {kural.meaning && (
                  <p className="broadsheet-kural-meaning">&ldquo;{kural.meaning}&rdquo;</p>
                )}
                {kural.transliteration && (
                  <p className="broadsheet-kural-translit">{kural.transliteration}</p>
                )}
              </section>

              {/* 6. Website of the Day (No "for more" line) */}
              <section className="broadsheet-website-row" aria-label="Website of the Day">
                <a
                  href={website.url || 'https://www.awwwards.com/'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="broadsheet-website-card"
                >
                  {website.screenshotUrl ? (
                    <img
                      src={website.screenshotUrl}
                      alt={website.title || 'Website of the Day'}
                      className="broadsheet-website-shot"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="broadsheet-website-specimen">
                      <span className="broadsheet-website-tag">
                        {website.tag || 'Website of the Day'}
                      </span>
                      <strong className="broadsheet-website-name">
                        {website.title || 'Featured Web Work'}
                      </strong>
                      <span className="broadsheet-website-domain">
                        {website.displayUrl || website.url}
                      </span>
                    </div>
                  )}
                </a>

                <div className="broadsheet-website-copy">
                  <p className="broadsheet-website-note">{website.note}</p>
                  {website.url && (
                    <p className="broadsheet-website-links">
                      <a
                        href={website.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="broadsheet-inline-link"
                      >
                        {website.url}
                      </a>
                    </p>
                  )}
                </div>
              </section>

              {/* 6B. The World Frontpage — Worldwide Trending Reads */}
              {trendingWeb.length > 0 && (
                <section
                  className="broadsheet-frontpage-band"
                  aria-label="The World Frontpage trending articles across the web"
                >
                  <div className="broadsheet-frontpage-head">
                    <div>
                      <p className="broadsheet-frontpage-kicker">
                        Unrestricted Web Index · Zero Category Limits
                      </p>
                      <h3 className="broadsheet-frontpage-title">
                        The World Frontpage
                      </h3>
                    </div>
                    <Link to="/reader/world_frontpage" className="broadsheet-inline-link">
                      Open full edition &rarr;
                    </Link>
                  </div>

                  <ol className="broadsheet-frontpage-list">
                    {trendingWeb.slice(0, 6).map((article, idx) => (
                      <li key={`${article.url}-${idx}`} className="broadsheet-frontpage-item">
                        <div className="broadsheet-frontpage-meta">
                          <span className="broadsheet-frontpage-num">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          {article.category && (
                            <span className="broadsheet-dispatch-category">
                              {article.category}
                            </span>
                          )}
                          {article.domain && (
                            <span className="broadsheet-frontpage-domain">{article.domain}</span>
                          )}
                        </div>
                        <a
                          href={article.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="broadsheet-frontpage-link"
                        >
                          {article.title} &#8599;
                        </a>
                        {article.summary && (
                          <p className="broadsheet-frontpage-summary">{article.summary}</p>
                        )}
                      </li>
                    ))}
                  </ol>
                </section>
              )}

              {/* 7. 2x2 Reference Grid */}
              <section className="broadsheet-ref-grid" aria-label="Daily Film, Book, Quote & Place">
                <div className="broadsheet-ref-cell">
                  <h4 className="broadsheet-ref-label">MOVIE SCRIPT</h4>
                  <p className="broadsheet-ref-text">
                    {movieScript.line} &ndash; {movieScript.source}
                  </p>
                </div>
                <div className="broadsheet-ref-cell">
                  <h4 className="broadsheet-ref-label">BOOK LINES</h4>
                  <p className="broadsheet-ref-text">
                    {bookLines.line} &ndash; {bookLines.source}
                  </p>
                </div>
                <div className="broadsheet-ref-cell">
                  <h4 className="broadsheet-ref-label">QUOTE</h4>
                  <p className="broadsheet-ref-text">
                    {quote.text} &ndash; {quote.author}
                  </p>
                </div>
                <div className="broadsheet-ref-cell">
                  <h4 className="broadsheet-ref-label">LATLONG</h4>
                  <p className="broadsheet-ref-text">{latlong.place}</p>
                  {latlong.latlong && (
                    <p className="broadsheet-ref-coords">{latlong.latlong}</p>
                  )}
                </div>
              </section>

              {/* 7A. Pocket Note of the Day */}
              {pocketNote && pocketNote.text && (
                <section className="broadsheet-pocket-note" aria-label="Pocket Note of the Day">
                  <div className="broadsheet-pocket-head">
                    <div>
                      <p className="broadsheet-frontpage-kicker">
                        Pocket Note &middot; No. {pocketNote.roman || 'I'} &middot; {pocketNote.category || 'Note'}
                      </p>
                      <h3 className="broadsheet-frontpage-title">
                        {pocketNote.title || 'Pocket Note'}
                      </h3>
                    </div>
                    <div className="broadsheet-pocket-links">
                      {pocketNote.relatedKey && (
                        <Link to={`/reader/${pocketNote.relatedKey}`} className="broadsheet-inline-link">
                          {pocketNote.relatedLabel || 'Read collection'} &rarr;
                        </Link>
                      )}
                      {onOpenPocketNotes && (
                        <button
                          type="button"
                          className="broadsheet-pocket-browse-btn"
                          onClick={() => onOpenPocketNotes(pocketNote.id)}
                        >
                          All Pocket Notes &#10087;
                        </button>
                      )}
                    </div>
                  </div>
                  <blockquote className="broadsheet-pocket-quote">
                    &ldquo;{pocketNote.text}&rdquo;
                  </blockquote>
                  {pocketNote.reflection && (
                    <p className="broadsheet-pocket-reflection">{pocketNote.reflection}</p>
                  )}
                </section>
              )}

              {/* 7B. Daily Briefing & Almanac */}
              {hasBriefingDesk && (
                <section
                  className="broadsheet-news-desk"
                  aria-label="Daily Briefing and Almanac (read in one place)"
                >
                  <div className="broadsheet-news-header">
                    <h3 className="broadsheet-news-heading">Daily Briefing &amp; Almanac</h3>
                    <span className="broadsheet-news-note">
                      Briefs, verified sources &amp; deep read
                    </span>
                  </div>

                  {(visibleBeats.length > 0 || hasOnThisDay) && (
                    <div className="broadsheet-news-grid">
                      {visibleBeats.map(({ key, label }) => {
                        const val = newsBriefs[key];
                        return (
                          <div key={key} className="broadsheet-news-card">
                            <h4 className="broadsheet-news-label">{label}</h4>
                            {typeof val === 'string' ? (
                              <p className="broadsheet-news-text">{val}</p>
                            ) : Array.isArray(val) ? (
                              <ul className="broadsheet-story-list">
                                {val.map((story, idx) => {
                                  const headline =
                                    typeof story === 'string' ? '' : story?.headline || '';
                                  const detail =
                                    typeof story === 'string' ? story : story?.detail || '';
                                  const sourceUrl =
                                    typeof story === 'string' ? '' : story?.sourceUrl || '';
                                  const sourceName =
                                    typeof story === 'string'
                                      ? ''
                                      : story?.sourceName || (sourceUrl ? 'Source' : '');
                                  if (!headline && !detail) return null;
                                  return (
                                    <li key={`${key}-${idx}`} className="broadsheet-story-item">
                                      {headline && (
                                        <h5 className="broadsheet-story-headline">{headline}</h5>
                                      )}
                                      {detail && (
                                        <p className="broadsheet-news-text">{detail}</p>
                                      )}
                                      {sourceUrl && /^https?:\/\//i.test(sourceUrl) && (
                                        <a
                                          href={sourceUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="broadsheet-news-source"
                                        >
                                          {sourceName} &#8599;
                                        </a>
                                      )}
                                    </li>
                                  );
                                })}
                              </ul>
                            ) : null}
                          </div>
                        );
                      })}

                      {hasOnThisDay && (
                        <div className="broadsheet-news-card">
                          <h4 className="broadsheet-news-label">History &middot; On This Day</h4>
                          {typeof onThisDayVal === 'string' ? (
                            <p className="broadsheet-news-text">{onThisDayVal}</p>
                          ) : Array.isArray(onThisDayVal) ? (
                            <ul className="broadsheet-timeline-list">
                              {onThisDayVal.map((ev, idx) => {
                                const year = typeof ev === 'string' ? '' : ev?.year || '';
                                const detail = typeof ev === 'string' ? ev : ev?.detail || '';
                                if (!detail) return null;
                                return (
                                  <li key={`otd-${idx}`} className="broadsheet-timeline-item">
                                    {year && <span className="broadsheet-timeline-year">{year}</span>}
                                    <p className="broadsheet-news-text">{detail}</p>
                                  </li>
                                );
                              })}
                            </ul>
                          ) : null}
                        </div>
                      )}
                    </div>
                  )}

                  {hasArticle && (
                    <article className="broadsheet-article-feature" aria-label="Article of the Day">
                      <div className="broadsheet-article-meta-row">
                        <h4 className="broadsheet-news-label">Article of the Day</h4>
                        {typeof articleVal === 'object' && articleVal.subtitle && (
                          <span className="broadsheet-article-subtitle">{articleVal.subtitle}</span>
                        )}
                      </div>

                      {typeof articleVal === 'string' ? (
                        <p className="broadsheet-article-para">{articleVal}</p>
                      ) : (
                        <>
                          {articleVal.title && (
                            <h5 className="broadsheet-article-title">{articleVal.title}</h5>
                          )}
                          <div className="broadsheet-article-prose">
                            {(articleVal.paragraphs || []).map((para, idx) => (
                              <p key={`aotd-p-${idx}`} className="broadsheet-article-para">
                                {para}
                              </p>
                            ))}
                          </div>
                          {articleVal.keyTakeaway && (
                            <div className="broadsheet-article-takeaway">
                              <span className="broadsheet-takeaway-kicker">Key Takeaway</span>
                              <p className="broadsheet-takeaway-text">{articleVal.keyTakeaway}</p>
                            </div>
                          )}
                        </>
                      )}
                    </article>
                  )}

                  {hasFunFacts && (
                    <div className="broadsheet-funfacts-band" aria-label="Fun Facts">
                      <h4 className="broadsheet-news-label">Fun Facts</h4>
                      {typeof funFactsVal === 'string' ? (
                        <p className="broadsheet-news-text">{funFactsVal}</p>
                      ) : Array.isArray(funFactsVal) ? (
                        <div className="broadsheet-funfacts-grid">
                          {funFactsVal.map((item, idx) => {
                            const topic = typeof item === 'string' ? '' : item?.topic || '';
                            const detail = typeof item === 'string' ? item : item?.detail || '';
                            if (!detail) return null;
                            return (
                              <div key={`ff-${idx}`} className="broadsheet-funfact-item">
                                {topic && (
                                  <h5 className="broadsheet-story-headline">{topic}</h5>
                                )}
                                <p className="broadsheet-news-text">{detail}</p>
                              </div>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>
                  )}
                </section>
              )}

              {/* 8. Black Footer Showcase (Apt Picture Names Without Category Headers) */}
              <footer className="broadsheet-showcase-footer">
                <div className="broadsheet-showcase-grid">
                  <div className="broadsheet-showcase-col">
                    <ArtworkFrame
                      image={posterShowcase.moviePoster || heroLeft}
                      aspect="poster"
                      alwaysShowCaption
                    />
                  </div>
                  <div className="broadsheet-showcase-col">
                    <ArtworkFrame
                      image={posterShowcase.albumCover || heroRight}
                      aspect="poster"
                      alwaysShowCaption
                    />
                  </div>
                </div>

                <div className="broadsheet-copyright-row">
                  <span className="broadsheet-edition-stamp">
                    MOCKPOET ARCHIVE &middot; ISSUE {activeIssue.issueNumber}
                  </span>
                  <span className="broadsheet-copyright">
                    Copyright &copy; {yearLabel} mockpoet, All rights reserved.
                  </span>
                </div>
              </footer>
            </article>

            {/* Daily Word Search Interactive Puzzle */}
            {wordSearchSpec && (
              <WordSearchGame
                issueDate={activeIssue.date}
                themeTitle={wordSearchSpec.theme}
                targetWords={wordSearchSpec.words}
                wordMeanings={wordSearchSpec.wordMeanings}
                user={user}
                onOpenSettings={onOpenSettings}
                progressMap={wsProgressMap}
                onProgressUpdated={handleWordSearchProgressUpdated}
                issueDates={issueDates}
              />
            )}
          </>
        )}

        {/* Last One Month Archive Index */}
        {!loading && !error && issues.length > 0 && (
          <section className="digest-archive-section" aria-label="Last one month newsletter archive">
            <div className="digest-archive-header">
              <h2 className="digest-archive-title">Previous Issues (Last {issues.length} Days)</h2>
              <span className="digest-archive-hint">Click any date to read that edition</span>
            </div>

            <div className="digest-archive-list">
              {issues.map((iss) => {
                const isSelected = iss.date === activeIssue?.date;
                const wsProg = wsProgressMap?.[iss.date];
                return (
                  <button
                    key={iss.date}
                    type="button"
                    onClick={() => selectIssue(iss.date)}
                    className={`digest-archive-row ${isSelected ? 'active' : ''}`}
                    aria-current={isSelected ? 'date' : undefined}
                  >
                    <span className="digest-archive-num">#{iss.issueNumber}</span>
                    <span className="digest-archive-date">{iss.date}</span>
                    <span className="digest-archive-summary">
                      <strong>{iss.words?.english?.word || 'Edition'}</strong>
                      {iss.words?.tamil?.word ? ` / ${iss.words.tamil.word}` : ''}
                      {iss.kural?.number ? ` · Kural #${iss.kural.number}` : ''}
                      {iss.dispatches?.[0]?.title ? ` · ${iss.dispatches[0].title}` : ''}
                      {wsProg?.completed ? ' · Puzzle Solved ✓' : wsProg?.foundWords?.length ? ` · Puzzle ${wsProg.foundWords.length}/${wsProg.totalWords}` : ''}
                    </span>
                    <span className="digest-archive-action">
                      {isSelected ? 'Viewing' : 'Read →'}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
