import { useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import './Header.css';

export default function Header({
  onEasterEggTrigger,
  showBack = false,
  showMenu = false,
  isStrayInkPage = false,
  isDigestPage = false,
  isWordSearchPage = false,
  isBitmapsPage = false,
  onMenuToggle,
  onRandomRead,
}) {
  const location = useLocation();
  const clickCountRef = useRef(0);
  const clickTimerRef = useRef(null);

  const handleBrandClick = () => {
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
    <header className="floating-header">
      <div className="floating-header-inner">
        <div className="floating-header-left">
          <Link to="/" className="floating-title" onClick={handleBrandClick}>
            mockpoet
          </Link>
        </div>

        <nav className="floating-header-nav" aria-label="Primary navigation">
          {showBack && (
            <Link to="/" className="back-link" aria-label="Back to Home">
              ← Library
            </Link>
          )}
          <Link
            to="/digest"
            className={`digest-nav-trigger ${isDigestPage ? 'is-active' : ''}`}
            aria-label="Email Digest"
            aria-current={isDigestPage ? 'page' : undefined}
            title="MOCKPOET Daily Email Digest & 30-day archive"
          >
            Email Digest
          </Link>
          <Link
            to="/word-search"
            className={`digest-nav-trigger ${isWordSearchPage ? 'is-active' : ''}`}
            aria-label="Word Search"
            aria-current={isWordSearchPage ? 'page' : undefined}
            title="Daily Word Search puzzles"
          >
            Word Search
          </Link>
          <Link
            to="/bitmaps"
            className={`digest-nav-trigger ${isBitmapsPage ? 'is-active' : ''}`}
            aria-label="Daily Bitmaps"
            aria-current={isBitmapsPage ? 'page' : undefined}
            title="Daily animated Bayer bitmap studies"
          >
            Bitmaps
          </Link>
          <Link
            to="/stray-ink"
            className={`stray-wire-trigger ${isStrayInkPage ? 'is-active' : ''}`}
            aria-label="Stray Ink"
            aria-current={isStrayInkPage ? 'page' : undefined}
            title="Stray Ink — poems as they arrive"
          >
            Stray Ink
          </Link>
        </nav>

        <div className="floating-header-actions">
          {onRandomRead && (
            <button
              type="button"
              onClick={onRandomRead}
              className="header-cta-btn"
            >
              Random read ↗
            </button>
          )}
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
