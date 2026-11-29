import { useState } from 'react';
import * as f from '../../lib/format.js';
import { HBarList } from '../charts.jsx';
import { Card, Empty, Section, StatTile } from '../ui.jsx';

/** Library, playlists, searches and ad inferences from the Account data export. */
export default function Account({ s, index }) {
  const b = index.bonus ?? {};
  const sr = s.bonus?.searches;
  const pl = s.bonus?.playlists;
  const empty = !b.library && !pl && !b.playlists && !sr && !b.inferences;
  return (
    <Section id="account" title="From your account data" subtitle="Library, playlists and searches. Library and playlist snapshots are as of your Account data export.">
      {empty ? (
        <Empty>Add the Account data export to data/raw/ to see your library, playlists and searches.</Empty>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          {b.library && <StatTile label="Liked songs" value={f.int(b.library.tracks)} note={`${f.int(b.library.albums)} saved albums · ${f.int(b.library.shows)} shows`} />}
          {pl && <StatTile label="Playlists created" value={f.int(pl.created)} note={`${f.int(pl.tracksAdded)} songs added`} />}
          {b.playlists && <StatTile label="Playlists in your account" value={f.int(b.playlists.count)} note={`${f.int(b.playlists.totalItems)} songs total`} />}
          {sr && <StatTile label="Searches" value={f.int(sr.count)} />}
          {sr?.topQueries?.length > 0 && (
            <Card title="Top searches" className="md:col-span-2">
              <HBarList items={sr.topQueries.map((x) => ({ label: `“${x.query}”`, value: x.count }))} format={(v) => `${v}×`} />
            </Card>
          )}
          {b.playlists?.mostAddedTracks?.length > 0 && (
            <Card title="On the most playlists" className="md:col-span-2">
              <HBarList items={b.playlists.mostAddedTracks.slice(0, 8).map((x) => ({ label: x.name, value: x.playlists }))} format={(v) => `${v} playlists`} />
            </Card>
          )}
          {b.inferences && (
            <Card title="What advertisers think you're into" subtitle={`${f.int(b.inferences.readable)} readable of ${f.int(b.inferences.count)} ad segments in your export`} className="md:col-span-2 lg:col-span-4">
              <InferenceChips labels={b.inferences.labels} />
            </Card>
          )}
        </div>
      )}
    </Section>
  );
}

function InferenceChips({ labels }) {
  const [all, setAll] = useState(false);
  const shown = all ? labels : labels.slice(0, 40);
  return (
    <>
      <ul className="flex flex-wrap gap-2">
        {shown.map((l) => (
          <li key={l} className="rounded-full border border-white/10 px-3 py-1 text-sm text-[#efefef]">
            {l}
          </li>
        ))}
      </ul>
      {labels.length > 40 && (
        <button onClick={() => setAll((x) => !x)} className="mt-3 text-sm text-[#338ced] hover:underline">
          {all ? 'Show fewer' : `Show all ${labels.length}`}
        </button>
      )}
    </>
  );
}
