// What the browser keeps, and what happens when it can't be read.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EVERYTHING, FILTER_UPGRADES, FILTERS_VERSION, NO_FILTERS, parseSavedFilters, type Filters } from '../src/checklist/filters.ts'
import { NO_PROGRESS, parseProgress, PROGRESS_VERSION } from '../src/checklist/progress.ts'
import { createPreferences } from '../src/preferences.ts'
import { createSaved, type SavedStorage } from '../src/saved.ts'

/** Stands in for one browser's localStorage. Two documents on the same one are two tabs. */
class FakeStorage implements SavedStorage {
  items = new Map<string, string>()
  full = false
  get length() {
    return this.items.size
  }
  key = (i: number) => [...this.items.keys()][i] ?? null
  getItem = (key: string) => this.items.get(key) ?? null
  setItem = (key: string, value: string) => {
    if (this.full) throw new Error('QuotaExceededError')
    this.items.set(key, value)
  }
  removeItem = (key: string) => {
    this.items.delete(key)
  }
}

const KEY = 'mcu-timeline:progress'
const ASIDE = `${KEY}:set-aside:1`
const progressIn = (storage: SavedStorage) =>
  createSaved({ key: KEY, version: PROGRESS_VERSION, empty: NO_PROGRESS, parse: parseProgress, storage: () => storage })
const tick = (id: string) => ({ watched }: { watched: string[] }) => ({ watched: [...watched, id] })

test('progress is stored in this exact shape and read back', () => {
  const storage = new FakeStorage()
  progressIn(storage).update(tick('film-captain-marvel-2019'))
  assert.equal(storage.getItem(KEY), '{"version":1,"watched":["film-captain-marvel-2019"]}')
  assert.deepEqual(progressIn(storage).get(), {
    value: { watched: ['film-captain-marvel-2019'] }, stored: true, problem: null, setAside: [],
  })
})

test('filters are stored in this exact shape and read back', () => {
  const storage = new FakeStorage()
  const filters = () =>
    createSaved({ key: 'f', version: FILTERS_VERSION, empty: NO_FILTERS, parse: parseSavedFilters, storage: () => storage })
  const list: Filters = {
    order: 'release',
    types: { film: 'in', short: 'out' },
    scopes: {},
    universes: { 'universe-tva': 'out' },
    sets: { 'canon-spider-verse': 'in' },
    skippedSeasons: ['series-loki/s01'],
  }
  filters().update((saved) => ({ ...saved, list }))
  assert.equal(
    storage.getItem('f'),
    '{"version":2,"list":{"order":"release","types":{"film":"in","short":"out"},"scopes":{},' +
      '"universes":{"universe-tva":"out"},"sets":{"canon-spider-verse":"in"},"skippedSeasons":["series-loki/s01"]},"default":null}',
  )
  assert.deepEqual(filters().get().value, { list, default: null })
})

