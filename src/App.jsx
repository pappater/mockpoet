import { Component, useState, useEffect, useRef } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import Header from './components/Header';
import Footer from './components/Footer';
import NotificationPrompt from './components/NotificationPrompt';
import SettingsModal from './components/SettingsModal';
import SecretMuseModal from './components/SecretMuseModal';
import Home from './pages/Home';
import Reader from './pages/Reader';
import StrayInk from './pages/StrayInk';
import Digest from './pages/Digest';
import WordSearch from './pages/WordSearch';
import DailyBitmaps from './pages/DailyBitmaps';
import NewsWire from './pages/NewsWire';
import { useTheme } from './hooks/useTheme';
import { getCachedAuthUserHint, initAuth } from './services/authService';
import {
  isDigestAdminUser,
  reconcileDigestSubscriberCountFromFirestore,
  resetWordSearchProgressCache,
} from './services/firestoreService';
import { initializeNotificationPolling } from './services/notificationService';
import { getAvailableNovels, fetchChaptersData } from './services/api';
import { filterStandaloneCollections } from './utils/collectionFilters';
import { getChapterSlug } from './utils/slugify';

function getRouterBasename() {
  const base = import.meta.env.BASE_URL || '/';
  if (base === '/') return '/';
  return base.endsWith('/') ? base.slice(0, -1) : base;
}

class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Something unexpected happened while loading this page.' };
  }

  componentDidUpdate(prevProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, message: '' });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <main style={{ padding: '48px 20px', maxWidth: 640, margin: '0 auto', textAlign: 'center' }}>
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '1.6rem', marginBottom: 10 }}>
            Page interrupted
          </h1>
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem', marginBottom: 20 }}>
            {this.state.message}
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              style={{
                padding: '9px 16px',
                border: '1px solid var(--primary-color)',
                background: 'var(--primary-color)',
                color: 'var(--bg-color)',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.78rem',
                textTransform: 'uppercase',
              }}
            >
              Try again
            </button>
            <button
              type="button"
              onClick={() => this.props.onGoHome?.()}
              style={{
                padding: '9px 16px',
                border: '1px solid var(--grid-ink)',
                background: 'transparent',
                color: 'var(--primary-color)',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.78rem',
                textTransform: 'uppercase',
              }}
            >
              ← Return to Library
            </button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}

