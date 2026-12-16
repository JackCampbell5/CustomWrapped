# Jack's Wrapped

A local, private, custom year-in-review built from a Spotify data export. Vite + React (JavaScript), Tailwind, Framer Motion and Recharts.

- **Story mode:** full-screen animated slides (about 30, depending on your data) ending in a summary card.
- **Explore mode:** one page per year (and All time), with a side menu of 8 pages (a slide-in menu on phones): **Overview** (headline numbers plus a preview card for every page), **Over the years** (your history on All time, plus year vs. year), **Top music** (top 50s and your sound), **Habits & quirks**, **How & where** (how you listen and places), **Podcasts**, **Search** and **Your account**, plus **This fall** and **Behind the scenes** if you build the optional technical logs (see below). Each page has its own link, e.g. `#/explore/2024/habits`; old links like `#/explore/2024/places` still work and jump to that section. Pages hide themselves when there's no data for them.
- **My picks:** press **Pin** beside any section's title to add it to a **My picks** page, which appears in the menu once something is pinned. Under **Edit order** you can drag (or use the arrow buttons) to reorder, and either let each pick follow the year picker or lock it to one year or All time, so one page can mix years. Picks are kept in your browser; while `npm run dev` is running, **Save to project** writes them to `src/picks.json` to commit (a built site offers a download instead). Sections are listed in `src/explore/sections.jsx`.
- Works with the **Account data** export (last ~12 months) today, and the **Extended streaming history** (lifetime) when it arrives. No code changes needed.

## Privacy first

Your listening data and API keys never leave your machine and are never committed:

- Personal data goes in `data/raw/` (gitignored). Generated stats (`src/generated/`, `public/data/`), the API cache and the login token (`data/cache/`) are gitignored too.
- Secrets go in `.env` (gitignored). Only `.env.example` is committed.
- Tests and demos use small synthetic fixtures in `fixtures/` (fake artists like "The Placeholders").
- A production build (`dist/`) contains your stats, so it's gitignored. Don't publish it.

### Pre-commit safety hook

`.githooks/pre-commit` blocks any commit that stages `data/raw/`, `data/cache/`, `src/generated/`, `public/data/`, `data/hidden.local.json`, `.env` files (except `.env.example`), `StreamingHistory*`, `Streaming_History*`, `*.zip`, or content that looks like a Spotify client secret or token. Enable it once per clone:

```sh
git config core.hooksPath .githooks
```

On macOS/Linux you may also need `chmod +x .githooks/pre-commit`.

## Setup

Requires Node 20.12+.

```sh
npm install
cp .env.example .env          # optional: add Spotify keys (see below)
```

### 1. Add your data

Request your data at <https://www.spotify.com/account/privacy/> and unzip it into `data/raw/`. Subfolders are fine:

```
data/raw/
  Spotify Account Data/
    StreamingHistory_music_0.json …
    StreamingHistory_podcast_0.json
    YourLibrary.json, Playlist1.json, SearchQueries.json, Inferences.json, Marquee.json …
```

The pipeline only opens streaming-history files plus `YourLibrary`, `Playlist*`, `SearchQueries`, `Inferences` and `Marquee`. Identity, payment and message files are never read.

### 2. (Optional) Spotify API keys for album art and metadata

Without keys everything still works, using generated gradient art.

1. Go to <https://developer.spotify.com/dashboard> → **Create app**. A Spotify Premium account is required for Development Mode apps.
2. Redirect URI: `http://127.0.0.1:8888/callback`
3. APIs: tick **Web API**.
4. Open the app's **Settings** and copy the **Client ID** and **Client Secret** into `.env`:
   ```
   SPOTIFY_CLIENT_ID=...
   SPOTIFY_CLIENT_SECRET=...
   ```

The script tries Client Credentials first. If Spotify answers 403, it falls back to a one-time browser login (Authorization Code + PKCE) and caches the refresh token in `data/cache/`.

It enriches only what the UI shows: top 100 tracks and artists, top 50 albums, top 20 shows per year, and every track a slide mentions. It uses single-item endpoints and limit-10 searches, waits on 429s, and caches every response in `data/cache/spotify.json`, so **re-runs make zero API calls** once everything is fetched.

