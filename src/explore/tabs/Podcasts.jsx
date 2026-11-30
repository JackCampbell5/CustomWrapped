import * as f from '../../lib/format.js';
import { CalendarHeatmap, HBarList, MonthlyChart, SeqLegend } from '../charts.jsx';
import { PODCAST } from '../theme.js';
import TopTable from '../TopTable.jsx';
import { Card, Section, StatTile } from '../ui.jsx';
import { yearsIn } from './shared.js';

export default function Podcasts({ s, onPick }) {
  const p = s.podcasts;
  return (
    <>
      <Section id="podcasts" title="Podcasts">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatTile label="Hours" value={f.int(p.hours)} />
          <StatTile label="Episodes played" value={f.int(p.streams)} note="30s or more" />
          <StatTile label="Shows" value={f.int(p.uniqueShows)} />
          <StatTile label="Unique episodes" value={f.int(p.uniqueEpisodes)} />
        </div>
      </Section>
      <Section id="podcast-time" title="Podcasts vs. music" subtitle="Minutes per month">
        <Card>
          <MonthlyChart rows={s.habits.byMonth} mode="both" />
        </Card>
        {yearsIn(s).map((y, i) => (
          <Card key={y} title={`Every day of ${y}`} subtitle="Podcast minutes per day" className={`mt-3 ${i > 0 ? 'defer-render' : ''}`}>
            <CalendarHeatmap year={y} calendar={s.habits.calendar} mode="podcasts" />
            <SeqLegend />
          </Card>
        ))}
      </Section>
      <Section id="top-shows" title="Top shows">
        <TopTable top={s.top} shows={p.topShows} mode="podcasts" onPick={onPick} />
      </Section>
      <div className="grid gap-3 md:grid-cols-2">
        <Card title="Top episodes">
          <ol className="flex flex-col gap-2">
            {p.topEpisodes.slice(0, 10).map((x, i) => (
              <li key={x.key} className="flex items-center gap-3 text-sm">
                <span className="w-5 text-right text-[#9c9c9c] tabular-nums">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{x.name}</span>
                  <span className="block truncate text-xs text-[#9c9c9c]">{x.show}</span>
                </span>
                <span className="tabular-nums text-[#9c9c9c]">{f.int(x.minutes)} min</span>
              </li>
            ))}
          </ol>
        </Card>
        <Card title="Podcast time of day" subtitle={`Peak hour: ${f.hourLabel(p.peakHour)}`}>
          <HBarList
            color={PODCAST}
            items={p.byHour.map((v, h) => ({ label: f.hourLabel(h), value: v })).filter((x, h) => h % 2 === 0 || x.value > 0).slice(0, 24)}
            format={(v) => `${f.int(v)} min`}
          />
        </Card>
        <Card title="Binge days" subtitle="Most episodes of one show in a day">
          {p.binges.length ? (
            <ul className="flex flex-col gap-2 text-sm">
              {p.binges.map((b) => (
                <li key={`${b.date}-${b.show}`} className="flex justify-between gap-3">
                  <span className="truncate">
                    {b.show} <span className="text-[#9c9c9c]">· {f.dateShortYear(b.date)}</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-[#9c9c9c]">
                    {b.episodes} eps · {f.int(b.minutes)} min
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[#9c9c9c]">No binges yet.</p>
          )}
        </Card>
      </div>
    </>
  );
}
