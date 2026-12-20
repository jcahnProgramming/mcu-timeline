# MCU Timeline

A static webapp that places the Marvel Cinematic Universe and connected Marvel universes on a year-by-year
timeline, with a list builder, a watch checklist, share links, a spoiler shield, recaps, and a page for every title and place.

**Read [docs/CONTENT.md](docs/CONTENT.md) before writing any name, note or text in the app. It is mandatory.** Lore terms go in
[docs/compendium-terms.md](docs/compendium-terms.md) in the same change.

## Hard boundaries

- **Fully static and public.** No backend, API routes, serverless functions or database service. No analytics or
  tracking. No third-party requests at runtime, with one exception: YouTube embeds, through
  `www.youtube-nocookie.com`. The SQLite `.wasm` is served from our own origin, never a CDN.
- **No Marvel artwork.** No logos, posters, stills or official art anywhere in the repo or UI. Text titles only.
  The look is original, comic-inspired design, never Marvel's branding.

## How it fits together

`data/*.yaml` → `scripts/build-db.ts` → `public/data/mcu.<hash>.db` + `manifest.json` → `src/data/db.ts` → `src/data/queries.ts`

- `scripts/lib/schema.ts` defines the YAML fields, `validate.ts` the cross-file rules, `schema.sql` the tables.
  Change a table or column and you must bump `SCHEMA_VERSION` in `src/data/manifest.ts`.
- `src/data/queries.ts` is the only place in the app with SQL.
- `src/tokens.css` is the only file that names colours. It is `design/tokens/themes.css` word for word, plus our
  additions below the marked line. A test compares the two.
- `src/data/db.ts` holds the one shared database and its loading state. Pages read it with `useDatabase`.

## Timeline

`src/timeline/`: `axis.ts` places years, `lanes.ts` maps universes to lanes, `layout.ts` packs segments into rows,
`Plot.tsx` draws, `Timeline.tsx` runs the year panel and picks the layout for the screen size.

- A new universe also needs a lane: add its id to `DESIGN_LANES` in `lanes.ts`. A test fails until you do.
- **A segment is in every year it covers**, not only the year it starts. After its first year it is marked "Continuing
  since"; an approximate window of several years is marked "Possibly this year" throughout. (`/proof` lists by start year.)
- Every count or list for a year comes from `yearContents` in `years.ts`. Don't count segments anywhere else.
- A count of none is a word ("No segments"), and counts use `--f-mono`. The body font's slashed 0 reads as a 6.
- A range under 44 px wide is drawn as end caps at its real dates and always keeps its years beside it.
- Marks never overlap. When a lane is full, labels are cut short, then go, then segments are counted in a "+N". A test checks this.
- `layout.ts` and `Plot.tsx` repeat sizes from `timeline.css`. Change both together.
- Made-up data is for tests only. `tests/fixtures/write-synthetic-data.ts` writes a large set outside the repo to measure with.

## Checklist and saved data

`src/checklist/`: `filters.ts` decides what matches, `outline.ts` orders and totals it, `progress.ts` reads ticks,
`store.ts` shares all of it with every page and tab. `src/saved.ts` is the localStorage layer underneath.

- Three keys, each `{ "version": 1, … }`: `mcu-timeline:filters` (`list`, `default`), `mcu-timeline:progress`
  (`watched`, a list of film and episode ids) and `mcu-timeline:preferences` (`shield`, `hideWatched`). Share links
  carry the first two, so a change there needs a new share version too.
- If a shape changes, raise its version and convert the old one in `saved.ts`. Anything unreadable is copied to
  `<key>:set-aside:<n>` and reported. Never delete or overwrite it without a copy.
- Ids that aren't in the data are followed through `aliases.yaml`, or else kept, counted and ignored. Never drop them.
  The one exception is a share link, which holds only hashes: what this data can't name is counted and reported, not kept.
- "Hide watched" only hides rows. Counts and totals always cover the whole list.
- `matching` in `filters.ts` is the only thing that decides what a list holds. An excluded universe leaves an entry out only
  when every segment is set in excluded universes. Crossovers don't count; an entry with no segments ignores universe filters.
