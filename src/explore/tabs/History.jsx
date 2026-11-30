// "Your history" (All time only): year by year, artist arcs, rising and faded, comebacks,
// milestones, first heard, on this day, seasonal songs. Data: history.json (scripts/lib/stats/history.js).
import { useState } from 'react';
import { Art } from '../../components/Art.jsx';
import { useJson } from '../../data/load.js';
import * as f from '../../lib/format.js';
import { hrefFor } from '../../lib/route.js';
import { ArcHeatmap } from '../charts.jsx';
import { MUSIC } from '../theme.js';
import { Card, Empty, Section } from '../ui.jsx';
import { QuirkList } from './DeepCuts.jsx';

const years = (days) => f.one(days / 365.25);
const ordinal = (n) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${f.int(n)}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
};

function YearCard({ t, maxMinutes }) {
  const a = t.topArtists[0];
  return (
    <li>
      <a href={hrefFor('explore', String(t.year))} className="block h-full rounded-2xl border border-white/10 bg-[#191919] p-5 transition-colors hover:border-white/25">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="font-display text-3xl font-extrabold tracking-tight">{t.year}</h3>
          <span className="text-sm tabular-nums text-[#9c9c9c]">{f.int(t.minutes)} min</span>
        </div>
        <span aria-hidden="true" className="mt-2 block h-1.5 rounded-full" style={{ width: `${Math.max(3, (t.minutes / maxMinutes) * 100)}%`, background: MUSIC }} />
        {a && (
          <div className="mt-4 flex items-center gap-3">
            <Art kind="artists" item={a} small round className="h-12 w-12 shrink-0" />
            <p className="min-w-0 text-sm">
              <span className="block text-xs text-[#9c9c9c]">#1 artist</span>
              <span className="block truncate font-semibold">{a.name}</span>
            </p>
          </div>
        )}
        {t.topTrack && (
          <p className="mt-3 truncate text-sm text-[#9c9c9c]">
            Top song: <span className="text-[#efefef]">{t.topTrack.name}</span> · {t.topTrack.artist}
          </p>
        )}
        <p className="mt-1 text-sm text-[#9c9c9c]">
          {f.int(t.newArtistCount)} new artists{t.topNewArtist ? `, led by ${t.topNewArtist.name}` : ''}
        </p>
      </a>
    </li>
  );
}

