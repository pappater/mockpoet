import { Link } from 'react-router-dom';
import './Footer.css';

export default function Footer({ isReaderPage = false, onEasterEggTrigger }) {
  if (isReaderPage) {
    return null;
  }

  return (
    <footer className="app-footer">
      <div className="footer-inner">
        <span className="footer-wordmark">mockpoet</span>
        <div className="footer-right-group">
          <span className="footer-links-row">
            Daily poems on{' '}
            <a
              href="https://mockpoet.tumblr.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="footer-link"
            >
              Tumblr
            </a>
            {' · '}
            <Link to="/hourly" className="footer-link">
              Hourly Ink
            </Link>
          </span>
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
    </footer>
  );
}
