// "How you listen": who picked the music, how songs ended, shuffle, devices, offline, private and video.
// Data: s.listening (scripts/lib/stats/listening.js). The tab hides itself without extended history.
import * as f from '../../lib/format.js';
import { EraTimeline, HBarList, PeriodBars } from '../charts.jsx';
import { T } from '../theme.js';
import { Card, Section, StatTile } from '../ui.jsx';
import { QuirkList } from './DeepCuts.jsx';

// Color follows the device family, never its rank, so a family keeps its color in every year.
const FAMILY_SLOT = { Android: 0, Windows: 1, Speaker: 2, Web: 3, macOS: 4, iOS: 5, TV: 6, Linux: 7 }; // categorical slot; color read per scheme
const OTHER = '#7a7a7a';

const asList = (items) => items.map((x) => ({ ...x, artist: x.artist ?? x.show }));
const times = (x) => `${f.int(x.count)}×`;

const perOf = (L) => (L.devices.byPeriod.by === 'year' ? 'year' : 'month');

export function WhoPicks({ s }) {
  const L = s.listening;
  const startPct = (id) => L.starts.find((x) => x.id === id)?.pct ?? 0;
  return (
    <Section id="listening" title="Who picks the music" subtitle="Why each song started, from Spotify's play logs.">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="You picked it" value={`${startPct('picked')}%`} note="tapped a song or pressed play" />
        <StatTile label="Played next on its own" value={`${startPct('next')}%`} note="the previous song finished" />
        <StatTile label="You skipped to it" value={`${startPct('skippedTo')}%`} />
        <StatTile label="From another device" value={`${L.remote.pct}%`} note="Spotify Connect, started or ended remotely" />
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Card title="How songs started" subtitle="Share of song plays">
          <HBarList items={L.starts.map((x) => ({ label: x.label, value: x.pct }))} format={(v) => `${v}%`} />
        </Card>
        <QuirkList title="Songs you picked most" subtitle="Started by tapping them or pressing play" items={L.picked.top} value={times} />
        <QuirkList title="Songs you went back for" subtitle="Started with the back button" items={L.wentBack} value={times} />
      </div>
    </Section>
  );
}

export function Skips({ s }) {
  const L = s.listening;
  return (
    <Section id="skips" title="Skips" subtitle="A skip is a song you moved past with the forward button.">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatTile label="Skip rate" value={`${L.skips.ratePct}%`} note={`${f.int(L.skips.count)} skips`} />
        {L.skips.medianSeconds != null && <StatTile label="Typical skip" value={`${L.skips.medianSeconds}s`} note="half your skips happen sooner than this" />}
        <StatTile label="Never skipped" value={f.int(L.skips.neverSkippedCount)} note="songs with 10+ plays and zero skips" />
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Card title="How songs ended" subtitle="Share of song plays">
          <HBarList items={L.ends.map((x) => ({ label: x.label, value: x.pct }))} format={(v) => `${v}%`} />
        </Card>
        <Card title="How long before you skip" subtitle="Share of skipped songs">
          <HBarList items={L.skips.buckets.map((x) => ({ label: x.label, value: x.pct }))} format={(v) => `${v}%`} />
        </Card>
        <QuirkList title="Never skipped" subtitle="Most-played songs you always let finish" items={L.skips.neverSkipped} value={(x) => `${f.int(x.count)} plays`} />
      </div>
    </Section>
  );
}

export function Shuffle({ s }) {
  const L = s.listening;
  const per = perOf(L);
  return (
    <Section id="shuffle" title="Shuffle">
      <div className="grid gap-3 lg:grid-cols-[1fr_2fr]">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
          <StatTile label="On shuffle" value={`${L.shuffle.pct}%`} note="of song plays" />
          <StatTile label="Skip rate on shuffle" value={`${L.shuffle.skipRateOn}%`} note={`vs ${L.shuffle.skipRateOff}% when you chose the order`} />
        </div>
        <Card title={`Shuffle by ${per}`} subtitle="Share of song plays on shuffle">
          <PeriodBars rows={L.shuffle.byPeriod} series={[['pct', 'On shuffle', T.series[0]]]} format={(v) => `${f.one(v)}%`} axisFormat={(v) => `${v}%`} caption={`Shuffle share by ${per}`} domain={[0, 100]} />
        </Card>
      </div>
    </Section>
  );
}

export function Devices({ s }) {
  const L = s.listening;
  const per = perOf(L);
  return (
    <Section id="devices" title="Devices" subtitle={`${f.int(L.devices.count)} devices. Spotify stopped logging phone and PC models in late 2022, so newer ones show as "Android phone" and "Windows PC".`}>
      <div className="grid gap-3 xl:grid-cols-2">
        <Card title="Device eras" subtitle="Bar: when you mostly used it. Line: first to last use.">
          <EraTimeline eras={L.devices.eras} />
        </Card>
        <Card title={`Listening by device type, per ${per}`} subtitle="Minutes, music and podcasts">
          <PeriodBars
            rows={L.devices.byPeriod.rows}
            series={L.devices.byPeriod.families.map((fam) => [fam, fam, T.series[FAMILY_SLOT[fam]] ?? OTHER])}
            format={(v) => `${f.int(v)} min`}
            axisFormat={(v) => f.compact(v)}
            caption={`Minutes by device type per ${per}`}
            height="h-64"
          />
        </Card>
      </div>
    </Section>
  );
}

export function Modes({ s }) {
  const L = s.listening;
  return (
    <Section id="modes" title="Offline, private sessions and video">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatTile label="Offline" value={`${f.int(L.offline.minutes)} min`} note={`${L.offline.pct}% of listening, from downloads`} />
        <StatTile label="Private sessions" value={f.int(L.private.plays)} note={`plays · ${f.int(L.private.minutes)} min`} />
        <StatTile label="Video" value={`${f.int(L.video.minutes / 60)} h`} note={`${f.int(L.video.podcastMinutes / 60)} h video podcasts · ${f.int(L.video.musicMinutes / 60)} h music videos`} />
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <QuirkList title="Your offline soundtrack" subtitle="Most played from downloads" items={L.offline.top} value={times} />
        <QuirkList title="Most watched" subtitle="From the video history" items={asList(L.video.top)} value={times} />
        {L.private.top.length > 0 && (
          <Card title="Private sessions" subtitle="Songs from private sessions. Hidden until you open them.">
            <details>
              <summary className="cursor-pointer text-sm font-semibold text-link hover:underline">Show private-session songs</summary>
              <ol className="mt-3 flex flex-col gap-1.5 text-sm">
                {asList(L.private.top).map((x) => (
                  <li key={x.key} className="flex justify-between gap-3">
                    <span className="min-w-0 truncate">
                      {x.name} <span className="text-muted">· {x.artist}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-muted">{times(x)}</span>
                  </li>
                ))}
              </ol>
            </details>
          </Card>
        )}
      </div>
    </Section>
  );
}
