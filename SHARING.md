# Make a Wrapped for a friend

Build the site from a friend's Spotify data on your computer, then send them one file they open by double-clicking. They don't need to install anything.

You need Git, Node 20.12+ and their Spotify data. Commands are for PowerShell.

## Pick a version

Spotify offers three separate exports. Choose a version before your friend requests anything:

- **Basic:** Spotify Account Data only. It covers about the past year of listening.
- **Full:** all three exports. It covers their whole Spotify history and unlocks every page.

| Export | Basic | Full | What it adds | Script that reads it |
|---|:-:|:-:|---|---|
| **Spotify Account Data** | ✅ | ✅ | The past year of listening, plus their library, playlists and searches | `npm run build:data` |
| **Spotify Extended Streaming History** | ❌ | ✅ | Every year since they joined, plus the "How & where" page (skips, shuffle, devices, trips) | `npm run build:data` |
| **Spotify Technical Log Information** | ❌ | ✅ | The "This fall" and "Behind the scenes" pages, mostly from the last 90 days | `npm run build:techlog` |

You can start with Basic and upgrade later: add the other exports, then repeat step 5.

### What your friend does

1. Log in at <https://www.spotify.com/account/privacy/> and find **Download your data**.
2. Select **Account data** for Basic, or all three packages for Full.
3. Submit the request and follow any instructions Spotify gives. Check there for the expected wait, too.
4. Send you every ZIP file they get. The exports may not all arrive together.

## 1. Clone into a new folder

Use a separate folder for each person, so their data never mixes with yours.

```powershell
git clone https://github.com/JackCampbell5/CustomWrapped.git FriendWrapped
cd FriendWrapped
npm install
mkdir data\raw, data\cache
```

## 2. Add their data

Unzip each export into its own folder inside `data\raw\`. The scripts search every subfolder, so the folder names don't matter.

```
data\raw\
  Spotify Account Data\
  Spotify Extended Streaming History\     (Full only)
  Spotify Technical Log Information\      (Full only)
```

## 3. Optional: album art

Without this step, the site uses generated gradient art.

Copy these from your own project folder into the same places in the new one:

- `.env` (your Spotify API keys)
- `data\cache\spotify.json` (saved lookups, so there is less to fetch)

Don't copy anything else from `data\`. No keys yet? See [Spotify API keys](README.md#2-optional-spotify-api-keys-for-album-art-and-metadata).

## 4. Make it theirs

- **Name:** find and replace `Jack's` in `src/`, `index.html` and `scripts/lib/config.js`. The `JW` tab icon is in `index.html`.
- **Time zone:** if they aren't on US Eastern time, change `TIME_ZONE` in `scripts/lib/config.js`.
- **Season (Full only):** the Technical Log pages say "fall". If their logs cover another season, find and replace these in `src/`, with Match Case on (winter shown as the example):
  - `This fall` → `This winter`
  - `this fall` → `this winter`
  - `Fall ${` → `Winter ${`

## 5. Build and check

**Basic:**

```powershell
npm run build:data
npm run build:share
```

**Full:**

```powershell
npm run build:data
npm run build:techlog
npm run build:share
```

`build:data` reads both Account Data and Extended Streaming History, so you run it once for the two. Always run `build:share` last, because it packs the results into the file you send.

Double-click `dist-share\index.html` and check that the name and music are theirs.

Each `build:data` run makes at most 200 Spotify calls. If album art is missing, run `build:data` and `build:share` again later to fetch more. Don't run it at the same time as your own build, since both use the same Spotify app.

## 6. Send it

Send `dist-share\index.html`, and nothing else from the folder. They save it and double-click it to open it in their browser. Album art needs an internet connection.

**Keep it private:** the file contains their listening history and, in the Full version, details about their devices. Send it directly to them and don't post it publicly.

## Troubleshooting

| Problem | Fix |
|---|---|
| Blank page | Send the file from `dist-share\`, not `dist\`. A normal `npm run build` can't be opened by double-clicking. |
| A year is missing | A year needs at least 6 months of data to get its own page. It still counts in All time. |
| "No streaming history files found" | Check that the export is unzipped inside `data\raw\`. |
| "No technical log files found" | Check that the Technical Log export is unzipped inside `data\raw\`. For Basic, skip `build:techlog`. |
| Changes don't show up | Run all the commands for your version in step 5 again. |