- Use `WatchedTick` or `useWatched` for a watched checkbox. Ticks belong to a film or episode, never to a segment.
- A total with a missing runtime says how many are unknown. Use `formatRuntime`.
- "Last updated" in Settings is the last commit to touch `data/`, read by `build-db.ts`. When git can't say, such as
  in a shallow clone that doesn't go back that far, it says it isn't recorded.

## Share links

`src/share/`: `/l#<version>.<contents>.<checksum>`. `ids.ts` packs ids, `link.ts` writes and reads the whole link,
`take.ts` does keep, merge and replace. The page is `SharedPage.tsx`.

- Links already sent have to open for good. Never change what version 1 means, `hashId`, or the order anything is written in.
  A new shape is a new `SHARE_VERSION` that still reads the old ones. `tests/share.test.ts` holds a real 0.5.0 link: never edit it.
- A title is a 26-bit hash of its id; seasons and episodes are their numbers. So ids being permanent matters here too.
  The build refuses two titles with the same hash: change the new title's id before it ships.
- Opening a link writes nothing. Only the button on the shared page does, with keeping your own ticks chosen first.

## Spoiler shield

`src/shield/`: `shield.ts` has the rules, `Reveal.tsx` the button and the switch.

- Hidden text is replaced before anything is drawn. **Never hide it with CSS or `aria-hidden`**: it would still be in the page.
- Any new field that can give the story away (a name, note, locator, label) has to go through `shield.ts` wherever it is shown.
  Titles, dates, universes, placements and real places' own names stay.
- It follows the viewer's own ticks, also on a shared list. Reveals last until the page changes and are never saved.
- A season's or series' recap shows once everything *entered* under it is ticked, which can be less than the whole season.

## Design

`design/` is the handoff record: `README.md` is the spec for the look. Never edit it, import from it or ship it. Where it
and this file conflict, this file wins.

- Themes are `.t-*` classes on `<html>`, listed in `src/theme/theme.ts`. The inline script in `index.html` sets the
  class before first paint, so it repeats the storage key and ids. Change both together; a test compares them.
- Fonts are self-hosted in `src/fonts/`, each with its licence.
- What the app's own words mean (fan-placed, lane…) is written once, in `src/components/terms.ts`, and shown by `Meanings`.
- Loading, failed, no matches, not entered yet, nothing here and coming soon are components in
  `src/components/States.tsx`. Use them; don't write new ones. `/dev/components` shows them all under `npm run dev`.
- Text on halftone gets a solid backing (`.backed`). Off-register shadows go on frames, never text.
- Focus outlines are never removed. Targets are at least 44 × 44 px, except links inside a sentence.

| Command | What it does |
| --- | --- |
| `npm run dev` | Builds the database, then starts Vite. Rerun `npm run build-db` after editing data. |
| `npm run build` | Checks the changelog, typechecks, builds the database, builds the site. Same command on Vercel. |
| `npm test` | Validator, query, date and changelog tests. |
| `npm run typecheck` | TypeScript. `npm run build` runs this too. |
| `npm run verify-report` | Lists official placements and filming entries nobody has checked first-hand. |

## Ids are permanent

Every universe, source, place, title, season, episode, segment and recap has a readable id, written by hand in its source
file. Checklist progress and share links key on them.

- Never rename, renumber or reuse an id. Never generate one from a row number, array index or hash.
- If one truly must change, add the old id to `data/aliases.yaml`, pointing at the new one. The build cannot
  detect a rename, so this is on you.
- Shapes: `place-pinewood-studios`, `film-iron-man-2008`, `series-loki`, `series-loki/s01`, `series-loki/s01/e01`. Segments and recaps add to
  their owner's id: `film-eternals-2021/arrival`, `series-loki/s01/recap-some-name`.

## Data rules

- The YAML files are the truth. The `.db` is a build artifact and is never committed.
- Every placement has a source. `ref` is who says so. `via` is where it was actually read, if not there.
- **Official beats fan-placed.** Official means Marvel said it: the timeline book, Disney+ timeline order,
  Marvel.com, or the title itself. The build rejects an official placement with a secondary source.
