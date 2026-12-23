import assert from 'node:assert/strict'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  conflictsIn, EVERYTHING, filterGroups, followAliases, hasOption, matching, nextChoice, readFilters, sameFilters,
  excludedUniverses, withChoice, withSeasons, type Filters,
} from '../src/checklist/filters.ts'
import { countOf, formatLeft, formatMinutes, formatRuntime, inOrder, outline, totalsOf } from '../src/checklist/outline.ts'
import { readWatched, setWatched, watchedCount } from '../src/checklist/progress.ts'
import { loadCatalog, summarizeData, type Catalog, type Watchable } from '../src/data/queries.ts'
import { loadSplit } from './fixtures/split-data.ts'

const { core: db } = await loadSplit(join(import.meta.dirname, '..', 'data'))
const catalog = loadCatalog(db)
const { watchables } = catalog
const find = (id: string) => watchables.find((item) => item.id === id)!
const ids = (items: Watchable[]) => items.map(({ id }) => id)

const MARVEL = 'film-captain-marvel-2019'
const DAREDEVIL = 'series-daredevil/s01/e01'
const LOKI = 'series-loki/s01/e01'
const DEADPOOL = 'film-deadpool-and-wolverine-2024'

/** Made-up entries, for what today's data has no example of. */
const film = (id: string, releaseDate: string, key: number | null, runtimeMinutes: number | null = 100): Watchable => ({
  ...find(MARVEL), id, name: id, titleId: id, titleName: id, releaseDate, runtimeMinutes,
  storyOrder: key === null ? null : { ...find(MARVEL).storyOrder!, key },
})
const episode = (series: string, season: number, number: number, releaseDate: string, key: number | null): Watchable => ({
  ...film(`${series}/s${season}/e${number}`, releaseDate, key),
  titleId: series, titleName: series, kind: 'series',
  episode: { seasonId: `${series}/s${season}`, seasonName: `Season ${season}`, season, number },
})

/** What a list holds before anyone chooses a canon set: the MCU, and what Marvel counts as MCU. */
const mcu = matching(watchables, EVERYTHING, catalog.canonSets)

test('story order and release order on the real data', () => {
  assert.deepEqual(inOrder(watchables, 'story').map((w) => w.titleName), [
    'Captain America: The First Avenger', 'Agent Carter', 'Captain Marvel', 'Iron Man', 'Iron Man 2', 'The Incredible Hulk',
    'A Funny Thing Happened on the Way to Thor’s Hammer', 'Thor', 'The Consultant', 'The Avengers',
    'Item 47', 'Thor: The Dark World',
    'Iron Man 3', 'All Hail the King', 'Captain America: The Winter Soldier', 'Guardians of the Galaxy',
    'Guardians of the Galaxy Vol. 2', 'Daredevil', 'Avengers: Age of Ultron', 'Ant-Man', 'Captain America: Civil War',
    'Black Widow', 'Black Panther', 'Spider-Man: Homecoming', 'Doctor Strange', 'Thor: Ragnarok', 'Ant-Man and the Wasp', 'Avengers: Infinity War', 'Avengers: Endgame', 'Loki', 'Shang-Chi and the Legend of the Ten Rings', 'Spider-Man: Far From Home', 'Eternals', 'Spider-Man: No Way Home', 'Doctor Strange in the Multiverse of Madness', 'Black Panther: Wakanda Forever', 'Thor: Love and Thunder', 'Werewolf by Night', 'The Guardians of the Galaxy Holiday Special', 'Deadpool & Wolverine',
    // Nothing places these in story order, so they come last, by release date.
    'Amazing Fantasy #15', 'Marvel’s Spider-Man: Homecoming Prelude #1', 'Spider-Man: Into the Spider-Verse',
    ...Array<string>(6).fill('The Daily Bugle'),
  ])
  assert.deepEqual(inOrder(mcu, 'release').map((w) => w.titleName), [
    'Iron Man', 'The Incredible Hulk', 'Iron Man 2', 'Thor', 'Captain America: The First Avenger', 'The Consultant',
    'A Funny Thing Happened on the Way to Thor’s Hammer', 'The Avengers', 'Item 47', 'Iron Man 3', 'Agent Carter',
    'Thor: The Dark World',
    'All Hail the King', 'Captain America: The Winter Soldier', 'Guardians of the Galaxy', 'Daredevil',
    'Avengers: Age of Ultron', 'Ant-Man', 'Captain America: Civil War', 'Doctor Strange',
    'Guardians of the Galaxy Vol. 2', 'Spider-Man: Homecoming', 'Thor: Ragnarok', 'Black Panther', 'Avengers: Infinity War', 'Ant-Man and the Wasp',
    'Captain Marvel', 'Avengers: Endgame', 'Spider-Man: Far From Home', 'Loki', 'Black Widow', 'Shang-Chi and the Legend of the Ten Rings', 'Eternals', 'Spider-Man: No Way Home', 'Doctor Strange in the Multiverse of Madness', 'Thor: Love and Thunder', 'Werewolf by Night', 'Black Panther: Wakanda Forever', 'The Guardians of the Galaxy Holiday Special', 'Deadpool & Wolverine',
  ])
})

