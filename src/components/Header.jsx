import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import './Header.css';

export default function Header({
  onEasterEggTrigger,
  showBack = false,
  showMenu = false,
  isNewsWirePage = false,
  isStrayInkPage = false,
  isDigestPage = false,
  isWordSearchPage = false,
  isBitmapsPage = false,
  onMenuToggle,
  onRandomRead,
}) {
  const location = useLocation();
  const headerRef = useRef(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const clickCountRef = useRef(0);
  const clickTimerRef = useRef(null);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const el = headerRef.current;
    if (!el || typeof document === 'undefined') return undefined;

    const syncHeight = () => {
      const measured = Math.ceil(el.getBoundingClientRect?.().height || 43);
      if (measured > 0) {
        document.documentElement.style.setProperty('--header-height', `${measured}px`);
      }
    };

    syncHeight();

    let observer = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(syncHeight);
      observer.observe(el);
    }
    window.addEventListener('resize', syncHeight);

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', syncHeight);
    };
  }, [showBack, showMenu, mobileMenuOpen]);

  const handleBrandClick = () => {
    setMobileMenuOpen(false);
    if (location.pathname !== '/' || !onEasterEggTrigger) return;
    clickCountRef.current += 1;
    clearTimeout(clickTimerRef.current);
    if (clickCountRef.current >= 5) {
      clickCountRef.current = 0;
      onEasterEggTrigger();
      return;
    }
    clickTimerRef.current = setTimeout(() => {
      clickCountRef.current = 0;
    }, 1500);
  };

  return (
    <header ref={headerRef} className={`floating-header ${mobileMenuOpen ? 'mobile-open' : ''}`}>
      <div className="floating-header-inner">
        <div className="floating-header-left">
          <Link to="/" className="floating-title" onClick={handleBrandClick}>
            mockpoet
          </Link>
        </div>

        <nav className="floating-header-nav" aria-label="Primary navigation">
          {showBack && (
            <Link
              to="/"
              className="back-link"
              aria-label="Back to Home"
              onClick={() => setMobileMenuOpen(false)}
            >
              ← Library
            </Link>
          )}
          <Link
            to="/wire"
            className={`digest-nav-trigger ${isNewsWirePage ? 'is-active' : ''}`}
            aria-label="News Wire"
            aria-current={isNewsWirePage ? 'page' : undefined}
            title="The Quiet Wire — Tamil Nadu, India & World awareness"
            onClick={() => setMobileMenuOpen(false)}
          >
            News
          </Link>
          <Link
            to="/digest"
            className={`digest-nav-trigger ${isDigestPage ? 'is-active' : ''}`}
            aria-label="Email Digest"
            aria-current={isDigestPage ? 'page' : undefined}
            title="MOCKPOET Daily Email Digest & 30-day archive"
            onClick={() => setMobileMenuOpen(false)}
          >
            Email Digest
          </Link>
          <Link
            to="/word-search"
            className={`digest-nav-trigger ${isWordSearchPage ? 'is-active' : ''}`}
            aria-label="Word Search"
            aria-current={isWordSearchPage ? 'page' : undefined}
            title="Daily Word Search puzzles"
            onClick={() => setMobileMenuOpen(false)}
          >
            Word Search
          </Link>
          <Link
            to="/bitmaps"
            className={`digest-nav-trigger ${isBitmapsPage ? 'is-active' : ''}`}
            aria-label="Daily Illustrations"
            aria-current={isBitmapsPage ? 'page' : undefined}
            title="Daily animated ink illustrations"
            onClick={() => setMobileMenuOpen(false)}
          >
            Illustrations
          </Link>
          <Link
            to="/stray-ink"
            className={`stray-wire-trigger ${isStrayInkPage ? 'is-active' : ''}`}
            aria-label="Stray Ink"
            aria-current={isStrayInkPage ? 'page' : undefined}
            title="Stray Ink — poems as they arrive"
            onClick={() => setMobileMenuOpen(false)}
          >
            Stray Ink
          </Link>
        </nav>

        <div className="floating-header-actions">
          {onRandomRead && (
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onRandomRead();
              }}
              className="header-cta-btn"
            >
              Random read ↗
            </button>
          )}
          <button
            type="button"
            className={`mobile-menu-toggle ${mobileMenuOpen ? 'active' : ''}`}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileMenuOpen ? 'Close ×' : 'Menu ▾'}
          </button>
          {showMenu && (
            <button
              type="button"
              onClick={onMenuToggle}
              className="hamburger-menu"
              aria-label="Toggle chapter list"
            >
              <span className="hamburger-line"></span>
              <span className="hamburger-line"></span>
              <span className="hamburger-line"></span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
