import { useState, useEffect } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import { getUserSettings, saveUserSettings } from '../services/gistSettingsService';
import {
  SUBSCRIBER_COUNT_EVENT,
  isDigestAdminUser,
  loadDigestSubscriberCount,
  reconcileDigestSubscriberCountFromFirestore,
  saveUserSettingsToFirestore,
  subscribeGuestEmailToFirestore,
} from '../services/firestoreService';
import './DigestSubscribeBar.css';

export default function DigestSubscribeBar({
  user = null,
  onOpenSettings = null,
  variant = 'bar',
  className = '',
}) {
  const hasRouter = useInRouterContext();
  const [settings, setSettings] = useState(() => getUserSettings(user));
  const [email, setEmail] = useState(() => getUserSettings(user)?.emailDigest?.email || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [subscriberCount, setSubscriberCount] = useState(null);

  useEffect(() => {
    let cancelled = false;
    loadDigestSubscriberCount()
      .then((count) => {
        if (!cancelled && typeof count === 'number') {
          setSubscriberCount(count);
        }
      })
      .catch(() => {
        // Non-blocking stats lookup
      });

    if (user && isDigestAdminUser(user)) {
      reconcileDigestSubscriberCountFromFirestore(user)
        .then((count) => {
          if (!cancelled && typeof count === 'number') {
            setSubscriberCount(count);
          }
        })
        .catch(() => {
          // Non-blocking admin sync
        });
    }

    const onCountChanged = (evt) => {
      const nextCount = evt?.detail?.count;
      if (typeof nextCount === 'number' && !cancelled) {
        setSubscriberCount(nextCount);
      }
    };

    window.addEventListener(SUBSCRIBER_COUNT_EVENT, onCountChanged);
    return () => {
      cancelled = true;
      window.removeEventListener(SUBSCRIBER_COUNT_EVENT, onCountChanged);
    };
  }, [user]);

  useEffect(() => {
    const sync = () => {
      const current = getUserSettings(user);
      setSettings(current);
      if (current?.emailDigest?.email) {
        setEmail(current.emailDigest.email);
      } else if (!user) {
        setEmail('');
      }
    };

    sync();
    window.addEventListener('mockpoetSettingsChanged', sync);
    return () => window.removeEventListener('mockpoetSettingsChanged', sync);
  }, [user]);

  const isSubscribed = Boolean(
    settings?.emailDigest?.optedIn && (user?.email || settings?.emailDigest?.email)
  );
  const activeEmail = user?.email || settings?.emailDigest?.email || '';

  const handleGuestSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const savedEmail = await subscribeGuestEmailToFirestore(email);
      const next = {
        ...settings,
        emailDigest: {
          ...settings.emailDigest,
          optedIn: true,
          email: savedEmail,
        },
      };
      setSettings(next);
      saveUserSettings(next, null);
      setEmail(savedEmail);
      setNotice('Subscribed.');
    } catch (err) {
      setError(err?.message || 'Could not subscribe right now.');
    } finally {
      setBusy(false);
    }
  };

  const handleSignedInOptIn = async () => {
    if (!user) return;
    setError('');
    setNotice('');
    setBusy(true);
    const next = {
      ...settings,
      emailDigest: {
        ...settings.emailDigest,
        optedIn: true,
        email: user.email || settings?.emailDigest?.email || '',
      },
    };
    setSettings(next);
    saveUserSettings(next, user);
    try {
      await saveUserSettingsToFirestore(next, user);
      setNotice('Subscribed.');
    } catch (err) {
      setError(err?.message || 'Could not save preference right now.');
    } finally {
      setBusy(false);
    }
  };

  const handleChangeGuest = () => {
    setError('');
    setNotice('');
    const next = {
      ...settings,
      emailDigest: {
        ...settings.emailDigest,
        optedIn: false,
      },
    };
    setSettings(next);
    saveUserSettings(next, null);
  };

  const isFeatured = variant === 'featured';
  const rootClasses = [
    'digest-subscribe',
    isFeatured
      ? 'digest-subscribe--featured'
      : variant === 'compact'
        ? 'digest-subscribe--compact'
        : variant === 'grid'
          ? 'digest-subscribe--grid'
          : 'digest-subscribe--bar',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <section className={rootClasses} aria-label="Daily email digest subscription">
      <div className="digest-subscribe-row">
        <div className="digest-subscribe-copy">
          <div className="digest-subscribe-head">
            <span className="digest-subscribe-title">
              {isFeatured ? 'Subscribe to the Daily Digest' : 'Daily digest'}
            </span>
            {typeof subscriberCount === 'number' && (
              <>
                <span className="digest-subscribe-sep" aria-hidden="true">&middot;</span>
                <span className="digest-subscribe-count">
                  {subscriberCount.toLocaleString()}{' '}
                  {subscriberCount === 1 ? 'subscriber' : 'subscribers'}
                </span>
              </>
            )}
            {hasRouter ? (
              <Link to="/digest" className="digest-subscribe-archive-link">
                {isFeatured ? 'Browse all issues →' : 'Read issues →'}
              </Link>
            ) : (
              <a href="/digest" className="digest-subscribe-archive-link">
                {isFeatured ? 'Browse all issues →' : 'Read issues →'}
              </a>
            )}
          </div>
          <span className="digest-subscribe-desc">
            {isSubscribed
              ? `Subscribed · ${activeEmail}`
              : isFeatured
                ? 'One quiet morning edition every day: English & Tamil words of the day, Thirukkural, essays, short fiction, pocket notes, world news & a fresh word search puzzle.'
                : 'MOCKPOET daily words, Thirukkural, short fiction, essays & visual plates.'}
          </span>
        </div>

        <div className="digest-subscribe-controls">
          {isSubscribed ? (
            <div className="digest-subscribe-done">
              {notice && <span className="digest-subscribe-status">{notice}</span>}
              {user && onOpenSettings ? (
                <button
                  type="button"
                  className="digest-subscribe-link"
                  onClick={onOpenSettings}
                >
                  Preferences
                </button>
              ) : !user ? (
                <button
                  type="button"
                  className="digest-subscribe-link"
                  onClick={handleChangeGuest}
                >
                  Change
                </button>
              ) : null}
            </div>
          ) : user ? (
            <button
              type="button"
              className="digest-subscribe-btn"
              onClick={handleSignedInOptIn}
              disabled={busy}
            >
              {busy ? 'Saving…' : 'Subscribe'}
            </button>
          ) : (
            <form className="digest-subscribe-form" onSubmit={handleGuestSubmit}>
              <input
                type="email"
                className="digest-subscribe-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                aria-label="Email address for daily digest"
                required
              />
              <button type="submit" className="digest-subscribe-btn" disabled={busy}>
                {busy ? 'Subscribing…' : 'Subscribe'}
              </button>
            </form>
          )}
        </div>
      </div>

      {error && (
        <p className="digest-subscribe-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
