// Pages that combine related sections, to keep the menu short. Each section keeps its own id,
// so old links (#/explore/2024/places etc., see ALIASES in ../tabs.js) can scroll straight to it.
import Compare from '../Compare.jsx';
import { hasPlaces } from '../tabs.js';
import { Card, Section } from '../ui.jsx';
import { VizBoundary } from '../viz/VizFrame.jsx';
import { RiverPanel } from '../viz/ArtistRiver.jsx';
import DeepCuts from './DeepCuts.jsx';
import Habits from './Habits.jsx';
import History from './History.jsx';
import Listening from './Listening.jsx';
import Places from './Places.jsx';
import Sound from './Sound.jsx';
import TopLists from './TopLists.jsx';

/** Top music = Top lists + Your sound. */
export function TopMusic(props) {
  return (
    <>
      <TopLists {...props} />
      <Sound {...props} />
    </>
  );
}

/** Habits & quirks = Habits + Deep cuts. */
export function HabitsAndQuirks(props) {
  return (
    <>
      <Habits {...props} />
      <DeepCuts {...props} />
    </>
  );
}

/** How & where = How you listen + Places (when there's more than home). */
export function HowAndWhere(props) {
  return (
    <>
      <Listening {...props} />
      {hasPlaces(props.s) && <Places {...props} />}
    </>
  );
}

/** Over the years = Artist river + Your history (All time) + Year vs. year. */
export function OverTheYears({ s, index, onPick }) {
  return (
    <>
      <Section id="river" title="Artist river" subtitle={s.scope === 'all' ? 'Who you listened to, across all your years.' : `Who you listened to, week by week in ${s.year}.`}>
        <Card>
          <VizBoundary><RiverPanel scopeId={s.scope} onPick={onPick} /></VizBoundary>
        </Card>
      </Section>
      {s.scope === 'all' && index.hasHistory && <History />}
      {index.canCompare && (
        <Section id="compare" title="Year vs. year" subtitle="Rank changes, minutes and habit shifts between any two years.">
          <Compare index={index} initial={s.year ? [String(s.year - 1), String(s.year)] : undefined} />
        </Section>
      )}
    </>
  );
}
