# MCU Timeline

A static webapp that places the Marvel Cinematic Universe and connected Marvel universes on a year-by-year
timeline, with a list builder, a watch checklist, share links, a spoiler shield, recaps, a page for every title and place, and
the Compendium: an encyclopedia of who and what is in it.

**Read [docs/CONTENT.md](docs/CONTENT.md) before writing any name, note or text in the app. It is mandatory.** A new lore term gets a
Compendium entry in the same change, or else a line in [docs/compendium-terms.md](docs/compendium-terms.md).

## Hard boundaries

- **Fully static and public.** No backend, API routes, serverless functions or database service. No analytics or
  tracking. No third-party requests at runtime, with one exception: YouTube embeds, through
  `www.youtube-nocookie.com`. Every data file is served from our own origin, never a CDN.
- **No Marvel artwork.** No logos, posters, stills or official art anywhere in the repo or UI. Text titles only.
  The look is original, comic-inspired design, never Marvel's branding.
- **No faces, silhouettes, costumes, masks, helmets, props or film symbols** in emblems or icons either.
- The one way in for a picture is an entry's `image`, which the owner adds and has the right to use. Never add one yourself.

## How it fits together

`data/*.yaml` → `scripts/build-db.ts` → SQLite in memory → `scripts/lib/split.ts` → JSON files in `public/data/` → `src/data/db.ts` → `src/data/files.ts` → `src/data/queries.ts`

- `data/images/compendium/` → `scripts/lib/images.ts` → `public/data/images/*.webp`, only for entries that have a picture.
- `scripts/lib/schema.ts` defines the YAML fields, `validate.ts` the cross-file rules, `schema.sql` the tables.
  Change a table, a column, a file's shape (`src/data/files.ts`) or the manifest and you must bump `SCHEMA_VERSION` in `src/data/manifest.ts`.
- The build still makes the whole database, with every check, and only then splits it. Validation always covers the whole dataset;
  never move a check into `split.ts` or the app. The app has no SQL and no SQLite: SQL lives in `scripts/` alone.
- `src/tokens.css` is the only file that names colours. It is `design/tokens/themes.css` word for word, plus our
  additions below the marked line. A test compares the two.
- `src/data/db.ts` loads each piece once and keeps it in memory, with its own state. Pages read pieces with the hooks in
  `useDatabase.ts`: `useCore`, `useCompendium`, `useTitleDetails`, `useEntryDetails`, `usePlaceDetails`, and `both` for two at once.

### How the data is split

| File | Holds | Fetched |
| --- | --- | --- |
| `core.<hash>.json` | Canon sets, universes with their numbers, titles with their canon and credits, seasons, episodes, segments, recaps, places' names, sources, and the hash of every title and place file | First, by every page |
| `index.<hash>.json` | Every Compendium entry and variant as a card: name, type, emblem, description, aliases, lanes, picture, and the hash of its entry file | When something first needs a Compendium name: a linked word, the Compendium, an entry, a cast list |
| `t/<title id>.<hash>.json` | Each segment's note, its filming places, and who is in it | On that title's page, or when a year panel or a segment shows them |
| `e/<entry id>.<hash>.json` | One entry with all its variants: story, links, related, appearances, and every event, handover, place and membership its timeline needs | On that entry's page. Pointing at or focusing a link to it fetches it early, quietly |
| `p/<place id>.<hash>.json` | A filming place's note, where its coordinates are from, and every scene shot there | On that place's page |
| `manifest.json` | The data's version, and core's and the index's names and sizes | Before core, past the cache. `index.html` asks for both before the app's script arrives |

- A piece that is slow or fails says so where it is shown, with Try again, and leaves the rest of the page drawn. Use `DatabaseResult` with `what`.
- A small script in `index.html` asks for the manifest, then the core it names, while the app's own script is still downloading: that was
  most of the first view's wait. `db.ts` takes each answer once (`takeEarly`), only if it came back whole and names the same file; anything
  else, and every retry, goes through its own requests as before.
- Core holds only what the first screens draw. A segment's note is shown only in its details, so it is in its title's file:
  draw it with `noteOf` in `shield.ts`, which hands out nothing for a hidden segment.
- Anything worked out across entries is worked out in `split.ts`, over the whole database: a segment's cast, an entry's appearances, every
  record its timeline needs. The app never joins files to rebuild it. Counts still come from `counts.ts`.
- To add data, add YAML as below: the build puts it in the right file. A new field means `split.ts` writes it, `files.ts` reads it, and
  `tests/split.test.ts` checks that what the app reads is what the whole database says. That test also runs on the full-scale fixture.

## After a deploy

Tabs stay open while a new version replaces their files. `src/newVersion.ts` gets them going again: `Chunk.tsx` and `db.ts` call it, and a small
script in `index.html` does the same when the app's first file or styles are what is missing.

- **The host puts its cache header on "not found" too.** So never `immutable`, and no longer than a day, on anything in `vercel.json`: a browser
  that asked a moment too soon would keep the miss. A test checks. A plain reload repeats a kept miss; `fetchPastCache` doesn't.
