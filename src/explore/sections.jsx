// Every pinnable section, in page order. Pages render their own sections from this list
// (PageSections), and "My picks" renders any of them, in your order, for any year.
// `show(s, index, tech)` says whether the section has anything to show for a stats doc;
// `label` is a fixed name for the My picks editor (the section's own title may depend on the year).
import Account, { AdLabels } from './tabs/Account.jsx';
import * as Scenes from './tabs/BehindTheScenes.jsx';
import DeepCuts, { SoundtrackSection } from './tabs/DeepCuts.jsx';
import * as Habits from './tabs/Habits.jsx';
import * as History from './tabs/History.jsx';
import * as Listening from './tabs/Listening.jsx';
import * as Places from './tabs/Places.jsx';
import * as Podcasts from './tabs/Podcasts.jsx';
import Sound from './tabs/Sound.jsx';
import * as Fall from './tabs/ThisFall.jsx';
import * as Top from './tabs/TopLists.jsx';
import { fallFor, hasPlaces, scenesFor } from './tabs.js';

const always = () => true;
const allTime = (s, index) => s.scope === 'all' && Boolean(index.hasHistory);
const listening = (s) => Boolean(s.listening);
const podcasts = (s) => Boolean(s.podcasts);

/** A This fall section: shown when the fall data has `key` (or `test` passes). */
const fall = (id, label, render, test) => ({
  id,
  page: 'fall',
  label,
  show: (s, index, tech) => {
    const F = fallFor(s, tech);
    return Boolean(F && (test ? test(F) : true));
  },
  C: ({ s, tech }) => render(fallFor(s, tech)),
});

/** A Behind the scenes section, likewise. */
const scenes = (id, label, render, test) => ({
  id,
  page: 'scenes',
  label,
  show: (s, index, tech) => {
    const S = scenesFor(s, tech);
    return Boolean(S && (test ? test(S) : true));
  },
  C: ({ s, tech }) => render(scenesFor(s, tech), tech),
});

