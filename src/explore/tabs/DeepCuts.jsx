import { Art } from '../../components/Art.jsx';
import * as f from '../../lib/format.js';
import Soundtrack from '../Soundtrack.jsx';
import { Card, Section } from '../ui.jsx';

export function QuirkList({ title, subtitle, items, value, kind = 'tracks' }) {
  return (
    <Card title={title} subtitle={subtitle}>
      {!items?.length ? (
        <p className="text-sm text-muted">Nothing yet.</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {items.slice(0, 5).map((x, i) => (
            <li key={`${x.name}-${i}`} className="flex items-center gap-3">
              <Art kind={kind} item={x} small round={kind === 'artists'} className="h-9 w-9 shrink-0 rounded" />
              <span className="min-w-0 flex-1 text-sm">
                <span className="block truncate">{x.name}</span>
                {x.artist && <span className="block truncate text-xs text-muted">{x.artist}</span>}
              </span>
              <span className="shrink-0 text-xs tabular-nums text-muted">{value(x)}</span>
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
                <p className="text-sm text-muted">{label}</p>
                <p className="text-2xl font-semibold">{f.clock(m.time)}</p>
                <p className="truncate text-sm">
                  {m.name}{' '}
                  <span className="text-muted">
                    · {m.artist ?? m.show} · {f.dateShortYear(m.date)}
                  </span>
                </p>
              </div>
            ))}
        </Card>
      </div>
    </Section>
  );
}

export function SoundtrackSection({ s, onPick }) {
  return (
    <Section
      id="soundtrack"
      title={s.year ? 'Soundtrack of the year' : 'Soundtrack, month by month'}
      subtitle={s.year ? "Each month's most-played song. Pick one to see its history." : 'Your #1 song for every month since you joined. Pick a cover to see its history.'}
    >
      <Card>
        <Soundtrack soundtrack={s.quirks.soundtrack} isAll={!s.year} onPick={onPick} />
      </Card>
    </Section>
  );
}
