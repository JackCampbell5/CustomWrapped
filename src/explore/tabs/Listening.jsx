import * as f from '../../lib/format.js';
import { HBarList } from '../charts.jsx';
import { Card, Section, StatTile } from '../ui.jsx';

/** Shuffle, skips, devices, countries and how plays started (extended history only; the tab hides otherwise). */
export default function Listening({ s }) {
  const ex = s.extended;
  return (
    <Section id="listening" title="How you listen" subtitle="Devices, shuffle, skips and more from the extended streaming history.">
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        {ex.shufflePct != null && <StatTile label="On shuffle" value={`${ex.shufflePct}%`} />}
        <StatTile label="Skip rate" value={`${ex.skipRatePct}%`} note="forward button" />
        {ex.offlinePct != null && <StatTile label="Offline" value={`${ex.offlinePct}%`} />}
        <StatTile label="Private session plays" value={f.int(ex.incognitoCount)} />
        <Card title="Devices" subtitle="Minutes and skip rate by platform" className="md:col-span-2">
          <HBarList items={ex.platforms.slice(0, 8).map((p) => ({ label: `${p.name} (${p.skipRatePct}% skips)`, value: p.minutes }))} format={(v) => `${f.int(v)} min`} />
        </Card>
        <Card title="Countries">
          <HBarList items={ex.countries.slice(0, 8).map((c) => ({ label: c.name, value: c.minutes }))} format={(v) => `${f.int(v)} min`} />
        </Card>
        <Card title="How songs started">
          <HBarList items={ex.reasonStart.slice(0, 6).map((r) => ({ label: r.name, value: r.pct }))} format={(v) => `${v}%`} />
        </Card>
      </div>
    </Section>
  );
}
