// Breaks a copy of the real data one way at a time and checks the build refuses it.
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, beforeEach, test } from 'node:test'
import initSqlJs from 'sql.js'
import { DataError, loadDataset } from '../scripts/lib/validate.ts'
import { createDatabase } from '../scripts/lib/write-db.ts'
import { listSegments, listWatchables } from '../src/data/queries.ts'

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

const breakages: [name: string, file: string, from: string, to: string, expected: RegExp][] = [
  ['duplicate id', MARVEL, '2019/pager', '2019/main', /segments\[2\]\.id: duplicate id/],
  ['unknown universe', MARVEL, 'universe: universe-earth-616', 'universe: universe-nope', /segments\[0\]\.universe: unknown universe/],
  ['unknown source', MARVEL, 'ref: source-in-title', 'ref: source-nope', /segments\[0\]\.source\.ref: unknown source/],
  ['misspelled field', MARVEL, 'runtime_minutes', 'runtime', /Unrecognized key/],
  ['missing id', MARVEL, 'id: film-captain-marvel-2019\n', '', /→ id:/],
  ['year 0', MARVEL, 'start: 1989', 'start: 0', /segments\[0\]\.when\.start: must be YYYY/],
  ['end before start', MARVEL, 'start: 1989', 'start: 1989, end: 1988', /segments\[0\]\.when\.end: is before start/],
  ['date finer than its precision', MARVEL, 'start: 1989', 'start: 1989-05', /written to the month, but precision is "year"/],
  ['official placement from a secondary source', MARVEL, 'ref: source-in-title', 'ref: source-popverse-mcu-timeline', /needs an official source/],
  ['fan placement without a note', MARVEL, 'placement: official\n    source: { ref: source-in-title', 'placement: fan-placed\n    source: { ref: source-in-title', /note: is required when placement is "fan-placed"/],
  ['a year in an outside-time universe', MARVEL, 'universe: universe-earth-616', 'universe: universe-tva', /must be \{outside_time: true\}/],
  ['shared story order', MARVEL, 'key: 4000', 'key: 2000', /story_order\.key: 2000 is already used/],
  ['broken YAML', MARVEL, 'kind: film', 'kind: "film', /invalid YAML/],
  ['alias to a missing id', 'aliases.yaml', '[]', '[{ old: film-a, new: film-b, reason: test }]', /"film-b" does not exist/],
]

for (const [name, file, from, to, expected] of breakages) {
  test(`rejects ${name}`, () => {
    edit(file, from.replaceAll('\n', readFileSync(join(dir, file), 'utf8').includes('\r\n') ? '\r\n' : '\n'), to)
    const message = problems()
    assert.match(message, expected)
    assert.ok(message.includes(file), 'names the file')
  })
}

async function openDatabase() {
  const SQL = await initSqlJs()
  return new SQL.Database(await createDatabase(loadDataset(dir)))
}

test('the same data always produces the same bytes, whatever the line endings', async () => {
  const first = await createDatabase(loadDataset(dir))
  const path = join(dir, MARVEL)
  const unix = readFileSync(path, 'utf8').replaceAll('\r\n', '\n')
  writeFileSync(path, unix.replaceAll('\n', '\r\n'))
  assert.deepEqual(await createDatabase(loadDataset(dir)), first)
})

test('queries return every edge case in its own form', async () => {
  const segments = new Map(listSegments(await openDatabase()).map((s) => [s.id, s]))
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

test('recaps attach to a title, a season or an episode', async () => {
  // The sample data has no recaps yet, so this uses a throwaway link that never leaves the temp folder.
  const recap = (id: string) =>
    `recaps: [{ id: ${id}/recap-test, url: "https://www.youtube.com/watch?v=test", kind: curated, label: Test }]`
  edit('titles/series-loki.yaml', 'scope: marvel-studios', `scope: marvel-studios\n${recap('series-loki')}`)
  edit('titles/series-loki.yaml', 'name: Season 1', `name: Season 1\n    ${recap('series-loki/s01')}`)
  edit('titles/series-loki.yaml', 'name: Glorious Purpose', `name: Glorious Purpose\n        ${recap('series-loki/s01/e01')}`)
  const loki = listWatchables(await openDatabase()).find((w) => w.id === 'series-loki/s01/e01')
  assert.equal(loki?.recapCount, 3)
})

test('an empty dataset still builds', async () => {
  rmSync(join(dir, 'titles'), { recursive: true })
  const db = await openDatabase()
  assert.deepEqual(listWatchables(db), [])
  assert.deepEqual(listSegments(db), [])
})