- A page reloads itself only when that will help: there is a newer version, or the missing file has now been fetched. Each reason counts once a tab.
- Use `reloadPage` for a reload button, never `location.reload()`.
- Data files are JSON, which the host compresses itself. Every one is named by its contents' hash, so one that changed has a new name.
- A data file that answers 404 is asked for again past the cache, at 0, 1 and 3 s. If the manifest says the data has moved on, the page
  reloads at once, once for that version, but only for a piece on screen: one fetched ahead on a hover fails quietly.
- To check a change here: `tests/fixtures/deploy-check.ts` builds nothing itself. Give it two builds with different data and app files and a
  third with only the data changed; it serves them with `serve.ts` and the headers in `vercel.json`, switches mid-visit, and holds each kind of
  file back with a 404, kept, for two seconds. `tests/fixtures/leak-check.ts` opens every page with the shield on and looks for hidden text. It fails if a title, entry or place was never opened.
  `scripts/check-changelog.js` fails the build if the changelog names a hidden variant or a spoiler alias.

## Timeline

`src/timeline/`: `Timeline.tsx` picks between two densities. Both share `years.ts`, `lanes.ts` and the year panel (`yearPanelState.tsx`).

- **Calm** is the default: `calm.ts` has the rules (eras, columns, the year it opens on), `Calm.tsx` runs it, `CalmPlot.tsx` draws. On a phone it is a list of years.
- **Everything view** (`Everything.tsx`): `axis.ts` places years, `layout.ts` packs segments into rows, `Plot.tsx` draws.

### Calm rules

- The home page opens on **one lane, the Sacred Timeline, one era and one open year**: the first year from 2008 on with something in it.
  Anything new must earn its place there. If it can wait, it goes behind a control that is already there.
- Power tools live in **View options** and nowhere else: density, year scale, zoom, the key and the meanings. It starts closed.
  More lanes come from "Show other universes".
- Never remove a feature to make a screen calmer. Put it in a `Menu`, `PopPanel`, `Fold` or tab. One primary button a screen.
- A column without bars still says "nothing entered yet", and so does an era. When the hidden lanes have something, say that instead.
- What is in focus, by pointer **or** keyboard, stays full strength with its year, and the rest dims. No fade under reduced motion.
- Shown lanes, the canon sets added and density are saved in `mcu-timeline:timeline`. They are never part of a share link.
- **Only the MCU is on the timeline at first**: the sets that are on by default, and titles Marvel counts as MCU (`treated-as-mcu`).
  Other canon sets are added in "Show other universes", grouped by set, where "Add" puts a whole set in view. `view.ts`
  (`setsInView`, `universesInView`, `segmentInView`) is the only place that decides it, and the Compendium follows the same choice.
- What another set has is counted, never hidden quietly: a year with nothing in view but something elsewhere says so, and offers it.

### First visit

`src/firstVisit.ts` decides, `StartCard.tsx` shows. The card is on `/` alone, with no query, for someone with no saved list or ticks. Any
choice, a skip, or going to another page ends it for good. Someone who arrived at any other address, such as a share link or a title,
doesn't get it for as long as the app stays open. It never covers anything or takes focus. When storage can't be read, it stays away. Settings can bring it back.

### Everywhere on the timeline

- A new universe also needs a lane: add its id to `DESIGN_LANES` in `lanes.ts`. A test fails until you do.
- **A segment is in every year it covers**, not only the year it starts. After its first year it is marked "Continuing
  since"; an approximate window of several years is marked "Possibly this year" throughout. (`/proof` lists by start year.)
- Every count or list for a year comes from `yearContents` in `years.ts`. Don't count segments anywhere else.
- A count of none is a word ("No segments"), and counts use `--f-mono`. The body font's slashed 0 reads as a 6.
- A range under 44 px wide is drawn as end caps at its real dates and always keeps its years beside it.
- Marks never overlap. When a lane is full, labels are cut short, then go, then parts of one title are drawn as one mark: a count
  in a frame for one exact year, or a bar or window over several, approximate if any part is. Where it is still full, every part of
  a title that starts in that stretch is one mark, then labels there give way, single parts' first. Only then is anything counted in
  a "+N". A part with a crossover line is never grouped. Zooming in lays it out again, so a group opens into its parts.
  A group with no room for its title takes a short one (`shortTitle`: after the colon, or the first word and "…"). The year panel has it whole.
- **The calm view groups the same way** (`gatherByTitle` in `calm.ts`): a closed year's bars, and the open year's rows, which go to the
  lanes that have something. A title's parts are one bar or row, the biggest title first, only until they fit. Each lane after the
  first brings an open-year row of its own (`openRows`), and if titles still don't fit, single parts give way before groups.
- `tests/density.test.ts` counts what each era and scale hides behind a "+N" at first, at every width and with any universes, and
  fails past 3 in a year. `node tests/fixtures/hidden-parts.ts` prints the table. Measure a new view there too.
- The year's highlight is drawn under the marks. Over them it takes text below 4.5:1. Dimmed text is never fainter than `--ink2`.
- `layout.ts` and `Plot.tsx` repeat sizes from `timeline.css`. Change both together.
- Made-up data is for tests only. `tests/fixtures/write-synthetic-data.ts` writes a large set outside the repo to measure with.

## Compendium