test('entries with no place in the story come last and apart, by release date', () => {
  const items = [film('late', '2020-01-01', null), film('early', '2001-01-01', null), film('placed', '2025-01-01', 9)]
  const { placed, unplaced } = outline(items, 'story')
  const names = (rows: typeof placed) => rows.map((row) => (row.kind === 'single' ? row.item.id : row.titleId))
  assert.deepEqual([names(placed), names(unplaced)], [['placed'], ['early', 'late']])
  assert.deepEqual(names(outline(items, 'release').placed), ['early', 'late', 'placed'])
})

test('a shared release date falls back to story order and is marked', () => {
  const items = [film('second', '2020-01-01', 20), film('unplaced', '2020-01-01', null), film('first', '2020-01-01', 10)]
  const { placed } = outline(items, 'release')
  assert.deepEqual(placed.map((row) => row.kind === 'single' && [row.item.id, row.sameDay]), [
    ['first', false], ['second', true], ['unplaced', true],
  ])
  assert.ok(outline(items, 'story').placed.every((row) => !row.sameDay))
})

test('a series is one row with its seasons, unless another title comes in the middle', () => {
  const show = [
    episode('show', 1, 1, '2020-01-01', 10), episode('show', 1, 2, '2020-01-08', 20), episode('show', 2, 1, '2021-01-01', 40),
  ]
  const [whole] = outline(show, 'story').placed
  assert.ok(whole?.kind === 'series')
  assert.deepEqual(whole.seasons.map(({ name, items }) => [name, items.length]), [['Season 1', 2], ['Season 2', 1]])
  assert.equal(whole.parts, 1)

  const split = outline([...show, film('film', '2020-06-01', 30)], 'story').placed
  assert.deepEqual(split.map((row) => (row.kind === 'single' ? row.item.id : `${row.part}/${row.parts}`)), ['1/2', 'film', '2/2'])
})

test('totals for everything count the unknown runtime instead of guessing it', () => {
  assert.equal(find(DAREDEVIL).runtimeMinutes, null)
  const totals = totalsOf(mcu)
  assert.deepEqual(totals, { titles: 40, episodes: 2, runtime: { minutes: 4256, unknown: 2, pages: 0, unpaged: 0, games: 0 } })
  assert.equal(formatRuntime(totals.runtime), '70 h 56 m + 2 runtimes unknown')
})

