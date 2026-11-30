// The Explore tabs, in order. `show` hides a tab when its data isn't there for the current scope.
// Each tab's component lives in src/explore/tabs/<Name>.jsx.
export const TABS = [
  { id: 'overview', label: 'Overview', show: () => true },
  { id: 'history', label: 'Your history', show: (s, index) => s.scope === 'all' && Boolean(index.hasHistory) },
  { id: 'top', label: 'Top lists', show: () => true },
  { id: 'habits', label: 'Habits', show: () => true },
  { id: 'deep-cuts', label: 'Deep cuts', show: () => true },
  { id: 'sound', label: 'Your sound', show: () => true },
  { id: 'listening', label: 'How you listen', show: (s) => Boolean(s.listening) },
  { id: 'places', label: 'Places', show: (s) => Boolean(s.places && (s.places.countries.length > 1 || s.places.trips.length)) },
  { id: 'podcasts', label: 'Podcasts', show: (s) => Boolean(s.podcasts) },
  { id: 'search', label: 'Search', show: () => true },
  { id: 'compare', label: 'Year vs. year', show: (s, index) => index.canCompare },
  { id: 'account', label: 'Your account', show: () => true },
];

export const visibleTabs = (s, index) => TABS.filter((t) => t.show(s, index));