`data/compendium/*.yaml`, one file an entry. `src/compendium/`: `markup.ts` reads `{words|id}` links, `emblem.ts` works out emblems,
`Term.tsx` is a linked word with its card, `appearances.ts` lists where something turns up. Pages: `CompendiumPage.tsx`, `EntryPage.tsx`.

- The Compendium's list draws cards in chunks of 60, per letter, as they come near the screen, and keeps them. Each chunk is its own
  memoised component, so drawing one draws nothing else again. A chunk not drawn yet keeps its room and has a button for the keyboard.
  `tests/fixtures/scroll-check.ts` records frame times while scrolling the 5,000-entry fixture.

- Text that may hold a link is drawn with `<Linked>`. Plain `segment.name` is for labels, buttons and the timeline itself.
- Every count of the Compendium comes from `counts.ts`. A variant with its own page is counted apart, never as an entry: "433 entries · 1 variant page".
- An entry with variants is never listed in a segment itself. One of its variants is.
- `type: mentioned` is talked about, or seen in a photo or old footage. It isn't there, and is never counted as an appearance (`isThere`).
- An entry with `universe` (the TVA, the Void, the Sacred Timeline…) is in every segment set there, worked out by the build.
  Don't list it in those segments.
- A variant has no page. It is a card on its entry's page, unless it is `promoted: true`. Its address then works by itself,
  and the others lead to their card.
- Emblems need no fields. Set `emblem` only to fix a poor monogram or two that look alike. Colour is never the only difference.
- `Term`'s card is in the page next to its link, in the top layer, so it works inside the phone's dialog. Esc closes it
  before anything under it.
- See-them links are plain links. Nothing from the other site is fetched, shown or previewed.

## Entity timelines

`src/entity/`, on an entry's Timeline tab (`?tab=timeline`): `model.ts` works out what there is to draw, `axis.ts` places years,
`layout.ts` stops things overlapping, `EntityPlot.tsx` draws it on a wide screen and `Spine.tsx` on a phone. Fetched early by `EntryPage`.

- **A gap is unknown, and drawn as unknown.** Only four things close one, and each is a fact with a source: custody `how: kept`,
  membership `how: still`, a split between `left` and `joined` or `disbanded` and `reformed`, and a `blip` in the part before the gap
  with an `unblip` in the part after it, drawn as "Vanished". Never work one out.
- **A record names only what its own segment shows.** A `from`, a holder or a place is someone that segment's title shows or names.
  When the record before is hidden, the panel says "From: Hidden", whatever `from` holds.
- A visit from another year (`travelled_from`) is a row of its own, behind "visits from other years", and is never "first". An event
  with `at` is drawn at that moment, as "Told later" where they aren't seen, and is hidden by the title that tells it.
- When several handovers share a part, or several parts share the same dates, they are in order and evenly spaced on the axis. Words give the part's own years, never the slice's.
- "First" is worked out: the earliest dated part they are really in. It is never in the data, and goes when something hidden comes before it.
- It opens on one row, the main version. Other rows, types and release order are behind the controls above it.
- Everything goes through the shield in `buildTimeline`, emblems too. Draw from its result, never from the raw entry. That something is
  there stays visible; what it is doesn't. `tests/entity.test.ts` looks for leaks in every entry.
- A shape is a part played, a tag is what happened, a colour is a universe. Their words are in `words.ts` and nowhere else.
- A name never breaks inside a word. It wraps between words (`fitWords` in `measureLabel.ts`) or ends in "…", and then
  pointing at it or focusing it shows it whole.
- Three states that must never look the same: nothing entered yet, nobody knows who had it (`CustodyUnknown`), and nothing to place (`NothingToPlace`).
- `tests/fixtures/full-scale.ts` writes data the size of the finished set into a copy of a build, split as the build splits it, for size and
  speed. `tests/fixtures/measure.ts` measures bytes, time to draw and memory there, on a fast line and on slow 4G with a 4× slower CPU.
- `tests/fixtures/busy-entries.ts` writes a very busy character and item outside the repo, to measure with.

## Checklist and saved data

`src/checklist/`: `filters.ts` decides what matches, `outline.ts` orders and totals it, `progress.ts` reads ticks,
`store.ts` shares all of it with every page and tab. `src/saved.ts` is the localStorage layer underneath.

- Six keys, each `{ "version": n, … }`: `mcu-timeline:filters` (2: `list`, `default`, each with `sets`), `mcu-timeline:progress`
  (1: `watched`, a list of film, episode, issue and other ids), `mcu-timeline:preferences` (1: `shield`, `hideWatched`),
  `mcu-timeline:timeline` (2: `universes`, `sets`, `everything`), `mcu-timeline:first-visit` (1: `card`) and `mcu-timeline:size`
  (2: `percent`). Share links carry the first two, so a change there needs a new share version too.
- If a shape changes, raise its version and convert the old one with `upgrade` in `createSaved`: a step for each old version,
  as in `FILTER_UPGRADES`, `TIMELINE_UPGRADES` and `SIZE_UPGRADES`. The stored copy stays as it was until the next write. Anything unreadable is copied to
  `<key>:set-aside:<n>` and reported. Never delete or overwrite it without a copy.
