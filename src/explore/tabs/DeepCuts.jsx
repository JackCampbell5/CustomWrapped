import { Art } from '../../components/Art.jsx';
import * as f from '../../lib/format.js';
import { Card, Section } from '../ui.jsx';

export function QuirkList({ title, subtitle, items, value, kind = 'tracks' }) {
  return (
    <Card title={title} subtitle={subtitle}>
      {!items?.length ? (
        <p className="text-sm text-[#9c9c9c]">Nothing yet.</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {items.slice(0, 5).map((x, i) => (
            <li key={`${x.name}-${i}`} className="flex items-center gap-3">
              <Art kind={kind} item={x} small round={kind === 'artists'} className="h-9 w-9 shrink-0 rounded" />
              <span className="min-w-0 flex-1 text-sm">
                <span className="block truncate">{x.name}</span>
                {x.artist && <span className="block truncate text-xs text-[#9c9c9c]">{x.artist}</span>}
              </span>
              <span className="shrink-0 text-xs tabular-nums text-[#9c9c9c]">{value(x)}</span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

export default function DeepCuts({ s }) {
  const q = s.quirks;
  return (
    <Section id="quirks" title="Deep cuts & quirks">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <QuirkList title="Most skipped" items={q.mostSkipped} value={(x) => `${x.skips} skips · ${x.skipRatePct}%`} />
        <QuirkList title="Obsessions" subtitle="Most plays in a single day" items={q.obsessions} value={(x) => `${x.plays}× · ${f.dateShortYear(x.date)}`} />
        <QuirkList title="On repeat" subtitle="Same song back to back" items={q.onRepeat} value={(x) => `${x.run} in a row`} />
        <QuirkList title="Binged, then abandoned" items={q.bingedAbandoned} value={(x) => `${x.peakPlays} in 2 wks · last ${f.dateShort(x.lastPlayed)}`} />
        <QuirkList title="Longest-loved" subtitle="Biggest gap between first and last play" items={q.longestLoved} value={(x) => `${f.int(x.spanDays)} days`} />
        <QuirkList title="One-song artists" items={q.oneHitArtists.map((x) => ({ name: x.track, artist: x.artist, uri: x.uri, plays: x.plays }))} value={(x) => `${x.plays} plays`} />
        <QuirkList title="Loyal artists" subtitle="Months in your monthly top 5" items={q.loyalArtists} kind="artists" value={(x) => `${x.months} of ${x.monthsWithData}`} />
        {q.discoveries && (
          <QuirkList
            title="New discoveries"
            subtitle={q.discoveries.limitedHistory ? `Top-50 artists first played this year (you joined Spotify ${f.dateShortYear(q.discoveries.historyStarts)}, so all of them)` : 'Top-50 artists first played this year'}
            items={q.discoveries.artists}
            kind="artists"
            value={(x) => `#${x.rank}`}
          />
        )}
        <Card title="Night & morning">
          {[
            ['Latest night', q.latestNight],
            ['Earliest start', q.earliestMorning],
          ]
            .filter(([, m]) => m)
            .map(([label, m]) => (
              <div key={label} className="mb-3">
                <p className="text-sm text-[#9c9c9c]">{label}</p>
                <p className="text-2xl font-semibold">{f.clock(m.time)}</p>
                <p className="truncate text-sm">
                  {m.name} <span className="text-[#9c9c9c]">· {m.artist ?? m.show} · {f.dateShortYear(m.date)}</span>
                </p>
              </div>
            ))}
        </Card>
      </div>
      <Card title={s.year ? 'Soundtrack of the year' : 'Soundtrack, month by month'} subtitle="Each month's most-played song" className="mt-3">
        <ol className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
          {q.soundtrack
            .filter((m) => m.track)
            .map((m) => (
              <li key={m.month} className="flex items-center gap-3">
                <span className="w-16 shrink-0 text-sm text-[#9c9c9c]">{f.monthYear(m.month)}</span>
                <Art kind="tracks" item={m.track} small className="h-9 w-9 shrink-0 rounded" />
                <span className="min-w-0 text-sm">
                  <span className="block truncate">{m.track.name}</span>
                  <span className="block truncate text-xs text-[#9c9c9c]">{m.track.artist}</span>
                </span>
              </li>
            ))}
        </ol>
      </Card>
    </Section>
  );
}
