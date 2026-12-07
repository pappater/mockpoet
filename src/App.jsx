import { useState, useEffect, useRef } from 'react';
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
import { useTheme } from './hooks/useTheme';
import { initAuth } from './services/authService';
import { initializeNotificationPolling } from './services/notificationService';
import { getAvailableNovels, fetchChaptersData } from './services/api';
import { getChapterSlug } from './utils/slugify';

function getRouterBasename() {
  const base = import.meta.env.BASE_URL || '/';
  if (base === '/') return '/';
  return base.endsWith('/') ? base.slice(0, -1) : base;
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
  const [user, setUser] = useState(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isMuseOpen, setIsMuseOpen] = useState(false);
  const secretBufferRef = useRef('');

  useEffect(() => {
    const unsubscribe = initAuth(({ user: authUser }) => {
      setUser(authUser || null);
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
        setIsMuseOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleOpenRandomFromEgg = async () => {
    try {
      const novels = getAvailableNovels();
      if (!novels.length) return;
      const picked = novels[Math.floor(Math.random() * novels.length)];
      const data = await fetchChaptersData(picked.key);
      if (data?.chapters?.length) {
        const ch = data.chapters[Math.floor(Math.random() * data.chapters.length)];
        sessionStorage.setItem('selectedNovel', picked.key);
        navigate(`/reader/${picked.key}/${getChapterSlug(ch)}`);
      }
    } catch {
      // ignore fallback
    }
  };

  return (
    <>
      <NotificationPrompt />
      <Header
        onEasterEggTrigger={() => setIsMuseOpen(true)}
        showBack={isReaderPage || isStrayInkPage || isDigestPage || isWordSearchPage || isBitmapsPage}
        showMenu={isReaderPage}
        isStrayInkPage={isStrayInkPage}
        isDigestPage={isDigestPage}
        isWordSearchPage={isWordSearchPage}
        isBitmapsPage={isBitmapsPage}
        onRandomRead={handleOpenRandomFromEgg}
        onMenuToggle={() => {
          const event = new CustomEvent('toggleChapterList');
          window.dispatchEvent(event);
        }}
      />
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
          element={<Digest user={user} onOpenSettings={() => setIsSettingsOpen(true)} />}
        />
        <Route
          path="/digest/:issueDate"
          element={<Digest user={user} onOpenSettings={() => setIsSettingsOpen(true)} />}
        />
        <Route
          path="/word-search"
          element={<WordSearch user={user} onOpenSettings={() => setIsSettingsOpen(true)} />}
        />
        <Route
          path="/word-search/:puzzleDate"
          element={<WordSearch user={user} onOpenSettings={() => setIsSettingsOpen(true)} />}
        />
        <Route
          path="/bitmaps"
          element={<DailyBitmaps />}
        />
        <Route
          path="/bitmaps/:bitmapDate"
          element={<DailyBitmaps />}
        />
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
      </Routes>
      <Footer
        isReaderPage={isReaderPage || isStrayInkPage}
        theme={theme}
        user={user}
        onThemeToggle={toggleTheme}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onEasterEggTrigger={() => setIsMuseOpen(true)}
      />
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        user={user}
      />
      <SecretMuseModal
        isOpen={isMuseOpen}
        onClose={() => setIsMuseOpen(false)}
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
