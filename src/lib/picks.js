// "My picks" state. src/picks.json is the committed list; your edits live in localStorage until you
// save them to that file (dev server) or download it. A browser with no edits shows the committed list.
import { useCallback, useEffect, useState } from 'react';
import saved from '../picks.json';
import { cleanPicks, movePick, orderPicks, picksFile, samePicks, setPickScope, togglePick } from './picksFormat.js';

const KEY = 'jw.picks';
const committed = cleanPicks(saved);

const readLocal = () => {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw == null) return null;
    const list = cleanPicks(JSON.parse(raw));
    // Already in the file: drop the local copy so a later file change (a pull) shows up here.
    if (samePicks(list, committed)) {
      localStorage.removeItem(KEY);
      return null;
    }
    return list;
  } catch {
    return null;
  }
};

export function usePicks() {
  const [local, setLocal] = useState(readLocal);
  const picks = local ?? committed;

  // Other tabs of the site stay in step.
  useEffect(() => {
    const on = (e) => e.key === KEY && setLocal(readLocal());
    window.addEventListener('storage', on);
    return () => window.removeEventListener('storage', on);
  }, []);

  const update = useCallback((fn) => {
    setLocal((cur) => {
      const next = cleanPicks(fn(cur ?? committed));
      localStorage.setItem(KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const [saving, setSaving] = useState(null); // null | 'saving' | 'saved' | error message

  return {
    picks,
    has: (id) => picks.some((x) => x.id === id),
    toggle: (id) => update((l) => togglePick(l, id)),
    move: (id, by) => update((l) => movePick(l, id, by)),
    setScope: (id, scope) => update((l) => setPickScope(l, id, scope)),
    order: (ids) => update((l) => orderPicks(l, ids)),
    /** True when this browser's list differs from src/picks.json. */
    unsaved: local != null && !samePicks(local, committed),
    /** Forget this browser's edits and show the committed list. */
    discard: () => {
      localStorage.removeItem(KEY);
      setLocal(null);
    },
    saving,
    /** Dev server only: write the list to src/picks.json (vite.config.js). The file change reloads the app. */
    save: async () => {
      setSaving('saving');
      try {
        const res = await fetch('/__picks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(picks) });
        if (!res.ok) throw new Error((await res.text()) || `HTTP ${res.status}`);
        setSaving('saved');
      } catch (e) {
        setSaving(`Couldn't save: ${e.message}`);
      }
    },
    /** Anywhere: download the list as picks.json, to put in src/. */
    download: () => {
      const url = URL.createObjectURL(new Blob([picksFile(picks)], { type: 'application/json' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: 'picks.json' });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  };
}
