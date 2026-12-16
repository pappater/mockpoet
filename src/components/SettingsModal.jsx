import { useState, useEffect } from 'react';
import { googleSignIn, googleSignOut } from '../services/authService';
import {
  getUserSettings,
  saveUserSettings,
  restorePrivateProfile,
} from '../services/gistSettingsService';
import {
  SUBSCRIBER_COUNT_EVENT,
  isDigestAdminUser,
  loadAllWordSearchProgressFromFirestore,
  loadDigestSubscriberCount,
  loadUserSettingsFromFirestore,
  reconcileDigestSubscriberCountFromFirestore,
  saveUserSettingsToFirestore,
  subscribeGuestEmailToFirestore,
} from '../services/firestoreService';
import {
  supportsNotifications,
  requestNotificationPermission,
  triggerQuoteNotification,
  initializeNotificationPolling,
} from '../services/notificationService';
import './SettingsModal.css';

const CONTENT_TYPE_OPTIONS = [
  { key: 'quotes', label: 'Quotes' },
  { key: 'poems', label: 'Poems' },
  { key: 'short_stories', label: 'Short Stories' },
  { key: 'essays', label: 'Essays' },
];

export default function SettingsModal({ isOpen, onClose, user }) {
  const [settings, setSettings] = useState(() => getUserSettings(user));
  const [guestEmail, setGuestEmail] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [busyAction, setBusyAction] = useState('');
  const [subscriberCount, setSubscriberCount] = useState(null);

  const browserSupportsNotifs = supportsNotifications();

  useEffect(() => {
    if (!isOpen) return undefined;
    const localSettings = getUserSettings(user);
    setSettings(localSettings);
    setGuestEmail(localSettings.emailDigest?.email || '');
    setStatusMessage('');
    setErrorMessage('');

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

    if (user?.uid) {
      loadUserSettingsFromFirestore(user)
        .then((remote) => {
          if (!cancelled && remote) {
            setSettings(remote);
            saveUserSettings(remote, user);
          }
        })
        .catch(() => {
          // Local preferences remain available if offline
        });
    }
    return () => {
      cancelled = true;
      window.removeEventListener(SUBSCRIBER_COUNT_EVENT, onCountChanged);
    };
  }, [isOpen, user]);

  if (!isOpen) return null;

  const persistToCloud = async (nextSettings, targetUser = user) => {
    if (!targetUser?.uid) return;
    try {
      await saveUserSettingsToFirestore(nextSettings, targetUser);
    } catch {
      // Structured error logged in firestoreService; keep local state responsive
    }
  };

  const updateSettings = (next, { syncCloud = true } = {}) => {
    setSettings(next);
    saveUserSettings(next, user);
    if (syncCloud && user?.uid) {
      persistToCloud(next, user);
    }
  };

  const handleSignIn = async () => {
    setBusyAction('auth');
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await googleSignIn();
      if (res?.user) {
        const remote = await loadUserSettingsFromFirestore(res.user).catch(() => null);
        const loaded = remote || restorePrivateProfile(res.user);
        setSettings(loaded);
        saveUserSettings(loaded, res.user);
        if (!remote) {
          await persistToCloud(loaded, res.user);
        }
        loadAllWordSearchProgressFromFirestore(res.user).catch(() => {});
        if (isDigestAdminUser(res.user)) {
          reconcileDigestSubscriberCountFromFirestore(res.user, { force: true }).catch(() => {});
        }
        setStatusMessage(`Signed in as ${res.user.email}.`);
      }
    } catch (err) {
      setErrorMessage(err.message || 'Google Sign-In could not be completed.');
    } finally {
      setBusyAction('');
    }
  };

  const handleSignOut = async () => {
    setBusyAction('auth');
    setErrorMessage('');
    setStatusMessage('');
    try {
      await googleSignOut();
      setStatusMessage('Signed out.');
    } catch (err) {
      setErrorMessage(err.message);
    } finally {
      setBusyAction('');
    }
  };

  const handleToggleNotifications = async (checked) => {
    setErrorMessage('');
    setStatusMessage('');

    if (checked) {
      if (!browserSupportsNotifs) {
        setErrorMessage('Browser notifications are not supported on this device.');
        return;
      }
      let granted = window.Notification?.permission === 'granted';
      if (!granted) {
        granted = await requestNotificationPermission();
      }
      if (!granted) {
        localStorage.setItem('mockpoet_notifications_enabled', 'false');
        setErrorMessage('Notification permission was denied in your browser.');
        return;
      }
      localStorage.setItem('mockpoet_notifications_enabled', 'true');
      const next = {
        ...settings,
        notifications: {
          ...settings.notifications,
          enabled: true,
        },
      };
      updateSettings(next);
      initializeNotificationPolling();
      setStatusMessage('Quote notifications enabled.');
      return;
    }

    localStorage.setItem('mockpoet_notifications_enabled', 'false');
    const next = {
      ...settings,
      notifications: {
        ...settings.notifications,
        enabled: false,
      },
    };
    updateSettings(next);
    initializeNotificationPolling();
    setStatusMessage('Quote notifications paused.');
  };

  const updateNotificationField = (field, value) => {
    setErrorMessage('');
    const next = {
      ...settings,
      notifications: {
        ...settings.notifications,
        [field]: value,
      },
    };
    updateSettings(next);
    if (next.notifications.enabled) {
      initializeNotificationPolling();
    }
  };

  const handleToggleContentType = (typeKey) => {
    const current = Array.isArray(settings.notifications?.contentTypes)
      ? settings.notifications.contentTypes
      : ['quotes', 'poems', 'short_stories', 'essays'];
    const exists = current.includes(typeKey);
    if (exists && current.length === 1) {
      return;
    }
    const nextTypes = exists
      ? current.filter((t) => t !== typeKey)
      : [...current, typeKey];
    updateNotificationField('contentTypes', nextTypes);
  };

  const handleSendTestNotification = async () => {
    setBusyAction('test-notif');
    setErrorMessage('');
    setStatusMessage('');
    try {
      if (window.Notification?.permission !== 'granted') {
        const granted = await requestNotificationPermission();
        if (!granted) {
          setErrorMessage('Notification permission was denied in your browser.');
          return;
        }
      }
      const res = await triggerQuoteNotification(settings);
      if (res.sent) {
        setStatusMessage('Sent a test quote notification.');
      } else {
        setErrorMessage(res.reason || 'Could not send notification.');
      }
    } catch (err) {
      setErrorMessage(err.message || 'Could not send notification.');
    } finally {
      setBusyAction('');
    }
  };

  const handleOptInToggle = (checked) => {
    setErrorMessage('');
    const next = {
      ...settings,
      emailDigest: {
        ...settings.emailDigest,
        optedIn: checked,
        email: user?.email || settings.emailDigest.email,
      },
    };
    updateSettings(next);
    setStatusMessage(
      checked ? 'Opted in to daily email digest.' : 'Opted out of daily email digest.'
    );
  };

  const handleGuestSubscribe = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');
    setBusyAction('subscribe');
    try {
      const savedEmail = await subscribeGuestEmailToFirestore(guestEmail);
      const next = {
        ...settings,
        emailDigest: {
          ...settings.emailDigest,
          optedIn: true,
          email: savedEmail,
        },
      };
      updateSettings(next, { syncCloud: false });
      setGuestEmail(savedEmail);
      setStatusMessage(`Subscribed ${savedEmail} for daily emails.`);
    } catch (err) {
      setErrorMessage(err.message || 'Could not subscribe right now.');
    } finally {
      setBusyAction('');
    }
  };

  const handleGuestUnsubscribe = () => {
    setErrorMessage('');
    const next = {
      ...settings,
      emailDigest: {
        ...settings.emailDigest,
        optedIn: false,
      },
    };
    updateSettings(next, { syncCloud: false });
    setStatusMessage('Subscription paused on this device.');
  };

  const handleSyncCount = async () => {
    if (!isDigestAdminUser(user)) return;
    setBusyAction('sync-count');
    setErrorMessage('');
    setStatusMessage('');
    try {
      const count = await reconcileDigestSubscriberCountFromFirestore(user, { force: true });
      if (typeof count === 'number') {
        setSubscriberCount(count);
        setStatusMessage(
          `Synced ${count.toLocaleString()} ${count === 1 ? 'subscriber' : 'subscribers'} from Firestore.`
        );
      } else {
        setErrorMessage('Could not sync subscriber count from Firestore right now.');
      }
    } catch (err) {
      setErrorMessage(err?.message || 'Could not sync subscriber count from Firestore.');
    } finally {
      setBusyAction('');
    }
  };

  const isAdmin = isDigestAdminUser(user);
  const activeContentTypes = Array.isArray(settings.notifications?.contentTypes)
    ? settings.notifications.contentTypes
    : ['quotes', 'poems', 'short_stories', 'essays'];

  return (
    <div className="settings-backdrop" onClick={onClose} role="presentation">
      <div
        className="settings-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Reader Preferences"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="settings-header">
          <h2 className="settings-title">Reader Preferences</h2>
          <button
            type="button"
            className="settings-close-btn"
            onClick={onClose}
            aria-label="Close settings"
          >
            ✕
          </button>
        </div>

        <div className="settings-body">
          {statusMessage && <div className="settings-banner success">{statusMessage}</div>}
          {errorMessage && <div className="settings-banner error">{errorMessage}</div>}

          <section className="settings-section">
            <h3 className="settings-section-title">Account</h3>
            {user ? (
              <div className="account-card">
                <div className="account-info">
                  {user.photoURL && (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'Profile'}
                      className="account-avatar"
                      referrerPolicy="no-referrer"
                    />
                  )}
                  <div>
                    <div className="account-name">{user.displayName || 'Reader'}</div>
                    <div className="account-email">{user.email}</div>
                  </div>
                </div>
                <button
                  type="button"
                  className="settings-btn-outline"
                  onClick={handleSignOut}
                  disabled={busyAction === 'auth'}
                >
                  Sign out
                </button>
              </div>
            ) : (
              <div className="gsi-wrap">
                <button
                  type="button"
                  className="gsi-material-button"
                  onClick={handleSignIn}
                  disabled={busyAction === 'auth'}
                >
                  <div className="gsi-material-button-state"></div>
                  <div className="gsi-material-button-content-wrapper">
                    <div className="gsi-material-button-icon">
                      <svg
                        version="1.1"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 48 48"
                        style={{ display: 'block' }}
                      >
                        <path
                          fill="#EA4335"
                          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                        />
                        <path
                          fill="#4285F4"
                          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                        />
                        <path
                          fill="#34A853"
                          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                        />
                      </svg>
                    </div>
                    <span className="gsi-material-button-contents">
                      {busyAction === 'auth' ? 'Signing in…' : 'Sign in with Google'}
                    </span>
                  </div>
                </button>
              </div>
            )}
          </section>

          <section className="settings-section">
            <h3 className="settings-section-title">App Quote Notifications</h3>
            <label className="settings-toggle-row">
              <input
                type="checkbox"
                checked={Boolean(settings.notifications?.enabled)}
                onChange={(e) => handleToggleNotifications(e.target.checked)}
                disabled={!browserSupportsNotifs}
              />
              <span>Enable subtle quote notifications in this browser</span>
            </label>

            {!browserSupportsNotifs && (
              <p className="settings-note">Browser notifications are not supported on this device.</p>
            )}

            {browserSupportsNotifs && settings.notifications?.enabled && (
              <div className="notif-panel">
                <div className="notif-select-grid">
                  <label className="settings-field">
                    <span>Language</span>
                    <select
                      value={settings.notifications?.language || 'both'}
                      onChange={(e) => updateNotificationField('language', e.target.value)}
                    >
                      <option value="both">English &amp; Tamil</option>
                      <option value="english">English only</option>
                      <option value="tamil">Tamil only</option>
                    </select>
                  </label>

                  <label className="settings-field">
                    <span>Frequency</span>
                    <select
                      value={String(settings.notifications?.intervalMinutes || 60)}
                      onChange={(e) =>
                        updateNotificationField('intervalMinutes', Number(e.target.value))
                      }
                    >
                      <option value="30">Every 30 minutes</option>
                      <option value="60">Every 1 hour</option>
                      <option value="120">Every 2 hours</option>
                      <option value="240">Every 4 hours</option>
                      <option value="1440">Daily</option>
                    </select>
                  </label>
                </div>

                <div className="notif-types-row" role="group" aria-label="Notification content types">
                  {CONTENT_TYPE_OPTIONS.map((opt) => {
                    const checked = activeContentTypes.includes(opt.key);
                    return (
                      <label key={opt.key} className="notif-type-check">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleContentType(opt.key)}
                        />
                        <span>{opt.label}</span>
                      </label>
                    );
                  })}
                </div>

                <div className="notif-actions-row">
                  <button
                    type="button"
                    className="settings-btn-outline"
                    onClick={handleSendTestNotification}
                    disabled={busyAction === 'test-notif'}
                  >
                    {busyAction === 'test-notif' ? 'Sending…' : 'Send test quote'}
                  </button>
                </div>
              </div>
            )}
          </section>

          <section className="settings-section">
            <div className="settings-section-head">
              <h3 className="settings-section-title">Daily Email Digest</h3>
              <div className="settings-section-meta">
                {typeof subscriberCount === 'number' && (
                  <span className="settings-section-count">
                    {subscriberCount.toLocaleString()}{' '}
                    {subscriberCount === 1 ? 'subscriber' : 'subscribers'}
                  </span>
                )}
                {isAdmin && (
                  <button
                    type="button"
                    className="settings-section-sync"
                    onClick={handleSyncCount}
                    disabled={busyAction === 'sync-count'}
                  >
                    {busyAction === 'sync-count' ? 'Syncing…' : 'Sync'}
                  </button>
                )}
              </div>
            </div>
            {user ? (
              <label className="settings-toggle-row">
                <input
                  type="checkbox"
                  checked={Boolean(settings.emailDigest?.optedIn)}
                  onChange={(e) => handleOptInToggle(e.target.checked)}
                />
                <span>Opt in to daily short story &amp; quote emails</span>
              </label>
            ) : settings.emailDigest?.optedIn && settings.emailDigest?.email ? (
              <div className="account-card">
                <div>
                  <div className="account-name">Subscribed</div>
                  <div className="account-email">{settings.emailDigest.email}</div>
                </div>
                <button
                  type="button"
                  className="settings-btn-outline"
                  onClick={handleGuestUnsubscribe}
                >
                  Change
                </button>
              </div>
            ) : (
              <form className="settings-subscribe-row" onSubmit={handleGuestSubscribe}>
                <input
                  type="email"
                  value={guestEmail}
                  onChange={(e) => setGuestEmail(e.target.value)}
                  placeholder="reader@example.com"
                  aria-label="Email address"
                  required
                />
                <button
                  type="submit"
                  className="settings-btn-primary"
                  disabled={busyAction === 'subscribe'}
                >
                  {busyAction === 'subscribe' ? 'Subscribing…' : 'Subscribe'}
                </button>
              </form>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