test('filters saved by 0.9 (version 1) are read with no canon sets chosen, and kept as they were until changed', () => {
  const storage = new FakeStorage()
  const old = '{"version":1,"list":{"order":"release","types":{"film":"in"},"scopes":{},"universes":{"universe-tva":"out"},' +
    '"skippedSeasons":[]},"default":{"order":"story","types":{},"scopes":{},"universes":{},"skippedSeasons":["series-loki/s01"]}}'
  storage.setItem('f', old)
  const filters = createSaved({ key: 'f', version: FILTERS_VERSION, empty: NO_FILTERS, parse: parseSavedFilters, storage: () => storage, upgrade: FILTER_UPGRADES })
  const { value, problem } = filters.get()
  assert.equal(problem, null)
  assert.deepEqual(value.list, { order: 'release', types: { film: 'in' }, scopes: {}, universes: { 'universe-tva': 'out' }, sets: {}, skippedSeasons: [] })
  assert.deepEqual(value.default?.sets, {})
  assert.deepEqual(value.default?.skippedSeasons, ['series-loki/s01'])
  assert.equal(storage.getItem('f'), old)
  filters.update((saved) => saved)
  assert.match(storage.getItem('f')!, /^\{"version":2,/)
})

const unreadable: [name: string, raw: string, reason: RegExp][] = [
  ['cut-off JSON', '{"version":1,"watched":["film-a"', /isn’t valid JSON/],
  ['an empty string', '', /isn’t valid JSON/],
  ['JSON that is not a document', '["film-a"]', /isn’t a saved document/],
  ['null', 'null', /isn’t a saved document/],
  ['no version', '{"watched":["film-a"]}', /has no format number/],
  ['an older version', '{"version":0,"watched":["film-a"]}', /in format 0, and this app reads 1/],
  ['a newer version', '{"version":2,"watched":{"film-a":"2027-01-01"}}', /newer version of the app \(format 2/],
  ['the wrong shape', '{"version":1,"watched":"film-a"}', /list of watched entries is missing/],
  ['an entry that is not an id', '{"version":1,"watched":["film-a",7]}', /isn’t an id/],
]

for (const [name, raw, reason] of unreadable) {
  test(`${name}: starts empty, keeps a word-for-word copy and says why`, () => {
    const storage = new FakeStorage()
    storage.setItem(KEY, raw)
    const { value, problem, setAside } = progressIn(storage).get()
    assert.deepEqual(value, NO_PROGRESS)
    assert.match(problem!, reason)
    assert.equal(setAside.length, 1)
    assert.equal(setAside[0]!.raw, raw)
    assert.equal(storage.getItem(ASIDE), raw)
  })
}

test('ticking after a failed read keeps the copy, and the next visit is clean', () => {
  const storage = new FakeStorage()
  storage.setItem(KEY, 'broken')
  const page = progressIn(storage)
  page.update(tick('film-a'))
  assert.match(page.get().problem!, /JSON/, 'still reported on the page that found it')
  const next = progressIn(storage).get()
  assert.deepEqual(next.value.watched, ['film-a'])
  assert.equal(next.problem, null)
  assert.equal(next.setAside[0]!.raw, 'broken')
})

test('reading the same broken data twice makes one copy; different data makes another', () => {
  const storage = new FakeStorage()
  storage.setItem(KEY, 'broken')
  progressIn(storage)
  progressIn(storage)
  assert.equal(progressIn(storage).get().setAside.length, 1)
  storage.setItem(KEY, 'broken again')
  assert.deepEqual(progressIn(storage).get().setAside.map(({ raw }) => raw), ['broken', 'broken again'])
})

test('a copy is deleted only on request, and does not come back', () => {
  const storage = new FakeStorage()
  storage.setItem(KEY, 'broken')
  const page = progressIn(storage)
  page.deleteSetAside(page.get().setAside[0]!)
  assert.deepEqual(page.get(), { value: NO_PROGRESS, stored: true, problem: null, setAside: [] })
  assert.equal(storage.length, 0)
})

test('when there is no room for a copy, the original is never written over', () => {
  const storage = new FakeStorage()
  storage.setItem(KEY, 'broken')
  storage.full = true
  const page = progressIn(storage)
  page.update(tick('film-a'))
  assert.equal(storage.getItem(KEY), 'broken')
  assert.equal(page.get().stored, false)
  assert.deepEqual(page.get().value.watched, ['film-a'], 'the page still works until it closes')
})

test('two tabs: a change reaches the other, and neither undoes the other', () => {
  const storage = new FakeStorage()
  const [one, two] = [progressIn(storage), progressIn(storage)]
  one.update(tick('film-a'))
  // The second tab hasn't been told yet. It must still build on the first one's change.
  two.update(tick('film-b'))
  assert.deepEqual(two.get().value.watched, ['film-a', 'film-b'])
  let told = 0
  one.subscribe(() => told++)
  assert.ok(one.owns(KEY) && one.owns(ASIDE) && one.owns(null) && !one.owns('mcu-timeline:theme'))
  one.reload()
  assert.equal(told, 1)
  assert.deepEqual(one.get().value.watched, ['film-a', 'film-b'])
})

test('with storage full or turned off, everything works until the page closes', () => {
  const full = new FakeStorage()
  full.full = true
  const blocked = createSaved({
    key: KEY, version: 1, empty: NO_PROGRESS, parse: parseProgress,
    storage: () => { throw new Error('SecurityError') },
  })
  for (const page of [progressIn(full), blocked]) {
    page.update(tick('film-a'))
    page.update(tick('film-b'))
    assert.deepEqual(page.get().value.watched, ['film-a', 'film-b'])
    assert.equal(page.get().stored, false)
  }
})

test('broken filters are refused field by field', () => {
  const wrap = (list: unknown) => ({ list, default: null })
  assert.deepEqual(parseSavedFilters(wrap(EVERYTHING)).list, EVERYTHING)
  for (const list of [
    'all', [], { ...EVERYTHING, order: 'random' }, { ...EVERYTHING, types: { film: 'maybe' } },
    { ...EVERYTHING, universes: undefined }, { ...EVERYTHING, skippedSeasons: [1] },
  ]) {
    assert.throws(() => parseSavedFilters(wrap(list)), /a list in it/)
  }
})

test('the shield starts off, and preferences are kept like everything else', () => {
  const storage = new FakeStorage()
  const preferences = createPreferences(() => storage)
  assert.deepEqual(preferences.get().value, { shield: false, hideWatched: false })
  preferences.update((now) => ({ ...now, shield: true }))
  assert.equal(storage.getItem('mcu-timeline:preferences'), '{"version":1,"shield":true,"hideWatched":false}')
  assert.equal(createPreferences(() => storage).get().value.shield, true)

  storage.setItem('mcu-timeline:preferences', '{"version":1,"shield":"yes","hideWatched":false}')
  const broken = createPreferences(() => storage).get()
  assert.match(broken.problem!, /neither on nor off/)
  assert.equal(broken.setAside.length, 1)
})
