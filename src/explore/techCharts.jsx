// Charts for the technical-log pages ("This fall", "Behind the scenes"). Same rules as charts.jsx:
// fixed color order (color follows the thing, never its rank), hover + keyboard tooltips via useTip,
// a legend for 2+ series, and a "Show as table" view under every chart.
import { Art } from '../components/Art.jsx';
import * as f from '../lib/format.js';
import { T } from './theme.js';
import { Card, TableView, useTip } from './ui.jsx';

const OTHER = '#7a7a7a';

/** Audio output kinds -> label and color (fixed). */
export const KINDS = {
  headphones: ['Headphones', T.series[0]],
  phone: ['Phone & tablet speaker', T.series[1]],
  computer: ['Computer', T.series[2]],
  speaker: ['Speakers', T.series[3]],
  car: ['Car', T.series[4]],
  display: ['Display', T.series[6]],
  other: ['Other', OTHER],
};
export const kindColor = (k) => KINDS[k]?.[1] ?? OTHER;
export const kindLabel = (k) => KINDS[k]?.[0] ?? 'Other';

export function Legend({ items }) {
  return (
    <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#9c9c9c]">
      {items.map(([label, color]) => (
        <li key={label} className="flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-[3px]" style={{ background: color }} />
          {label}
        </li>
      ))}
    </ul>
  );
}

/**
 * One 100% bar per row, split into segments (e.g. what you press on each device).
 * @param {{ rows: {label: string, total: number, parts: Record<string, number>}[], keys: [key: string, label: string, color: string][], caption: string }} p
 */
export function MixBars({ rows, keys, caption }) {
  const tip = useTip();
  return (
    <>
      <ul className="flex flex-col gap-3">
        {rows.map((r) => (
          <li key={r.label}>
            <div className="mb-1 flex justify-between gap-3 text-sm">
              <span className="truncate">{r.label}</span>
              <span className="shrink-0 tabular-nums text-[#9c9c9c]">{f.int(r.total)}</span>
            </div>
            <div className="flex h-3.5 gap-[2px] overflow-hidden rounded-[4px]">
              {keys.map(([k, label, color]) => {
                const v = r.parts[k] ?? 0;
                if (!v) return null;
                const share = Math.round((v / r.total) * 100);
                return <span key={k} tabIndex={0} className="h-full outline-none hover:brightness-125 focus:brightness-125" style={{ width: `${(v / r.total) * 100}%`, background: color }} {...tip(`${share}% · ${f.int(v)}`, `${label} on ${r.label}`)} />;
              })}
            </div>
          </li>
        ))}
      </ul>
      <Legend items={keys.map(([, label, color]) => [label, color])} />
      <TableView caption={caption} columns={['', ...keys.map((k) => k[1]), 'Total']} rows={rows.map((r) => [r.label, ...keys.map(([k]) => f.int(r.parts[k] ?? 0)), f.int(r.total)])} />
    </>
  );
}

/**
 * Simple vertical bars from an array (hours of the day, volume steps, shuffle bins). One series.
 * @param {{ values: (number|null)[], labelOf: (i: number) => string, tickOf?: (i: number) => string, format: (v: number) => string, caption: string, highlight?: number, color?: string, baseline?: number, baselineLabel?: string }} p
 */
export function Bars({ values, labelOf, tickOf = labelOf, format, caption, highlight, color = T.series[0], baseline, baselineLabel }) {
  const tip = useTip();
  const max = Math.max(1e-9, ...values.map((v) => v ?? 0), baseline ?? 0);
  return (
    <>
      <div className="relative h-40" role="img" aria-label={caption}>
        {baseline != null && (
          <div className="pointer-events-none absolute inset-x-0 border-t border-dashed border-white/40" style={{ bottom: `${(baseline / max) * 100}%` }}>
            <span className="absolute -top-5 right-0 text-[11px] text-[#9c9c9c]">{baselineLabel}</span>
          </div>
        )}
        <div className="flex h-full items-end gap-[2px]">
          {values.map((v, i) => (
            <span
              key={i}
              tabIndex={v == null ? -1 : 0}
              className="min-w-0 flex-1 rounded-t-[4px] outline-none hover:brightness-125 focus:brightness-125"
              style={{ height: `${((v ?? 0) / max) * 100}%`, minHeight: v ? 2 : 0, background: i === highlight ? T.series[1] : color }}
              {...(v == null ? {} : tip(format(v), labelOf(i)))}
            />
          ))}
        </div>
      </div>
      <div className="mt-1 flex gap-[2px] text-[10px] text-[#9c9c9c]" aria-hidden="true">
        {values.map((_, i) => (
          <span key={i} className="min-w-0 flex-1 text-center">
            {tickOf(i)}
          </span>
        ))}
      </div>
      <TableView caption={caption} columns={['', 'Value']} rows={values.map((v, i) => [labelOf(i), v == null ? '-' : format(v)])} />
    </>
  );
}

/** Ranked songs with art; `value` renders the right-hand number. */
export function SongList({ items, value, n = 5 }) {
  if (!items?.length) return <p className="text-sm text-[#9c9c9c]">Nothing yet.</p>;
  return (
    <ol className="flex flex-col gap-2">
      {items.slice(0, n).map((x, i) => (
        <li key={`${x.uri ?? x.name}-${i}`} className="flex items-center gap-3">
          <Art kind="tracks" item={x} small className="h-9 w-9 shrink-0 rounded" />
          <span className="min-w-0 flex-1 text-sm">
            <span className="block truncate">{x.name}</span>
            {x.artist && <span className="block truncate text-xs text-[#9c9c9c]">{x.artist}</span>}
          </span>
          {value && <span className="shrink-0 text-xs tabular-nums text-[#9c9c9c]">{value(x)}</span>}
        </li>
      ))}
    </ol>
  );
}

