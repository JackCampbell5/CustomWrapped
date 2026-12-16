// Story slides for the extended-history features: who picks the music, skip speed, devices,
// trips, milestones, and the All-time-only history slides (eras, faded and rising, comebacks,
// holiday songs). Each function calls add(id, label, Component, when) like slides.jsx does.
import { Art } from '../components/Art.jsx';
import * as f from '../lib/format.js';
import { ShareBars } from './charts.jsx';
import { Big, fitSize, Footnote, Kicker, M, RankList, Stagger, Sub, Title } from './primitives.jsx';

const ordinal = (n) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${f.int(n)}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
};
const milestoneLabel = (m) => (m.kind === 'streams' ? (m.n === 1 ? 'Your first stream ever' : `Your ${ordinal(m.n)} stream`) : `${f.int(m.n)} minutes of music`);

/** Who picks the music + how fast you skip (any scope with extended data). */
export function addListeningSlides(add, s) {
  const L = s.listening;
  if (!L) return;
  const pickedTop = L.picked.top[0];
  add(
    'who-picks',
    'Who picks the music',
    ({ palette }) => (
      <Stagger className="flex h-full flex-col justify-between">
        <M>
          <Kicker>Who's the DJ?</Kicker>
        </M>
        <div>
          <M v="pop">
            <Big size="34cqw">{L.picked.pct}%</Big>
          </M>
          <M>
            <Title size="8.5cqw">of your songs, you picked yourself.</Title>
          </M>
        </div>
        <M v="fade">
          <ShareBars ink={palette.ink} items={L.starts.slice(0, 4).map((x) => ({ label: x.label, pct: x.pct, highlight: x.id === 'picked' }))} />
        </M>
        {pickedTop && (
          <M className="flex items-center gap-[4cqw]">
            <Art kind="tracks" item={pickedTop} small className="h-[16cqw] w-[16cqw] shrink-0 rounded-[1.6cqw] shadow-lg" />
            <div className="min-w-0">
              <p className="text-[3.4cqw] font-extrabold uppercase tracking-[0.15em] opacity-80">Your go-to pick</p>
              <p className="truncate text-[5.4cqw] font-black">{pickedTop.name}</p>
              <Sub>
                {pickedTop.artist} · chosen {f.int(pickedTop.count)} times
              </Sub>
            </div>
          </M>
        )}
      </Stagger>
    ),
    L.plays >= 200 && L.picked.pct > 0,
  );

  const never = L.skips.neverSkipped[0];
  add(
    'skip-speed',
    'How fast you skip',
    () => (
      <Stagger className="flex h-full flex-col justify-center gap-[5cqw]">
        <M>
          <Kicker>Next!</Kicker>
        </M>
        <M v="pop">
          <Big size="40cqw">{L.skips.medianSeconds}s</Big>
        </M>
        <M>
          <Title size="8.5cqw">Half your skips happen this fast.</Title>
          <Sub className="mt-[2cqw]">
            {L.skips.buckets[0].pct}% are gone in under 5 seconds. {L.skips.ratePct}% of songs get skipped.
          </Sub>
        </M>
        {never && (
          <M className="rounded-[4cqw] bg-black/15 p-[4.5cqw] backdrop-blur-sm">
            <p className="text-[3.4cqw] font-extrabold uppercase tracking-[0.15em] opacity-80">Never skipped, not once</p>
            <div className="mt-[2cqw] flex items-center gap-[3cqw]">
              <Art kind="tracks" item={never} small className="h-[13cqw] w-[13cqw] shrink-0 rounded-[1.4cqw]" />
              <div className="min-w-0">
                <p className="truncate text-[5cqw] font-black">{never.name}</p>
                <Sub>
                  {never.artist} · {f.int(never.count)} plays
                </Sub>
              </div>
            </div>
          </M>
        )}
      </Stagger>
    ),
    L.skips.medianSeconds != null && L.skips.count >= 50,
  );
}

/** One slide per trip (the two longest in scope), each with its soundtrack. */
export function addTripSlides(add, s) {
  const trips = (s.places?.trips ?? []).toSorted((a, b) => b.minutes - a.minutes).slice(0, 2);
  for (const t of trips) {
    const dates = t.start === t.end ? f.dateMed(t.start) : `${f.dateShort(t.start)} – ${f.dateShortYear(t.end)}`;
    add(
      `trip-${t.code}-${t.start}`,
      `Trip soundtrack: ${t.name}`,
      () => (
        <Stagger className="flex h-full flex-col gap-[4.5cqw]">
          <M>
            <Kicker>Out of office</Kicker>
          </M>
          <M v="pop">
            <Big size={fitSize(t.name, 22, 13)}>{t.name}</Big>
            <Sub className="mt-[1.5cqw]">
              {dates} · {f.int(t.minutes)} minutes of music
            </Sub>
          </M>
          <M>
            <p className="text-[3.6cqw] font-extrabold uppercase tracking-[0.18em] opacity-80">The trip soundtrack</p>
          </M>
          <RankList items={t.topTracks.slice(0, 4)} kind="tracks" value={(x) => `${x.count}×`} sub={(x) => x.artist} />
        </Stagger>
      ),
      t.topTracks.length >= 2,
    );
  }
}