- A document from a **newer** version isn't unreadable: a tab on that version reads it. An older tab leaves it alone, never copies it
  aside and never writes over it, and says to reload. Each copy records its day in `<key>:set-aside-at:<n>`, and says what it held (`describe`).
- A copy this version reads after all goes when it holds the same as the stored document or an earlier copy. For a `setting` (the timeline
  view, size, start card, preferences) every such copy goes once the stored one reads: it is an earlier choice. Ticks and lists keep theirs.
- Ids that aren't in the data are followed through `aliases.yaml`, or else kept, counted and ignored. Never drop them.
  The one exception is a share link, which holds only hashes: what this data can't name is counted and reported, not kept.
- The checklist leads with Up next. The full list is in the fold "The whole list", and tools are in "List options".
- "Hide watched" only hides rows. Counts and totals always cover the whole list.
- `matching` in `filters.ts` is the only thing that decides what a list holds. An excluded universe leaves an entry out only
  when every segment is set in excluded universes. Crossovers don't count; an entry with no segments ignores universe filters.
- Use `WatchedTick` or `useWatched` for a watched checkbox. Ticks belong to a film or episode, never to a segment.
- A total with a missing runtime says how many are unknown. Use `formatRuntime`. Minutes, pages and games are kept apart
  (`runtimeOf`): they never add up, and a game's length is never guessed.
- Each kind is watched, read or played (`src/data/kinds.ts`). Say so with `VERBS` and `doneWord`; a list that mixes them says "done".
- The Canon filter group says what a set left alone does: the MCU "in to start with", the others "not added". Choosing "in"
  adds a set to the MCU; leave the MCU out to have a set alone.
- "Last updated" in Settings is the last commit to touch `data/`, read by `build-db.ts`. When git can't say, such as
  in a shallow clone that doesn't go back that far, it says it isn't recorded.

## Share links

`src/share/`: `/l#<version>.<contents>.<checksum>`. `ids.ts` packs ids, `link.ts` writes and reads the whole link,
`take.ts` does keep, merge and replace. The page is `SharedPage.tsx`.

- Links already sent have to open for good. Never change what version 1 means, `hashId`, or the order anything is written in.
  A new shape is a new `SHARE_VERSION` that still reads the old ones. `tests/share.test.ts` holds a real 0.5.0 link: never edit it.
- Version 2 (0.10.0) adds canon sets after universes, and is written only for a list that chooses one. Any other list is still
  written as version 1, byte for byte, so older copies of the site open it.
- A title is a 26-bit hash of its id; seasons and episodes are their numbers. So ids being permanent matters here too.
  The build refuses two titles with the same hash: change the new title's id before it ships.
- Opening a link writes nothing. Only the button on the shared page does, with keeping your own ticks chosen first.

## Spoiler shield

`src/shield/`: `shield.ts` has the rules, `Reveal.tsx` the button and the switch.

- Hidden text is replaced before anything is drawn. **Never hide it with CSS or `aria-hidden`**: it would still be in the page.
- Any new field that can give the story away (a name, note, locator, label) has to go through `shield.ts` wherever it is shown.
  Titles, dates, universes, placements and real places' own names stay.
- It follows the viewer's own ticks, also on a shared list. Reveals last until the page changes and are never saved.
- **Compendium**: `shieldEntry` returns a copy with the hidden parts gone. An entry's name, type and emblem stay. Draw from the
  copy, never from the raw entry.
- **A variant whose `introduced_by` is unwatched is hidden whole**: "A variant from <title>" and the count are all that is left.
  Its name must not be in a link's address, a tab title or an attribute either. `hrefOf` sees to the address. With several titles in
  `introduced_by`, any one of them ticked shows it.
- **So is an entry with `introduced_by`** (The Blip, and from 0.11.5 every entry a title brings in, cameos too): its id can say what it is. It is left out of the Compendium's list, search, counts,
  casts and related entries (`listable`), and a link to it is plain words. Its page says only which title it is from. Only text that
  one of its titles reveals may link to it, and the build checks that.
- Who is in a segment is hidden with the segment.
- Reveals follow the path, so tabs and filters go in the query (`?tab=`, see `PageTabs`).
- Hidden parts of a Compendium story wait together in one fold. A revealed one moves to its place in the story, and focus goes with it:
  that is what `RevealArea`'s `name` is for.
- A season's or series' recap shows once everything *entered* under it is ticked, which can be less than the whole season.

## Menus, pages and chunks

- The masthead has three places (Timeline, Watch list, Compendium) and the tools. Checklist and Build are in the Watch list menu, and phones have the
  same groups in the bottom tabs. It changes by its own width (container queries) and never wraps: check 360, 834, 1024, 1280, 1440 and 1920 px.
- The timeline is in the first download. Other pages are `lazy` in `App.tsx` and fetched when first opened. The year panel and the Everything view are
  `late` (`Chunk.tsx`): fetched once the timeline is drawn, or with it for someone who saved the Everything view. `Chunk.tsx` says when a part is loading or failed. Nothing the timeline draws at first may import from `src/compendium/`, `src/recaps/` or `src/pages/`.
- **A class used by two pages goes in `base.css` or in its component's own CSS file.** A page only loads its own CSS, so a rule
  borrowed from another page's file works only for someone who went there first.

