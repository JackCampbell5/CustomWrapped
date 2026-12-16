// Light/dark color scheme for the Explore pages (the story and start page are always dark).
// Default: follow the system setting. The toggle stores an override ('light' | 'dark') in localStorage
// only while it differs from the system setting at the time it is chosen; toggling back to match the
// system removes it, so the page follows the system again. A stored override is never dropped just
// because the system later changes to match it (that would break schedule-based system switching).
// The scheme reaches CSS through <meta name="color-scheme"> (index.css maps it onto :root), and the
// inline script in index.html applies it before first paint.
import { useSyncExternalStore } from 'react';
import { setPalette } from '../explore/theme.js';

const KEY = 'color-scheme';
const browser = typeof window !== 'undefined'; // false when tests import this in Node
const mq = browser ? window.matchMedia('(prefers-color-scheme: dark)') : { matches: true, addEventListener() {} };
const meta = browser ? document.querySelector('meta[name="color-scheme"]') : null;
const themeColor = browser ? document.querySelector('meta[name="theme-color"]') : null;

function readStored() {
  if (!browser) return null;
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : null;
  } catch {
    return null;
  }
}

let stored = readStored();
// Only Explore follows the user's scheme. Start from the URL so the first render already matches.
let forcedDark = !browser || !window.location.hash.startsWith('#/explore');
const listeners = new Set();

const system = () => (mq.matches ? 'dark' : 'light');
const resolved = () => (forcedDark ? 'dark' : (stored ?? system()));

let current = null;
function apply() {
  const next = resolved();
  if (meta) meta.content = forcedDark ? 'dark' : (stored ?? 'light dark');
  if (next === current) return;
  current = next;
  if (themeColor) themeColor.content = next === 'light' ? '#f9f9f9' : '#0b0b10';
  setPalette(next); // before listeners re-render, so T is already swapped
  for (const l of listeners) l();
}
apply();

mq.addEventListener('change', apply);
if (browser) window.addEventListener('storage', (e) => {
  if (e.key !== KEY && e.key !== null) return;
  stored = readStored();
  apply();
});

/** Explore calls this from a layout effect on mount (false) and unmount (true), so the switch lands before paint. */
export function forceDark(on) {
  forcedDark = on;
  apply();
}

/** Switch to the opposite of what is on screen now. */
export function toggleScheme() {
  const target = resolved() === 'dark' ? 'light' : 'dark';
  stored = target === system() ? null : target;
  try {
    if (stored) localStorage.setItem(KEY, stored);
    else localStorage.removeItem(KEY);
  } catch {
    // Site data blocked: the switch still applies for this visit.
  }
  apply();
}

const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** The scheme on screen: 'light' | 'dark'. Re-renders the caller when it changes. */
export const useScheme = () => useSyncExternalStore(subscribe, resolved);