/** Year stories: milestones you hit that year. All time: the whole ladder. */
export function addMilestoneSlide(add, s, history) {
  if (!history) return;
  const isAll = s.scope === 'all';
  const list = isAll ? history.milestones.filter((m) => m.kind === 'streams') : history.milestones.filter((m) => m.date.startsWith(String(s.year)));
  const shown = isAll
    ? [list[0], ...list.slice(1).filter((m) => [1_000, 10_000, 100_000].includes(m.n)), list.at(-1)].filter((m, i, a) => m && a.indexOf(m) === i)
    : list.slice(0, 4);
  add(
    'milestones',
    'Milestones',
    () => (
      <Stagger className="flex h-full flex-col gap-[4.5cqw]">
        <M>
          <Kicker>{isAll ? 'From stream one' : `Milestones in ${s.year}`}</Kicker>
          <Title size="9.5cqw" className="mt-[2cqw]">
            {isAll ? `${f.int(s.totals.streams)} streams and counting` : list.length === 1 ? 'You hit a big one' : `You hit ${list.length} big ones`}
          </Title>
        </M>
        <ol className="flex flex-col gap-[3.6cqw] border-l-[0.6cqw] border-current/40 pl-[5cqw]">
          {shown.map((m) => (
            <M key={`${m.kind}-${m.n}`} v="slide">
              <li>
                <p className="text-[3.4cqw] font-bold opacity-75">{f.dateMed(m.date)}</p>
                <p className="text-[5cqw] font-black leading-tight">{milestoneLabel(m)}</p>
                <p className="truncate text-[3.8cqw] font-semibold opacity-85">{m.name ? `${m.name} · ${m.artist}` : `A song by ${m.artist}`}</p>
              </li>
            </M>
          ))}
        </ol>
      </Stagger>
    ),
    list.length > 0,
  );
}

/** All time only: devices you've listened on, oldest first. */
export function addDeviceSlide(add, s) {
  // The 7 most-used devices (an hour count keeps tiny ones out), shown oldest first.
  const eras = (s.listening?.devices.eras ?? [])
    .filter((e) => e.hours >= 50)
    .toSorted((a, b) => b.hours - a.hours)
    .slice(0, 7)
    .toSorted((a, b) => a.mainFrom.localeCompare(b.mainFrom));
  add(
    'device-eras',
    'Device eras',
    () => (
      <Stagger className="flex h-full flex-col gap-[4.5cqw]">
        <M>
          <Kicker>Device eras</Kicker>
          <Title size="9.5cqw" className="mt-[2cqw]">
            The devices that carried your music
          </Title>
        </M>
        <ol className="flex flex-col gap-[3cqw]">
          {eras.map((e) => (
            <M key={e.name} v="slide">
              <li className="flex items-baseline gap-[3cqw]">
                <span className="min-w-0 flex-1 truncate text-[5cqw] font-black">{e.name}</span>
                <span className="shrink-0 text-[3.6cqw] font-semibold tabular-nums opacity-75">
                  {e.mainFrom.slice(0, 4) === e.mainTo.slice(0, 4) ? e.mainFrom.slice(0, 4) : `${e.mainFrom.slice(0, 4)}–${e.mainTo.slice(2, 4)}`}
                </span>
                <span className="w-[16cqw] shrink-0 text-right text-[4cqw] font-extrabold tabular-nums">{f.int(e.hours)} h</span>
              </li>
            </M>
          ))}
        </ol>
        <M className="mt-auto">
          <Footnote>Spotify stopped logging phone and PC models in late 2022.</Footnote>
        </M>
      </Stagger>
    ),
    eras.length >= 3,
  );
}

/**
 * All time only: the history slides, in three parts placed at different points in the deck.
 * @param {'eras'|'arcs'|'holidays'} part
 */