## Design

`design/` is the handoff record: `README.md` is the spec for the look. Never edit it, import from it or ship it. Where it
and this file conflict, this file wins.

- Themes are `.t-*` classes on `<html>`, listed in `src/theme/theme.ts`. The inline script in `index.html` sets the
  class before first paint, so it repeats the storage key and ids. Change both together; a test compares them.
- Fonts are self-hosted in `src/fonts/`, each with its licence.
- What the app's own words mean (fan-placed, lane…) is written once, in `src/components/terms.ts`, and shown by `Meanings`.
- Loading, failed, no matches, not entered yet, nothing here, coming soon and the Compendium's own states are components in
  `src/components/States.tsx`. Use them; don't write new ones. `/dev/components` shows them all under `npm run dev`.
- Text on halftone gets a solid backing (`.backed`). Off-register shadows go on frames, never text.
- Focus outlines are never removed. Targets are at least 44 × 44 px, except links inside a sentence.
  `node tests/fixtures/targets.ts <dist> --pages … --widths … --sizes 85 --open-year` measures every one.

### Interface size

Settings has a size from 70% to 100%, in steps of 5 (`src/size.ts`). 100% is the default and the largest: it only makes
things smaller, to fit more. It sets the root font size, as a percentage of the browser's own, so everything written in rem follows it.

- **The slider only previews.** "Apply size" puts it on every page and saves it, and says "Saved: 80%" in a status;
  "Reset to default" does the same for 100%. Until then Settings says "Not applied yet". A browser with its own minimum font
  size keeps small text at that size whatever we do: Settings says so when it finds one.
- **Lengths are rem, never px.** 16 px is 1rem. The exceptions: the 44 px floor for targets, written
  `max(44px, 2.75rem)` so it holds at 70% (any target height in rem gets the same `max`), and the hairline textures and focus
  rings in the design part of `tokens.css`.
- `tests/fixtures/size-check.ts <dist>` applies 70% with the slider and button, then opens every kind of page by link and by hard
  reload and measures it. `targets.ts` and `visual.ts` check at 70% too.
- **No width media queries.** A media query can't know the size, so the screen sizes are attributes on `<html>`, worked out
  from the window's width at this size: `data-screen` (`phone`, `tablet`, `desktop`), `data-narrow`, `data-huge`, and
  `data-tight` and `data-tighter` for a phone at a large size. Write `:where(:root[data-screen='phone']) { … }`, whose
  rules keep the specificity they would have had in a media query. A rule on `:root` itself goes in
  `:root:where([data-screen='phone'])`. Container queries are in rem, so they follow the size by themselves.
- Code that places things in px lays out in px of the design and draws them times `scale()`: use `scaled(style)`, `rem()`
  or `square()` from `size.ts`, and `useScale()` to draw again when the size changes. `useScreen()` reads `data-screen`.
- The inline script in `index.html` puts the size on before the first paint and repeats the key, the sizes and the widths.
  Change both together; `tests/size.test.ts` runs it and compares.
- At 100% the app must look exactly as it did before. `tests/fixtures/visual.ts` takes pictures at any size, theme and
  width and says where the masthead or era tabs wrap or the page spills sideways; `tests/fixtures/compare-pictures.ts`
  compares two sets pixel by pixel.

| Command | What it does |
| --- | --- |
| `npm run dev` | Builds the database, then starts Vite. Rerun `npm run build-db` after editing data. |
| `npm run build` | Checks the changelog, typechecks, builds the database, builds the site. Same command on Vercel. |
| `npm test` | Validator, query, date and changelog tests. |
| `npm run typecheck` | TypeScript. `npm run build` runs this too. |
| `npm run verify-report` | Lists official placements and filming entries nobody has checked first-hand. |

## Ids are permanent

Every universe, source, place, title, season, episode, segment, recap, Compendium entry and variant has a readable id, written by hand in its source
file. Checklist progress and share links key on them.

- Never rename, renumber or reuse an id. Never generate one from a row number, array index or hash.
- If one truly must change, add the old id to `data/aliases.yaml`, pointing at the new one. The build cannot
  detect a rename, so this is on you.
- `tests/old-ids.test.ts` checks that every title, entry, variant and place id of each shipped release still opens. When a
  release ships, add its list with `node tests/fixtures/write-id-snapshot.ts <its data> <version>`. Never edit an old list.
- **The data guard** (`tests/data-guard.test.ts`) checks that nothing a shipped release held is lost or quietly changed: an appearance,
  event, custody record, membership, alias, bio part, `introduced_by` or any other field of a title, segment, entry, variant, place,
  universe or source. Adding is always fine. A change that is meant goes in `tests/fixtures/facts/allowed.yaml` with its reason: a
  sourced correction, records moved to a new segment, or `moved:` for an entry's mentions moving to its `/616` variant. When a
  release ships, add its facts with `node tests/fixtures/write-facts-snapshot.ts <its data> <version>`. Never edit an old one.
  **Before you create an entry, look for one with that id or name**: writing a file over an existing entry is what this catches.
- Shapes: `place-pinewood-studios`, `film-iron-man-2008`, `series-loki`, `series-loki/s01`, `series-loki/s01/e01`. Segments and recaps add to
  their owner's id: `film-eternals-2021/arrival`, `series-loki/s01/recap-some-name`.
