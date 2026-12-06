import { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import DigestSubscribeBar from '../components/DigestSubscribeBar';
import { fetchDigestArchive } from '../services/digestService';
import './Digest.css';

function ArtworkFrame({ image, aspect = 'square', label = '' }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [image?.imageUrl]);

  const rawUrl = image?.imageUrl || '';
  const cleanUrl = rawUrl.split('?')[0].split('#')[0].toLowerCase();
  const url = /\.(mp4|webm|mov|m4v)$/.test(cleanUrl) ? '' : rawUrl;
  const title = image?.title || label || 'Curated Plate';
  const credit = [image?.creator, image?.sourceLabel].filter(Boolean).join(' · ');

  return (
    <figure className={`digest-plate digest-plate--${aspect}`}>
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
      {(image?.sourceLabel || image?.creator) && (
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

export default function Digest({ user = null, onOpenSettings = null }) {
  const { issueDate } = useParams();
  const navigate = useNavigate();

  const [archive, setArchive] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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

  const issues = useMemo(() => archive?.issues || [], [archive]);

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
      document.title = `PAPPATER · Issue ${activeIssue.issueNumber} (${activeIssue.date}) — mockpoet`;
    } else {
      document.title = 'Email Digest — PAPPATER · mockpoet';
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

  const yearLabel = activeIssue?.date?.slice(0, 4) || String(new Date().getFullYear());
  const heroLeft = activeIssue?.heroImages?.[0] || null;
  const heroRight = activeIssue?.heroImages?.[1] || heroLeft;
  const triptych = activeIssue?.triptychImages || [];
  const englishWord = activeIssue?.words?.english || {};
  const tamilWord = activeIssue?.words?.tamil || {};
  const kural = activeIssue?.kural || {};
  const website = activeIssue?.websiteOfTheDay || {};
  const dispatches = activeIssue?.dispatches || [];
  const movieScript = activeIssue?.movieScript || {};
  const bookLines = activeIssue?.bookLines || {};
  const quote = activeIssue?.quote || {};
  const latlong = activeIssue?.latlong || {};
  const posterShowcase = activeIssue?.posterShowcase || {};

  return (
    <main className="digest-page">
      <div className="digest-shell">
        <div className="digest-top-utility">
          <div className="digest-top-copy">
            <h1 className="digest-page-heading">Pappater Email Digest</h1>
            <p className="digest-page-sub">
              Daily edition consolidating mockpoet writings, Tamil &amp; English words, Thirukkural, film lines, curated visual plates, and architecture of the web.
            </p>
          </div>

          <div className="digest-nav-controls" aria-label="Digest issue navigation">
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
          <article className="broadsheet" aria-label={`Pappater Issue ${activeIssue.issueNumber}`}>
            {/* 1. Masthead */}
            <header className="broadsheet-masthead">
              <p className="broadsheet-dateline">
                {activeIssue.dateLabel || activeIssue.date}, ISSUE {activeIssue.issueNumber}
              </p>
              <h2 className="broadsheet-wordmark">{activeIssue.masthead || 'PAPPATER'}</h2>
            </header>

            {/* 2. Hero Two-Up Artwork */}
            <section className="broadsheet-hero-grid" aria-label="Featured visual plates">
              <ArtworkFrame image={heroLeft} aspect="square" label="Plate I" />
              <ArtworkFrame image={heroRight} aspect="square" label="Plate II" />
            </section>

            {/* 3. Split Band: Black Word Sidebar + White Numbered Dispatches */}
            <section className="broadsheet-split-band" aria-label="Word of the Day and Reading Dispatches">
              <aside className="broadsheet-word-col">
                <p className="broadsheet-word-kicker">A Word</p>
                {englishWord.word && (
                  <div className="broadsheet-word-block">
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
                {dispatches.map((item) => {
                  const target = getDispatchLinkTarget(item);
                  return (
                    <div key={`${item.number}-${item.title}`} className="broadsheet-dispatch-item">
                      <div className="broadsheet-dispatch-head">
                        <span className="broadsheet-dispatch-num">{item.number}</span>
                        <span className="broadsheet-dispatch-collection">
                          {item.collection} &middot; {item.title}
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

            {/* 6. Website of the Day */}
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
                {website.moreUrl && (
                  <p className="broadsheet-website-more">
                    for more{' '}
                    <a
                      href={website.moreUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="broadsheet-inline-link"
                    >
                      {website.moreUrl}
                    </a>
                  </p>
                )}
              </div>
            </section>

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

            {/* 8. Black Footer Showcase */}
            <footer className="broadsheet-showcase-footer">
              <div className="broadsheet-showcase-grid">
                <div className="broadsheet-showcase-col">
                  <h4 className="broadsheet-showcase-heading">Movie Poster</h4>
                  <ArtworkFrame
                    image={posterShowcase.moviePoster || heroLeft}
                    aspect="poster"
                    label="Movie Poster"
                  />
                </div>
                <div className="broadsheet-showcase-col">
                  <h4 className="broadsheet-showcase-heading">Album Cover</h4>
                  <ArtworkFrame
                    image={posterShowcase.albumCover || heroRight}
                    aspect="poster"
                    label="Album Cover"
                  />
                </div>
              </div>

              <div className="broadsheet-copyright-row">
                <span className="broadsheet-edition-stamp">
                  PAPPATER ARCHIVE &middot; ISSUE {activeIssue.issueNumber}
                </span>
                <span className="broadsheet-copyright">
                  Copyright &copy; {yearLabel} Pappater, All rights reserved.
                </span>
              </div>
            </footer>
          </article>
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
