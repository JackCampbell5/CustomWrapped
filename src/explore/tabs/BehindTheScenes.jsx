// "Behind the scenes": how Spotify itself worked for you, from the technical logs
// (scripts/build-techlog.js): data used, how its playlists and DJ did, On Repeat week by week,
// shuffle, notifications, time zones and your setup. Hidden without techlog.json.
import * as f from '../../lib/format.js';
import { HBarList, PeriodBars } from '../charts.jsx';
import { Bars, RankGrid, ShuffleScatter, SongCard, SongList, ZoneStrip } from '../techCharts.jsx';
import { T } from '../theme.js';
import { Card, Section, StatTile, TableView } from '../ui.jsx';
import { BluetoothRadar, NearRadar, RadarCard } from '../viz/SpotifyRadar.jsx';

const range = (w) => (w ? `${w.first.slice(0, 4) === w.last.slice(0, 4) ? f.dateShort(w.first) : f.dateShortYear(w.first)} – ${f.dateShortYear(w.last)}` : '');
const gb = (v) => (v >= 10 ? `${f.int(v)} GB` : `${f.one(v)} GB`);
const times = (x) => `${f.int(x.count)}×`;

export function Data({ d }) {
  return (
    <Section id="data-used" title="Data used" subtitle={`Audio Spotify downloaded or played from storage, ${range(d.span)}.`}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatTile label="Streamed" value={gb(d.streamedGB)} note="over the internet" />
        <StatTile label="On Wi-Fi" value={gb(d.wifiGB)} />
        <StatTile label="On cellular" value={gb(d.cellGB)} note={`about ${f.one(d.cellGB / (d.span.days / 30.4))} GB a month`} />
        <StatTile label="From your device" value={gb(d.cacheGB)} note={`${d.fromStoragePct}% of all audio, no data used`} />
        {d.bitrateKbps && <StatTile label="Streaming quality" value={`${f.int(d.bitrateKbps)} kbps`} note={d.bitrateKbps < 160 ? 'Spotify’s “Low” setting; Very high is 320' : undefined} />}
      </div>
      <div className="mt-3 grid gap-3 xl:grid-cols-3">
        <Card title="Week by week" subtitle="GB per week, by where it came from" className="xl:col-span-2">
          <PeriodBars
            rows={d.byWeek}
            series={[['wifi', 'Wi-Fi', T.series[0]], ['cell', 'Cellular', T.series[1]], ...(d.ethernetGB >= 0.1 ? [['ethernet', 'Ethernet', T.series[3]]] : []), ['cache', 'From your device', T.series[2]]]}
            format={(v) => `${f.one(v)} GB`}
            axisFormat={(v) => f.one(v)}
            caption="GB per week"
            height="h-64"
          />
        </Card>
        <Card title="What the data was">
          <HBarList items={d.byType.map((x) => ({ label: x.label[0].toUpperCase() + x.label.slice(1), value: x.gb }))} format={gb} />
          {d.downloadedPct != null && <p className="mt-4 text-sm text-pretty text-muted">{d.downloadedPct}% of your plays were songs you’d downloaded.</p>}
        </Card>
      </div>
    </Section>
  );
}

