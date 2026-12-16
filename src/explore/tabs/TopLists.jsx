import TopTable from '../TopTable.jsx';
import { Card, Section } from '../ui.jsx';
import { VizBoundary } from '../viz/VizFrame.jsx';
import { GardenPanel } from '../viz/SongGarden.jsx';

export function TopLists({ s, onPick }) {
  return (
    <Section id="top" title="Top lists" subtitle="Top 50. Click a row to see its history.">
      <TopTable top={s.top} mode="music" onPick={onPick} />
    </Section>
  );
}

export function Garden({ s, onPick }) {
  return (
    <Section id="garden" title="Song garden" subtitle="Your top songs as flowers: when you found them, when you play them, how long they last.">
      <Card>
        <VizBoundary>
          <GardenPanel scopeId={s.scope} onPick={onPick} />
        </VizBoundary>
      </Card>
    </Section>
  );
}