function AppContent() {
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const isReaderPage = location.pathname.startsWith('/reader');
  const isStrayInkPage = location.pathname.startsWith('/stray-ink') || location.pathname.startsWith('/hourly');
  const isDigestPage = location.pathname.startsWith('/digest');
  const isWordSearchPage = location.pathname.startsWith('/word-search');
  const isBitmapsPage = location.pathname.startsWith('/bitmaps');
  const isNewsWirePage = location.pathname.startsWith('/wire') || location.pathname.startsWith('/news');
  const [user, setUser] = useState(() => getCachedAuthUserHint());
  const [authReady, setAuthReady] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isMuseOpen, setIsMuseOpen] = useState(false);
  const [museNoteId, setMuseNoteId] = useState(null);
  const secretBufferRef = useRef('');

  useEffect(() => {
    const unsubscribe = initAuth(({ user: authUser, authReady: ready = true }) => {
      if (!authUser) {
        resetWordSearchProgressCache();
      }
      setUser(authUser || null);
      if (ready) {
        setAuthReady(true);
      }
      if (authUser && isDigestAdminUser(authUser)) {
        reconcileDigestSubscriberCountFromFirestore(authUser).catch(() => {});
      }
    });
    initializeNotificationPolling();
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1) return;
      const next = (secretBufferRef.current + e.key.toLowerCase()).slice(-8);
      secretBufferRef.current = next;
      if (next.endsWith('muse')) {
        secretBufferRef.current = '';
        setMuseNoteId(null);
        setIsMuseOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleOpenPocketNotes = (noteId = null) => {
    setMuseNoteId(typeof noteId === 'string' ? noteId : null);
    setIsMuseOpen(true);
  };

  const handleOpenCollectionFromMuse = (collectionKey) => {
    if (!collectionKey) return;
    sessionStorage.setItem('selectedNovel', collectionKey);
    navigate(`/reader/${collectionKey}`);
  };

  const handleOpenRandomFromEgg = async () => {
    try {
      const standaloneWorks = filterStandaloneCollections(getAvailableNovels());
      if (!standaloneWorks.length) return;
      const shuffled = [...standaloneWorks].sort(() => Math.random() - 0.5);
      for (const picked of shuffled.slice(0, 4)) {
        try {
          const data = await fetchChaptersData(picked.key);
          if (data?.chapters?.length) {
            const ch = data.chapters[Math.floor(Math.random() * data.chapters.length)];
            sessionStorage.setItem('selectedNovel', picked.key);
            navigate(`/reader/${picked.key}/${getChapterSlug(ch)}`);
            return;
          }
        } catch {
          // Try next standalone work if one fails to load
        }
      }
    } catch {
      // ignore fallback
    }
  };

  return (
    <>
      <NotificationPrompt />
      <Header
        onEasterEggTrigger={() => handleOpenPocketNotes()}
        showBack={isReaderPage || isStrayInkPage || isDigestPage || isWordSearchPage || isBitmapsPage || isNewsWirePage}
        showMenu={isReaderPage}
        isNewsWirePage={isNewsWirePage}
        isStrayInkPage={isStrayInkPage}
        isDigestPage={isDigestPage}
        isWordSearchPage={isWordSearchPage}
        isBitmapsPage={isBitmapsPage}
        onRandomRead={handleOpenRandomFromEgg}
        user={user}
        theme={theme}
        onThemeToggle={toggleTheme}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onMenuToggle={() => {
          const event = new CustomEvent('toggleChapterList');
          window.dispatchEvent(event);
        }}
      />
      <AppErrorBoundary
        resetKey={location.pathname}
        onGoHome={() => navigate('/')}
      >
        <Routes>
          <Route
            path="/"
            element={<Home user={user} onOpenSettings={() => setIsSettingsOpen(true)} />}
          />
          <Route
            path="/stray-ink"
            element={<StrayInk user={user} onOpenSettings={() => setIsSettingsOpen(true)} />}
          />
          <Route path="/hourly" element={<Navigate to="/stray-ink" replace />} />
          <Route
            path="/digest"
            element={
              <Digest
                user={user}
                authReady={authReady}
                onOpenSettings={() => setIsSettingsOpen(true)}
                onOpenPocketNotes={handleOpenPocketNotes}
              />
            }
          />
          <Route
            path="/digest/:issueDate"
            element={
              <Digest
                user={user}
                authReady={authReady}
                onOpenSettings={() => setIsSettingsOpen(true)}
                onOpenPocketNotes={handleOpenPocketNotes}
              />
            }
          />
          <Route
            path="/word-search"
            element={<WordSearch user={user} authReady={authReady} onOpenSettings={() => setIsSettingsOpen(true)} />}
          />
          <Route
            path="/word-search/:puzzleDate"
            element={<WordSearch user={user} authReady={authReady} onOpenSettings={() => setIsSettingsOpen(true)} />}
          />
          <Route
            path="/bitmaps"
            element={<DailyBitmaps />}
          />
          <Route
            path="/bitmaps/:bitmapDate"
            element={<DailyBitmaps />}
          />
          <Route path="/wire" element={<NewsWire />} />
          <Route path="/news" element={<Navigate to="/wire" replace />} />
          <Route
            path="/reader/:novelKey/:chapterSlug"
            element={<Reader user={user} onOpenSettings={() => setIsSettingsOpen(true)} />}
          />
          <Route
            path="/reader/:novelKey"
            element={<Reader user={user} onOpenSettings={() => setIsSettingsOpen(true)} />}
          />
          <Route
            path="/reader"
            element={<Reader user={user} onOpenSettings={() => setIsSettingsOpen(true)} />}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppErrorBoundary>
      <Footer
        isReaderPage={isReaderPage || isStrayInkPage}
        onEasterEggTrigger={() => handleOpenPocketNotes()}
      />
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        user={user}
      />
      <SecretMuseModal
        isOpen={isMuseOpen}
        onClose={() => {
          setIsMuseOpen(false);
          setMuseNoteId(null);
        }}
        initialNoteId={museNoteId}
        onOpenCollection={handleOpenCollectionFromMuse}
        onRandomRead={handleOpenRandomFromEgg}
        onOpenStrayInk={() => navigate('/stray-ink')}
      />
    </>
  );
}

function App() {
  return (
    <Router basename={getRouterBasename()}>
      <AppContent />
    </Router>
  );
}

export default App;
