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
  user = null,
  theme = 'light',
  onThemeToggle = null,
  onOpenSettings = null,
}) {
  const location = useLocation();
  const headerRef = useRef(null);
  const accountWrapRef = useRef(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const clickCountRef = useRef(0);
  const clickTimerRef = useRef(null);

  useEffect(() => {
    setMobileMenuOpen(false);
    setAccountMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!accountMenuOpen || typeof document === 'undefined') return undefined;

    const handlePointerDown = (e) => {
      if (accountWrapRef.current && !accountWrapRef.current.contains(e.target)) {
        setAccountMenuOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setAccountMenuOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [accountMenuOpen]);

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
    setAccountMenuOpen(false);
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
                setAccountMenuOpen(false);
                onRandomRead();
              }}
              className="header-cta-btn"
            >
              Random read ↗
            </button>
          )}
          <div className="header-account-wrap" ref={accountWrapRef}>
            <button
              type="button"
              className={`header-account-btn ${accountMenuOpen ? 'is-open' : ''}`}
              onClick={() => {
                setMobileMenuOpen(false);
                setAccountMenuOpen((prev) => !prev);
              }}
              aria-expanded={accountMenuOpen}
              aria-haspopup="menu"
              aria-label="Account and preferences"
              title={
                user
                  ? `${user.displayName || user.email} — Account & Preferences`
                  : 'Account & Preferences'
              }
            >
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt=""
                  className="header-account-avatar"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                  className="header-account-icon"
                >
                  <circle cx="8" cy="5.25" r="2.75" stroke="currentColor" strokeWidth="1.5" />
                  <path
                    d="M2.5 14C2.5 11.2 4.96 9.5 8 9.5C11.04 9.5 13.5 11.2 13.5 14"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  />
                </svg>
              )}
            </button>

            {accountMenuOpen && (
              <div className="header-account-menu" role="menu" aria-label="Account and preferences menu">
                <div className="header-account-identity">
                  <span className="header-account-kicker">
                    {user ? 'Signed in' : 'Reader account'}
                  </span>
                  <strong className="header-account-name">
                    {user ? user.displayName || user.email || 'Reader' : 'Guest reader'}
                  </strong>
                  {user?.email && user?.displayName && (
                    <span className="header-account-email">{user.email}</span>
                  )}
                </div>

                {onOpenSettings && (
                  <button
                    type="button"
                    role="menuitem"
                    className="header-account-item"
                    aria-label="Open settings"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onOpenSettings();
                    }}
                  >
                    <span>{user ? 'Account & Digest Settings' : 'Sign in & Preferences'}</span>
                    <span className="header-account-meta">↗</span>
                  </button>
                )}

                {onThemeToggle && (
                  <button
                    type="button"
                    role="menuitem"
                    className="header-account-item"
                    aria-label="Toggle theme"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onThemeToggle();
                    }}
                  >
                    <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
                    <span className="header-account-meta">{theme === 'dark' ? 'SUN' : 'INK'}</span>
                  </button>
                )}

                {onEasterEggTrigger && (
                  <button
                    type="button"
                    role="menuitem"
                    className="header-account-item"
                    aria-label="Open Pocket Notes"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onEasterEggTrigger();
                    }}
                  >
                    <span>Pocket Notes</span>
                    <span className="header-account-meta">❧</span>
                  </button>
                )}

                <a
                  href="https://mockpoet.tumblr.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  role="menuitem"
                  className="header-account-item"
                  onClick={() => setAccountMenuOpen(false)}
                >
                  <span>Tumblr</span>
                  <span className="header-account-meta">↗</span>
                </a>
              </div>
            )}
          </div>
          <button
            type="button"
            className={`mobile-menu-toggle ${mobileMenuOpen ? 'active' : ''}`}
            onClick={() => {
              setAccountMenuOpen(false);
              setMobileMenuOpen((prev) => !prev);
            }}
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