It goes slowly on purpose: 1 request per second, at most 200 per run (`npm run build:data -- --max-calls 50` to change that), and it prints each call. Spotify locks out apps that send long bursts, sometimes for a whole day, so if there's more to fetch, just run the build again later and it continues where it stopped. If Spotify does ask for a wait longer than 5 minutes, the build stops calling and uses the cache. As of 2026, new apps usually get no artist genres, so genre slides hide themselves.

### 3. Build the stats and run

```sh
npm run build:data      # data/raw -> src/generated/*.json (+ enrichment if keys exist)
npm run dev             # open the printed URL
```

### Hiding songs

To keep a song's name out of everything, list it in `data/hidden.local.json` (gitignored) and re-run `npm run build:data` (and `npm run build:techlog` if you use it):

```json
[
  { "artist": "Some Artist", "track": "Some Song" }
]
```

Its plays still count everywhere a name isn't shown (total minutes and streams, streaks, sessions, and its artist's minutes and rank), but it never appears in a top list, story slide, record, "on this day", the vinyl, clock or garden, Explore search, or the Spotify lookups, and the next song moves up. One-off mentions such as milestones and "first heard with …" keep the date and artist and drop the song. A hidden single (album titled like the song) is also left out of top albums. Matching ignores case, accents and spacing but needs the exact title, so a remix or live version needs its own entry. The build prints how many entries matched and warns about any that didn't. Searches are left as they are. Code: `scripts/lib/hidden.js`.

## Adding the Extended streaming history later

When Spotify emails the lifetime export, unzip it anywhere under `data/raw/` (e.g. `data/raw/Spotify Extended Streaming History/Streaming_History_Audio_*.json`) and re-run `npm run build:data`.

- Extended data wins wherever it has coverage: Account rows between its first and last play are ignored, so the Account export only adds plays outside that period. (Library, playlists and searches are still read.)
- New years appear in the year picker, and the "All time" scope expands.
- Extended-only stats switch on: the **How you listen** tab (who picked each song, how songs ended, how long before you skip, songs you never skip, shuffle by year or month, device eras, offline, private sessions, video, remote control) and the **Places** tab (countries, plus a soundtrack for each trip away from home). Code: `scripts/lib/stats/listening.js` and `scripts/lib/stats/places.js`.
- Device names come from Spotify's platform field. It named phone and PC models until late 2022 (e.g. "Galaxy Z Fold4"); after that only "Android phone" / "Windows PC". To name your own devices without committing them, put model codes in `data/devices.local.json` (gitignored), e.g. `{ "SM-G991U": "Galaxy S21" }`; it adds to `MODELS` in `scripts/lib/normalize.js`.
- A trip is listening outside your home country (the one with the most listening), with plays no more than 7 days apart (`TRIP_GAP_DAYS`). Location comes only from Spotify's country field; IP addresses are never read.
- Year-over-year compare gets real multi-year comparisons.
- **All time** gets its own Overview (the whole span, plus every year's #1 artist as a door into that year) and a **Your history** tab: year-by-year cards, artist arcs (each top artist shaded against their own peak year), rising and faded artists, comebacks (songs back after a year or more of silence), milestones (1st, 1,000th, 100,000th stream; 100,000 minutes...), when you first heard your favourites, your top song on this day in every year, and holiday and summer songs. Built by `scripts/lib/stats/history.js` into `src/generated/history.json`, which only the All-time pages load.

## Optional: Technical log information

Spotify's privacy page also offers **Technical log information**, which few people request. It's hundreds of app event files, mostly noise, and most of them keep only the last ~90 days. If you have it, unzip it anywhere under `data/raw/` and run:

```sh
npm run build:techlog   # data/raw -> src/generated/techlog.json, and nothing else
```

This is a separate step on purpose. It writes only `techlog.json` and leaves every other generated file alone (and `build:data` leaves `techlog.json` alone). Without the logs it does nothing. `node scripts/build-techlog.js --remove` deletes the file again. Song names come from the streaming history in `data/raw/` (the logs themselves mostly hold IDs), read directly, so the order you run the two builds in doesn't matter.

With it, two pages appear:

- **This fall** (only in the year the logs cover, plus 3 story slides before the summary): the headphones, speakers and car each song ended on, with each one's top songs; what you press on each device ("your Buds are for pausing"); volume by hour and by step; every daylist name and its words; what the AI DJ said to you; lyrics and Canvas favorites; podcast skip and speed controls; where your saves came from.
- **Behind the scenes** (that year and All time): data used per week (Wi-Fi, cellular, from storage) and streaming quality; Release Radar, DJ and daylist graded (new to you? played afterwards?); On Repeat snapshot by snapshot; how shuffle orders a real playlist and whether it's fair; notifications; the time zone your phone was in each day (catches trips Places can't, inside one country); **Spotify's radar**, two slide-shaped graphics of what the app logged around you (Wi-Fi devices and nearby Spotify users by how often they were logged; every Bluetooth device by signal strength, sized by how often it was seen), each with a "Highlight devices" toggle for detail cards and a "Save image" button that exports a 3200×1800 PNG of exactly what's shown; your devices, playback settings, connection, and the speakers and TVs Spotify spotted.

