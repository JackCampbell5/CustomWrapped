// The Overview hub: a hero for the scope, then one "doorway" card per tab with a preview
// of its best stat and a link into the full tab.
import { useMemo } from "react";
import { compareYears } from "../../../scripts/lib/compare.js";
import { Art } from "../../components/Art.jsx";
import { useJson } from "../../data/load.js";
import * as f from "../../lib/format.js";
import { hrefFor } from "../../lib/route.js";
import { PERSONAS } from "../../story/slides.jsx";
import { MonthlyChart } from "../charts.jsx";
import { Card } from "../ui.jsx";
import { centerClock } from "./shared.js";

function Doorway({ title, to, go, className = "", children }) {
  return (
    <Card className={`flex flex-col ${className}`}>
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h3 className="text-base font-semibold text-[#efefef]">{title}</h3>
        <button
          onClick={() => go(to)}
          className="shrink-0 text-sm font-semibold text-[#338ced] hover:underline"
        >
          See all →
        </button>
      </div>
      <div className="flex-1">{children}</div>
    </Card>
  );
}

const Fact = ({ value, label }) => (
  <div>
    <p className="text-2xl font-semibold tracking-tight tabular-nums">
      {value}
    </p>
    <p className="text-xs text-[#9c9c9c]">{label}</p>
  </div>
);

