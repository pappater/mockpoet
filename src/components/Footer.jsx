import { useState, useEffect, useRef } from 'react';
import BitmapHalftone from './BitmapHalftone';
import { createUniqueVisitSeed } from '../services/bitmapCatalogService';
import './Footer.css';

const REQUIRED_BOTTOM_PULLS = 3;

export default function Footer({
  isReaderPage = false,
  onEasterEggTrigger,
}) {
  const [pondZoom, setPondZoom] = useState(1);
  const [pondSeed] = useState(() => createUniqueVisitSeed(707));
  const [pondRevealed, setPondRevealed] = useState(false);
  const [pullProgress, setPullProgress] = useState(0);

  const pondRevealedRef = useRef(false);
  const pullCountRef = useRef(0);
  const lastPullTimeRef = useRef(0);
  const touchStartYRef = useRef(null);

  useEffect(() => {
    pondRevealedRef.current = pondRevealed;
  }, [pondRevealed]);

  useEffect(() => {
    if (isReaderPage || typeof window === 'undefined') return undefined;

    const getScrollMetrics = () => {
      const doc = document.documentElement;
      const scrollHeight = Math.max(doc?.scrollHeight || 0, document.body?.scrollHeight || 0);
      const viewportH = window.innerHeight || doc?.clientHeight || 0;
      const scrollY = window.scrollY ?? window.pageYOffset ?? doc?.scrollTop ?? 0;
      const remainingToBottom = scrollHeight - (scrollY + viewportH);
      return { scrollHeight, viewportH, scrollY, remainingToBottom };
    };

    const resetPulls = () => {
      if (pullCountRef.current !== 0) {
        pullCountRef.current = 0;
        setPullProgress(0);
      }
    };

    const registerBottomPull = () => {
      if (pondRevealedRef.current) return;
      const { scrollHeight, viewportH, scrollY, remainingToBottom } = getScrollMetrics();
      if (scrollHeight <= viewportH + 40 || scrollY <= 80 || remainingToBottom > 64) {
        return;
      }

      const now = Date.now();
      if (now - lastPullTimeRef.current < 140) {
        return;
      }
      if (lastPullTimeRef.current && now - lastPullTimeRef.current > 5000) {
        pullCountRef.current = 0;
      }

      lastPullTimeRef.current = now;
      pullCountRef.current += 1;
      const nextCount = Math.min(REQUIRED_BOTTOM_PULLS, pullCountRef.current);
      setPullProgress(nextCount);

      if (pullCountRef.current >= REQUIRED_BOTTOM_PULLS) {
        setPondRevealed(true);
      }
    };

    const handleScroll = () => {
      const { scrollHeight, viewportH, scrollY, remainingToBottom } = getScrollMetrics();
      if (scrollHeight <= viewportH + 40) {
        resetPulls();
        if (pondRevealedRef.current) {
          setPondRevealed(false);
        }
        return;
      }

      if (!pondRevealedRef.current) {
        if (remainingToBottom > 120) {
          resetPulls();
        }
        return;
      }

      if (scrollY <= 40 || remainingToBottom > 380) {
        resetPulls();
        setPondRevealed(false);
      }
    };

    const handleWheel = (e) => {
      if (e.deltaY > 10) {
        registerBottomPull();
      }
    };

    const handleTouchStart = (e) => {
      touchStartYRef.current = e.touches?.[0]?.clientY ?? null;
    };

    const handleTouchMove = (e) => {
      if (touchStartYRef.current == null) return;
      const currentY = e.touches?.[0]?.clientY;
      if (typeof currentY !== 'number') return;
      if (touchStartYRef.current - currentY > 24) {
        registerBottomPull();
        touchStartYRef.current = currentY;
      }
    };

    const handleKeyDown = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (['ArrowDown', 'PageDown', 'End', ' '].includes(e.key)) {
        registerBottomPull();
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll, { passive: true });
    window.addEventListener('wheel', handleWheel, { passive: true });
    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isReaderPage]);

  if (isReaderPage) {
    return null;
  }

  const stepPondZoom = (delta) => {
    setPondZoom((prev) => Math.max(1, Math.min(4, Math.round((prev + delta) * 10) / 10)));
  };

  const togglePond = () => {
    pullCountRef.current = 0;
    setPullProgress(0);
    setPondRevealed((prev) => !prev);
  };

  return (
    <footer className="app-footer">
      <div className="footer-inner">
        <span className="footer-wordmark">mockpoet</span>

        <div className="footer-utility-club">
          <a
            href="https://mockpoet.tumblr.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="footer-club-item"
            aria-label="Follow us on Tumblr"
          >
            Tumblr
          </a>

          <button
            type="button"
            onClick={togglePond}
            className="footer-club-btn footer-pond-toggle"
            aria-expanded={pondRevealed}
            aria-label={pondRevealed ? 'Hide courtyard pond' : 'Reveal courtyard pond'}
            title="Reveal the animated courtyard pond (or pull down 3× at page bottom)"
          >
            {pondRevealed
              ? 'Hide pond ⌃'
              : pullProgress > 0
                ? `Courtyard pond (${pullProgress}/${REQUIRED_BOTTOM_PULLS}) ⌄`
                : 'Courtyard pond ⌄'}
          </button>

          {onEasterEggTrigger && (
            <button
              type="button"
              className="footer-secret-fleuron"
              onClick={onEasterEggTrigger}
              aria-label="Open Pocket Notes"
              title="Pocket Notes"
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