- Compendium: `character-loki`, `item-tesseract`, `group-tva`, `concept-branch`, `story-place-the-void` (`place-` is a real filming
  place). A variant adds to its entry's id: `character-loki/2012`.

## Data rules

- The YAML files are the truth. The files in `public/data/` are build artifacts and are never committed.
- Every placement has a source. `ref` is who says so. `via` is where it was actually read, if not there.
- **Official beats fan-placed.** Official means Marvel said it: the timeline book, Disney+ timeline order,
  Marvel.com, or the title itself. The build rejects an official placement with a secondary source.
- Fan-placed always has a note giving the reasoning. If no reliable source exists, the note says exactly that.
- `disputed` is for a placement that sources disagree on, such as which universe Steve's last years are in. It needs a note giving
  each reading and who holds it, and is drawn like fan-placed, with its own word. Never for `story_order`.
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
| Main comics, any issue | `{ sliding: true }`, only in a universe of kind `sliding-time`. Placed by publication date: see CONTENT.md |
| Nobody knows | `{ undated: true }` |
| Inside a scene another title dates | `{ same_time_as: <segment id> }` plus a note saying where the date comes from. It takes that segment's date and precision. Never a chain, and official only from an official one |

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

```yaml
- id: universe-spider-verse-earth-65          # permanent
  name: Gwen Stacy's world
  kind: universe                               # universe | branch | outside-time | sliding-time
  canon_set: canon-spider-verse
  lane_order: 30                               # its place among its set's lanes
  description: The world of Gwen Stacy, where the spider bit her instead of Peter Parker.
  designation:                                 # leave out when no source numbers it. Never work one out
    name: Earth-65
    status: official                           # official | handbook | creator | fan
    source: { ref: source-in-title, via: source-wikipedia-across-the-spider-verse }
    aliases: []                                # other numbers, each with its own status and source
  distinct_from: []                            # universes with the same number that are other histories, both ways
```

- **The MCU's Sacred Timeline (`universe-earth-616`) and the main comics universe (`universe-comics-earth-616`) are separate.**
  Both are Earth-616; Earth-199999 is the MCU's handbook number. The build insists that universes sharing a number list each other.
- Leave `default` out: a universe is on when its set is. A new universe needs a lane too (see Timeline).

### Canon sets

`data/canon-sets.yaml` lists them: `id`, `name`, a one-line `description`, `default` (on at first) and `order`. Only `canon-mcu`
is on by default, and that is how it stays: the home page is the MCU. To add one, add a row with the next free `order`,
then universes and titles that name it. Nothing in the app lists the sets by hand.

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
- Try the empty-data case. With `npm run dev` running, run `node scripts/build-db.ts <copy of data/ without titles/ and compendium/> public/data`.
  Reload the page, then run `npm run build-db` to restore the real data.
- Check it at phone width (360px).
- Look at it in at least two themes, one light and one dark.

## Versions and changelog

`CHANGELOG.json` is the only source of the version. The UI reads it, and the build fails if `package.json` differs.

- Patch (0.x.1), the default: fixes, small additions, refinements.
- Minor (0.x.0): a genuinely new capability.
- 1.0.0 is reserved for all four scopes (Marvel Studios, Marvel TV era, Sony SSU, Fox X-Men plus the older
  Spider-Man films) placed through current releases, with every named character, item and group fully tagged. Don't approach it.

For each release, add an entry at the top, then run `npm version <version> --no-git-tag-version`. Sections are
`New`, `Improved`, `Fixed`, `Removed` and `Data`, shown as ADDED, CHANGED, FIXED, REMOVED and DATA. `Data` is for
entries added or corrected, and may be a release's only section. Write for the owner reading it in six months: what changed for someone
using the app, not which files moved. The bottom bar's link is the only route to `/changelog`; a test checks it.

- **The changelog never tells a story.** The spoiler shield doesn't cover it, and everyone reads it with nothing ticked. Say what
  the data and features are ("Endgame is placed in full, with every scene's date"), never who dies, vanishes, comes back or
  travels, who is a version from another year, or how a title ends. A feature is described without a plot example.
  `scripts/check-changelog.js` fails on story words, and on an entry's name in a sentence with a softer one ("becomes", "from 2014").
  Its `LABELS` lets the app's own labels through in quotes ("Returned"). It can't catch every story: read each line as someone who hasn't seen it.

## How to add things

### A title

Copy `data/titles/film-captain-marvel-2019.yaml`. The filename must match the id.

```yaml
id: film-captain-marvel-2019          # permanent
name: Captain Marvel
kind: film                            # see src/data/kinds.ts: film | animated-film | series | animated-series | web-series
                                      # | special | short | one-shot | comic-issue | comic-series | novel | game
canon_set: canon-mcu                  # data/canon-sets.yaml
canon: { status: core, source: { ref: source-disney-plus-timeline } }   # core | treated-as-mcu | contradicted | disputed | unstated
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
    note: >-                            # who the people are, with lore terms linked
      The soldier is called {Vers|character-captain-marvel}. She fights for {the Kree|group-kree}, who are at
      war with {the Skrulls|group-skrulls}. She has lost her memory, and on Earth she learns who she used to be.
    facts_source: { ref: source-mcu-wiki, locator: Captain Marvel (film) }   # for every fact below without its own `source`
    appears:                            # everyone and everything named. See "Tag a segment in full"
      - { id: character-captain-marvel, type: lead }
      - { id: group-avengers, type: mentioned }
```