export const SongCard = ({ title, subtitle, items, value }) => (
  <Card title={title} subtitle={subtitle}>
    <SongList items={items} value={value} />
  </Card>
);

/**
 * Rank grid: one row per song, one column per snapshot; brighter = higher on the list.
 * @param {{ rows: {name: string, artist: string, ranks: (number|null)[]}[], dates: string[], size: number }} p
 */
export function RankGrid({ rows, dates, size }) {
  const tip = useTip();
  // Sequential ramp, high rank = lightest (stands out on the dark surface).
  const shade = (r) => (r == null ? T.empty : T.seq[Math.min(4, Math.floor(((size - r) / size) * 5))]);
  return (
    <>
      <div className="overflow-x-auto">
        <div className="grid min-w-[560px] items-center gap-[2px]" style={{ gridTemplateColumns: `minmax(8rem,12rem) repeat(${dates.length}, minmax(0,1fr))` }} role="img" aria-label="Where each song sat on your On Repeat playlist, snapshot by snapshot">
          {rows.map((r) => (
            <div key={r.name + r.artist} className="contents">
              <span className="truncate pr-2 text-xs">
                {r.name} <span className="text-[#9c9c9c]">· {r.artist}</span>
              </span>
              {r.ranks.map((rank, i) => (
                <span key={i} tabIndex={rank == null ? -1 : 0} className="h-5 rounded-[3px] outline-none hover:brightness-125 focus:brightness-125" style={{ background: shade(rank) }} {...(rank == null ? {} : tip(`#${rank}`, `${r.name} · ${f.dateShortYear(dates[i])}`))} />
              ))}
            </div>
          ))}
          <span />
          {dates.map((d, i) => (
            <span key={d} className="text-center text-[10px] text-[#9c9c9c]">
              {i === 0 || d.slice(5, 7) !== dates[i - 1].slice(5, 7) ? f.monthName(d, 'short') : ''}
            </span>
          ))}
        </div>
      </div>
      <div className="mt-3 flex items-center gap-1.5 text-xs text-[#9c9c9c]" aria-hidden="true">
        Not on it
        <span className="h-3 w-3 rounded-[3px]" style={{ background: T.empty }} />
        {T.seq.map((c) => (
          <span key={c} className="h-3 w-3 rounded-[3px]" style={{ background: c }} />
        ))}
        Near #1
      </div>
      <TableView caption="On Repeat rank by snapshot" columns={['Song', ...dates.map((d) => f.dateShort(d))]} rows={rows.map((r) => [r.name, ...r.ranks.map((x) => (x == null ? '' : `#${x}`))])} />
    </>
  );
}

/** One real shuffle: x = order Spotify played them in, y = where each song sits in your playlist. */
export function ShuffleScatter({ order }) {
  const tip = useTip();
  const n = order.length;
  const W = 300;
  const H = 180;
  const P = 6;
  const x = (i) => P + (i / Math.max(1, n - 1)) * (W - 2 * P);
  const y = (v) => H - P - (v / Math.max(1, n - 1)) * (H - 2 * P);
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`A shuffle of ${n} songs: play order against playlist position. Scattered dots mean a well-mixed shuffle.`}>
        <line x1={x(0)} y1={y(0)} x2={x(n - 1)} y2={y(n - 1)} stroke={T.axis} strokeDasharray="3 3" />
        {order.map((v, i) => (
          <circle key={i} cx={x(i)} cy={y(v)} r="4" fill={T.series[0]} stroke={T.surface} strokeWidth="2" tabIndex={0} className="outline-none hover:brightness-150 focus:brightness-150" {...tip(`Song #${v + 1} in the playlist`, `Played #${f.int(i + 1)} of ${f.int(n)}`)} />
        ))}
      </svg>
      <div className="mt-1 flex justify-between text-[11px] text-[#9c9c9c]">
        <span>← played first</span>
        <span>dashed line = no shuffle</span>
        <span>played last →</span>
      </div>
      <TableView caption="Shuffle order" columns={['Played', 'Position in playlist']} rows={order.map((v, i) => [i + 1, v + 1])} />
    </>
  );
}

/** One cell per day, colored by the time zone your phone was in. */
export function ZoneStrip({ days, zones, homeIndex }) {
  const tip = useTip();
  // Home gets the quiet neutral; other zones get the categorical colors in fixed order.
  let n = 0;
  const colors = zones.map((_, i) => (i === homeIndex ? '#4a4a4a' : T.series[[1, 2, 3, 4, 6][n++] ?? 7]));
  return (
    <>
      <div className="flex flex-wrap gap-[2px]" role="img" aria-label={`Time zone each day: ${zones.join(', ')}`}>
        {days.map(([date, z]) => (
          <span key={date} tabIndex={0} className="h-4 w-2.5 rounded-[2px] outline-none hover:brightness-150 focus:brightness-150" style={{ background: colors[z] }} {...tip(zones[z], f.dateShortYear(date))} />
        ))}
      </div>
      <Legend items={zones.map((z, i) => [`${z} time${i === homeIndex ? ' (home)' : ''}`, colors[i]])} />
    </>
  );
}
