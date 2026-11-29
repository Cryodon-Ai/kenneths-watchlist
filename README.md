# Kenneth's Watchlist

A personal movie/TV watchlist that installs on iPhone as a home-screen app (PWA). Everything lives on the phone (IndexedDB) and it works offline. No accounts, no paid APIs.

**Live:** https://cryodon-ai.github.io/kenneths-watchlist/

## Install on iPhone
1. Open the link above in **Safari**.
2. Tap **Share**, then **Add to Home Screen**, then **Add**.
3. Open it from the home screen. The first launch seeds 1,066 watched titles, 1,580 suggestions and 19 aisles from the bundled list.

## What's in it
- **Discover:** "Suggest more" with Mix / Dirty cops / Gangster / Gambling / Time-travel chips, Random 5, Tonight (pick 3), and "Because you loved…" rows.
- **Shelves:** aisles, grid, and list views, with filters for aisle, decade, rating and sort.
- **Hunt:** fuzzy recall by any mix of title, cast, plot words or tags (e.g. "jon bernthal dirty cop"). "Find something new" searches Wikipedia.
- **Up Next**, **Rate deck** (swipe or tap), **Coming soon**, **Suggestions/Passed**, **Bulk import**, **Fragments/People**, **Stats**, **Settings**.

## Keys (optional, free)
The app works with no keys. Posters and cast come from Wikipedia and TVmaze, plus a bundled metadata file. In **Settings** you can add:
- **TMDB API key** (free at themoviedb.org) for more posters, where-to-watch, and brand-new titles.
- **Gemini API key** (free tier at aistudio.google.com) for AI picks, tags and summaries ("Fill with AI").

Keys stay on the device.

## Backups / moving data
iOS can clear website storage for apps that aren't used for a while. Use **More → Settings → Export** now and then to save a JSON file to Files. Import it with **More → Import**; v2 exports and the legacy v1/shelves formats both work. Import shows a dupe/merge review first, and the last 5 states are kept as local backups.

## Develop
```bash
npm install
npm run dev          # local dev server
npm test             # unit tests (vitest)
npm run e2e          # Playwright, iPhone 390x844 + desktop
BASE=/kenneths-watchlist/ npm run build   # GitHub Pages build -> dist/
```

## Deploy (GitHub Pages)
The built `dist/` is published to the `gh-pages` branch. Rebuild with `BASE=/kenneths-watchlist/`, then copy dist/ to that branch, add `.nojekyll`, and push.

## Troubleshooting
- **Old version after an update:** close the app fully and reopen it. The service worker updates on the next launch.
- **Data missing:** import your latest export from Files.
- **Posters missing:** they fill in from Wikipedia/TVmaze while you're online, and adding a TMDB key fills more.

Note: the bundled seed (titles, years, aisles, ratings) is public in this repo.
