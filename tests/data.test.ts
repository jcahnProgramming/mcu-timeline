// Breaks a copy of the real data one way at a time and checks the build refuses it.
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, beforeEach, test } from 'node:test'
import { DataError, loadDataset } from '../scripts/lib/validate.ts'
import { createDatabase } from '../scripts/lib/write-db.ts'
import { verifyReport } from '../scripts/verify-report.ts'
import { filmingOf, findEntry, findPlace, findTitle, listSegments, loadCatalog } from '../src/data/queries.ts'
import { recapsFor, recapsForAll, recapsOf } from '../src/recaps/recaps.ts'
import { embedUrl, youtubeId } from '../src/recaps/youtube.ts'
import { loadSplit } from './fixtures/split-data.ts'

const realData = join(import.meta.dirname, '..', 'data')
const temp = mkdtempSync(join(tmpdir(), 'mcu-data-'))
const dir = join(temp, 'data')

beforeEach(() => {
  rmSync(dir, { recursive: true, force: true })
  cpSync(realData, dir, { recursive: true })
})
after(() => {
  rmSync(temp, { recursive: true, force: true })
})

const MARVEL = 'titles/film-captain-marvel-2019.yaml'
const SHAVER_LAKE = 'place: place-shaver-lake'
const BOOK = 'ref: source-official-timeline-book, locator: pp. 54–64, via: source-wikipedia-mcu-timeline'

function edit(file: string, from: string, to: string) {
  const path = join(dir, file)
  const before = readFileSync(path, 'utf8')
  assert.ok(before.includes(from), `fixture text not found in ${file}: ${from}`)
  writeFileSync(path, before.replace(from, () => to))
}

function problems(): string {
  try {
    loadDataset(dir)
  } catch (error) {
    assert.ok(error instanceof DataError)
    return error.message
  }
  return ''
}

test('the real data is valid', () => {
  assert.equal(problems(), '')
})

