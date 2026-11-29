import TopTable from '../TopTable.jsx';
import { Section } from '../ui.jsx';

export default function TopLists({ s, onPick }) {
  return (
    <Section id="top" title="Top lists" subtitle="Top 50. Click a row to see its history.">
      <TopTable top={s.top} mode="music" onPick={onPick} />
    </Section>
  );
}
