import { useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import './Header.css';

export default function Header({
  onEasterEggTrigger,
  showBack = false,
  showMenu = false,
  isHourlyPage = false,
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

        <div className="floating-header-right">
          {showBack && (
            <Link to="/" className="back-link" aria-label="Back to Home">
              ← Library
            </Link>
          )}
          {!showBack && !isHourlyPage && (
            <Link
              to="/hourly"
              className="hourly-wire-trigger"
              aria-label="Hourly Ink"
              title="Hourly Ink — latest hourly poem"
            >
              <span className="hourly-wire-dot" aria-hidden="true" />
              <span>Hourly Ink</span>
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
        </div>
      </div>
    </header>
  );
}