test('only the MCU is in a list before a canon set is chosen; other sets come in when asked for', () => {
  assert.deepEqual([...new Set(mcu.map(({ canonSet }) => canonSet))], ['canon-mcu', 'canon-marvel-tv'])
  // Daredevil is from Marvel TV, but Marvel lists it in its own MCU order, so it is in to start with.
  assert.ok(mcu.some(({ id }) => id === DAREDEVIL))
  const withComics = matching(watchables, { ...EVERYTHING, sets: { 'canon-comics': 'in' } }, catalog.canonSets)
  // Adding a set adds it to the MCU. To have it alone, leave the MCU out.
  assert.deepEqual(ids(withComics), [...ids(mcu), 'comic-amazing-fantasy-1962-15'])
  const alone = matching(watchables, { ...EVERYTHING, sets: { 'canon-comics': 'in', 'canon-mcu': 'out', 'canon-marvel-tv': 'out' } }, catalog.canonSets)
  assert.deepEqual(ids(alone), ['comic-amazing-fantasy-1962-15'])
  const added = matching(watchables, { ...EVERYTHING, sets: { 'canon-mcu-tie-ins': 'in' } }, catalog.canonSets)
  assert.equal(added.length, mcu.length + 7)
  assert.equal(matching(watchables, { ...EVERYTHING, sets: { 'canon-mcu': 'out' } }, catalog.canonSets).some(({ canonSet }) => canonSet === 'canon-mcu'), false)
})

test('totals keep minutes, pages and games apart, and never guess', () => {
  const all = totalsOf(watchables)
  assert.deepEqual({ ...all, runtime: { ...all.runtime, minutes: Math.round(all.runtime.minutes * 60) } }, { titles: 44, episodes: 8, runtime: { minutes: 4376 * 60 + 35, unknown: 2, pages: 11, unpaged: 1, games: 0 } })
  assert.equal(formatRuntime(all.runtime), '72 h 57 m + 2 runtimes unknown + 11 pages + 1 page count unknown')
  assert.equal(formatMinutes(24 / 60), '24 s')
  assert.equal(formatMinutes(72 / 60), '1 m 12 s')
})

test('runtimes read right at the edges', () => {
  assert.equal(formatRuntime({ minutes: 52, unknown: 0 }), '52 m')
  assert.equal(formatRuntime({ minutes: 120, unknown: 2 }), '2 h + 2 runtimes unknown')
  assert.equal(formatRuntime({ minutes: 0, unknown: 1 }), '1 runtime unknown')
  assert.equal(formatRuntime({ minutes: 0, unknown: 0 }), 'None')
  assert.equal(formatLeft([find(DAREDEVIL)]), '1 runtime unknown left')
  assert.equal(formatLeft([]), 'Nothing left')
  assert.equal(countOf(0, 7), 'None of 7')
  assert.equal(countOf(3, 7, '/'), '3 / 7')
})

test('a chip goes include, exclude, any', () => {
  assert.deepEqual([nextChoice('any'), nextChoice('in'), nextChoice('out')], ['in', 'out', 'any'])
  const included = withChoice(EVERYTHING, 'types', 'film', 'in')
  assert.deepEqual(included.types, { film: 'in' })
  assert.ok(sameFilters(withChoice(included, 'types', 'film', 'any'), EVERYTHING))
})

test('includes add up within a group, and groups narrow each other', () => {
  const pick = (filters: Partial<Filters>) => ids(matching(watchables, { ...EVERYTHING, ...filters }, catalog.canonSets))
  assert.equal(pick({}).length, 40)
  assert.deepEqual(pick({ types: { series: 'in' } }), [DAREDEVIL, LOKI])
  assert.equal(pick({ types: { series: 'in', film: 'in' } }).length, 33)
  assert.deepEqual(pick({ types: { series: 'in' }, scopes: { 'marvel-tv': 'in' } }), [DAREDEVIL])
  assert.deepEqual(pick({ universes: { 'universe-tva': 'in' } }), [LOKI, DEADPOOL])
  assert.deepEqual(pick({ universes: { 'universe-tva': 'in', 'universe-earth-10005': 'out' } }), [LOKI, DEADPOOL])
  assert.deepEqual(pick({ types: { series: 'in' }, skippedSeasons: ['series-loki/s01'] }), [DAREDEVIL])
})

