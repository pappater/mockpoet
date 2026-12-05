import { useState, useEffect } from 'react';

const THEME_OVERRIDE_KEY = 'mockpoet-theme-override';
const THEMES = {
  LIGHT: 'light',
  DARK: 'dark',
};

function getSystemTheme() {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches
      ? THEMES.DARK
      : THEMES.LIGHT;
  }
  return THEMES.LIGHT;
}

/**
 * Custom hook for theme management — defaults to the OS/browser system theme
 * and listens for system changes unless the user explicitly toggles it.
 */
export function useTheme() {
  const [theme, setThemeState] = useState(() => {
    const saved = localStorage.getItem(THEME_OVERRIDE_KEY);
    if (saved === THEMES.LIGHT || saved === THEMES.DARK) {
      return saved;
    }
    return getSystemTheme();
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e) => {
      const saved = localStorage.getItem(THEME_OVERRIDE_KEY);
      if (!saved) {
        setThemeState(e.matches ? THEMES.DARK : THEMES.LIGHT);
      }
    };
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  const toggleTheme = () => {
    setThemeState((prevTheme) => {
      const next = prevTheme === THEMES.LIGHT ? THEMES.DARK : THEMES.LIGHT;
      const sys = getSystemTheme();
      if (next === sys) {
        localStorage.removeItem(THEME_OVERRIDE_KEY);
      } else {
        localStorage.setItem(THEME_OVERRIDE_KEY, next);
      }
      return next;
    });
  };

  return { theme, toggleTheme };
}
