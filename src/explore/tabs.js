// The Explore pages, in menu order. `show` hides a page when its data isn't there for the current scope.
// `tech` is techlog.json (optional: only built when the technical logs exist, see scripts/build-techlog.js).
// Each page's component lives in src/explore/tabs/; several pages combine two sections.
// `blurb` is the short line under each name in the menu: what's on the page (may depend on the scope).
// `picks` is your "My picks" list (src/lib/picks.js): that page shows once something is pinned.
export const TABS = [
  { id: 'overview', label: 'Overview', icon: 'overview', blurb: 'Highlights from every page', show: () => true },
  {
    id: 'picks',
    label: 'My picks',
    icon: 'picks',
    blurb: (s, picks) => (picks.length ? `${picks.length} pinned section${picks.length === 1 ? '' : 's'}, in your order` : 'Pin sections from any page'),
    show: (s, index, tech, picks) => picks.length > 0,
  },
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
  {
    id: 'fall',
    label: 'This fall',
    icon: 'fall',
    blurb: 'Headphones, buttons, volume, daylists, the DJ',
    show: (s, index, tech) => Boolean(fallFor(s, tech)),
  },
  { id: 'podcasts', label: 'Podcasts', icon: 'podcasts', blurb: 'Top shows and episodes, binges', show: (s) => Boolean(s.podcasts) },
  { id: 'search', label: 'Search', icon: 'search', blurb: 'Any artist, song or show’s history', show: () => true },
  {
    id: 'scenes',
    label: 'Behind the scenes',
    icon: 'scenes',
    blurb: 'Data used, Spotify’s picks graded, shuffle, time zones',
    show: (s, index, tech) => Boolean(scenesFor(s, tech)),
  },
  { id: 'account', label: 'Your account', icon: 'account', blurb: 'Library, playlists, searches, ad labels', show: () => true },
];

/** Old page ids (before pages were combined) -> [page, section to scroll to]. Keeps old links working. */
export const ALIASES = {
  'deep-cuts': ['habits', 'quirks'],
  sound: ['top', 'sound'],
  places: ['listening', 'places'],
  compare: ['history', 'compare'],
};

/** "This fall" data, only in the year the technical logs cover. */
export const fallFor = (s, tech) => (tech?.fall && s.year === tech.fall.year ? tech.fall : null);
/** "Behind the scenes" data: in that year and in All time. */
export const scenesFor = (s, tech) => (tech?.scenes && (s.scope === 'all' || s.year === tech.year) ? tech.scenes : null);

/** Whether the Places section has anything to show (another country, or a trip). */
export const hasPlaces = (s) => Boolean(s.places && (s.places.countries.length > 1 || s.places.trips.length));

/** `keep` shows that page even when its test fails (My picks stays put while you unpin the last section). */
export const visibleTabs = (s, index, tech, picks = [], keep = null) =>
  TABS.filter((t) => t.id === keep || t.show(s, index, tech, picks)).map((t) => ({ ...t, blurb: typeof t.blurb === 'function' ? t.blurb(s, picks) : t.blurb }));
