import { useSyncExternalStore } from 'react';

export type Theme = 'system' | 'light' | 'dark';
const device = matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<() => void>();

function read(): Theme {
  try {
    const saved = localStorage.getItem('theme');
    return saved === 'light' || saved === 'dark' ? saved : 'system';
  } catch { return 'system'; }
}

// public/theme.js does the same before the first paint
function apply() {
  const theme = read();
  document.documentElement.dataset.theme = theme === 'system' ? (device.matches ? 'dark' : 'light') : theme;
  listeners.forEach((f) => f());
}
device.addEventListener('change', apply);
addEventListener('storage', apply); // another tab changed it

export function setTheme(theme: Theme) {
  try {
    if (theme === 'system') localStorage.removeItem('theme');
    else localStorage.setItem('theme', theme);
  } catch { /* storage blocked: keeps the device theme */ }
  apply();
}

export const toggleTheme = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');

export const useTheme = () =>
  useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, read);