**Then tag every segment in full. It is mandatory.** New universes go in `data/universes.yaml` (and get a lane, see Timeline) and new sources in `data/sources.yaml` first. Then run
`npm run build-db`, which lists every problem by file and field.

### Tag a segment in full

**Mandatory for every segment, in every data version.** Each named character, item, group and place in the story gets a Compendium entry (a
one-line description at least; its story can wait), and the segment says what part each plays and what happens. Cameos and guest spots too.

This is `film-captain-marvel-2019/main`, cut short:

```yaml
facts_source: { ref: source-mcu-wiki, locator: Captain Marvel (film) }
appears:
  - { id: character-captain-marvel, type: lead }
  - { id: item-tesseract/616, type: lead }                # a variant, when the entry has them
  - { id: character-goose, type: supporting }
  - { id: character-wendy-lawson, type: flashback }
  - { id: group-avengers, type: mentioned }
  - { id: character-cajun, type: unknown }                # a source lists them there, and none says what part
events:                                                   # what changes someone's life. One line each, 140 characters at most
  - { who: character-captain-marvel, kind: becomes, text: "She remembers who she is, breaks free of the Kree and uses her full power." }
  - { who: character-norex, kind: dies, text: Yon-Rogg kills him for taking part in a trick. }
custody:                                                  # who has each thing, in the order it happens
  - { item: item-tesseract/616, holder: nobody, how: kept, text: "It is still in the hidden laboratory, six years on." }
  - { item: item-tesseract/616, holder: character-captain-marvel, how: found, from: nobody, text: Carol finds it aboard the laboratory. }
  - { item: item-tesseract/616, holder: character-goose, how: taken, from: character-captain-marvel, text: Goose swallows it whole to keep it from the Kree. }
locations:                                                # where in the story they are, when a source says
  - { who: item-tesseract/616, place: story-place-lawsons-laboratory }
membership:                                               # who is in which group, when a source says
  - { who: character-yon-rogg, group: group-starforce, how: member }
```

1. Read a full account of the part, not only its cast list. List everyone and everything named, photos and dialogue included.
2. Give each a `type`. Look it up. **Never pick one because it seems likely**: `unknown` is a right answer, and the app shows it.

   | `type` | When |
   | --- | --- |
   | `lead` | Top billing or the title role, and this part turns on them |
   | `supporting` | Main cast. For a thing, group or place: the plot of this part needs it |
   | `guest` | A named role outside the main cast |
   | `cameo` | A source calls it a cameo, or it is a brief, uncredited turn by someone known |
   | `voice` | Heard only |
   | `flashback` | Only seen looking back |
   | `mentioned` | Named, or in a photo, old footage or a picture |
   | `unknown` | A source puts them there, and none says what part |

3. Events. People: `dies`, `returns`, `missing`, `blip`, `unblip`, `crosses` (with `to:` a universe), `becomes`. Groups: `formed`,
   `disbanded`, `reformed`. Places: `built`, `destroyed`, `restored`. Never write a first appearance: the app works it out.
   When a later title tells of something that happened earlier, add `at: <segment id>`, the moment it happened. It can't be later.
4. Custody. `holder` is an entry, `nobody` (lost or destroyed) or `unknown`. `how` is `held` (already had it), `kept` (still has it since the
   record before, **and a source says so**), `found`, `given`, `taken`, `traded`, `created`, `copied`, `split`, `destroyed`, `restored`, `lost`,
   `returned` (put back where it was taken from, often with holder `nobody`) or `unknown`. A holder may be an item another is set in, such as
   a stone in a gauntlet: it shows as "Inside the …". Leave a gap a gap. When dates can't tell which title comes first, add
   `after: <segment id>` or `order_unknown: <why>`. An `after` puts the segment just behind the one it names, so it places it
   against every segment of that title, both ways round: one line orders a heist scene against a whole earlier film.
5. Membership `how`: `member`, `joined`, `left`, or `still` (never stopped since the part before, and a source says so).
6. Everything named in 3 to 5 must be under `appears`. Each fact takes its own `source` when `facts_source` isn't where it was read.
7. Someone or something visiting from another year is the same entry with `travelled_from: <segment id>`, the segment they set off
   from, and must be in it. List them again under `appears` with it, beside themselves, and give it on every event, location and
   membership of the visit. Custody takes `travelled_from: { item, holder, from }`, for whichever of the three is visiting; a visiting
   item's records are a chain of their own. A variant is someone with a future of their own, never a visitor.
8. Someone seen only acting through another's body (a spell that works a counterpart, a mind in a corpse) gets `through: <the body>`
   on their own line under `appears`, with the part they play. The body is listed too, as itself, and not as `mentioned`. It is drawn
   as a "Through" tag, hidden until the body may be named, and is never a place they are in person.

