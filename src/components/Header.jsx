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
  onMenuToggle,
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

        <nav className="floating-header-right" aria-label="Primary navigation">
          {showBack && (
            <Link to="/" className="back-link" aria-label="Back to Home">
              ← Library
            </Link>
          )}
          {!showBack && !isDigestPage && (
            <Link
              to="/digest"
              className="digest-nav-trigger"
              aria-label="Email Digest"
              title="MOCKPOET Daily Email Digest & 30-day archive"
            >
              Email Digest
            </Link>
          )}
          {!showBack && !isWordSearchPage && (
            <Link
              to="/word-search"
              className="digest-nav-trigger"
              aria-label="Word Search"
              title="Daily Word Search puzzles"
            >
              Word Search
            </Link>
          )}
          {!showBack && !isStrayInkPage && (
            <Link
              to="/stray-ink"
              className="stray-wire-trigger"
              aria-label="Stray Ink"
              title="Stray Ink — poems as they arrive"
            >
              Stray Ink
            </Link>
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
        </nav>
      </div>
    </header>
  );
}