- Fan-placed always has a note giving the reasoning. If no reliable source exists, the note says exactly that.
- Disney+ gives an *order*, not dates. It can make `story_order` official without making a segment's date official.
- `story_order.key` is written by hand, never derived from dates. Films use their position in the Disney+ list
  × 1000. Episodes add episode number × 10 to their season's position × 1000. The gaps leave room to insert;
  if Disney+ reorders, change only the keys that moved.

### Dates (`when`)

| Case | Write |
| --- | --- |
| A year, month or day | `{ start: 1942-03, precision: month }` |
| It lasted across a span | `{ start: 1943-06, end: 1945-03, precision: month }` |
| BCE | `{ start: -5000, precision: year }` is 5000 BCE. There is no year 0. |
| The source names a season | `{ start: 1995, precision: year, as_stated: Summer 1995 }` |
| Uncertain | `{ start: 2014, end: 2015, precision: approximate }` plus a note. It happened *somewhere in* this window. |
| Outside time | `{ outside_time: true }`, only in a universe of kind `outside-time` (TVA, the Void) |
| Nobody knows | `{ undated: true }` |

### Verification

Every `source` on a placement or filming entry has a `verification`:

- `secondary`, the default when left out: nobody has checked the original yet.
- `first-hand`: someone checked it in the original, meaning the book, the title, Marvel.com or the production's
  own account. `verified_by` and `verified_on` are optional.

```yaml
source: { ref: source-official-timeline-book, locator: pp. 54–64, verification: first-hand, verified_by: owner, verified_on: 2026-12-20 }
```

Never write `first-hand` for something you did not read in the original. The build rejects it alongside a `via`, and
on a source whose `authority` is `secondary`: opening a fan guide is not checking the original. To clear a filming
entry that cites a guide, find the production's own statement, add it to `sources.yaml` as `official`, and cite that.

### Filming locations

`filming` on a segment has three states. Never let the first two look the same.

| Write | Means |
| --- | --- |
| Leave `filming` out | Nobody has researched it yet |
| `filming: { unknown: true, note: … }` | Researched, no reliable source found. The note says what was found. |
| `filming: [ … ]` | Known. Not a promise that the list is complete. |

- Places live in `data/places.yaml`, one row each, however many titles use them. A studio and its backlot are one place.
- Coordinates live on places only, always with a source. Never estimate them.
- `depicts` is what the place stood in for. Leave it out when the place plays itself.
- If sources disagree, use the better one and say so in the `note`.
- No private homes, even when a guide gives the address. This repo is public.

### Universes

A segment has one home universe. List others it touches under `crossovers`. Never duplicate the segment.

## Honesty rules

- Never invent data, titles, dates or recap links. Leave an optional field out instead.
- "No data yet" and "not in this universe or filter" must look different.
- Loading, failed (with the reason) and empty must look different.
- Approximate dates must look approximate.

## Code rules

- Arrow functions passed to `useEffect` use block bodies, `() => { … }`, never concise ones. A concise body returns
  its value, and React calls that as cleanup.

## Testing before you call something done

- `npm test` and `npm run build` both pass.
- Open it in a fresh browser profile, with no cache or saved progress.
- Try the empty-data case. With `npm run dev` running, run `node scripts/build-db.ts <copy of data/ without titles/> public/data`.
  Reload the page, then run `npm run build-db` to restore the real data.
- Check it at phone width (360px).
- Look at it in at least two themes, one light and one dark.

## Versions and changelog

`CHANGELOG.json` is the only source of the version. The UI reads it, and the build fails if `package.json` differs.

- Patch (0.x.1), the default: fixes, small additions, refinements.
- Minor (0.x.0): a genuinely new capability.
- 1.0.0 is reserved for all four scopes (Marvel Studios, Marvel TV era, Sony SSU, Fox X-Men plus the older
  Spider-Man films) placed through current releases. Don't approach it.

