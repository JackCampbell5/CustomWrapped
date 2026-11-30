// The Explore pages, in menu order. `show` hides a page when its data isn't there for the current scope.
// Each page's component lives in src/explore/tabs/; several pages combine two sections.
// `blurb` is the short line under each name in the menu: what's on the page (may depend on the scope).
export const TABS = [
  { id: 'overview', label: 'Overview', icon: 'overview', blurb: 'Highlights from every page', show: () => true },
  {
    id: 'history',
    label: 'Over the years',
    icon: 'history',
    blurb: (s) => (s.scope === 'all' ? 'Year by year, comebacks, milestones, year vs. year' : 'Compare with another year'),
    show: (s, index) => (s.scope === 'all' && Boolean(index.hasHistory)) || index.canCompare,
  },
  { id: 'top', label: 'Top music', icon: 'top', blurb: 'Top 50 artists, songs, albums; decades', show: () => true },
  { id: 'habits', label: 'Habits & quirks', icon: 'habits', blurb: 'Calendar, time of day, streaks, obsessions, soundtrack', show: () => true },
  { id: 'listening', label: 'How & where', icon: 'listening', blurb: (s) => `Who picks, skips, shuffle, devices${hasPlaces(s) ? ', trips' : ''}`, show: (s) => Boolean(s.listening) },
  { id: 'podcasts', label: 'Podcasts', icon: 'podcasts', blurb: 'Top shows and episodes, binges', show: (s) => Boolean(s.podcasts) },
  { id: 'search', label: 'Search', icon: 'search', blurb: 'Any artist, song or show’s history', show: () => true },
  { id: 'account', label: 'Your account', icon: 'account', blurb: 'Library, playlists, searches, ad labels', show: () => true },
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

export const visibleTabs = (s, index) => TABS.filter((t) => t.show(s, index)).map((t) => ({ ...t, blurb: typeof t.blurb === 'function' ? t.blurb(s) : t.blurb }));
