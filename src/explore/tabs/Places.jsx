// "Places": countries and a soundtrack per trip. Data: s.places (scripts/lib/stats/places.js).
import { Art } from '../../components/Art.jsx';
import * as f from '../../lib/format.js';
import { HBarList } from '../charts.jsx';
import { Card, Empty, Section, StatTile } from '../ui.jsx';

const tripDates = (t) =>
  t.start === t.end ? f.dateMed(t.start) : t.start.slice(0, 4) === t.end.slice(0, 4) ? `${f.dateShort(t.start)} – ${f.dateShortYear(t.end)}` : `${f.dateShortYear(t.start)} – ${f.dateShortYear(t.end)}`;

function Trip({ t }) {
  return (
    <Card title={`${t.name} · ${tripDates(t)}`} subtitle={`${f.plural(t.days, 'day')} · ${f.int(t.minutes)} min · ${f.int(t.plays)} plays`}>
      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Trip soundtrack</p>
      <ol className="flex flex-col gap-2">
        {t.topTracks.map((x, i) => (
          <li key={x.key} className="flex items-center gap-3 text-sm">
            <span className="w-4 text-right tabular-nums text-muted">{i + 1}</span>
            <Art kind="tracks" item={x} small className="h-9 w-9 shrink-0 rounded" />
            <span className="min-w-0 flex-1">
              <span className="block truncate">{x.name}</span>
              <span className="block truncate text-xs text-muted">{x.artist}</span>
            </span>
            <span className="shrink-0 text-xs tabular-nums text-muted">{f.int(x.count)}×</span>
          </li>
        ))}
      </ol>
      {t.topArtists.length > 0 && <p className="mt-3 text-sm text-pretty text-muted">Most played: {t.topArtists.map((a) => a.name).join(', ')}</p>}
    </Card>
  );
}

export function Places({ s }) {
  const P = s.places;
  const away = P.countries.filter((c) => c.code !== P.home.code);
  return (
    <Section id="places" title="Places" subtitle="From the country Spotify logged for each play. IP addresses are never read.">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Home" value={P.home.name} />
        <StatTile label="Countries" value={f.int(P.countries.length)} note={away.length ? away.map((c) => c.name).join(', ') : 'just home'} />
        <StatTile label="Listening abroad" value={`${f.int(P.abroadMinutes)} min`} />
        <StatTile label="Trips" value={f.int(P.trips.length)} note="time away with listening" />
      </div>
      <Card title="Countries" subtitle="Minutes listened in each" className="mt-3">
        <HBarList items={P.countries.map((c) => ({ label: c.name, value: c.minutes }))} format={(v) => `${f.int(v)} min`} />
      </Card>
    </Section>
  );
}

export function Trips({ s }) {
  const P = s.places;
  return (
    <Section id="trips" title="Trips" subtitle={`Listening outside ${P.home.name}, grouped into trips.`}>
      {P.trips.length ? (
        <div className="grid gap-3 md:grid-cols-2">
          {P.trips.map((t) => (
            <Trip key={`${t.code}-${t.start}`} t={t} />
          ))}
        </div>
      ) : (
        <Empty>
          All of your listening {s.year ? `in ${s.year}` : ''} was at home in {P.home.name}.
        </Empty>
      )}
    </Section>
  );
}