For each release, add an entry at the top, then run `npm version <version> --no-git-tag-version`. Sections are
`New`, `Improved`, `Fixed`, `Removed` and `Data`, shown as ADDED, CHANGED, FIXED, REMOVED and DATA. `Data` is for
entries added or corrected, and may be a release's only section. Write for the owner reading it in six months: what changed for someone
using the app, not which files moved. The bottom bar's link is the only route to `/changelog`; a test checks it.

## How to add things

### A title

Copy `data/titles/film-captain-marvel-2019.yaml`. The filename must match the id.

```yaml
id: film-captain-marvel-2019          # permanent
name: Captain Marvel
kind: film                            # film | series | special | short | one-shot
scope: marvel-studios                 # marvel-studios | marvel-tv | sony-ssu | fox
release_date: 2019-03-08
runtime_minutes: 124                  # leave out if sources disagree
where_to_stream: [Disney+]
story_order:                          # leave out until placed
  key: 4000                           # 4th in the Disney+ order
  placement: official
  source: { ref: source-disney-plus-timeline, via: source-wikipedia-mcu-timeline }
segments:
  - id: film-captain-marvel-2019/main
    name: A space soldier crash-lands on Earth   # plain words, 60 characters at most
    universe: universe-earth-616
    when: { start: 1995, precision: year, as_stated: Summer 1995 }
    placement: official
    source: { ref: source-official-timeline-book, locator: pp. 54–64, via: source-wikipedia-mcu-timeline }
    note: >-                            # who the people are, and each lore term explained
      The soldier is called Vers. She fights for the Kree, an alien empire at war with the Skrulls, who can
      take anyone's shape. She has lost her memory, and on Earth she learns who she
      used to be.
```

New universes go in `data/universes.yaml` (and get a lane, see Timeline) and new sources in `data/sources.yaml` first. Then run
`npm run build-db`, which lists every problem by file and field.

### A filming location

1. Look in `data/places.yaml`. If the place is there, reuse its id.
2. If not, add it. Take coordinates from its Wikipedia article or from OpenStreetMap, and name the article or object.

   ```yaml
   - id: place-shaver-lake               # permanent
     name: Shaver Lake
     kind: on-location                   # studio | backlot | on-location
     city: Shaver Lake
     region: California
     country: United States
     coordinates:
       latitude: 37.12597
       longitude: -119.29075
       source: { ref: source-wikipedia-coordinates, locator: Shaver Lake }
   ```

3. Add it to the segment. The source must say which scene was shot there, not just that the title filmed there.

   ```yaml
   filming:
     - place: place-shaver-lake
       depicts: The lake where the test plane crashes
       source: { ref: source-movie-locations-captain-marvel }
   ```

### An episode

Add to `episodes` under its season in the series file, as in `data/titles/series-loki.yaml`. The second episode of
Loki would be `series-loki/s01/e02`, number `2`, story order key `45020`. Series have no segments of their own;
episodes do. Update the series' `note` once it no longer describes what is missing.

### A recap

1. Open the video and look at which channel posted it, not at its title. `official` means a channel in `MARVEL_CHANNELS`
   in `scripts/lib/schema.ts`. Anything else is `curated`, which is the owner's pick to make, never yours.
   To add a channel to that list, find a marvel.com page linking to that exact channel id first.
2. Check it recaps the story. A trailer, cast promo or character video doesn't count. If there is none, add nothing.
3. Add it to what it covers: a title, a season or an episode. This one is on a season, in `data/titles/series-loki.yaml`:

   ```yaml
   - id: series-loki/s01
     recaps:
       - id: series-loki/s01/recap-marvel-season-1      # permanent
         url: https://www.youtube.com/watch?v=0wuIfGcMgJU
         kind: official                                 # official | curated
         label: Marvel Studios’ Loki Season 2 | Loki Season 1 Recap   # the video's own title
         channel: Marvel Entertainment
         channel_id: UCvC4D8onUfXzvjTOM-dBfEA           # official only
         checked_on: 2026-12-19                         # the day you opened it
   ```

Nothing may be asked of YouTube before someone presses play: no thumbnail, player or preconnect. `RecapList` is the only
place that makes the player.
