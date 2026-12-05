import './Footer.css';

export default function Footer({
  isReaderPage = false,
  theme = 'light',
  user = null,
  onThemeToggle,
  onOpenSettings,
  onEasterEggTrigger,
}) {
  if (isReaderPage) {
    return null;
  }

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
    </footer>
  );
}