const SACRED = 'universe-earth-616'
const FOX = 'universe-earth-10005'
const TVA = 'universe-tva'
const VOID = 'universe-the-void'
const without = (...universes: string[]): Filters => ({
  ...EVERYTHING, universes: Object.fromEntries(universes.map((id) => [id, 'out'])),
})
const setIn = (id: string, universes: string[], crossing: string[] = []): Watchable => ({
  ...film(id, '2020-01-01', null),
  universes: universes.map((universe) => ({ id: universe, name: universe })),
  crossovers: crossing.map((universeId) => ({ universeId, universeName: universeId, note: 'Someone visits.' })),
})

/** What the builder totals, the checklist rows and the masthead each make of a list. They have to agree. */
function listed(filters: Filters, from: Catalog): string[] {
  const items = matching(from.watchables, filters, catalog.canonSets)
  const { placed, unplaced } = outline(items, filters.order)
  const rows = [...placed, ...unplaced].flatMap((row) => (row.kind === 'single' ? [row.item] : row.items))
  const { titles } = totalsOf(items)
  const masthead = watchedCount({ watched: ids(from.watchables) }, filters, from)
  assert.deepEqual([rows.length, titles, masthead.total, masthead.watched], Array(4).fill(items.length))
  return ids(rows).sort()
}

test('an excluded universe leaves an entry out only when every part is set in excluded ones', () => {
  const made: Catalog = {
    ...catalog,
    watchables: [
      setIn('all-fox', [FOX]),
      setIn('part-fox', [SACRED, FOX]),
      setIn('fox-crossing-sacred', [FOX], [SACRED]),
      setIn('sacred-crossing-fox', [SACRED], [FOX]),
      setIn('no-segments', []),
    ],
  }
  // A crossover into a universe that is kept doesn't keep an entry in, and one into an excluded universe changes nothing.
  assert.deepEqual(listed(without(FOX), made), ['no-segments', 'part-fox', 'sacred-crossing-fox'])
  assert.deepEqual(listed(without(SACRED), made), ['all-fox', 'fox-crossing-sacred', 'no-segments', 'part-fox'])
  assert.deepEqual(listed(without(SACRED, FOX), made), ['no-segments'])
  assert.deepEqual(listed({ ...EVERYTHING, universes: { [TVA]: 'in' } }, made), ['no-segments'])

  const noted = matching(made.watchables, without(FOX), catalog.canonSets).map((item) => [item.id, excludedUniverses(item, without(FOX)).map(({ id }) => id)])
  assert.deepEqual(noted, [['part-fox', [FOX]], ['sacred-crossing-fox', []], ['no-segments', []]])
})

test('what each universe leaves out on the real data', () => {
  const result = (...universes: string[]) => {
    const filters = without(...universes)
    const kept = listed(filters, catalog)
    return {
      removed: ids(mcu).filter((id) => !kept.includes(id)).length,
      noted: kept.filter((id) => excludedUniverses(find(id), filters).length > 0),
    }
  }
  // Endgame stays: one of its scenes is in the 2014 branch. Multiverse of Madness has parts in other worlds and between them.
  assert.deepEqual(result(SACRED), { removed: 36, noted: ['film-avengers-endgame-2019', DEADPOOL, 'film-doctor-strange-in-the-multiverse-of-madness-2022', LOKI] })
  assert.deepEqual(result('universe-loki-2012-branch'), { removed: 0, noted: [LOKI] })
  assert.deepEqual(result(FOX), { removed: 0, noted: [DEADPOOL] })
  assert.deepEqual(result(TVA), { removed: 0, noted: [DEADPOOL, LOKI] })
  assert.deepEqual(result(VOID), { removed: 0, noted: [DEADPOOL] })
})