function OnThisDay({ map }) {
  const today = new Date();
  const [offset, setOffset] = useState(0);
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
  const key = `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const list = map[key] ?? [];
  const label = d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  return (
    <Card title={`On this day: ${label}`} subtitle="Your top song on this date, every year">
      <div className="mb-3 flex gap-2">
        <button type="button" onClick={() => setOffset((o) => o - 1)} className="min-h-6 rounded-full bg-white/10 px-3 py-1 text-sm hover:bg-white/20">
          ← Previous day
        </button>
        {offset !== 0 && (
          <button type="button" onClick={() => setOffset(0)} className="min-h-6 rounded-full bg-white/10 px-3 py-1 text-sm hover:bg-white/20">
            Today
          </button>
        )}
        <button type="button" onClick={() => setOffset((o) => o + 1)} className="min-h-6 rounded-full bg-white/10 px-3 py-1 text-sm hover:bg-white/20">
          Next day →
        </button>
      </div>
      <p role="status" className="sr-only">
        {label}: {list.length} years
      </p>
      {list.length ? (
        <ol className="flex flex-col gap-2">
          {list.map((x) => (
            <li key={x.year} className="flex items-center gap-3 text-sm">
              <span className="w-10 shrink-0 tabular-nums text-[#9c9c9c]">{x.year}</span>
              <Art kind="tracks" item={x} small className="h-9 w-9 shrink-0 rounded" />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{x.name}</span>
                <span className="block truncate text-xs text-[#9c9c9c]">{x.artist}</span>
              </span>
              <span className="shrink-0 text-xs tabular-nums text-[#9c9c9c]">{x.plays}×</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-[#9c9c9c]">No listening on {label} in any year.</p>
      )}
    </Card>
  );
}

export default function History() {
  const { data: h, loading } = useJson('history');
  if (loading) return <p className="text-[#9c9c9c]">Loading…</p>;
  if (!h) return <Empty>Re-run npm run build:data to build your history.</Empty>;
  const maxMinutes = Math.max(...h.timeline.map((t) => t.minutes));

  return (
    <>
      <Section id="history" title="Year by year" subtitle={`${h.years.length} years, from joining Spotify on ${f.dateShortYear(h.firstDate)} to ${f.dateShortYear(h.lastDate)}. Pick a year to explore it.`}>
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {h.timeline.map((t) => (
            <YearCard key={t.year} t={t} maxMinutes={maxMinutes} />
          ))}
        </ol>
      </Section>

      <Section id="arcs" title="Artist arcs" subtitle="Everyone who made a year's top 5. Each row is shaded against that artist's own peak year, so you can see when they were big for you. Hover for minutes.">
        <Card>
          <ArcHeatmap arcs={h.arcs} years={h.years} />
        </Card>
      </Section>

      <Section id="rising" title="Rising and faded" subtitle={`Rising compares your last ${h.windowDays} days with the ${h.windowDays} before.`}>
        <div className="grid gap-3 md:grid-cols-2">
          <QuirkList title="Rising" subtitle="At least doubled, recent year vs. the one before" items={h.rising} kind="artists" value={(x) => `${f.int(x.before)} → ${f.int(x.recent)} min`} />
          <QuirkList title="Faded" subtitle="Once in a year's top 10, now under a tenth of that" items={h.faded} kind="artists" value={(x) => `#${x.peakRank} in ${x.peakYear} · ${f.int(x.recent)} min lately`} />
        </div>
      </Section>

      <Section id="comebacks" title="Comebacks" subtitle={`${f.int(h.comebackCount)} songs you played, went a year or more without, then came back to (3+ plays within two months).`}>
        <Card>
          <ol className="grid gap-x-6 gap-y-3 md:grid-cols-2">
            {h.comebacks.map((c) => (
              <li key={c.key} className="flex min-w-0 items-center gap-3 text-sm">
                <Art kind="tracks" item={c} small className="h-10 w-10 shrink-0 rounded" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{c.name}</span>
                  <span className="block truncate text-xs text-[#9c9c9c]">
                    {c.artist} · back {f.dateShortYear(c.cameBack)}
                  </span>
                </span>
                <span className="shrink-0 text-right text-xs tabular-nums text-[#9c9c9c]">{years(c.gapDays)} yrs away</span>
              </li>
            ))}
          </ol>
        </Card>
      </Section>

      <Section id="milestones" title="Milestones">
        <Card>
          <ol className="relative flex flex-col gap-4 border-l border-white/15 pl-5">
            {h.milestones.map((m) => (
              <li key={`${m.kind}-${m.n}`} className="relative">
                <span aria-hidden="true" className="absolute -left-[1.6rem] top-1.5 h-2.5 w-2.5 rounded-full" style={{ background: MUSIC }} />
                <p className="text-xs tabular-nums text-[#9c9c9c]">{f.dateMed(m.date)}</p>
                <p className="font-semibold">{m.kind === 'streams' ? (m.n === 1 ? 'Your first stream ever' : `Your ${ordinal(m.n)} stream`) : `${f.int(m.n)} minutes of music`}</p>
                <p className="text-sm text-[#9c9c9c]">
                  {m.name} · {m.artist}
                </p>
              </li>
            ))}
          </ol>
        </Card>
      </Section>

      <Section id="first-heard" title="When you first heard them" subtitle={`Your top artists of all time and the first time you streamed each one, since you joined Spotify on ${f.dateMed(h.firstDate)}.`}>
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {h.firstHeard.map((a) => (
            <li key={a.key} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#191919] p-4">
              <Art kind="artists" item={a} small round className="h-12 w-12 shrink-0" />
              <span className="min-w-0 text-sm">
                <span className="block truncate font-semibold">
                  #{a.rank} {a.name}
                </span>
                <span className="block text-[#9c9c9c]">{f.dateMed(a.first.date)}</span>
                <span className="block truncate text-xs text-[#9c9c9c]">with “{a.first.track}”</span>
              </span>
            </li>
          ))}
        </ol>
      </Section>

      <Section id="seasons" title="Seasons and days">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <OnThisDay map={h.onThisDay} />
          {h.seasonal
            .filter((s) => s.songs.length)
            .map((s) => (
              <QuirkList key={s.id} title={`${s.label} songs`} subtitle={`${s.note}: songs you play mostly then, in 2+ years`} items={s.songs} value={(x) => `${f.int(x.inSeason)} plays`} />
            ))}
        </div>
      </Section>
    </>
  );
}