Privacy: `scripts/lib/techlog/load.js` opens only the event types it lists (27 of 200+), and keeps only the listed fields from each. Your own Bluetooth MAC addresses, IP hashes, sign-in tokens and share links are never read. For the radar, nearby devices (Bluetooth scans, Wi-Fi speakers and TVs, other people's Spotify Jam broadcasts) keep an id or token only while building, to tell one device from another; `scripts/lib/techlog/radar.js` writes out anonymous points (time of day, how often, signal strength, a type label) and never the id itself, which `tests/techlog.test.js` checks. Code: `scripts/lib/techlog/`.

## Sharing

To make one for a friend and send it as a single file they can double-click, see [SHARING.md](SHARING.md).

## Commands

| Command | What it does |
|---|---|
| `npm run build:data` | Build stats from `data/raw/`, enriching via the API if keys are in `.env` |
| `npm run build:data:offline` | Same, but no API calls (still uses the cache) |
| `node scripts/build-data.js --raw fixtures` | Build a demo from the fake fixtures (overwrites `src/generated/`) |
| `npm run dev` | Start the app |
| `npm test` | Run the Vitest suites (fixtures only, no network) |
| `npm run build` | Production build into `dist/` (contains your stats: keep it private) |
| `npm run build:share` | One self-contained `dist-share/index.html` that opens by double-click (contains your stats: share it privately) |

## How it works

```
data/raw/*.json ─► adapters (account | extended) ─► one Play shape, America/New_York local time
   ─► dedup ─► album/URI fill from library + playlists ─► per-year + all-time aggregation
   ─► Spotify enrichment (cache-first) ─► src/generated/{index,stats-<year>,stats-all,lookup,art}.json
   ─► React app reads the JSON (no heavy work in the browser)
```

- Spotify logs some plays (mostly 2018-2019) with placeholder country codes like `ZZ`. Those count as the United States (`DEFAULT_COUNTRY` in `scripts/lib/config.js`).
- A **stream** is a play of 30 seconds or more. Total minutes count all playback.
- Account-data skips are inferred (plays under 30s). With extended data, a skip is a play ended with the forward button (`reason_end` = `fwdbtn`). Spotify's `skipped` flag is ignored because it is never true before 2022.
- A year only gets its own Wrapped if its data spans at least 6 months (183 days, first to last listening day; `MIN_YEAR_SPAN_DAYS` in `scripts/lib/config.js`). Shorter years are hidden but still count toward All time, search history and first-played dates.
- Year-over-year appears only once two or more years pass that rule (e.g. after adding the extended history).
- Shown years that are still partial are labeled (e.g. "Data runs through Nov 23"), and year-over-year shows minutes per covered day.
- "Top X% of listeners" is a playful, made-up number and is labeled that way in the app.

Story additions with extended data: who picks your music, how fast you skip, trip soundtracks, and milestones you hit that year. The All-time story also gets your #1 artist for every year, faded and rising artists, your biggest comeback, device eras and your holiday playlist. A story is capped at 36 slides (`MAX_SLIDES` in `src/story/slides.jsx`); past that, the lightest slides drop out first. New extended-data slides live in `src/story/slidesMore.jsx`.

The first year in your data is treated as the year you joined Spotify (it says "You joined Spotify Mar 3, 2019" rather than "partial year").

Story controls: tap the right side or press →/Space for next, tap the left side or press ← for back, hold to pause, **P** pause/resume, **Esc** close. Slide length is set under *Settings & data* on the start page. `?slide=N` (e.g. `/?slide=5#/story/2026`) opens a specific slide, paused.

Respects `prefers-reduced-motion`.