test('no matches from universes alone: only the ones whose removal would help are named', () => {
  const kept = { ...catalog, watchables: [setIn('a', [SACRED]), setIn('b', [SACRED, FOX])] }
  assert.deepEqual(conflictsIn(kept.watchables, without(SACRED, FOX, VOID), catalog.canonSets), [
    { group: 'universes', choice: 'out', options: [SACRED] },
    { group: 'universes', choice: 'out', options: [FOX] },
  ])
})

test('every type, scope and universe in the data has a chip', () => {
  for (const { id: group, options } of filterGroups(catalog)) {
    for (const item of [...watchables, { ...find(MARVEL), kind: 'one-shot' as const }]) {
      assert.ok(options.some(({ id }) => hasOption(item, group, id)), `${item.id} in ${group}`)
    }
  }
})

test('no matches: names the filters that clash, and leaves out the ones that do not', () => {
  const films = withChoice(withChoice(EVERYTHING, 'types', 'film', 'in'), 'scopes', 'marvel-tv', 'in')
  const filters = withChoice(films, 'universes', 'universe-the-void', 'out')
  assert.equal(matching(watchables, filters, catalog.canonSets).length, 0)
  assert.deepEqual(conflictsIn(watchables, filters, catalog.canonSets), [
    { group: 'types', choice: 'in', options: ['film'] },
    { group: 'scopes', choice: 'in', options: ['marvel-tv'] },
  ])
  // No single one is enough here, so all of them are named.
  const stuck = withSeasons({ ...EVERYTHING, types: { novel: 'in' }, scopes: { fox: 'in' } }, ['series-loki/s01'], false)
  assert.equal(conflictsIn(watchables, stuck, catalog.canonSets).length, 3)
})

const renamed: Catalog = { ...catalog, aliases: new Map([['film-old', MARVEL], ['universe-old', 'universe-tva']]) }

test('a tick under a retired id counts for its replacement, and clears with it', () => {
  const stored = { watched: ['film-old', 'film-gone', LOKI] }
  assert.deepEqual(readWatched(stored, renamed), { ids: new Set([MARVEL, LOKI]), unknown: ['film-gone'] })
  assert.deepEqual(setWatched(stored, [MARVEL], false, renamed), { watched: ['film-gone', LOKI] })
  assert.deepEqual(setWatched(stored, [MARVEL], true, renamed), { watched: ['film-gone', LOKI, MARVEL] })
})

test('a filter on a retired id follows it; one that names nothing is kept but has no effect', () => {
  const saved: Filters = {
    ...EVERYTHING, universes: { 'universe-old': 'in', 'universe-gone': 'in' }, skippedSeasons: ['series-gone/s01'],
  }
  const { filters, unknown } = readFilters(saved, renamed)
  assert.deepEqual(filters.universes, { 'universe-tva': 'in' })
  assert.deepEqual(unknown, ['universe-gone', 'series-gone/s01'])
  assert.deepEqual(ids(matching(watchables, filters, catalog.canonSets)), [LOKI, DEADPOOL])
  const kept = followAliases(saved, renamed)
  assert.deepEqual(kept.universes, { 'universe-tva': 'in', 'universe-gone': 'in' })
  assert.deepEqual(kept.skippedSeasons, ['series-gone/s01'])
})

test('filters and progress survive a trip through JSON, as a share link will need', () => {
  const shared = { filters: withSeasons(withChoice(EVERYTHING, 'scopes', 'fox', 'out'), ['series-loki/s01'], false), watched: [LOKI] }
  assert.deepEqual(JSON.parse(JSON.stringify(shared)), shared)
})

test('the data summary is counted from the database', () => {
  const summary = summarizeData(db)
  assert.deepEqual([summary.titles, summary.episodes, summary.segments, summary.places], [46, 8, 333, 252])
  assert.equal(summary.official + summary.fanPlaced + summary.disputed, summary.segments)
})