What gets no entry is listed in [docs/compendium-terms.md](docs/compendium-terms.md): real people and places, nameless roles, crew names on props.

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

### A comic

A run is a title of kind `comic-series` (`comic-series-amazing-fantasy-1962`, with `volume` and `publisher`) and is never ticked.
Each issue is its own title, of kind `comic-issue`, whose id starts `comic-`:

```yaml
id: comic-amazing-fantasy-1962-15
kind: comic-issue
comic: { run: comic-series-amazing-fantasy-1962, issue: 15, cover_date: 1962-08 }   # release_date is when it went on sale
pages: 11                             # only when a source gives it
credits: [{ role: Writer, name: Stan Lee }]
```

Prefixes go with the kind: `film-` for films and animated films, `series-` for every kind of series, `comic-`, `comic-series-`,
`novel-` and `game-`. A web series's episodes may give `runtime_seconds` instead of `runtime_minutes`. No covers, panels or
blurbs, ever: see CONTENT.md.

### An episode

Add to `episodes` under its season in the series file, as in `data/titles/series-loki.yaml`. The second episode of
Loki would be `series-loki/s01/e02`, number `2`, story order key `45020`. Series have no segments of their own;
episodes do. Update the series' `note` once it no longer describes what is missing.

### A Compendium entry

Add `data/compendium/<id>.yaml`. The filename must match the id.

```yaml
id: group-tva                         # permanent
type: group                           # character | item | group | concept | place
subtype: organisation                 # optional. item: book, tool · group: organisation · concept: universe, time, event
universe: universe-tva                # only for an entry that is itself one of the universes
introduced_by: film-…                 # the title that first shows it, for every entry new from 0.11.5 on, cameos too. Hidden whole until one is ticked
name: The TVA
aliases: [Time Variance Authority]    # one that is a spoiler: { name: Red Skull, revealed_by: film-… }
description: A bureaucracy outside time that polices the timeline.    # one line. A spoiler: { text: …, revealed_by: … }
emblem: { monogram: TVA }             # optional: monogram, pattern, lane
source: { ref: source-wikipedia-mcu-teams, locator: Time Variance Authority }   # for the facts above
related: [character-mobius]           # optional
```

### A part of its story

Under `bio`, on an entry or a variant, in the order things happen:

```yaml
bio:
  - revealed_by: none                 # safe for anyone
    text: >-
      The TVA exists outside space and time. Its job is to look after one approved course of history,
      {the Sacred Timeline|concept-the-sacred-timeline}.
    source: { ref: source-wikipedia-mcu-teams, locator: Time Variance Authority }
  - revealed_by: film-deadpool-and-wolverine-2024     # hidden until this is ticked. A film or an episode, never a series
    text: >-
      Not everyone there keeps to the rules. {Mr. Paradox|character-mr-paradox} runs a project of his own.
    source: { ref: source-wikipedia-deadpool-wolverine }
```

### A variant

Under `variants` on its entry, for a character or an item. There are always at least two, the main one included, or else exactly one with
its `universe`: the only version known of someone from another world, such as a visitor whose own films aren't placed yet. Adding the first
two means going through the segments that list the entry and naming a variant in each. The build lists them.

```yaml
variants:
  - id: character-loki/2012           # permanent
    universe: universe-loki-2012-branch           # leave out if no source says
    introduced_by: series-loki/s01/e01            # hidden whole until this is ticked, or none. A list: until any is
    name: Loki who got away in 2012
    description: A Loki who slipped out of custody in 2012, and out of his own future.
    comes_from:                       # optional: the version this one split off from, and where
      variant: character-loki/616
      segment: series-loki/s01/e01/tesseract-escape
      kind: branch                    # branch | copy | becomes
      source: { ref: source-wikipedia-loki-s01e01 }
    played_by: Tom Hiddleston         # optional
    emblem: { monogram: L12 }
    source: { ref: source-wikipedia-loki-s01e01 }
    promoted: true                    # optional: gives it a page of its own
    # bio, links, aliases and image work as on an entry
```

### A "see them" link

On an entry or variant. Open the page first. Never guess an address.

```yaml
links:
  - kind: marvel                      # marvel | wikipedia | disney-plus | other
    label: Loki, on screen            # what the page is. It is shown before anything is watched, so no spoilers
    url: https://www.marvel.com/characters/loki/on-screen
    checked_on: 2026-12-19            # the day you opened it
```

### An image

Only the owner adds one, and only with the right to publish it. Marvel's own pictures don't qualify.

1. Put the file in `data/images/compendium/`, named after the entry: `character-loki.jpg`. For a variant, use its entry's folder:
   `character-loki/2012.jpg`. It can be `.jpg`, `.png` or `.webp`, up to 5 MB.
2. Add the fields to the entry or variant. All but `licence` are required.

   ```yaml
   image:
     file: character-loki.jpg
     credit: Name of whoever made it
     source: https://example.com/the-page-it-came-from
     alt: What the picture shows, in one plain sentence without spoilers
     licence: CC BY 4.0                # optional
   ```

3. Run `npm run build-db`. It makes a WebP of at most 800 × 800 px, without the camera's data, and says which file and field is wrong.
4. Look at the entry's page, then commit the picture and the YAML file together.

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