export function addHistorySlides(add, s, history, part) {
  if (!history) return;

  // Every year's #1 artist.
  if (part === 'eras')
    add(
      'eras',
      'Your #1 artist, year by year',
      () => (
        <Stagger className="flex h-full flex-col gap-[3.5cqw]">
          <M>
            <Kicker>Your eras</Kicker>
            <Title size="9.5cqw" className="mt-[2cqw]">
              {history.timeline.length} years, {new Set(history.timeline.map((t) => t.topArtists[0]?.key)).size} different #1s
            </Title>
          </M>
          <ol className="flex flex-col gap-[2.2cqw]">
            {history.timeline.map((t) => (
              <M key={t.year} v="slide">
                <li className="flex items-center gap-[3cqw]">
                  <span className="w-[11cqw] shrink-0 text-[4.4cqw] font-black tabular-nums opacity-80">{t.year}</span>
                  {t.topArtists[0] && <Art kind="artists" item={t.topArtists[0]} small round className="h-[9.5cqw] w-[9.5cqw] shrink-0 shadow-lg" />}
                  <span className="min-w-0 flex-1 truncate text-[4.6cqw] font-extrabold">{t.topArtists[0]?.name}</span>
                  <span className="shrink-0 text-[3.3cqw] font-bold tabular-nums opacity-80">{f.compact(t.minutes)} min</span>
                </li>
              </M>
            ))}
          </ol>
        </Stagger>
      ),
      history.timeline.length >= 3,
    );

  if (part === 'holidays') return addHolidaySlide(add, history);
  if (part !== 'arcs') return;

  // Faded and rising.
  const faded = history.faded.slice(0, 3);
  const rising = history.rising.slice(0, 3);
  add(
    'faded-rising',
    'Faded and rising',
    () => (
      <Stagger className="flex h-full flex-col justify-center gap-[5cqw]">
        <M>
          <Kicker>Remember them?</Kicker>
          <Title size="9cqw" className="mt-[2cqw]">
            Once a top 10 artist, now barely played
          </Title>
        </M>
        <RankList
          items={faded}
          kind="artists"
          round
          value={(x) => `#${x.peakRank} in ${x.peakYear}`}
          sub={(x) => `${f.int(x.peakMinutes)} → ${f.int(x.recent)} min a year`}
        />
        {rising.length > 0 && (
          <M>
            <p className="text-[3.6cqw] font-extrabold uppercase tracking-[0.18em] opacity-80">And on the way up</p>
            <p className="mt-[1.5cqw] text-[4.6cqw] font-extrabold leading-snug">{rising.map((r) => r.name).join(' · ')}</p>
          </M>
        )}
      </Stagger>
    ),
    faded.length >= 2,
  );

  // Biggest comeback.
  const c = history.comebacks[0];
  add(
    'comeback',
    'Biggest comeback',
    () => (
      <Stagger className="flex h-full flex-col justify-between">
        <M>
          <Kicker>The comeback</Kicker>
        </M>
        <div>
          <M v="pop">
            <Big size="30cqw">{f.one(c.gapDays / 365.25)}</Big>
          </M>
          <M>
            <Title size="8.5cqw">years without it. Then, one day…</Title>
          </M>
        </div>
        <M className="flex items-center gap-[4cqw]">
          <Art kind="tracks" item={c} className="h-[30cqw] w-[30cqw] shrink-0 rounded-[2cqw] shadow-xl" />
          <div className="min-w-0">
            <Title size={fitSize(c.name, 9, 6)}>{c.name}</Title>
            <Sub>{c.artist}</Sub>
          </div>
        </M>
        <M>
          <Footnote>
            Last played {f.dateMed(c.wentQuiet)}, back {f.dateMed(c.cameBack)}. {f.int(history.comebackCount)} songs have made a comeback like this.
          </Footnote>
        </M>
      </Stagger>
    ),
    Boolean(c),
  );
}

function addHolidaySlide(add, history) {
  const holiday = history.seasonal.find((x) => x.id === 'holidays')?.songs ?? [];
  add(
    'holidays',
    'Holiday season songs',
    () => (
      <Stagger className="flex h-full flex-col gap-[4.5cqw]">
        <M>
          <Kicker>Every year, right on schedule</Kicker>
          <Title size="9.5cqw" className="mt-[2cqw]">
            Your holiday season playlist
          </Title>
          <Sub className="mt-[1.5cqw]">Songs you play almost only between mid-November and New Year's.</Sub>
        </M>
        <RankList items={holiday.slice(0, 5)} kind="tracks" value={(x) => `${f.int(x.inSeason)}×`} sub={(x) => `${x.artist} · ${x.years.length} seasons`} />
      </Stagger>
    ),
    holiday.length >= 3,
  );
}
