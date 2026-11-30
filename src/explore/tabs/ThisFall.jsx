// "This fall": the extra 2026 chapter from Spotify's technical logs (scripts/build-techlog.js).
// Headphones and speakers, the buttons you press, volume, daylists, the DJ, lyrics, podcast controls
// and saves. Shown only for the year the logs cover; hidden entirely without techlog.json.
import * as f from '../../lib/format.js';
import { HBarList, PeriodBars } from '../charts.jsx';
import { Bars, kindColor, kindLabel, KINDS, MixBars, SongCard, SongList } from '../techCharts.jsx';
import { T } from '../theme.js';
import { Card, Section, StatTile } from '../ui.jsx';

const ACTIONS = [
  ['skip', 'Skip', T.series[0]],
  ['pause', 'Pause', T.series[1]],
  ['play', 'Play', T.series[2]],
  ['seek', 'Jump ahead/back', T.series[3]],
  ['back', 'Back', T.series[4]],
];
const VERB = { skip: 'skipping', pause: 'pausing', play: 'pressing play', seek: 'jumping around', back: 'going back' };
const range = (w) => (w ? `${f.dateShort(w.first)} – ${f.dateShort(w.last)}` : '');
const times = (x) => `${f.int(x.count)}×`;

function Outputs({ o }) {
  const main = o.items[0];
  const headphones = o.byKind.find((k) => k.kind === 'headphones');
  return (
    <Section id="outputs" title="What you listened through" subtitle="Every song ended on some output: headphones, a speaker, your laptop, the car. Hours are estimates and include podcasts.">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {main && <StatTile label="Your main output" value={main.label} note={`${main.pct}% of songs`} />}
        {headphones && <StatTile label="In headphones" value={`${headphones.pct}%`} note="of songs" />}
        <StatTile label="Outputs" value={f.int(o.items.length)} note={`${f.int(o.songs)} songs in all`} />
        {o.handoffs[0] && <StatTile label="Mid-song switches" value={f.int(o.handoffs.reduce((a, h) => a + h.count, 0))} note={`mostly ${o.handoffs[0].from} → ${o.handoffs[0].to}`} />}
      </div>
      <div className="mt-3 grid gap-3 xl:grid-cols-2">
        <Card title="Songs per output" subtitle="Colored by kind">
          <ul className="flex flex-col gap-2.5">
            {o.items.map((x) => (
              <li key={x.label} className="grid grid-cols-[minmax(7rem,11rem)_1fr] items-center gap-3 text-sm">
                <span className="truncate">{x.label}</span>
                <span className="flex items-center gap-2">
                  <span className="h-3 rounded-r-[4px]" style={{ width: `${(x.songs / o.items[0].songs) * 80}%`, minWidth: 2, background: kindColor(x.kind) }} />
                  <span className="shrink-0 tabular-nums text-[#9c9c9c]">
                    {f.int(x.songs)}
                    {x.hours != null && x.hours >= 1 ? ` · ${f.int(x.hours)} h` : ''}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#9c9c9c]">
            {o.kinds.map((k) => (
              <li key={k} className="flex items-center gap-1.5">
                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-[3px]" style={{ background: kindColor(k) }} />
                {kindLabel(k)}
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Week by week" subtitle="Songs per week, by kind of output">
          <PeriodBars
            rows={o.byWeek}
            series={o.kinds.filter((k) => KINDS[k]).map((k) => [k, kindLabel(k), kindColor(k)])}
            caption="Songs per week by kind of output"
            height="h-64"
          />
        </Card>
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {o.items
          .filter((x) => x.top.length >= 3)
          .slice(0, 5)
          .map((x) => (
            <SongCard key={x.label} title={`Top on ${x.label}`} items={x.top} value={times} />
          ))}
        {o.handoffs.length > 0 && (
          <Card title="Mid-song switches" subtitle="Moving a song from one output to another">
            <ul className="flex flex-col gap-2 text-sm">
              {o.handoffs.map((h) => (
                <li key={h.from + h.to} className="flex justify-between gap-3">
                  <span className="min-w-0 truncate">
                    {h.from} <span className="text-[#9c9c9c]">→</span> {h.to}
                  </span>
                  <span className="shrink-0 tabular-nums text-[#9c9c9c]">{f.int(h.count)}×</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </Section>
  );
}

function Buttons({ b }) {
  const [a, c] = b.devices.filter((d) => d.kind !== 'other');
  const line = (d) => `${d.label}: ${VERB[d.signature]} (${d.signaturePct}%)`;
  return (
    <Section id="buttons" title="The buttons you press" subtitle="Presses on your earbuds, headset, speaker and car, plus the lock screen and watch.">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Presses" value={f.int(b.presses)} />
        <StatTile label="Skips" value={f.int(b.totals.skip ?? 0)} />
        <StatTile label="Pauses" value={f.int(b.totals.pause ?? 0)} />
        {a && <StatTile label={`${a.label} is for`} value={VERB[a.signature]} note={c && c.signature !== a.signature ? `${c.label} is for ${VERB[c.signature]}` : `${a.signaturePct}% of its presses`} />}
      </div>
      <Card title="What you press on each" subtitle={b.devices.filter((d) => d.kind !== 'other').slice(0, 3).map(line).join(' · ')} className="mt-3">
        <MixBars rows={b.devices.map((d) => ({ label: d.label, total: d.total, parts: d.actions }))} keys={ACTIONS} caption="Button presses by device" />
      </Card>
    </Section>
  );
}

function Volume({ v }) {
  const quiet = (h) => (h == null ? '' : f.hourLabel(h));
  return (
    <Section id="volume" title="Volume" subtitle="Every volume change on your phone, out of its 15 steps.">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Average volume" value={`${v.avg}%`} note={`${f.int(v.changes)} changes`} />
        <StatTile label="Favorite step" value={`${v.favoriteStep} of 15`} />
        <StatTile label="All the way up" value={f.int(v.maxed)} note="times you hit max" />
        {v.loudestHour != null && <StatTile label="Loudest hour" value={quiet(v.loudestHour)} note={`quietest: ${quiet(v.quietestHour)}`} />}
      </div>
      <div className="mt-3 grid gap-3 xl:grid-cols-3">
        <Card title="Volume by hour" subtitle="Average level you set, by time of day" className="xl:col-span-2">
          <Bars
            values={v.byHour.map((h) => (h.changes >= 10 ? h.avg : null))}
            labelOf={(i) => f.hourLabel(i)}
            tickOf={(i) => (i % 3 === 0 ? f.hourLabel(i) : '')}
            format={(x) => `${x}%`}
            caption="Average volume by hour"
          />
        </Card>
        <Card title="By output">
          <HBarList items={v.byOutput.map((x) => ({ label: x.label, value: x.avg }))} format={(x) => `${x}%`} />
        </Card>
        <Card title="Where the volume lands" subtitle="Times you landed on each step (0 = muted)" className="xl:col-span-3">
          <Bars values={v.steps} labelOf={(i) => `Step ${i} of 15`} tickOf={(i) => String(i)} format={(x) => `${f.int(x)} times`} caption="Volume steps" highlight={v.favoriteStep} />
        </Card>
      </div>
    </Section>
  );
}

const PART = { 'early morning': 'Early morning', morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', night: 'Night', 'late night': 'Late night' };

function Daylists({ d }) {
  return (
    <Section id="daylists" title="Your daylists" subtitle={`Every daylist Spotify named for you, ${range(d.span)}.`}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Daylists" value={f.int(d.count)} note={`${f.int(d.unique)} different names`} />
        <StatTile label="Your #1 mood" value={d.terms[0]?.term ?? '-'} note={`in ${f.int(d.terms[0]?.count ?? 0)} names`} />
        <StatTile label="Runner-up" value={d.terms[1]?.term ?? '-'} />
        <StatTile label="One of a kind" value={f.int(d.oneOfAKind.length)} note="names with words never seen again" />
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Card title="Words in your daylist names" subtitle="How many names used each">
          <HBarList items={d.terms.slice(0, 12).map((x) => ({ label: x.term, value: x.count }))} />
        </Card>
        <Card title="Your day in daylists" subtitle="Top words for each time of day">
          <ul className="flex flex-col gap-3 text-sm">
            {d.byDaypart.map((p) => (
              <li key={p.daypart}>
                <p className="text-xs text-[#9c9c9c]">
                  {PART[p.daypart] ?? p.daypart} · {f.int(p.count)}
                </p>
                <p>{p.top.join(', ')}</p>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="The one-offs" subtitle="Daylists whose words never showed up again">
          <ul className="flex flex-col gap-2 text-sm">
            {d.oneOfAKind.slice(0, 8).map((x) => (
              <li key={x.title} className="flex justify-between gap-3">
                <span className="min-w-0">{x.title}</span>
                <span className="shrink-0 text-xs tabular-nums text-[#9c9c9c]">{f.dateShort(x.date)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <details className="mt-3 rounded-2xl border border-white/10 bg-[#191919] p-5">
        <summary className="cursor-pointer text-sm font-semibold text-[#338ced] hover:underline">Every daylist name ({f.int(d.names.length)})</summary>
        <ul className="mt-4 flex flex-wrap gap-2">
          {d.names.map((x) => (
            <li key={x.title} className="rounded-full border border-white/10 px-3 py-1 text-xs text-[#c4c4c4]">
              {x.title}
              {x.count > 1 && <span className="ml-1.5 tabular-nums text-[#9c9c9c]">×{x.count}</span>}
            </li>
          ))}
        </ul>
      </details>
    </Section>
  );
}

function Dj({ d }) {
  const short = d.quotes.filter((q) => q.text.length <= 140);
  const long = d.quotes.find((q) => q.text.length > 140);
  return (
    <Section id="dj" title="Your AI DJ" subtitle={`What the DJ said to you, word for word, ${range(d.span)}.`}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="DJ sessions" value={f.int(d.sessions)} note={`on ${f.plural(d.days, 'day')}`} />
        <StatTile label="Songs it picked" value={f.int(d.tracks)} />
        {d.topArtists[0] && <StatTile label="Its favorite pick" value={d.topArtists[0].name} note={`${f.int(d.topArtists[0].count)} songs`} />}
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {short.slice(-5).map((q) => (
          <figure key={q.text} className="rounded-2xl border border-white/10 bg-[#191919] p-5">
            <blockquote className="font-display text-xl font-bold leading-snug text-pretty">“{q.text}”</blockquote>
            <figcaption className="mt-3 text-xs text-[#9c9c9c]">
              {q.position === 'intro' ? 'Opening line' : 'Between songs'} · {f.dateShort(q.date)}
            </figcaption>
          </figure>
        ))}
        {long && (
          <Card title="How it introduces itself" subtitle={f.dateShort(long.date)}>
            <p className="text-sm leading-relaxed text-pretty text-[#c4c4c4]">“{long.text}”</p>
          </Card>
        )}
      </div>
    </Section>
  );
}

function ReadAndWatch({ lyrics, canvas }) {
  return (
    <Section id="lyrics" title="Lyrics and Canvas" subtitle="Songs you read along to, and the looping videos you watched.">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {lyrics && <StatTile label="Lyrics views" value={f.int(lyrics.views)} note={`${f.int(lyrics.songs)} songs · since ${f.dateShort(lyrics.span.first)}`} />}
        {lyrics?.formats[0] && <StatTile label="Usually read on" value={lyrics.formats[0].label} note={`${lyrics.formats[0].pct}%`} />}
        {canvas && <StatTile label="Canvases watched" value={f.int(canvas.songs)} note="songs with a looping video on screen" />}
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {lyrics && <SongCard title="Songs you read along to" subtitle="Times you opened the lyrics" items={lyrics.top} value={times} />}
        {lyrics && (
          <Card title="Where you read lyrics">
            <HBarList items={lyrics.formats.map((x) => ({ label: x.label, value: x.pct }))} format={(v) => `${v}%`} />
          </Card>
        )}
        {canvas && <SongCard title="Canvases you watched most" subtitle="Days you had the video on screen" items={canvas.top} value={(x) => f.plural(x.count, 'day')} />}
      </div>
    </Section>
  );
}

function PodcastControls({ p }) {
  return (
    <Section id="podcast-controls" title="Podcast controls" subtitle={`Skip buttons since ${f.dateShort(p.span.first)}; speed changes over the whole log.`}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Skipped ahead 15s" value={f.int(p.forward)} />
        <StatTile label="Went back 15s" value={f.int(p.back)} />
        <StatTile label="Dragged the slider" value={f.int(p.scrubs)} />
        {p.fastPct != null && <StatTile label="Sped up" value={`${p.fastPct}%`} note="of podcast time above 1×" />}
      </div>
      {p.speedChanges.length > 0 && (
        <Card title="Speeds you picked" subtitle="Times you set each speed" className="mt-3 max-w-xl">
          <HBarList items={p.speedChanges.map((x) => ({ label: x.speed, value: x.count }))} format={(v) => `${f.int(v)}×`} />
        </Card>
      )}
    </Section>
  );
}

function Saves({ v }) {
  return (
    <Section id="saves" title="Where your saves came from" subtitle={`Songs you added to playlists, ${range(v.span)}.`}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Added to playlists" value={f.int(v.playlistAdds)} note={`across ${f.plural(v.playlists, 'playlist')}`} />
        {v.sources[0] && <StatTile label="Best source" value={v.sources[0].label} note={`${Math.round((v.sources[0].count / v.playlistAdds) * 100)}% of adds`} />}
        {v.library.map((x) => (
          <StatTile key={x.label} label={x.label} value={f.int(x.count)} note="saved" />
        ))}
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <Card title="Found on" subtitle="Where you were when you saved a song">
          <HBarList items={v.sources.map((x) => ({ label: x.label, value: x.count }))} />
        </Card>
        {v.topPlaylists.length > 0 && (
          <Card title="Saved to" subtitle="Your playlists that got the most new songs">
            <HBarList items={v.topPlaylists.map((x) => ({ label: x.name, value: x.count }))} color={T.series[2]} />
          </Card>
        )}
      </div>
    </Section>
  );
}

export default function ThisFall({ tech }) {
  const F = tech.fall;
  const o = F.outputs;
  return (
    <>
      <Section id="fall" title={`Fall ${F.year}`} subtitle={`An extra chapter for ${F.year}, from Spotify's technical logs. They only keep about the last 90 days: ${f.dateShortYear(F.window.first)} – ${f.dateShortYear(F.window.last)}.`}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {o?.items[0] && <StatTile label="Listened most through" value={o.items[0].label} />}
          {F.volume && <StatTile label="Average volume" value={`${F.volume.avg}%`} />}
          {F.buttons && <StatTile label="Buttons pressed" value={f.int(F.buttons.presses)} />}
          {F.daylists && <StatTile label="Daylists" value={f.int(F.daylists.count)} note={F.daylists.terms[0] ? `mostly “${F.daylists.terms[0].term}”` : undefined} />}
        </div>
        {o?.items[0]?.top[0] && (
          <Card className="mt-3">
            <p className="text-sm text-[#9c9c9c]">The song of your {o.items[0].label}</p>
            <div className="mt-3">
              <SongList items={o.items[0].top.slice(0, 1)} value={(x) => `${f.int(x.count)} plays`} />
            </div>
          </Card>
        )}
      </Section>
      {o && <Outputs o={o} />}
      {F.buttons && <Buttons b={F.buttons} />}
      {F.volume && <Volume v={F.volume} />}
      {F.daylists && <Daylists d={F.daylists} />}
      {F.dj && F.dj.quotes.length > 0 && <Dj d={F.dj} />}
      {(F.lyrics || F.canvas) && <ReadAndWatch lyrics={F.lyrics} canvas={F.canvas} />}
      {F.podcasts && <PodcastControls p={F.podcasts} />}
      {F.saves && <Saves v={F.saves} />}
    </>
  );
}