test('the Compendium queue only points at ids that exist', () => {
  const list = readFileSync(join(realData, '..', 'docs', 'compendium-terms.md'), 'utf8')
  const { titles, universes } = loadDataset(dir)
  const data = JSON.stringify([titles, universes])
  const ids = [...list.matchAll(/`((?:film|series|special|short|universe)-[^`]+)`/g)].map(([, id]) => id)
  for (const id of ids) assert.ok(data.includes(`"id":"${id}"`), id)
})

const NEXT = '  - id: film-captain-marvel-2019/main'
/** One more segment, with nothing it can do without. */
const segment = (placement: string) =>
  `  - id: film-captain-marvel-2019/test
    name: Test
    universe: universe-earth-616
    when: { start: 1990, precision: year }
    placement: ${placement}
    source: { ref: source-in-title }
`

const breakages: [name: string, file: string, from: string, to: string, expected: RegExp][] = [
  ['segment name too long', MARVEL, 'name: A space soldier', 'name: A space soldier who remembers nothing of her past life', /segments\[1\]\.name: must be 60 characters or fewer/],
  ['duplicate id', MARVEL, '2019/pager', '2019/main', /segments\[2\]\.id: duplicate id/],
  ['unknown universe', MARVEL, 'universe: universe-earth-616', 'universe: universe-nope', /segments\[0\]\.universe: unknown universe/],
  ['unknown source', MARVEL, 'ref: source-in-title', 'ref: source-nope', /segments\[0\]\.source\.ref: unknown source/],
  ['misspelled field', MARVEL, 'runtime_minutes', 'runtime', /Unrecognized key/],
  ['missing id', MARVEL, 'id: film-captain-marvel-2019\n', '', /→ id:/],
  ['year 0', MARVEL, 'start: 1989', 'start: 0', /segments\[0\]\.when\.start: must be YYYY/],
  ['end before start', MARVEL, 'start: 1989', 'start: 1989, end: 1988', /segments\[0\]\.when\.end: is before start/],
  ['date finer than its precision', MARVEL, 'start: 1989', 'start: 1989-05', /written to the month, but precision is "year"/],
  ['official placement from a secondary source', MARVEL, 'ref: source-in-title', 'ref: source-popverse-mcu-timeline', /needs an official source/],
  ['fan placement without a note', MARVEL, NEXT, `${segment('fan-placed')}${NEXT}`, /note: is required when placement is "fan-placed"/],
  ['a year in an outside-time universe', MARVEL, 'universe: universe-earth-616', 'universe: universe-tva', /must be \{outside_time: true\}/],
  ['shared story order', MARVEL, 'key: 4000', 'key: 2000', /story_order\.key: 2000 is already used/],
  ['broken YAML', MARVEL, 'kind: film', 'kind: "film', /invalid YAML/],
  ['alias to a missing id', 'aliases.yaml', '[]', '[{ old: film-a, new: film-b, reason: test }]', /"film-b" does not exist/],
  ['duplicate place id', 'places.yaml', 'id: place-black-park', 'id: place-pinewood-studios', /duplicate id "place-pinewood-studios"/],
  ['the same spot listed as two places', 'places.yaml', 'latitude: 56.0554\n    longitude: -3.6293', 'latitude: 51.548611\n    longitude: -0.535', /same spot as "place-culross"/],
  ['latitude out of range', 'places.yaml', 'latitude: 56.0554', 'latitude: 90.1', /latitude: must be between -90 and 90/],
  ['longitude out of range', 'places.yaml', 'longitude: -3.6293', 'longitude: -180.5', /longitude: must be between -180 and 180/],
  ['a place without coordinates', 'places.yaml', '    latitude: 56.0554\n', '', /coordinates\.latitude: Invalid input/],
  ['coordinates without a known source', 'places.yaml', 'ref: source-wikipedia-coordinates', 'ref: source-nope', /coordinates\.source\.ref: unknown source/],
  ['unknown place', MARVEL, SHAVER_LAKE, 'place: place-nope', /segments\[0\]\.filming\[1\]\.place: unknown place/],
  ['the same place twice in one segment', MARVEL, SHAVER_LAKE, 'place: place-edwards-air-force-base', /filming\[1\]\.place: .* is listed twice/],
  ['coordinates on a filming entry', MARVEL, SHAVER_LAKE, `${SHAVER_LAKE}\n        latitude: 37`, /filming\[1\]: Unrecognized key: "latitude"/],
  ['a bare "unknown"', MARVEL, NEXT, `${segment('official')}    filming: unknown\n${NEXT}`, /filming: must be a list of places, or \{unknown: true, note/],
  ['unknown filming without a note', MARVEL, 'unknown: true\n      note: >-', 'unknown: true\n      reason: >-', /filming: must be a list of places, or \{unknown: true, note/],
  ['first-hand with a via', MARVEL, BOOK, `${BOOK}, verification: first-hand`, /source\.via: contradicts first-hand/],
  ['first-hand from a secondary source', MARVEL, 'ref: source-mcu-location-scout', 'ref: source-mcu-location-scout, verification: first-hand', /verification: .* is itself a secondary source/],
  ['a verifier without first-hand', MARVEL, BOOK, `${BOOK}, verified_by: Someone`, /verified_by: is only allowed when verification is "first-hand"/],
]

for (const [name, file, from, to, expected] of breakages) {
  test(`rejects ${name}`, () => {
    edit(file, from.replaceAll('\n', readFileSync(join(dir, file), 'utf8').includes('\r\n') ? '\r\n' : '\n'), to)
    const message = problems()
    assert.match(message, expected)
    assert.ok(message.includes(file), 'names the file')
  })
}

/** The data in the temp folder, built and split as the build does it, and read back as the app does. */
const openData = () => loadSplit(dir)

test('the same data always produces the same bytes, whatever the line endings', async () => {
  const first = await createDatabase(loadDataset(dir))
  const path = join(dir, MARVEL)
  const unix = readFileSync(path, 'utf8').replaceAll('\r\n', '\n')
  writeFileSync(path, unix.replaceAll('\n', '\r\n'))
  assert.deepEqual(await createDatabase(loadDataset(dir)), first)
})

test('queries return every edge case in its own form', async () => {
  const segments = new Map(listSegments((await openData()).core).map((s) => [s.id, s]))
  const date = (id: string) => segments.get(id)?.date

  const arrival = date('film-eternals-2021/arrival')
  assert.ok(arrival?.kind === 'dated')
  assert.equal(arrival.start.year, -5000)
  assert.equal(date('film-deadpool-and-wolverine-2024/void')?.kind, 'outside-time')
  assert.equal(date('series-daredevil/s01/e01/accident')?.kind, 'undated')
  assert.deepEqual(
    segments.get('film-deadpool-and-wolverine-2024/avengers-interview')?.crossovers.map((c) => c.universeName),
    ['Fox X-Men universe'],
  )
})

test('not researched, unknown and known filming stay three different answers', async () => {
  // Every sample segment has been researched, so take one answer away to get the first state.
  const path = join(dir, MARVEL)
  const text = readFileSync(path, 'utf8')
  const start = text.indexOf('    filming:')
  writeFileSync(path, text.slice(0, start) + text.slice(text.indexOf('  - id: film-captain-marvel-2019/main')))
  const data = await openData()
  const filmingFor = (titleId: string, id: string) => filmingOf(data.title(titleId).filming, id)

  assert.deepEqual(filmingFor('film-captain-marvel-2019', 'film-captain-marvel-2019/lawson-crash'), { status: 'not-researched' })
  const unknown = filmingFor('film-captain-marvel-2019', 'film-captain-marvel-2019/pager')
  assert.ok(unknown.status === 'unknown')
  assert.match(unknown.note, /Russo/)
  const known = filmingFor('film-captain-america-the-first-avenger-2011', 'film-captain-america-the-first-avenger-2011/tonsberg')
  assert.ok(known.status === 'known')
  assert.equal(known.locations[0]?.place.name, 'Culross')
  assert.equal(known.locations[0]?.depicts, 'Tønsberg, Norway')
  assert.equal(known.locations[0]?.verification, 'secondary')
  // Not researched is left out of the title's file, so it can't look like the other two.
  assert.ok(!('film-captain-marvel-2019/lawson-crash' in JSON.parse(data.split.files.get([...data.split.files.keys()].find((path) => path.startsWith('t/film-captain-marvel-2019.'))!)!).filming))
})

test('one place row serves every title filmed there, in story order', async () => {
  const data = await openData()
  assert.deepEqual(
    data.place('place-black-park').uses.map(({ segment }) => segment.id),
    [
      'film-captain-america-the-first-avenger-2011/wartime',
      'film-eternals-2021/tenochtitlan',
      'film-deadpool-and-wolverine-2024/wades-world',
    ],
  )
  assert.equal(findPlace(data.core, 'place-nope'), 'not-found')
})

test('a first-hand check reaches the page and leaves the report', async () => {
  const id = 'film-captain-marvel-2019/main: 1995'
  assert.ok(verifyReport(loadDataset(dir)).includes(id))
  edit(MARVEL, BOOK, 'ref: source-official-timeline-book, locator: pp. 54–64, verification: first-hand, verified_by: Tester, verified_on: 2026-12-20')
  assert.ok(!verifyReport(loadDataset(dir)).includes(id))
  const segment = listSegments((await openData()).core).find((s) => s.id === 'film-captain-marvel-2019/main')
  assert.equal(segment?.verification, 'first-hand')
  assert.equal(segment?.verifiedBy, 'Tester')
  assert.equal(segment?.verifiedOn, '2026-12-20')
})

test('recaps attach to a title, a season or an episode, nearest first', async () => {
  // Links that go nowhere and never leave the temp folder.
  const recap = (id: string) =>
    `- { id: ${id}/recap-test, url: "https://youtu.be/aaaaaaaaaaa", kind: curated, label: Test, channel: Someone, checked_on: 2026-12-19 }`
  edit('titles/series-loki.yaml', 'scope: marvel-studios', `scope: marvel-studios\nrecaps:\n  ${recap('series-loki')}`)
  edit('titles/series-loki.yaml', 'name: Glorious Purpose', `name: Glorious Purpose\n        recaps:\n          ${recap('series-loki/s01/e01')}`)
  const { recaps, watchables } = loadCatalog((await openData()).core)
  const episode = watchables.find(({ id }) => id === 'series-loki/s01/e01')!
  assert.deepEqual(recapsFor(recaps, episode).map(({ id }) => id), [
    'series-loki/s01/e01/recap-test', 'series-loki/s01/recap-marvel-season-1', 'series-loki/recap-test',
  ])
  const loki = watchables.filter(({ titleId }) => titleId === 'series-loki')
  assert.equal(recapsForAll(recaps, loki).length, 3)
  assert.deepEqual(recapsOf(recaps, 'series-loki/s01').map(({ ownerKind }) => ownerKind), ['season'])
})

test('a recap is only official on a channel Marvel runs, and has to link to one video', () => {
  edit('titles/series-loki.yaml', 'channel_id: UCvC4D8onUfXzvjTOM-dBfEA', 'channel_id: UC2Q8nbdegCumMZy2qxmkPNQ')
  assert.match(problems(), /recaps\[0\]\.channel_id/)
  edit('titles/series-loki.yaml', 'kind: official', 'kind: curated')
  assert.equal(problems(), '')
  edit('titles/series-loki.yaml', 'https://www.youtube.com/watch?v=0wuIfGcMgJU', 'https://www.youtube.com/@marvel')
  assert.match(problems(), /one YouTube video/)
})

test('every way of writing a YouTube link finds its video', () => {
  for (const url of ['https://www.youtube.com/watch?v=0wuIfGcMgJU&t=3', 'https://youtu.be/0wuIfGcMgJU', 'https://www.youtube-nocookie.com/embed/0wuIfGcMgJU']) {
    assert.equal(youtubeId(url), '0wuIfGcMgJU', url)
  }
  for (const url of ['https://example.com/watch?v=0wuIfGcMgJU', 'https://www.youtube.com/@marvel', 'nonsense']) {
    assert.equal(youtubeId(url), null, url)
  }
  assert.match(embedUrl('0wuIfGcMgJU'), /^https:\/\/www\.youtube-nocookie\.com\/embed\/0wuIfGcMgJU/)
})

test('an id from a web address finds its name, or says why not', async () => {
  edit('aliases.yaml', '[]', '- { old: film-old-id, new: film-captain-marvel-2019, reason: test }')
  const { core: db } = await openData()
  assert.deepEqual(findTitle(db, 'film-captain-marvel-2019'), { id: 'film-captain-marvel-2019', name: 'Captain Marvel', context: null })
  assert.deepEqual(findTitle(db, 'film-old-id'), { id: 'film-captain-marvel-2019', name: 'Captain Marvel', context: null })
  assert.deepEqual(findTitle(db, 'series-loki/s01'), { id: 'series-loki/s01', name: 'Season 1', context: 'Loki' })
  assert.deepEqual(findTitle(db, 'series-loki/s01/e01'), { id: 'series-loki/s01/e01', name: 'Glorious Purpose', context: 'Loki, season 1 episode 1' })
  assert.equal(findTitle(db, 'film-nope'), 'not-found')
  assert.deepEqual(findPlace(db, 'place-shaver-lake'), {
    id: 'place-shaver-lake', name: 'Shaver Lake', context: 'Shaver Lake, California, United States',
  })
  assert.equal(findPlace(db, 'film-captain-marvel-2019'), 'not-found')
})

test('an empty dataset still builds', async () => {
  rmSync(join(dir, 'titles'), { recursive: true })
  // Its entries name the films and episodes that reveal them, so they go too.
  rmSync(join(dir, 'compendium'), { recursive: true })
  const { core, compendium } = await openData()
  assert.deepEqual(loadCatalog(core).watchables, [])
  assert.deepEqual(listSegments(core), [])
  assert.equal(findTitle(core, 'film-nope'), 'nothing-entered')
  assert.equal(findEntry(core, compendium, 'character-nope'), 'nothing-entered')
  assert.deepEqual(compendium.entries, [])
})
