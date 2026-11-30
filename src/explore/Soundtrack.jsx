// Soundtrack: each month's most-played song.
//  - A year: a wall of 12 album covers, month on each, with a badge when a song held #1 for several months.
//  - All time: a year x month mosaic of covers (every month you've had Spotify), plus the longest reigns.
// Clicking a cover opens the song's history in Search.
import { Art } from '../components/Art.jsx';
import * as f from '../lib/format.js';
import { TableView, useTip } from './ui.jsx';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** For each month, how many months in a row (up to and including it) the same song was #1. */
function streaks(months) {
  let prev = null;
  let run = 0;
  return months.map((m) => {
    const k = m.track?.key ?? null;
    run = k && k === prev ? run + 1 : k ? 1 : 0;
    prev = k;
    return run;
  });
}

/** Songs ranked by how many months they were #1 (only those with 2+). */
function reigns(months) {
  const m = new Map();
  for (const x of months) {
    if (!x.track) continue;
    const e = m.get(x.track.key) ?? { track: x.track, months: [] };
    e.months.push(x.month);
    m.set(x.track.key, e);
  }
  return [...m.values()].filter((e) => e.months.length >= 2).sort((a, b) => b.months.length - a.months.length || a.months[0].localeCompare(b.months[0]));
}

const pickTrack = (onPick, t) => onPick?.({ key: t.key, name: t.name }, 'tracks');

