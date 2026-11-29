import { HBarList } from '../charts.jsx';
import { Card, Empty, Section, StatTile } from '../ui.jsx';

export const songLength = (min) => `${Math.floor(min)}:${String(Math.round((min % 1) * 60)).padStart(2, '0')}`;

export default function Sound({ s }) {
  const e = s.enriched;
  return (
    <Section id="sound" title="Your sound" subtitle={e ? 'From Spotify metadata for your top songs and artists.' : undefined}>
      {!e ? (
        <Empty>Add Spotify API keys and re-run npm run build:data to unlock release years, explicit share and track lengths.</Empty>
      ) : (
        <div className="grid gap-3 md:grid-cols-3">
          {e.decades && (
            <Card title="Release decades" subtitle={`Average release year ${e.decades.avgReleaseYear} · covers ${e.decades.coveragePct}% of listening`}>
              <HBarList items={e.decades.list.map((d) => ({ label: d.decade, value: d.pct }))} format={(v) => `${v}%`} />
              {e.decades.oldest && <p className="mt-3 text-sm text-[#9c9c9c]">Oldest favorite: {e.decades.oldest.name} ({e.decades.oldest.year})</p>}
            </Card>
          )}
          <div className="grid gap-3">
            {e.explicit && <StatTile label="Explicit" value={`${e.explicit.pct}%`} note={`of listening with known ratings (${e.explicit.coveragePct}% coverage)`} />}
            {e.avgTrackLengthMin && <StatTile label="Average song length" value={songLength(e.avgTrackLengthMin)} />}
          </div>
          <Card title="Genres">
            {e.genres ? (
              <HBarList items={e.genres.top.map((g) => ({ label: g.name, value: g.pct }))} format={(v) => `${v}%`} />
            ) : (
              <p className="text-sm text-[#9c9c9c]">Spotify didn't return genres for your artists (common for new developer apps since the 2026 API changes).</p>
            )}
          </Card>
        </div>
      )}
    </Section>
  );
}
