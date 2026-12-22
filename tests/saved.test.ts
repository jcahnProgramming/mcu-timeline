// What the browser keeps, and what happens when it can't be read.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EVERYTHING, FILTER_UPGRADES, FILTERS_VERSION, NO_FILTERS, parseSavedFilters, type Filters } from '../src/checklist/filters.ts'
import { NO_PROGRESS, parseProgress, PROGRESS_VERSION } from '../src/checklist/progress.ts'
import { createPreferences } from '../src/preferences.ts'
import { createSaved, type SavedStorage } from '../src/saved.ts'
import { CALM_VIEW, createTimelineView, describeTimelineView, parseTimelineView } from '../src/timeline/view.ts'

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

test('a document from a newer version is left alone: not set aside, not written over, and the tab says to reload', () => {
  const storage = new FakeStorage()
  const newer = '{"version":2,"watched":{"film-a":"2027-01-01"}}'
  storage.setItem(KEY, newer)
  const page = progressIn(storage)
  assert.deepEqual(page.get().value, NO_PROGRESS)
  assert.match(page.get().problem!, /newer version of the site \(format 2, and this one reads 1\)\. Reload the page/)
  assert.deepEqual(page.get().setAside, [])
  page.update(tick('film-b'))
  assert.equal(page.get().stored, false, 'the tick lasts only as long as the page')
  assert.equal(storage.getItem(KEY), newer)
  assert.equal(storage.length, 1)
})

const TIMELINE = 'mcu-timeline:timeline'
const timelineIn = (storage: SavedStorage) => createTimelineView(() => storage)
/** The timeline view as 0.7.0 to 0.9.1 read it: format 1, before canon sets. */
const timelineBefore010 = (storage: SavedStorage) =>
  createSaved({
    key: TIMELINE, version: 1, empty: { universes: [] as string[] | 'all', everything: false }, storage: () => storage, setting: true,
    parse: ({ universes, everything }: Record<string, unknown>) => ({ universes: universes as string[] | 'all', everything: everything as boolean }),
  })

test('timeline views saved by 0.9.x, 0.10.x and 0.11.1 are all read, and none is set aside', () => {
  const saved: [release: string, raw: string, expected: object][] = [
    ['0.9.1', '{"version":1,"universes":["universe-tva","universe-the-void"],"everything":true}',
      { universes: ['universe-tva', 'universe-the-void'], sets: [], everything: true }],
    ['0.10.0', '{"version":2,"universes":["universe-spider-verse-earth-65"],"sets":["canon-spider-verse"],"everything":false}',
      { universes: ['universe-spider-verse-earth-65'], sets: ['canon-spider-verse'], everything: false }],
    ['0.11.1', '{"version":2,"universes":"all","sets":[],"everything":true}', { universes: 'all', sets: [], everything: true }],
  ]
  for (const [release, raw, expected] of saved) {
    const storage = new FakeStorage()
    storage.setItem(TIMELINE, raw)
    const { value, problem, setAside } = timelineIn(storage).get()
    assert.deepEqual(value, expected, release)
    assert.equal(problem, null, release)
    assert.deepEqual(setAside, [], release)
    assert.equal(storage.getItem(TIMELINE), raw, `${release}: kept as it was until the next change`)
  }
})

test('a tab still on an older version, beside a newer one, sets nothing aside and writes nothing over it', () => {
  const storage = new FakeStorage()
  storage.setItem(TIMELINE, '{"version":1,"universes":["universe-tva"],"everything":false}')
  const fresh = timelineIn(storage)
  const stale = timelineBefore010(storage)
  for (const universes of [['universe-tva', 'universe-the-void'], ['universe-the-void'], [], 'all' as const]) {
    fresh.update((view) => ({ ...view, universes }))
    stale.reload()
    stale.update((view) => view)
  }
  assert.deepEqual([...storage.items.keys()], [TIMELINE])
  assert.deepEqual(JSON.parse(storage.getItem(TIMELINE)!), { version: 2, universes: 'all', sets: [], everything: false })
  assert.match(stale.get().problem!, /newer version/)
})

test('the four copies an older tab set aside are let go, because each is an earlier view that reads fine', () => {
  // What 0.9.1, open beside 0.10.0 or later, left on a browser: one copy for each change the newer tab made.
  const storage = new FakeStorage()
  storage.setItem(TIMELINE, '{"version":2,"universes":["universe-tva"],"sets":[],"everything":false}')
  const copies = [['universe-tva', 'universe-the-void'], ['universe-the-void'], [], 'all']
  copies.forEach((universes, i) => storage.setItem(`${TIMELINE}:set-aside:${i + 1}`, JSON.stringify({ version: 2, universes, sets: [], everything: false })))
  const { value, setAside } = timelineIn(storage).get()
  assert.deepEqual(value.universes, ['universe-tva'])
  assert.deepEqual(setAside, [])
  assert.deepEqual([...storage.items.keys()], [TIMELINE])
})

test('a copy that really can\'t be read stays, once, with the day it was set aside and what it held', () => {
  const storage = new FakeStorage()
  const broken = '{"version":2,"universes":["universe-tva"],"sets":"canon-spider-verse","everything":true}'
  storage.setItem(TIMELINE, broken)
  const view = () => createSaved({
    key: TIMELINE, version: 2, empty: CALM_VIEW, parse: parseTimelineView, storage: () => storage, setting: true,
    describe: describeTimelineView, today: () => '2026-12-22',
  })
  view()
  view().update((saved) => saved)
  view()
  const { setAside, problem } = view().get()
  assert.equal(problem, null)
  assert.equal(setAside.length, 1)
  assert.deepEqual({ ...setAside[0], raw: undefined }, {
    key: `${TIMELINE}:set-aside:1`, raw: undefined, reason: 'the list of canon sets in it isn’t a list of ids', readable: false,
    at: '2026-12-22', about: 'the Everything view, 1 other universe beside the main one',
  })
})

test('a copy of ticks that reads fine now is kept, unless the ticks in use or an earlier copy hold the same', () => {
  const storage = new FakeStorage()
  storage.setItem(KEY, '{"version":1,"watched":["film-a"]}')
  storage.setItem(`${KEY}:set-aside:1`, '{"watched":["film-a"],"version":1}')
  storage.setItem(`${KEY}:set-aside:2`, '{"version":1,"watched":["film-b"]}')
  storage.setItem(`${KEY}:set-aside:3`, '{"version":1,"watched":["film-b"]}  ')
  const { setAside } = progressIn(storage).get()
  assert.deepEqual(setAside.map(({ key, readable, at }) => [key, readable, at]), [[`${KEY}:set-aside:2`, true, null]])
})

test('a timeline view says what it showed, and an odd one says only what it can', () => {
  assert.equal(describeTimelineView({ universes: 'all', sets: ['a', 'b'], everything: true }), 'the Everything view, every universe, 2 canon sets added')
  assert.equal(describeTimelineView({ universes: [], everything: false }), 'the calm view, the main universe alone')
  assert.equal(describeTimelineView({ universes: 7 }), null)
})
