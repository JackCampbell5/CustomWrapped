import { useEffect, useState } from 'react';

/** "#/explore/2026/habits" -> { view: 'explore', scope: '2026', tab: 'habits' } */
function parseHash() {
  const [, view = '', scope = '', tab = ''] = window.location.hash.replace(/^#/, '').split('/');
  return { view: view || 'home', scope: decodeURIComponent(scope), tab: decodeURIComponent(tab) };
}

export const hrefFor = (view, scope, tab) =>
  view === 'home' ? '#/' : `#/${view}/${encodeURIComponent(scope)}${tab ? `/${encodeURIComponent(tab)}` : ''}`;

export function navigate(view, scope, tab) {
  window.location.hash = hrefFor(view, scope, tab).slice(1);
}

export function useRoute() {
  const [route, setRoute] = useState(parseHash);
  useEffect(() => {
    const on = () => setRoute(parseHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
