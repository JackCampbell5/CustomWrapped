# Make a Wrapped for a friend

Build the site from a friend's Spotify data on your computer, then send them one file they open by double-clicking. They don't need to install anything.

You need Git, Node 20.12+ and their Spotify export (they request it at <https://www.spotify.com/account/privacy/>). Commands are for PowerShell.

## 1. Clone into a new folder

Use a separate folder for each person, so their data never mixes with yours.

```powershell
git clone https://github.com/JackCampbell5/CustomWrapped.git FriendWrapped
cd FriendWrapped
npm install
mkdir data\raw, data\cache
```

## 2. Add their data

Unzip their export into `data\raw\`. Subfolders are fine.

## 3. Optional: album art

Without this step, the site uses generated gradient art.

Copy these from your own project folder into the same places in the new one:

- `.env` (your Spotify API keys)
- `data\cache\spotify.json` (saved lookups, so there is less to fetch)

Don't copy anything else from `data\`. No keys yet? See [Spotify API keys](README.md#2-optional-spotify-api-keys-for-album-art-and-metadata).

## 4. Make it theirs

- **Name:** find and replace `Jack's` in `src/`, `index.html` and `scripts/lib/config.js`. The `JW` tab icon is in `index.html`.
- **Time zone:** if they aren't on US Eastern time, change `TIME_ZONE` in `scripts/lib/config.js`.

## 5. Build and check

```powershell
npm run build:data
npm run build:share
```

Double-click `dist-share\index.html` and check that the name and music are theirs.

Each `build:data` run makes at most 200 Spotify calls. If album art is missing, run both commands again later to fetch more. Don't run it at the same time as your own build, since both use the same Spotify app.

## 6. Send it

Send `dist-share\index.html`, and nothing else from the folder. They save it and double-click it to open it in their browser. Album art needs an internet connection.

**Keep it private:** the file contains their listening history. Send it directly to them and don't post it publicly.

## Troubleshooting

| Problem | Fix |
|---|---|
| Blank page | Send the file from `dist-share\`, not `dist\`. A normal `npm run build` can't be opened by double-clicking. |
| A year is missing | A year needs at least 6 months of data to get its own page. It still counts in All time. |
| "No streaming history files found" | Check that the export is unzipped inside `data\raw\`. |
| Changes don't show up | Run `npm run build:data`, then `npm run build:share` again. |
