import { useState, useEffect } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import BitmapHalftone from './BitmapHalftone';
import { createUniqueVisitSeed } from '../services/bitmapCatalogService';
import './Footer.css';

export default function Footer({
  isReaderPage = false,
  theme = 'light',
  user = null,
  onThemeToggle,
  onOpenSettings,
  onEasterEggTrigger,
}) {
  const hasRouter = useInRouterContext();
  const [pondZoom, setPondZoom] = useState(1);
  const [pondSeed] = useState(() => createUniqueVisitSeed(707));
  const [pondRevealed, setPondRevealed] = useState(false);

  useEffect(() => {
    if (isReaderPage || typeof window === 'undefined') return undefined;

    const checkDeepBottomScroll = () => {
      const doc = document.documentElement;
      const scrollHeight = Math.max(doc?.scrollHeight || 0, document.body?.scrollHeight || 0);
      const viewportH = window.innerHeight || doc?.clientHeight || 0;
      const scrollY = window.scrollY ?? window.pageYOffset ?? doc?.scrollTop ?? 0;

      // Require actual downward scrolling on the page before revealing at the deep bottom
      if (scrollHeight <= viewportH + 40) {
        setPondRevealed(false);
        return;
      }

      const remainingToBottom = scrollHeight - (scrollY + viewportH);
      setPondRevealed((prev) => {
        if (!prev) {
          return scrollY > 120 && remainingToBottom <= 72;
        }
        // Hysteresis accounts for the 220px pond height added once expanded
        return scrollY > 60 && remainingToBottom <= 360;
      });
    };

    checkDeepBottomScroll();
    window.addEventListener('scroll', checkDeepBottomScroll, { passive: true });
    window.addEventListener('resize', checkDeepBottomScroll, { passive: true });

    return () => {
      window.removeEventListener('scroll', checkDeepBottomScroll);
      window.removeEventListener('resize', checkDeepBottomScroll);
    };
  }, [isReaderPage]);

  if (isReaderPage) {
    return null;
  }

  const stepPondZoom = (delta) => {
    setPondZoom((prev) => Math.max(1, Math.min(4, Math.round((prev + delta) * 10) / 10)));
  };

  return (
    <footer className="app-footer">
      <div className="footer-inner">
        <span className="footer-wordmark">mockpoet</span>

        <div className="footer-utility-club">
          {hasRouter ? (
            <>
              <Link
                to="/digest"
                className="footer-club-item"
                aria-label="Email Digest"
                title="MOCKPOET Daily Email Digest"
              >
                Email Digest
              </Link>
              <Link
                to="/word-search"
                className="footer-club-item"
                aria-label="Word Search"
                title="Daily Word Search puzzles"
              >
                Word Search
              </Link>
            </>
          ) : (
            <>
              <a
                href="/digest"
                className="footer-club-item"
                aria-label="Email Digest"
                title="MOCKPOET Daily Email Digest"
              >
                Email Digest
              </a>
              <a
                href="/word-search"
                className="footer-club-item"
                aria-label="Word Search"
                title="Daily Word Search puzzles"
              >
                Word Search
              </a>
            </>
          )}

          <a
            href="https://mockpoet.tumblr.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="footer-club-item"
            aria-label="Follow us on Tumblr"
          >
            Tumblr
          </a>

          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="footer-club-btn"
              aria-label="Open settings"
              title="Account, Quote Notifications & Email Digest"
            >
              {user?.photoURL && (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Account'}
                  className="footer-user-avatar"
                  referrerPolicy="no-referrer"
                />
              )}
              <span>{user ? 'Account' : 'Settings'}</span>
            </button>
          )}

          {onThemeToggle && (
            <button
              type="button"
              onClick={onThemeToggle}
              className="footer-club-btn"
              aria-label="Toggle theme"
              title={theme === 'dark' ? 'Switch to Light theme' : 'Switch to Dark theme'}
            >
              {theme === 'dark' ? 'Light mode' : 'Dark mode'}
            </button>
          )}

          {onEasterEggTrigger && (
            <button
              type="button"
              className="footer-secret-fleuron"
              onClick={onEasterEggTrigger}
              aria-label="Open secret typewriter note"
              title="❧"
            >
              ❧
            </button>
          )}
        </div>
      </div>

      <section
        className={`footer-pond-band ${pondRevealed ? 'is-revealed' : 'is-collapsed'}`}
        aria-label="Courtyard pond illustration"
      >
        <BitmapHalftone
          scene="bayer_pond"
          seed={pondSeed}
          fullBleed={true}
          zoomable={true}
          animate={pondRevealed}
          zoom={pondZoom}
          onZoomChange={setPondZoom}
          width={1280}
          height={220}
          className="footer-pond-canvas"
          ariaLabel={`Minimalist pond with swimming fish and drifting turtles (${pondZoom.toFixed(1)}x zoom)`}
        />

        <div className="footer-pond-hud" role="group" aria-label="Pond zoom controls">
          <button
            type="button"
            className="footer-pond-btn"
            onClick={() => stepPondZoom(-0.5)}
            disabled={pondZoom <= 1}
            aria-label="Zoom out pond"
            title="Zoom out"
          >
            −
          </button>
          <button
            type="button"
            className="footer-pond-btn footer-pond-readout"
            onClick={() => setPondZoom(1)}
            disabled={pondZoom <= 1}
            aria-label="Reset pond zoom"
            title="Reset zoom"
          >
            {pondZoom.toFixed(1)}×
          </button>
          <button
            type="button"
            className="footer-pond-btn"
            onClick={() => stepPondZoom(0.5)}
            disabled={pondZoom >= 4}
            aria-label="Zoom in pond"
            title="Zoom in"
          >
            +
          </button>
        </div>
      </section>
    </footer>
  );
}