export const SECTIONS = [
  // Over the years
  { id: 'river', page: 'history', label: 'Artist river', show: always, C: History.River },
  { id: 'history', page: 'history', label: 'Year by year', show: allTime, C: History.YearByYear },
  { id: 'arcs', page: 'history', label: 'Artist arcs', show: allTime, C: History.Arcs },
  { id: 'rising', page: 'history', label: 'Rising and faded', show: allTime, C: History.Rising },
  { id: 'comebacks', page: 'history', label: 'Comebacks', show: allTime, C: History.Comebacks },
  { id: 'milestones', page: 'history', label: 'Milestones', show: allTime, C: History.Milestones },
  { id: 'first-heard', page: 'history', label: 'When you first heard them', show: allTime, C: History.FirstHeard },
  { id: 'seasons', page: 'history', label: 'Seasons and days', show: allTime, C: History.Seasons },
  { id: 'compare', page: 'history', label: 'Year vs. year', show: (s, index) => Boolean(index.canCompare), C: History.YearVsYear },

  // Top music
  { id: 'top', page: 'top', label: 'Top lists', show: always, C: Top.TopLists },
  { id: 'garden', page: 'top', label: 'Song garden', show: always, C: Top.Garden },
  { id: 'sound', page: 'top', label: 'Your sound', show: always, C: Sound },

  // Habits & quirks
  { id: 'vinyl', page: 'habits', label: 'Vinyl record', show: always, C: Habits.Vinyl },
  { id: 'clock', page: 'habits', label: 'Listening clock', show: always, C: Habits.Clock },
  { id: 'time', page: 'habits', label: 'Listening over time', show: always, C: Habits.OverTime },
  { id: 'calendar', page: 'habits', label: 'Every day', show: always, C: Habits.EveryDay },
  { id: 'habits', page: 'habits', label: 'Habits', show: always, C: Habits.Habits },
  { id: 'quirks', page: 'habits', label: 'Deep cuts & quirks', show: always, C: DeepCuts },
  { id: 'soundtrack', page: 'habits', label: 'Soundtrack', show: always, C: SoundtrackSection },

  // How & where
  { id: 'listening', page: 'listening', label: 'Who picks the music', show: listening, C: Listening.WhoPicks },
  { id: 'skips', page: 'listening', label: 'Skips', show: listening, C: Listening.Skips },
  { id: 'shuffle', page: 'listening', label: 'Shuffle', show: (s) => Boolean(s.listening?.shuffle), C: Listening.Shuffle },
  { id: 'devices', page: 'listening', label: 'Devices', show: listening, C: Listening.Devices },
  { id: 'modes', page: 'listening', label: 'Offline, private sessions and video', show: listening, C: Listening.Modes },
  { id: 'places', page: 'listening', label: 'Places', show: hasPlaces, C: Places.Places },
  { id: 'trips', page: 'listening', label: 'Trips', show: hasPlaces, C: Places.Trips },

  // This fall
  fall('fall', 'This fall', (F) => <Fall.Intro F={F} />),
  fall(
    'outputs',
    'What you listened through',
    (F) => <Fall.Outputs o={F.outputs} />,
    (F) => F.outputs,
  ),
  fall(
    'buttons',
    'The buttons you press',
    (F) => <Fall.Buttons b={F.buttons} />,
    (F) => F.buttons,
  ),
  fall(
    'volume',
    'Volume',
    (F) => <Fall.Volume v={F.volume} />,
    (F) => F.volume,
  ),
  fall(
    'daylists',
    'Your daylists',
    (F) => <Fall.Daylists d={F.daylists} />,
    (F) => F.daylists,
  ),
  fall(
    'dj',
    'Your AI DJ',
    (F) => <Fall.Dj d={F.dj} />,
    (F) => F.dj && F.dj.quotes.length > 0,
  ),
  fall(
    'lyrics',
    'Lyrics and Canvas',
    (F) => <Fall.ReadAndWatch lyrics={F.lyrics} canvas={F.canvas} />,
    (F) => F.lyrics || F.canvas,
  ),
  fall(
    'podcast-controls',
    'Podcast controls',
    (F) => <Fall.PodcastControls p={F.podcasts} />,
    (F) => F.podcasts,
  ),
  fall(
    'saves',
    'Where your saves came from',
    (F) => <Fall.Saves v={F.saves} />,
    (F) => F.saves,
  ),

  // Podcasts
  { id: 'podcasts', page: 'podcasts', label: 'Podcasts', show: podcasts, C: Podcasts.Podcasts },
  { id: 'podcast-time', page: 'podcasts', label: 'Podcasts vs. music', show: podcasts, C: Podcasts.PodcastTime },
  { id: 'top-shows', page: 'podcasts', label: 'Top shows and episodes', show: podcasts, C: Podcasts.TopShows },

  // Behind the scenes
  scenes('scenes', 'Behind the scenes', (S, tech) => <Scenes.Intro S={S} src={tech.source} />),
  scenes(
    'data-used',
    'Data used',
    (S) => <Scenes.Data d={S.data} />,
    (S) => S.data,
  ),
  scenes(
    'algorithms',
    'Spotify’s picks, graded',
    (S) => <Scenes.Algorithms rows={S.algorithms} />,
    (S) => S.algorithms,
  ),
  scenes(
    'on-repeat-weekly',
    'On Repeat, snapshot by snapshot',
    (S) => <Scenes.OnRepeat o={S.onRepeat} />,
    (S) => S.onRepeat,
  ),
  scenes(
    'shuffle-lab',
    'How shuffle really works',
    (S) => <Scenes.Shuffle s={S.shuffle} />,
    (S) => S.shuffle,
  ),
  scenes(
    'time-zones',
    'Where your phone thought it was',
    (S) => <Scenes.TimeZones z={S.timeZones} />,
    (S) => S.timeZones,
  ),
  scenes(
    'notifications',
    'Notifications',
    (S) => <Scenes.Notifications n={S.notifications} />,
    (S) => S.notifications,
  ),
  scenes(
    'radar',
    'Spotify’s radar',
    (S) => <Scenes.Radar r={S.radar} />,
    (S) => S.radar,
  ),
  scenes(
    'setup',
    'Your setup',
    (S) => <Scenes.Setup s={S.setup} cmds={S.commands} />,
    (S) => S.setup,
  ),

  // Your account
  { id: 'account', page: 'account', label: 'From your account data', show: always, C: Account },
  { id: 'ad-labels', page: 'account', label: 'What advertisers think you’re into', show: (s, index) => Boolean(index.bonus?.inferences), C: AdLabels },
];

export const SECTION_BY_ID = Object.fromEntries(SECTIONS.map((x) => [x.id, x]));

/** One page's sections, in order: everything that has data for this stats doc. */
export function PageSections({ page, ...props }) {
  return SECTIONS.filter((x) => x.page === page && x.show(props.s, props.index, props.tech)).map((x) => <x.C key={x.id} {...props} />);
}
