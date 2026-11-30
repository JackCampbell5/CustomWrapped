// The Explore pages, in menu order. `show` hides a page when its data isn't there for the current scope.
// Each page's component lives in src/explore/tabs/; several pages combine two sections.
export const TABS = [
  { id: 'overview', label: 'Overview', icon: 'overview', show: () => true },
  { id: 'history', label: 'Over the years', icon: 'history', show: (s, index) => (s.scope === 'all' && Boolean(index.hasHistory)) || index.canCompare },
  { id: 'top', label: 'Top music', icon: 'top', show: () => true },
  { id: 'habits', label: 'Habits & quirks', icon: 'habits', show: () => true },
  { id: 'listening', label: 'How & where', icon: 'listening', show: (s) => Boolean(s.listening) },
  { id: 'podcasts', label: 'Podcasts', icon: 'podcasts', show: (s) => Boolean(s.podcasts) },
  { id: 'search', label: 'Search', icon: 'search', show: () => true },
  { id: 'account', label: 'Your account', icon: 'account', show: () => true },
];

/** Old page ids (before pages were combined) -> [page, section to scroll to]. Keeps old links working. */
export const ALIASES = {
  'deep-cuts': ['habits', 'quirks'],
  sound: ['top', 'sound'],
  places: ['listening', 'places'],
  compare: ['history', 'compare'],
};

/** Whether the Places section has anything to show (another country, or a trip). */
export const hasPlaces = (s) => Boolean(s.places && (s.places.countries.length > 1 || s.places.trips.length));

export const visibleTabs = (s, index) => TABS.filter((t) => t.show(s, index));
