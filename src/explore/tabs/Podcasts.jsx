import * as f from '../../lib/format.js';
import { DailyCalendars, HBarList, MonthlyChart } from '../charts.jsx';
import { PODCAST } from '../theme.js';
import TopTable from '../TopTable.jsx';
import { Card, Section, StatTile } from '../ui.jsx';
import { dataRange, yearsIn } from './shared.js';

export function Podcasts({ s }) {
  const p = s.podcasts;
  return (
    <Section id="podcasts" title="Podcasts">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Hours" value={f.int(p.hours)} />
        <StatTile label="Episodes played" value={f.int(p.streams)} note="30s or more" />
        <StatTile label="Shows" value={f.int(p.uniqueShows)} />
        <StatTile label="Unique episodes" value={f.int(p.uniqueEpisodes)} />
      </div>
    </Section>
  );
}

export function PodcastTime({ s, index }) {
  return (
    <Section id="podcast-time" title="Podcasts vs. music" subtitle="Minutes per month">
      <Card>
        <MonthlyChart rows={s.habits.byMonth} mode="both" />
      </Card>
      <Card title={s.year ? `Every day of ${s.year}` : 'Every day since you joined'} subtitle="Podcast minutes each day. Hover a day for its total." className="mt-3">
        <DailyCalendars calendar={s.habits.calendar} years={yearsIn(s)} mode="podcasts" range={dataRange(index)} />
      </Card>
    </Section>
  );
}

/** Top shows, then top episodes, time of day and binges (kept in this section so they can be pinned with it). */
export function TopShows({ s, onPick }) {
  const p = s.podcasts;
  return (
    <Section id="top-shows" title="Top shows">
      <TopTable top={s.top} shows={p.topShows} mode="podcasts" onPick={onPick} />
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <Card title="Top episodes">
          <ol className="flex flex-col gap-2">
            {p.topEpisodes.slice(0, 10).map((x, i) => (
              <li key={x.key} className="flex items-center gap-3 text-sm">
                <span className="w-5 text-right text-muted tabular-nums">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{x.name}</span>
                  <span className="block truncate text-xs text-muted">{x.show}</span>
                </span>
                <span className="tabular-nums text-muted">{f.int(x.minutes)} min</span>
              </li>
            ))}
          </ol>
        </Card>
        <Card title="Podcast time of day" subtitle={`Peak hour: ${f.hourLabel(p.peakHour)}`}>
          <HBarList
            color={PODCAST}
            items={p.byHour
              .map((v, h) => ({ label: f.hourLabel(h), value: v }))
              .filter((x, h) => h % 2 === 0 || x.value > 0)
              .slice(0, 24)}
            format={(v) => `${f.int(v)} min`}
          />
        </Card>
        <Card title="Binge days" subtitle="Most episodes of one show in a day">
          {p.binges.length ? (
            <ul className="flex flex-col gap-2 text-sm">
              {p.binges.map((b) => (
                <li key={`${b.date}-${b.show}`} className="flex justify-between gap-3">
                  <span className="truncate">
                    {b.show} <span className="text-muted">· {f.dateShortYear(b.date)}</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-muted">
                    {b.episodes} eps · {f.int(b.minutes)} min
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">No binges yet.</p>
          )}
        </Card>
      </div>
    </Section>
  );
}
