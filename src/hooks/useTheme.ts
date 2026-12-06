import { useCallback, useEffect, useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';

const storageKey = 'eip-theme';
const listeners = new Set<() => void>();

const getThemeSnapshot = (): Theme => {
  const saved = localStorage.getItem(storageKey);
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  const handleStorage = (event: StorageEvent) => {
    if (event.key !== storageKey) return;
    const theme = getThemeSnapshot();
    document.documentElement.dataset.theme = theme;
    listener();
  };
  window.addEventListener('storage', handleStorage);

  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', handleStorage);
  };
};

const setTheme = (theme: Theme) => {
  localStorage.setItem(storageKey, theme);
  document.documentElement.dataset.theme = theme;
  listeners.forEach((listener) => listener());
};

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, getThemeSnapshot, () => 'light');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme(getThemeSnapshot() === 'dark' ? 'light' : 'dark');
  }, []);

  return { theme, toggleTheme };
}