function MiniList({ items, kind, value }) {
  return (
    <ol className="flex flex-col gap-2">
      {items.slice(0, 5).map((x, i) => (
        <li key={x.key ?? i} className="flex items-center gap-3 text-sm">
          <span className="w-4 text-right tabular-nums text-[#9c9c9c]">
            {i + 1}
          </span>
          <Art
            kind={kind}
            item={x}
            small
            round={kind === "artists"}
            className="h-8 w-8 shrink-0 rounded"
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate">{x.name}</span>
            {x.artist && (
              <span className="block truncate text-xs text-[#9c9c9c]">
                {x.artist}
              </span>
            )}
          </span>
          <span className="shrink-0 text-xs tabular-nums text-[#9c9c9c]">
            {value(x)}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** All time: the whole span up top, then every year's #1 artist as a row of doors into that year. */
function AllTimeHero({ s, hist, yearsCount }) {
  const t = s.totals;
  const spanYears = hist
    ? (Date.parse(hist.lastDate) - Date.parse(hist.firstDate)) /
      (365.25 * 86_400_000)
    : null;
  const first = hist?.milestones.find((m) => m.kind === "streams" && m.n === 1);
  const biggest = hist?.milestones.filter((m) => m.kind === "streams").at(-1);
  return (
    <section aria-labelledby="hero-h" className="flex flex-col gap-3">
      <Card>
        <h2
          id="hero-h"
          tabIndex={-1}
          className="text-sm font-semibold uppercase tracking-wider text-[#9c9c9c] focus:outline-none"
        >
          Your whole history · {f.coverageNote(s.coverage, "all")}
        </h2>
        <div className="mt-2 flex flex-wrap items-end gap-x-10 gap-y-2">
          <p>
            <span className="block font-display text-6xl font-extrabold tracking-tight tabular-nums sm:text-7xl">
              {f.int(t.minutes)}
            </span>
            <span className="text-lg text-[#9c9c9c]">
              minutes of music · about {f.int(t.days)} days
            </span>
          </p>
          {spanYears && (
            <p>
              <span className="block font-display text-6xl font-extrabold tracking-tight tabular-nums sm:text-7xl">
                {f.one(spanYears)}
              </span>
              <span className="text-lg text-[#9c9c9c]">years of listening</span>
            </p>
          )}
        </div>
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Fact value={f.compact(t.streams)} label="streams" />
          <Fact value={f.int(t.uniqueArtists)} label="artists" />
          <Fact value={f.int(t.uniqueTracks)} label="songs" />
          <Fact
            value={f.int(s.habits.activeDays)}
            label={`active days over ${yearsCount} years`}
          />
        </div>
        {(first || biggest) && (
          <p className="mt-6 text-sm text-pretty text-[#9c9c9c]">
            {first && (
              <>
                It started with{" "}
                <span className="text-[#efefef]">{first.name}</span> by{" "}
                {first.artist} on {f.dateMed(first.date)}.{" "}
              </>
            )}
            {biggest && biggest.n > 1 && (
              <>
                Stream number {f.int(biggest.n)} was{" "}
                <span className="text-[#efefef]">{biggest.name}</span> on{" "}
                {f.dateMed(biggest.date)}.
              </>
            )}
          </p>
        )}
      </Card>
      {hist && (
        <Card
          title="Your #1 artist, year by year"
          subtitle="Pick a year to explore it"
        >
          <ol className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-9">
            {hist.timeline.map((y, i) => {
              const a = y.topArtists[0];
              return (
                <li key={y.year}>
                  <a
                    href={hrefFor("explore", String(y.year))}
                    className="flex h-full flex-col items-center rounded-xl p-2 text-center transition-colors hover:bg-white/5"
                  >
                    <span className="text-sm font-semibold tabular-nums text-[#9c9c9c]">
                      {y.year}
                    </span>
                    {a && (
                      <Art
                        kind="artists"
                        item={a}
                        small
                        round
                        priority={i === hist.timeline.length - 1}
                        className="mt-2 h-16 w-16"
                      />
                    )}
                    <span className="mt-2 line-clamp-2 text-sm font-semibold">
                      {a?.name ?? "-"}
                    </span>
                    <span className="text-xs tabular-nums text-[#9c9c9c]">
                      {f.compact(y.minutes)} min
                    </span>
                  </a>
                </li>
              );
            })}
          </ol>
        </Card>
      )}
    </section>
  );
}

const signedPct = (n) =>
  n == null ? "–" : `${n > 0 ? "+" : n < 0 ? "−" : "±"}${f.int(Math.abs(n))}%`;

export default function Overview({ s, index, go }) {
  const t = s.totals;
  const h = s.habits;
  const q = s.quirks;
  const L = s.listening;
  const P = s.places;
  const trip = P?.trips.at(-1);
  const mainDevice = L?.devices.eras.toSorted((a, b) => b.hours - a.hours)[0];
  const e = s.enriched;
  const isAll = s.scope === "all";

  // Previous year, for the "vs last year" doorway.
  const prevId =
    s.year &&
    index.canCompare &&
    index.scopes.some((x) => x.id === String(s.year - 1))
      ? String(s.year - 1)
      : null;
  const { data: prev } = useJson(prevId ? `stats-${prevId}` : null);
  const cmp = useMemo(() => (prev ? compareYears(prev, s) : null), [prev, s]);

  const ob = q.obsessions[0];
  const rep = q.onRepeat[0];
  const topDecade = e?.decades?.list.reduce(
    (a, b) => (b.pct > a.pct ? b : a),
    e.decades.list[0],
  );
  const yearsCount = isAll
    ? index.scopes.filter((x) => x.id !== "all").length
    : null;
  const { data: hist } = useJson(isAll && index.hasHistory ? "history" : null);
  const comeback = hist?.comebacks[0];

  return (
    <>
      {isAll ? (
        <AllTimeHero s={s} hist={hist} yearsCount={yearsCount} />
      ) : (
        <section
          aria-labelledby="hero-h"
          className="grid gap-3 lg:grid-cols-[1.4fr_1fr]"
        >
          <Card>
            <h2
              id="hero-h"
              tabIndex={-1}
              className="text-sm font-semibold uppercase tracking-wider text-[#9c9c9c] focus:outline-none"
            >
              {isAll
                ? `Your whole history · ${f.coverageNote(s.coverage, "all")}`
                : `${s.year} in sound`}
            </h2>
            <p className="mt-2 font-display text-6xl font-extrabold tracking-tight tabular-nums sm:text-7xl">
              {f.int(t.minutes)}
            </p>
            <p className="text-lg text-[#9c9c9c]">
              minutes of music · about {f.one(t.days)} days
            </p>
            <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Fact value={f.compact(t.streams)} label="streams" />
              <Fact value={f.int(t.uniqueArtists)} label="artists" />
              <Fact value={f.int(t.uniqueTracks)} label="songs" />
              <Fact
                value={f.int(h.activeDays)}
                label={
                  isAll ? `active days over ${yearsCount} years` : "active days"
                }
              />
            </div>
          </Card>
          {s.topArtist && (
            <Card className="flex flex-col items-center justify-center text-center">
              <Art
                kind="artists"
                item={s.topArtist}
                round
                priority
                className="h-32 w-32"
              />
              <p className="mt-4 text-sm text-[#9c9c9c]">#1 artist</p>
              <p className="text-3xl font-bold">{s.topArtist.name}</p>
              <p className="mt-1 text-sm text-[#9c9c9c]">
                {f.int(s.topArtist.minutes)} min · {s.topArtist.pctOfListening}%
                of your listening
                {s.topArtist.peakMonth
                  ? ` · peaked ${f.monthYear(s.topArtist.peakMonth.month)}`
                  : ""}
              </p>
              <p className="mt-3 max-w-xs text-xs text-[#9c9c9c]">
                Playful estimate: top {s.topArtist.funPercentile}% of{" "}
                {s.topArtist.name} fans.{" "}
                <em>Made-up math, not Spotify data.</em>
              </p>
            </Card>
          )}
        </section>
      )}

      <div className="-mt-8 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {hist && (
          <Doorway title="Your history" to="history" go={go}>
            <div className="grid grid-cols-2 gap-4">
              <Fact
                value={f.int(hist.comebackCount)}
                label="comebacks: songs back after a year+"
              />
              {hist.rising[0] && (
                <Fact
                  value={hist.rising[0].name}
                  label="rising fastest this year"
                />
              )}
            </div>
            {comeback && (
              <p className="mt-4 text-sm text-pretty text-[#9c9c9c]">
                Biggest comeback:{" "}
                <span className="text-[#efefef]">{comeback.name}</span> by{" "}
                {comeback.artist}, back after {f.one(comeback.gapDays / 365.25)}{" "}
                years.
              </p>
            )}
          </Doorway>
        )}
        <Doorway title="Top lists" to="top" go={go} className="md:col-span-2">
          <div className="grid gap-6 sm:grid-cols-2">
            <MiniList
              items={s.top.artists.byMinutes}
              kind="artists"
              value={(x) => `${f.int(x.minutes)} min`}
            />
            <MiniList
              items={s.top.tracks.byPlays}
              kind="tracks"
              value={(x) => `${f.int(x.plays)} plays`}
            />
          </div>
        </Doorway>

        <Doorway title="Habits" to="habits" go={go}>
          <p className="text-2xl font-semibold">
            {PERSONAS[h.persona.peak]?.name ?? "Listener"}
          </p>
          <p className="text-sm text-[#9c9c9c]">
            Center of your listening day: {centerClock(h.persona.centerHour)}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-4">
            {h.longestStreak && (
              <Fact
                value={`${f.int(h.longestStreak.days)} days`}
                label="longest streak"
              />
            )}
            {h.busiestDay && (
              <Fact
                value={`${f.int(h.busiestDay.minutes)} min`}
                label={`busiest day · ${f.dateShortYear(h.busiestDay.date)}`}
              />
            )}
          </div>
        </Doorway>

        <Doorway
          title={isAll ? "Every month" : "Your year by month"}
          to="habits"
          go={go}
          className="md:col-span-2"
        >
          <MonthlyChart rows={h.byMonth} mode="music" height="h-40" />
        </Doorway>

        <Doorway title="Deep cuts" to="deep-cuts" go={go}>
          {ob && (
            <div className="flex items-center gap-3">
              <Art
                kind="tracks"
                item={ob}
                small
                className="h-12 w-12 shrink-0 rounded"
              />
              <p className="min-w-0 text-sm">
                <span className="block truncate font-semibold">{ob.name}</span>
                <span className="block text-[#9c9c9c]">
                  {ob.plays} plays in one day · {f.dateShortYear(ob.date)}
                </span>
              </p>
            </div>
          )}
          {rep && (
            <p className="mt-4 text-sm text-[#9c9c9c]">
              Most on repeat: <span className="text-[#efefef]">{rep.name}</span>
              , {rep.run} times in a row.
            </p>
          )}
        </Doorway>

        {L && (
          <Doorway title="How you listen" to="listening" go={go}>
            <div className="grid grid-cols-2 gap-4">
              <Fact
                value={`${L.picked.pct}%`}
                label="songs you picked yourself"
              />
              {L.shuffle && (
                <Fact value={`${L.shuffle.pct}%`} label="on shuffle" />
              )}
              {L.skips.medianSeconds != null && (
                <Fact
                  value={`${L.skips.medianSeconds}s`}
                  label="typical wait before a skip"
                />
              )}
              {mainDevice && (
                <Fact value={mainDevice.name} label="main device" />
              )}
            </div>
          </Doorway>
        )}

        {trip && (
          <Doorway title="Places" to="places" go={go}>
            <Fact
              value={trip.name}
              label={`${P.trips.length > 1 ? `latest of ${P.trips.length} trips · ` : ""}${f.plural(trip.days, "day")}, ${f.dateShortYear(trip.start)}`}
            />
            {trip.topTracks[0] && (
              <p className="mt-4 text-sm text-[#9c9c9c]">
                Trip soundtrack:{" "}
                <span className="text-[#efefef]">{trip.topTracks[0].name}</span>{" "}
                by {trip.topTracks[0].artist}
              </p>
            )}
          </Doorway>
        )}

        {cmp && (
          <Doorway title={`Vs. ${prevId}`} to="compare" go={go}>
            <Fact
              value={signedPct(
                cmp.partial ? cmp.minutesPerDay.pct : cmp.minutes.pct,
              )}
              label={cmp.partial ? "minutes per day (partial year)" : "minutes"}
            />
            <p className="mt-4 text-sm text-[#9c9c9c]">
              {cmp.topArtist[0] === cmp.topArtist[1]
                ? `${cmp.topArtist[1]} held #1 both years.`
                : `Your #1 went from ${cmp.topArtist[0]} to ${cmp.topArtist[1]}.`}{" "}
              {
                cmp.artists.rows.filter(
                  (r) => r.status === "new" && r.rank <= 10,
                ).length
              }{" "}
              new artists in your top 10.
            </p>
          </Doorway>
        )}

        {topDecade && (
          <Doorway title="Your sound" to="sound" go={go}>
            <div className="grid grid-cols-2 gap-4">
              <Fact
                value={e.decades.avgReleaseYear}
                label="average release year"
              />
              <Fact
                value={topDecade.decade}
                label={`${topDecade.pct}% of listening`}
              />
            </div>
          </Doorway>
        )}

        {s.podcasts && (
          <Doorway title="Podcasts" to="podcasts" go={go}>
            <div className="grid grid-cols-2 gap-4">
              <Fact value={f.int(s.podcasts.hours)} label="hours" />
              <Fact value={f.int(s.podcasts.uniqueShows)} label="shows" />
            </div>
            {s.podcasts.topShows[0] && (
              <p className="mt-4 truncate text-sm text-[#9c9c9c]">
                Top show:{" "}
                <span className="text-[#efefef]">
                  {s.podcasts.topShows[0].name}
                </span>
              </p>
            )}
          </Doorway>
        )}

        <Doorway title="Look anything up" to="search" go={go}>
          <p className="text-sm text-[#9c9c9c]">
            Your full history with any artist, song or podcast: first play, last
            play and every month in between.
          </p>
        </Doorway>
      </div>
    </>
  );
}