function YearWall({ months: all, onPick }) {
  // Leave out months before your first and after your last listening (the year you joined, the current year).
  const first = all.findIndex((m) => m.track);
  const last = all.findLastIndex((m) => m.track);
  const months = first < 0 ? [] : all.slice(first, last + 1);
  const run = streaks(months);
  return (
    <ol className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
      {months.map((m, i) => {
        const t = m.track;
        const label = f.monthName(m.month);
        if (!t)
          return (
            <li key={m.month} className="flex aspect-square flex-col justify-end rounded-xl border border-dashed border-white/15 p-3 text-sm text-[#9c9c9c]">
              <span className="font-semibold uppercase tracking-wider">{label.slice(0, 3)}</span>
              No listening
            </li>
          );
        return (
          <li key={m.month}>
            <button
              type="button"
              onClick={() => pickTrack(onPick, t)}
              className="group block w-full text-left"
              aria-label={`${label}: ${t.name} by ${t.artist}, ${t.plays} plays. Open its history`}
            >
              <span className="relative block overflow-hidden rounded-xl">
                <Art kind="tracks" item={t} className="aspect-square w-full transition-transform duration-300 group-hover:scale-[1.04] motion-reduce:transition-none" />
                <span aria-hidden="true" className="absolute left-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-white backdrop-blur">
                  {label.slice(0, 3)}
                </span>
                {run[i] >= 2 && (
                  <span aria-hidden="true" className="absolute right-2 top-2 rounded-full bg-[#efefef] px-2 py-0.5 text-xs font-bold text-black">
                    {run[i]} months running
                  </span>
                )}
              </span>
              <span className="mt-2 block truncate text-sm font-semibold text-[#efefef] group-hover:underline">{t.name}</span>
              <span className="block truncate text-xs text-[#9c9c9c]">
                {t.artist} · {f.int(t.plays)} plays
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function AllTimeMosaic({ months, onPick }) {
  const tip = useTip();
  const byMonth = new Map(months.map((m) => [m.month, m]));
  const years = [...new Set(months.map((m) => +m.month.slice(0, 4)))].sort((a, b) => a - b);
  const top = reigns(months).slice(0, 5);
  const unique = new Set(months.map((m) => m.track.key)).size;
  // Each month also has a top artist (by minutes): who held that spot most often.
  const artistMonths = new Map();
  for (const m of months) {
    if (!m.artist) continue;
    const e = artistMonths.get(m.artist.key) ?? { key: m.artist.key, name: m.artist.name, n: 0 };
    e.n++;
    artistMonths.set(m.artist.key, e);
  }
  const topArtists = [...artistMonths.values()].sort((a, b) => b.n - a.n).slice(0, 5);
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_18rem]">
      <div>
        <div aria-hidden="true" className="grid grid-cols-[2.75rem_repeat(12,minmax(0,1fr))] gap-1.5 pb-1.5 text-center text-xs text-[#9c9c9c]">
          <span />
          {MONTHS.map((m) => (
            <span key={m}>{m.slice(0, 1)}</span>
          ))}
        </div>
        <ol className="flex flex-col gap-1.5">
          {years.map((y) => (
            <li key={y} className="grid grid-cols-[2.75rem_repeat(12,minmax(0,1fr))] items-center gap-1.5">
              <span className="text-xs font-semibold tabular-nums text-[#9c9c9c]">{y}</span>
              {MONTHS.map((_, i) => {
                const key = `${y}-${String(i + 1).padStart(2, '0')}`;
                const t = byMonth.get(key)?.track;
                if (!t) return <span key={key} aria-hidden="true" className="aspect-square rounded-md bg-white/[0.03]" />;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => pickTrack(onPick, t)}
                    aria-label={`${f.monthYear(key)}: ${t.name} by ${t.artist}, ${t.plays} plays`}
                    className="aspect-square overflow-hidden rounded-md transition-transform hover:z-10 hover:scale-[1.35] focus-visible:z-10 motion-reduce:transition-none"
                    {...tip(t.name, `${f.monthYear(key)} · ${t.artist} · ${f.int(t.plays)} plays`)}
                  >
                    <Art kind="tracks" item={t} small className="h-full w-full" />
                  </button>
                );
              })}
            </li>
          ))}
        </ol>
      </div>
      <div className="flex flex-col gap-6">
        <div className="rounded-xl bg-white/[0.04] p-4">
          <p className="font-display text-4xl font-extrabold tabular-nums">{unique === months.length ? 'Never twice' : f.int(unique)}</p>
          <p className="mt-1 text-sm text-pretty text-[#9c9c9c]">
            {unique === months.length
              ? `${f.int(months.length)} months, ${f.int(unique)} different #1 songs. No song has ever topped two months.`
              : `different #1 songs across ${f.int(months.length)} months.`}
          </p>
        </div>
        {topArtists.length > 0 && (
          <div>
            <h4 className="text-sm font-semibold text-[#efefef]">Most months as your top artist</h4>
            <ol className="mt-3 flex flex-col gap-2.5">
              {topArtists.map((a) => (
                <li key={a.key}>
                  <button
                    type="button"
                    onClick={() => onPick?.({ key: a.key, name: a.name }, 'artists')}
                    className="flex w-full items-center gap-3 text-left text-sm hover:underline"
                  >
                    <Art kind="artists" item={a} small round className="h-9 w-9 shrink-0" />
                    <span className="min-w-0 flex-1 truncate font-semibold">{a.name}</span>
                    <span className="shrink-0 text-xs tabular-nums text-[#9c9c9c]">{a.n} months</span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        )}
        {top.length > 0 && (
          <div>
            <h4 className="text-sm font-semibold text-[#efefef]">Longest reigns</h4>
            <p className="mt-0.5 text-sm text-[#9c9c9c]">Most months as your #1 song</p>
            <ol className="mt-3 flex flex-col gap-3">
              {top.map((r) => (
                <li key={r.track.key}>
                  <button type="button" onClick={() => pickTrack(onPick, r.track)} className="flex w-full items-center gap-3 text-left text-sm hover:underline">
                    <Art kind="tracks" item={r.track} small className="h-11 w-11 shrink-0 rounded-md" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{r.track.name}</span>
                      <span className="block truncate text-xs text-[#9c9c9c]">
                        {r.track.artist} · {r.months.map(f.monthYear).join(', ')}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs tabular-nums text-[#9c9c9c]">{r.months.length} mo</span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}

/** @param {{ soundtrack: { month: string, track: any, artist: any }[], isAll: boolean, onPick?: (x: any, kind: string) => void }} p */
export default function Soundtrack({ soundtrack, isAll, onPick }) {
  const months = soundtrack.filter((m) => m.track || !isAll);
  return (
    <>
      {isAll ? <AllTimeMosaic months={months} onPick={onPick} /> : <YearWall months={months} onPick={onPick} />}
      <TableView
        caption="Most-played song each month"
        columns={['Month', 'Song', 'Artist', 'Plays']}
        rows={months.filter((m) => m.track).map((m) => [f.monthYear(m.month), m.track.name, m.track.artist, f.int(m.track.plays)])}
      />
    </>
  );
}
