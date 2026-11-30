import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { compact, dateShort, dateShortYear, DAYS, hourLabel, int, monthName, monthYear } from '../lib/format.js';
import { MUSIC, PODCAST, seqScale, T } from './theme.js';
import { axisProps, ChartTip, TableView, useTip } from './ui.jsx';

const yTick = (v) => (v >= 10_000 ? compact(v) : int(v));

/** Monthly minutes. mode: 'music' | 'podcasts' | 'both' (stacked, 2 series + legend). */
export function MonthlyChart({ rows, mode = 'both', many = rows.length > 14, height = 'h-64' }) {
  const series =
    mode === 'music'
      ? [['musicMinutes', 'Music', MUSIC]]
      : mode === 'podcasts'
        ? [['podcastMinutes', 'Podcasts', PODCAST]]
        : [
            ['musicMinutes', 'Music', MUSIC],
            ['podcastMinutes', 'Podcasts', PODCAST],
          ];
  const label = (m) => (many ? monthYear(m) : monthName(m, 'short'));
  return (
    <>
      <div className={height}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="22%">
            <CartesianGrid vertical={false} stroke={T.grid} />
            <XAxis dataKey="month" tickFormatter={label} {...axisProps} interval={many ? 'preserveStartEnd' : 0} minTickGap={12} />
            <YAxis tickFormatter={yTick} {...axisProps} axisLine={false} width={48} />
            <Tooltip cursor={{ fill: 'rgba(255,255,255,0.05)' }} content={<ChartTip formatLabel={monthYear} formatValue={(v) => `${int(v)} min`} />} />
            {series.length > 1 && <Legend iconType="rect" iconSize={10} wrapperStyle={{ color: T.text2, fontSize: 12, paddingTop: 8 }} />}
            {series.map(([key, name, color], i) => (
              <Bar
                key={key}
                dataKey={key}
                name={name}
                stackId="m"
                fill={color}
                maxBarSize={24}
                stroke={T.surface}
                strokeWidth={series.length > 1 ? 2 : 0}
                radius={i === series.length - 1 ? [4, 4, 0, 0] : 0}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <TableView
        caption="Minutes per month"
        columns={['Month', ...series.map((s) => s[1])]}
        rows={rows.map((r) => [monthYear(r.month), ...series.map(([k]) => int(r[k]))])}
      />
    </>
  );
}

/** Simple horizontal bar list (single series): value at the tip. */
export function HBarList({ items, color = MUSIC, format = (v) => int(v) }) {
  const max = Math.max(1, ...items.map((x) => x.value));
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((x) => (
        <li key={x.label} className="grid grid-cols-[minmax(6rem,10rem)_1fr] items-center gap-3 text-sm">
          <span className="truncate text-[#efefef]">{x.label}</span>
          <span className="flex items-center gap-2">
            <span className="h-3 max-h-6 rounded-r-[4px]" style={{ width: `${(x.value / max) * 85}%`, minWidth: x.value ? 2 : 0, background: color }} />
            <span className="tabular-nums text-[#9c9c9c]">{format(x.value)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Day-of-week x hour heatmap (sequential blue). */
export function HourHeatmap({ grid }) {
  const tip = useTip();
  const color = seqScale(grid.flat());
  return (
    <>
      <div className="overflow-x-auto">
        <div className="grid min-w-[560px] gap-[2px]" style={{ gridTemplateColumns: '2.5rem repeat(24, minmax(0,1fr))' }} role="img" aria-label="Minutes listened by day of week and hour">
          {grid.map((row, d) => (
            <div key={d} className="contents">
              <span className="self-center text-xs text-[#9c9c9c]">{DAYS[d].slice(0, 3)}</span>
              {row.map((v, h) => (
                <span key={h} className="aspect-square rounded-[3px] outline-none hover:brightness-125 focus:brightness-125" style={{ background: color(v) }} {...tip(`${int(v)} min`, `${DAYS[d]}, ${hourLabel(h)}`)} />
              ))}
            </div>
          ))}
          <span />
          {Array.from({ length: 24 }, (_, h) => (
            <span key={h} className="text-center text-[10px] text-[#9c9c9c]">
              {h % 3 === 0 ? hourLabel(h) : ''}
            </span>
          ))}
        </div>
      </div>
      <SeqLegend />
      <TableView caption="Minutes by day and hour" columns={['Day', ...Array.from({ length: 24 }, (_, h) => hourLabel(h))]} rows={grid.map((r, d) => [DAYS[d].slice(0, 3), ...r.map((v) => int(v))])} />
    </>
  );
}

export function SeqLegend({ less = 'Less', more = 'More' }) {
  return (
    <div className="mt-3 flex items-center gap-1.5 text-xs text-[#9c9c9c]" aria-hidden="true">
      {less}
      {[T.empty, ...T.seq].map((c) => (
        <span key={c} className="h-3 w-3 rounded-[3px]" style={{ background: c }} />
      ))}
      {more}
    </div>
  );
}

/** Busiest-day outline: a hue the blue ramp never uses, so it stands out on light and dark cells alike. */
const HIGHLIGHT = T.series[1];

const dayValue = (calendar, d, mode) => {
  const c = calendar[d];
  if (!c) return 0;
  return mode === 'music' ? c[0] : mode === 'podcasts' ? c[1] : c[0] + c[1];
};
const daysOf = (year) => {
  const out = [];
  for (let t = Date.UTC(year, 0, 1); new Date(t).getUTCFullYear() === year; t += 86_400_000) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
};
const fullDate = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const shortDate = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** Round a minutes threshold to a number people read easily (5, 10, 15, 30...). */
function niceMinutes(v) {
  if (v < 10) return Math.max(1, Math.round(v));
  if (v < 60) return Math.round(v / 5) * 5;
  if (v < 180) return Math.round(v / 15) * 15;
  return Math.round(v / 30) * 30;
}

/**
 * One sequential scale for a set of days, so every calendar drawn with it compares honestly.
 * Steps are quantiles of the non-zero days, rounded to friendly numbers, with a legend in minutes.
 */
export function calendarScale(values) {
  const nz = values.filter((v) => v > 0).sort((a, b) => a - b);
  const q = (p) => nz[Math.min(nz.length - 1, Math.floor(p * nz.length))] ?? 0;
  const cuts = [...new Set([0.2, 0.4, 0.6, 0.8].map((p) => niceMinutes(q(p))))].filter((c) => c > 0);
  // cuts.length + 1 steps, taken from the top (brightest) end of the ramp.
  const steps = T.seq.slice(T.seq.length - cuts.length - 1);
  const color = (v) => {
    if (!v) return T.empty;
    let i = 0;
    while (i < cuts.length && v > cuts[i]) i++;
    return steps[i];
  };
  const legend = [
    { color: T.empty, label: 'None' },
    ...steps.map((c, i) => ({ color: c, label: i === 0 ? `Up to ${cuts[0] ?? 0}` : i === cuts.length ? `${cuts[i - 1]}+ min` : `${cuts[i - 1]}–${cuts[i]}` })),
  ];
  return { color, legend };
}

/**
 * GitHub-style calendar of daily minutes for one year. calendar: { 'YYYY-MM-DD': [music, podcast] }
 * color: a shared scale (calendarScale) so several years compare; highlight: a date to outline;
 * range: { first, last }: days outside it (before you joined, or not here yet) are drawn hollow.
 */
export function CalendarHeatmap({ year, calendar, mode = 'music', color: shared, highlight, range }) {
  const tip = useTip();
  const pick = (d) => dayValue(calendar, d, mode);
  const days = daysOf(year);
  const offset = new Date(Date.UTC(year, 0, 1)).getUTCDay();
  const values = days.map(pick);
  const color = shared ?? seqScale(values);
  const outside = (d) => range && (d < range.first || d > range.last);
  const weeks = Math.ceil((days.length + offset) / 7);
  const cell = 11;
  const gap = 2;
  const monthStarts = days.map((d, i) => [d, i]).filter(([d]) => d.endsWith('-01'));
  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${30 + weeks * (cell + gap)} ${18 + 7 * (cell + gap)}`} className="w-full min-w-[640px] max-w-[52rem]" role="img" aria-label={`Daily ${mode} minutes in ${year}`}>
        {monthStarts.map(([d, i]) => (
          <text key={d} x={30 + Math.floor((i + offset) / 7) * (cell + gap)} y={10} fontSize="9" fill={T.text2}>
            {monthName(d.slice(0, 7), 'short')}
          </text>
        ))}
        {[1, 3, 5].map((dw) => (
          <text key={dw} x={0} y={18 + dw * (cell + gap) + 9} fontSize="9" fill={T.text2}>
            {DAYS[dw].slice(0, 3)}
          </text>
        ))}
        {days.map((d, i) => {
          const pos = i + offset;
          const v = values[i];
          const x = 30 + Math.floor(pos / 7) * (cell + gap);
          const y = 18 + (pos % 7) * (cell + gap);
          if (outside(d)) return <rect key={d} x={x + 0.5} y={y + 0.5} width={cell - 1} height={cell - 1} rx="2.5" fill="none" stroke={T.grid} strokeWidth="1" />;
          return (
            <rect
              key={d}
              x={x}
              y={y}
              width={cell}
              height={cell}
              rx="2.5"
              fill={color(v)}
              stroke={d === highlight ? HIGHLIGHT : undefined}
              strokeWidth={d === highlight ? 2 : undefined}
              className="outline-none hover:brightness-125"
              {...tip(`${int(v)} min`, `${fullDate(d)}${d === highlight ? ' · busiest day' : ''}`)}
            />
          );
        })}
      </svg>
    </div>
  );
}

/** Per-item monthly history (plays) for the search detail panel. */
export function HistoryChart({ rows, color = MUSIC }) {
  return (
    <div className="h-48">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke={T.grid} />
          <XAxis dataKey="month" tickFormatter={monthYear} {...axisProps} minTickGap={16} />
          <YAxis allowDecimals={false} {...axisProps} axisLine={false} width={36} />
          <Tooltip cursor={{ fill: 'rgba(255,255,255,0.05)' }} content={<ChartTip formatLabel={monthYear} formatValue={(v) => `${int(v)} plays`} />} />
          <Bar dataKey="plays" name="Plays" fill={color} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** "2024" stays as is; "2024-06" becomes "Jun" (or "Jun 2024" when `long`); a week "2024-06-03" becomes "Jun 3" (or "Week of Jun 3, 2024"). */
export const periodLabel = (p, long = false) =>
  p.length === 4 ? p : p.length === 10 ? (long ? `Week of ${dateShortYear(p)}` : dateShort(p)) : long ? monthYear(p) : monthName(p, 'short');

/**
 * Bars per period (year or month). One series: no legend, the card title names it.
 * Several series stack, with a legend, a 2px surface gap between segments, and colors in fixed order.
 * @param {{ rows: any[], series: [key: string, label: string, color: string][], format?: (v: number) => string, axisFormat?: (v: number) => string, caption: string, height?: string, domain?: [number, number] }} p
 *   format: tooltip and table values; axisFormat: y-axis ticks (keep them short, no units).
 */
export function PeriodBars({ rows, series, format = (v) => int(v), axisFormat = format, caption, height = 'h-56', domain }) {
  const stacked = series.length > 1;
  return (
    <>
      <div className={height}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="22%">
            <CartesianGrid vertical={false} stroke={T.grid} />
            <XAxis dataKey="period" tickFormatter={(p) => periodLabel(p)} {...axisProps} interval="preserveStartEnd" minTickGap={8} />
            <YAxis tickFormatter={axisFormat} {...axisProps} axisLine={false} width={48} domain={domain} />
            <Tooltip cursor={{ fill: 'rgba(255,255,255,0.05)' }} content={<ChartTip formatLabel={(p) => periodLabel(p, true)} formatValue={format} />} />
            {/* Legend in series order (matches the stack), not alphabetical. */}
            {stacked && <Legend iconType="rect" iconSize={10} itemSorter={(item) => series.findIndex((s) => s[1] === item.value)} wrapperStyle={{ color: T.text2, fontSize: 12, paddingTop: 8 }} />}
            {series.map(([key, name, color], i) => (
              <Bar
                key={key}
                dataKey={key}
                name={name}
                stackId="s"
                fill={color}
                maxBarSize={28}
                stroke={T.surface}
                strokeWidth={stacked ? 2 : 0}
                radius={i === series.length - 1 ? [4, 4, 0, 0] : 0}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <TableView caption={caption} columns={['Period', ...series.map((s) => s[1])]} rows={rows.map((r) => [periodLabel(r.period, true), ...series.map(([k]) => format(r[k] ?? 0))])} />
    </>
  );
}

/**
 * Device eras: one row per device. The solid bar is where the middle 90% of its listening happened;
 * the faint line behind it runs from first to last use. One hue: the row label carries identity.
 * @param {{ eras: { name: string, first: string, last: string, mainFrom: string, mainTo: string, hours: number }[] }} p
 */
export function EraTimeline({ eras }) {
  const tip = useTip();
  if (!eras.length) return null;
  const day = (d) => Date.parse(`${d}T12:00:00Z`);
  const lo = Math.min(...eras.map((e) => day(e.first)));
  const hi = Math.max(...eras.map((e) => day(e.last)));
  const x = (d) => (hi > lo ? ((day(d) - lo) / (hi - lo)) * 100 : 0);
  const y0 = new Date(lo).getUTCFullYear();
  const y1 = new Date(hi).getUTCFullYear();
  // Many years in a narrow card: short labels ('19) so they don't run together.
  const short = y1 - y0 > 5;
  const ticks = y1 > y0 ? Array.from({ length: y1 - y0 }, (_, i) => y0 + i + 1).map((y) => [short ? `’${String(y).slice(2)}` : String(y), x(`${y}-01-01`)]) : [];
  const fmt = (d) => monthYear(d.slice(0, 7));
  return (
    <>
      <ol className="flex flex-col gap-2">
        {eras.map((e) => (
          <li key={e.name} className="grid grid-cols-[minmax(7rem,11rem)_1fr_4.5rem] items-center gap-3 text-sm">
            <span className="truncate text-[#efefef]">{e.name}</span>
            <span className="relative h-4">
              <span aria-hidden="true" className="absolute top-1/2 h-0.5 -translate-y-1/2 rounded-full" style={{ left: `${x(e.first)}%`, width: `${Math.max(0.4, x(e.last) - x(e.first))}%`, background: T.axis }} />
              <span
                tabIndex={0}
                className="absolute inset-y-0.5 rounded-[4px] outline-none focus-visible:outline-2 focus-visible:outline-white"
                style={{ left: `${x(e.mainFrom)}%`, width: `${Math.max(0.8, x(e.mainTo) - x(e.mainFrom))}%`, background: MUSIC }}
                aria-label={`${e.name}: mostly ${fmt(e.mainFrom)} to ${fmt(e.mainTo)}, ${int(e.hours)} hours`}
                {...tip(`${int(e.hours)} hours`, `${e.name} · mostly ${fmt(e.mainFrom)} – ${fmt(e.mainTo)} (first ${fmt(e.first)}, last ${fmt(e.last)})`)}
              />
            </span>
            <span className="text-right tabular-nums text-[#9c9c9c]">{int(e.hours)} h</span>
          </li>
        ))}
      </ol>
      {ticks.length > 0 && (
        <div aria-hidden="true" className="mt-2 grid grid-cols-[minmax(7rem,11rem)_1fr_4.5rem] gap-3 text-xs text-[#9c9c9c]">
          <span />
          <span className="relative h-4">
            {ticks.map(([label, pos]) => (
              <span key={label} className="absolute -translate-x-1/2" style={{ left: `${pos}%` }}>
                {label}
              </span>
            ))}
          </span>
        </div>
      )}
      <TableView
        caption="Devices over time"
        columns={['Device', 'Mostly used', 'First', 'Last', 'Hours']}
        rows={eras.map((e) => [e.name, `${fmt(e.mainFrom)} – ${fmt(e.mainTo)}`, fmt(e.first), fmt(e.last), int(e.hours)])}
      />
    </>
  );
}

/** Share of a row's peak -> sequential step (under 5% of the peak reads as empty). */
const relStep = (v, max) => {
  const r = max ? v / max : 0;
  if (r < 0.05) return T.empty;
  return T.seq[r < 0.15 ? 0 : r < 0.3 ? 1 : r < 0.5 ? 2 : r < 0.75 ? 3 : 4];
};

/**
 * Artist arcs: rows are artists, columns are years. Each row is shaded relative to that artist's own
 * peak year (one sequential hue; brighter = closer to their peak), so every row shows when the
 * artist was big for you, and rows sorted by peak year read as a staircase of eras.
 * @param {{ arcs: { key: string, name: string, minutes: number[], peakYear: number }[], years: number[] }} p
 */
export function ArcHeatmap({ arcs, years }) {
  const tip = useTip();
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[36rem] border-separate border-spacing-[3px] text-sm">
          <caption className="sr-only">Minutes per year for your top artists</caption>
          <thead>
            <tr>
              <th scope="col" className="sr-only">
                Artist
              </th>
              {years.map((y) => (
                <th key={y} scope="col" className="px-1 pb-1 text-center text-xs font-normal text-[#9c9c9c]">
                  {y}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {arcs.map((a) => (
              <tr key={a.key}>
                <th scope="row" className="max-w-[11rem] truncate pr-3 text-left font-normal text-[#efefef]">
                  {a.name}
                </th>
                {a.minutes.map((m, i) => (
                  <td key={years[i]} className="h-6 min-w-8 rounded-[3px] p-0" style={{ background: relStep(m, Math.max(...a.minutes)) }} {...tip(m ? `${int(m)} min` : 'none', `${a.name} · ${years[i]}`)}>
                    <span className="sr-only">{int(m)} minutes</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <SeqLegend less="Barely" more="Their peak year" />
    </>
  );
}

/**
 * Every day, one calendar per year (newest first) on one shared scale, each with a summary line:
 * total minutes, days you listened, and the busiest day (outlined on the calendar).
 * @param {{ calendar: Record<string, [number, number]>, years: number[], mode?: 'music'|'podcasts', range: { first: string, last: string } }} p
 */
export function DailyCalendars({ calendar, years, mode = 'music', range }) {
  const perYear = years.map((year) => {
    const days = daysOf(year);
    const values = days.map((d) => dayValue(calendar, d, mode));
    let best = -1;
    values.forEach((v, i) => {
      if (v > 0 && (best < 0 || v > values[best])) best = i;
    });
    return {
      year,
      values,
      total: values.reduce((a, b) => a + b, 0),
      active: values.filter((v) => v > 0).length,
      busiest: best >= 0 ? { date: days[best], minutes: values[best] } : null,
    };
  });
  const scale = calendarScale(perYear.flatMap((y) => y.values));
  const unit = mode === 'podcasts' ? 'podcast' : 'music';
  const single = years.length === 1;
  // Only explain hollow days when some are shown (the year you joined, or the current year).
  const hasOutside = Boolean(range) && years.some((y) => `${y}-01-01` < range.first || `${y}-12-31` > range.last);
  return (
    <>
      <div aria-hidden="true" className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#9c9c9c]">
        <span className="font-semibold text-[#efefef]">Minutes a day</span>
        {scale.legend.map((l) => (
          <span key={l.label} className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[3px]" style={{ background: l.color }} />
            {l.label}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-[3px] border-2" style={{ borderColor: HIGHLIGHT }} />
          Busiest day
        </span>
        {hasOutside && (
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[3px] border border-[#303030]" />
            Before you joined or after your export
          </span>
        )}
      </div>
      <ol className="flex flex-col gap-6">
        {[...perYear].reverse().map((y, i) => (
          <li key={y.year} className={i > 0 ? 'defer-render' : ''}>
            <div className="mb-1 flex flex-wrap items-baseline gap-x-4 gap-y-1">
              {!single && <h4 className="font-display text-xl font-extrabold tabular-nums">{y.year}</h4>}
              <p className="text-sm text-[#9c9c9c]">
                {int(y.total)} {unit} min · {int(y.active)} days listened
                {y.busiest ? ` · busiest ${shortDate(y.busiest.date)} (${int(y.busiest.minutes)} min)` : ''}
              </p>
            </div>
            <CalendarHeatmap year={y.year} calendar={calendar} mode={mode} color={scale.color} highlight={y.busiest?.date} range={range} />
          </li>
        ))}
      </ol>
      <TableView
        caption={`Daily ${unit} minutes by year`}
        columns={['Year', 'Minutes', 'Days listened', 'Busiest day', 'Minutes that day']}
        rows={[...perYear].reverse().map((y) => [y.year, int(y.total), int(y.active), y.busiest ? shortDate(y.busiest.date) : '-', y.busiest ? int(y.busiest.minutes) : '-'])}
      />
    </>
  );
}