export function Algorithms({ rows }) {
  return (
    <Section id="algorithms" title="Spotify’s picks, graded" subtitle="For each song Spotify served you: was it new to you, and did you play it afterwards (30s+, any time later)?">
      <div className="grid gap-3 md:grid-cols-3">
        {rows.map((r) => (
          <Card key={r.id} title={r.label} subtitle={range(r.span)}>
            <p className="font-display text-5xl font-extrabold tabular-nums">{r.playedPct}%</p>
            <p className="text-sm text-muted">of {f.int(r.served)} songs you played later</p>
            <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
              <div>
                <dt className="text-xs text-muted">New to you</dt>
                <dd className="tabular-nums">{f.int(r.fresh)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">New & played</dt>
                <dd className="tabular-nums">{f.int(r.freshPlayed)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">5+ plays</dt>
                <dd className="tabular-nums">{f.int(r.favorites)}</dd>
              </div>
            </dl>
            {r.finds.length > 0 && (
              <div className="mt-5">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Best finds</p>
                <SongList items={r.finds} value={(x) => `${f.int(x.count)} plays`} n={3} />
              </div>
            )}
          </Card>
        ))}
      </div>
    </Section>
  );
}

export function OnRepeat({ o }) {
  return (
    <Section
      id="on-repeat-weekly"
      title="On Repeat, snapshot by snapshot"
      subtitle={`Spotify rebuilt your On Repeat playlist ${o.dates.length} times, ${f.dateShort(o.dates[0])} – ${f.dateShortYear(o.dates.at(-1))}. Rows are the songs that stayed longest.`}
    >
      <Card>
        <RankGrid rows={o.rows} dates={o.dates} size={o.size} />
      </Card>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <Card title={`Your #1s (${o.number1s.length})`} subtitle="Every song that topped On Repeat, in order">
          <SongList items={o.number1s} n={10} />
        </Card>
        {o.rewind.length > 0 && <SongCard title="Repeat Rewind regulars" subtitle="Older favorites Spotify kept bringing back (snapshots)" items={o.rewind} value={times} />}
      </div>
    </Section>
  );
}

export function Shuffle({ s }) {
  const total = s.firstPick.reduce((a, b) => a + b, 0);
  const even = total / s.firstPick.length;
  return (
    <Section id="shuffle-lab" title="How shuffle really works" subtitle={`Every shuffle Spotify made for you, ${range(s.span)}.`}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Shuffles" value={f.int(s.shuffles)} note={`of ${f.plural(s.lists, 'list')}`} />
        <StatTile label="Reshuffled on purpose" value={f.int(s.reshuffles)} />
        <StatTile label="Smart Shuffle" value={`${f.int(s.smartOn)} on`} note={`${f.int(s.smartOff)} times off again`} />
        {s.top[0] && <StatTile label="Most shuffled" value={s.top[0].name} note={`${f.int(s.top[0].shuffles)} times`} />}
      </div>
      <div className="mt-3 grid gap-3 xl:grid-cols-3">
        {s.sample && (
          <Card title={`One real shuffle: ${s.sample.name}`} subtitle={`${s.sample.order.length} songs, ${f.dateShortYear(s.sample.date)}. Each dot is a song: when it played vs. where it sits in the playlist.`}>
            <ShuffleScatter order={s.sample.order} />
          </Card>
        )}
        {total >= 50 && (
          <Card title="Is it fair?" subtitle="Where the first song of each shuffle came from in the list. A fair shuffle keeps the bars near the line.">
            <Bars
              values={s.firstPick}
              labelOf={(i) => `${i * 10}–${i * 10 + 10}% into the list`}
              tickOf={(i) => (i % 3 === 0 ? `${i * 10}%` : '')}
              format={(v) => `${f.int(v)} shuffles`}
              caption="Where the first shuffled song came from"
              baseline={even}
              baselineLabel="perfectly even"
            />
          </Card>
        )}
        <Card title="Most shuffled lists">
          <HBarList items={s.top.map((x) => ({ label: x.name, value: x.shuffles }))} format={(v) => `${f.int(v)}×`} />
        </Card>
      </div>
    </Section>
  );
}

export function Notifications({ n }) {
  return (
    <Section id="notifications" title="Notifications" subtitle={range(n.span)}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Received" value={f.int(n.received)} note={`about ${f.int(n.perDay)} a day`} />
        <StatTile label="Tapped" value={f.int(n.tapped)} note={`${n.tapPct}% of them`} />
        <StatTile label="Swiped away" value={f.int(n.dismissed)} />
        {n.byState[0] && <StatTile label="Usually arrived with" value={n.byState[0].label.replace('App ', 'the app ')} note={`${n.byState[0].pct}%`} />}
      </div>
    </Section>
  );
}

export function TimeZones({ z }) {
  return (
    <Section
      id="time-zones"
      title="Where your phone thought it was"
      subtitle={`Your phone’s time zone each day. Your Places page goes by country, so trips inside ${z.home === 'Eastern' ? 'the US' : 'one country'} only show up here.`}
    >
      <Card>
        <ZoneStrip days={z.days} zones={z.zones} homeIndex={z.homeIndex} />
      </Card>
      {z.stretches.length > 0 && (
        <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {z.stretches.map((st) => (
            <SongCard
              key={st.first}
              title={`${f.plural(st.days, 'day')} on ${st.zone} time`}
              subtitle={`${f.dateShort(st.first)} – ${f.dateShortYear(st.last)} · ${f.int(st.plays)} plays. Its soundtrack:`}
              items={st.top}
              value={times}
            />
          ))}
        </div>
      )}
    </Section>
  );
}

const onOff = (b) => (b ? 'On' : 'Off');

export function Setup({ s, cmds }) {
  const a = s.audio;
  return (
    <Section id="setup" title="Your setup" subtitle="Devices, app settings, and what Spotify saw around you.">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {s.devices.length > 0 && (
          <Card title="Your devices" subtitle="Share of plays since late May">
            <ul className="flex flex-col gap-3 text-sm">
              {s.devices.map((d) => (
                <li key={d.name} className="flex justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block truncate">{d.name}</span>
                    <span className="block text-xs text-muted">
                      {d.type}
                      {d.updates ? ` · Spotify updated ${f.plural(d.updates, 'time')}` : ''}
                    </span>
                  </span>
                  <span className="shrink-0 tabular-nums text-muted">{d.pct}%</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
        {a && (
          <Card title="Playback settings" subtitle="As of the last time the app started">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              {[
                ['Crossfade', a.crossfade ? `${a.crossfade} s` : 'Off'],
                ['Automix', onOff(a.automix)],
                ['Gapless', onOff(a.gapless)],
                ['Normalize volume', a.normalize ? `On (${a.loudness ?? 'normal'})` : 'Off'],
                ['Equalizer', a.eq ? 'On' : a.eqDays ? `Off (tried on ${f.plural(a.eqDays, 'day')})` : 'Off'],
                ['Mono audio', onOff(a.mono)],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-muted">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </Card>
        )}
        {s.connection.length > 0 && (
          <Card title="How you were connected" subtitle="When the app connected to Spotify">
            <HBarList items={s.connection.map((x) => ({ label: x.label, value: x.pct }))} format={(v) => `${v}%`} />
          </Card>
        )}
        {s.nearby.length > 0 && (
          <Card title="Speakers and TVs Spotify spotted" subtitle={`${f.int(s.nearbyTotal)} different ones on Wi-Fi networks you joined`} className="md:col-span-2 xl:col-span-1">
            <HBarList items={s.nearby.slice(0, 10).map((x) => ({ label: x.label, value: x.count }))} />
          </Card>
        )}
        {cmds && (
          <Card title="What you told the player to do" subtitle={`${f.int(cmds.total)} commands since ${f.dateShort(cmds.span.first)}, about ${f.int(cmds.perDay)} a day`} className="md:col-span-2">
            <HBarList items={cmds.items.map((x) => ({ label: x.label, value: x.count }))} color={T.series[2]} />
          </Card>
        )}
      </div>
    </Section>
  );
}

export function Radar({ r }) {
  const range2 = `${f.dateShort(r.span.first)} – ${f.dateShortYear(r.span.last)}`;
  const rows = [
    ...(r.near ? r.near.names.map((name, k) => [`Wi-Fi: ${name}`, r.near.points.filter((p) => p[0] === 0 && p[4] === k).length]) : []),
    ...(r.near ? [['Nearby Spotify users', r.near.counts[1]]] : []),
    ...(r.ble ? r.ble.types.map((name, k) => [`Bluetooth: ${name}`, r.ble.points.filter((p) => p[4] === k).length]) : []),
  ].sort((a, b) => b[1] - a[1]);
  return (
    <Section id="radar" title="Spotify’s radar" subtitle={`Everything the app logged around you, ${range2}: speakers and TVs on Wi-Fi, other people’s Spotify, and every Bluetooth device it scanned.`}>
      <div className="flex flex-col gap-3">
        {r.near && (
          <RadarCard title="Wi-Fi devices and nearby Spotify users" subtitle="Closer to the middle = logged more often. Hover a dot for details." file="spotify-radar-wifi-users">
            {(p) => <NearRadar R={r} {...p} />}
          </RadarCard>
        )}
        {r.ble && (
          <RadarCard title="Bluetooth devices" subtitle="Closer to the middle = stronger signal; bigger dot = seen more times. Hover a dot for details." file="spotify-radar-bluetooth">
            {(p) => <BluetoothRadar R={r} {...p} />}
          </RadarCard>
        )}
      </div>
      <TableView caption="What the radar logged, by type" columns={['Type', { label: 'Different ones', align: 'right' }]} rows={rows.map(([k, v]) => [k, f.int(v)])} />
    </Section>
  );
}

/** The page's opening section: what the logs are and a few headline numbers. */
export function Intro({ S, src }) {
  return (
    <Section id="scenes" title="Behind the scenes" subtitle={`From Spotify’s technical logs, ${range(src)}. Most of it covers only the last few months.`}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Kinds of events logged" value={f.int(src.kinds)} note={`${f.int(src.read)} used here; the rest are never opened`} />
        {S.data && <StatTile label="Data streamed" value={gb(S.data.streamedGB)} />}
        {S.notifications && <StatTile label="Notifications" value={f.int(S.notifications.received)} note={`${f.int(S.notifications.tapped)} tapped`} />}
        {S.shuffle && <StatTile label="Shuffles" value={f.int(S.shuffle.shuffles)} />}
      </div>
      <p className="mt-3 text-xs text-pretty text-muted">
        Never read: your Bluetooth addresses, IP addresses, sign-in tokens or share links. Nearby devices appear only as anonymous dots on the radar; their ids are never kept.
      </p>
    </Section>
  );
}
