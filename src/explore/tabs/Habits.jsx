import * as f from '../../lib/format.js';
import { PERSONAS } from '../../story/slides.jsx';
import { DailyCalendars, HBarList, HourHeatmap, MonthlyChart } from '../charts.jsx';
import { Card, Section, StatTile } from '../ui.jsx';
import { VizBoundary } from '../viz/VizFrame.jsx';
import { ClockPanel } from '../viz/ListeningClock.jsx';
import { VinylPanel } from '../viz/VinylRecord.jsx';
import { centerClock, dataRange, yearsIn } from './shared.js';

export function Vinyl({ s, onPick }) {
  return (
    <Section
      id="vinyl"
      title={s.scope === 'all' ? 'Your record shelf' : 'The year on vinyl'}
      subtitle={s.scope === 'all' ? 'One record per year. Pull one out to see every day of it.' : `Every day of ${s.year} as one record, rim to label.`}
    >
      <Card>
        <VizBoundary>
          <VinylPanel scopeId={s.scope} onPick={onPick} />
        </VizBoundary>
      </Card>
    </Section>
  );
}

export function Clock({ s, onPick }) {
  return (
    <Section id="clock" title="Listening clock" subtitle={s.scope === 'all' ? 'Every year as a ring around a 24-hour dial.' : `Every month of ${s.year} as a ring around a 24-hour dial.`}>
      <Card>
        <VizBoundary>
          <ClockPanel scopeId={s.scope} onPick={onPick} />
        </VizBoundary>
      </Card>
    </Section>
  );
}

export function OverTime({ s }) {
  return (
    <Section id="time" title="Listening over time" subtitle="Minutes per month, music and podcasts.">
      <Card>
        <MonthlyChart rows={s.habits.byMonth} mode="both" />
      </Card>
    </Section>
  );
}

export function EveryDay({ s, index }) {
  return (
    <Section
      id="calendar"
      title={s.year ? `Every day of ${s.year}` : 'Every day since you joined'}
      subtitle={s.year ? 'Music minutes each day. Hover a day for its total.' : 'Music minutes each day, newest year first, all on one scale so years compare. Hover a day for its total.'}
    >
      <Card>
        <DailyCalendars calendar={s.habits.calendar} years={yearsIn(s)} mode="music" range={dataRange(index)} />
      </Card>
    </Section>
  );
}

export function Habits({ s }) {
  const h = s.habits;
  return (
    <Section id="habits" title="Habits">
      <div className="grid gap-3 lg:grid-cols-[1.6fr_1fr]">
        <Card title="When you listen" subtitle="Music minutes by day and hour">
          <HourHeatmap grid={h.heatmap} />
        </Card>
        <Card title={PERSONAS[h.persona.peak]?.name ?? 'Persona'} subtitle={`Center of your listening day: ${centerClock(h.persona.centerHour)}`}>
          <HBarList items={Object.entries(h.persona.shares).map(([k, v]) => ({ label: k[0].toUpperCase() + k.slice(1), value: v }))} format={(v) => `${v}%`} />
          {h.weekdayVsWeekend && (
            <p className="mt-4 text-sm text-muted">
              {f.int(h.weekdayVsWeekend.weekdayAvgMinutes)} min per weekday vs {f.int(h.weekdayVsWeekend.weekendAvgMinutes)} per weekend day.
            </p>
          )}
        </Card>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {h.busiestDay && <StatTile label="Busiest day" value={`${f.int(h.busiestDay.minutes)} min`} note={f.dateMed(h.busiestDay.date)} />}
        {h.longestStreak && <StatTile label="Longest streak" value={`${h.longestStreak.days} days`} note={`${f.dateShort(h.longestStreak.start)} – ${f.dateShortYear(h.longestStreak.end)}`} />}
        {h.longestSession && (
          <StatTile label="Longest session" value={f.duration(h.longestSession.minutes)} note={`${f.dateMed(h.longestSession.date)}${h.longestSession.topArtistOrShow ? ` · ${h.longestSession.topArtistOrShow}` : ''}`} />
        )}
        {h.avgSessionMinutes && <StatTile label="Average session" value={`${f.int(h.avgSessionMinutes)} min`} note={`${f.int(h.sessionCount)} sessions`} />}
      </div>
    </Section>
  );
}
