// The calm timeline: its columns, its bands, the year it opens on, and which lanes it shows.
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { test } from 'node:test'
import { listSegments, listUniverses, type Segment } from '../src/data/queries.ts'
import { createSaved, type SavedStorage } from '../src/saved.ts'
import { erasOf, nextYear } from '../src/timeline/axis.ts'
import { bandsOf, columnOf, columnsOf, countInEra, eraOf, openingYear } from '../src/timeline/calm.ts'
import {
  CALM_VIEW, createTimelineView, parseTimelineView, pickableLanes, segmentInView, setsInView, shownLanes, universesInView, withLane, withoutSet,
  withSets,
} from '../src/timeline/view.ts'
import { segmentsFor, spanOf } from '../src/timeline/years.ts'
import { loadSplit } from './fixtures/split-data.ts'

const { core: db } = await loadSplit(join(import.meta.dirname, '..', 'data'))
const segments = listSegments(db)
const universes = listUniverses(db)

class MemoryStorage implements SavedStorage {
  items = new Map<string, string>()
  get length() {
    return this.items.size
  }
  key = (i: number) => [...this.items.keys()][i] ?? null
  getItem = (key: string) => this.items.get(key) ?? null
  setItem = (key: string, value: string) => {
    this.items.set(key, value)
  }
  removeItem = (key: string) => {
    this.items.delete(key)
  }
}
const lanes = pickableLanes(universes, segments)
const main = lanes[0]!.segments
const eras = erasOf(-5000, 2027)

const part = (id: string, start: number, end = start): Segment => ({
  ...segments[0]!,
  id,
  date: {
    kind: 'dated', approximate: false, asStated: null,
    start: { year: start, month: null, day: null }, end: { year: end, month: null, day: null },
  },
})

test('columns cover every year of an era once, and hold what is set in them', () => {
  for (const [i, era] of eras.entries()) {
    const columns = columnsOf(main, era, i === eras.length - 1)
    assert.equal(columns[0]!.from, era.from)
    columns.forEach((column, at) => {
      assert.deepEqual(column.segments, segmentsFor(main, column.from))
      assert.deepEqual(segmentsFor(main, column.from), segmentsFor(main, column.to))
      if (at > 0) assert.equal(column.from, nextYear(columns[at - 1]!.to))
    })
    assert.equal(nextYear(columns.at(-1)!.to), era.to)
  }
})

test('the dense era has a column for every year, even an empty one', () => {
  const columns = columnsOf(main, eras[4]!, true)
  assert.equal(columns.length, 2027 - 2008)
  assert.ok(columns.some(({ segments: here }) => here.length === 0))
})

test('a year after the present gets a column at the end of the last era, and no empty ones before it', () => {
  const columns = columnsOf([part('a', 2031), part('b', 2012)], eras[4]!, true)
  assert.deepEqual(columns.slice(-2).map(({ from, to }) => [from, to]), [[2026, 2026], [2031, 2031]])
  assert.equal(eraOf(eras, 2031), 4)
  assert.equal(columnOf(columns, 2031), columns.length - 1)
  assert.equal(countInEra([part('a', 2031)], eras[4]!, true), 1)
})

test('every dated segment is counted in at least one era', () => {
  for (const segment of main.filter(spanOf)) {
    assert.ok(eras.some((era, i) => countInEra([segment], era, i === eras.length - 1) === 1), segment.id)
  }
})

test('a segment in two columns or more is one band, and bands in a row never touch', () => {
  const many = [part('a', 2010, 2012), part('b', 2012, 2014), part('c', 2013, 2015), part('d', 2011), part('e', 2009, 2020)]
  const { bands, rows, left } = bandsOf(columnsOf(many, eras[4]!, true), 2)
  assert.equal(bands.length + left, 4)
  assert.equal(rows, 2)
  assert.equal(bands[0]!.segment.id, 'e')
  for (const one of bands) {
    for (const other of bands) assert.ok(one === other || one.row !== other.row || one.to < other.from || other.to < one.from)
  }
})

test('it opens on the first year from 2008 with something in it, and on 2008 when there is none', () => {
  const opens = openingYear(main, 2026)
  assert.ok(segmentsFor(main, opens).length > 0)
  for (let year = 2008; year < opens; year++) assert.equal(segmentsFor(main, year).length, 0)
  assert.equal(openingYear([part('a', 2008), part('b', 2012)], 2026), 2008)
  assert.equal(openingYear([part('a', 2005, 2009)], 2026), 2008)
  assert.equal(openingYear([], 2026), 2008)
})

test('the main universe is first and always shown, and every segment belongs to one lane', () => {
  assert.deepEqual(lanes[0]!.universes.map(({ id }) => id), ['universe-earth-616'])
  assert.equal(lanes.reduce((sum, lane) => sum + lane.segments.length, 0), segments.length)
  assert.deepEqual(shownLanes(lanes, CALM_VIEW), [lanes[0]])
  assert.deepEqual(shownLanes(lanes, { ...CALM_VIEW, universes: 'all' }), lanes)
})

test('lanes come and go one at a time, and ids this data doesn’t have are kept', () => {
  const [, second] = lanes
  const start = { ...CALM_VIEW, universes: ['universe-of-another-version'] }
  const added = withLane(start, lanes, second!, true)
  assert.deepEqual(shownLanes(lanes, added), [lanes[0], second])
  assert.deepEqual(withLane(added, lanes, second!, false), start)
  const allButOne = withLane({ ...CALM_VIEW, universes: 'all' }, lanes, second!, false)
  assert.deepEqual(shownLanes(lanes, allButOne), lanes.filter((lane) => lane !== second))
})

test('a saved view that makes no sense is refused', () => {
  assert.deepEqual(parseTimelineView({ universes: 'all', sets: [], everything: true }), { universes: 'all', sets: [], everything: true })
  assert.throws(() => parseTimelineView({ universes: 'some', sets: [], everything: true }), /list of universes/)
  assert.throws(() => parseTimelineView({ universes: [1], sets: [], everything: true }), /list of universes/)
  assert.throws(() => parseTimelineView({ universes: [], sets: [], everything: 'yes' }), /neither on nor off/)
  assert.throws(() => parseTimelineView({ universes: [], everything: false }), /canon sets/)
  assert.throws(() => parseTimelineView({ universes: [], sets: [3], everything: false }), /canon sets/)
})

test('a view saved by 0.9 (version 1) opens with no canon set added, showing what it always showed', () => {
  const storage = new MemoryStorage()
  storage.setItem('mcu-timeline:timeline', '{"version":1,"universes":["universe-tva"],"everything":false}')
  const view = createTimelineView(() => storage)
  assert.deepEqual(view.get().value, { universes: ['universe-tva'], sets: [], everything: false })
  assert.equal(view.get().problem, null)
  view.update((now) => withSets(now, ['canon-spider-verse'], []))
  assert.equal(storage.getItem('mcu-timeline:timeline'), '{"version":2,"universes":["universe-tva"],"sets":["canon-spider-verse"],"everything":false}')
})

test('only the MCU is in view at first; added sets bring their universes, and taking one away takes them too', () => {
  const sets = [
    { id: 'canon-mcu', name: 'MCU', description: '', on: true },
    { id: 'canon-spider-verse', name: 'Spider-Verse', description: '', on: false },
  ]
  const world = (id: string, canonSet: string, on: boolean) => ({ ...universes[0]!, id, canonSet, on })
  const all = [world('u-616', 'canon-mcu', true), world('u-1610', 'canon-spider-verse', false), world('u-65', 'canon-spider-verse', false)]
  const first = setsInView(sets, CALM_VIEW)
  assert.deepEqual([...first], ['canon-mcu'])
  assert.deepEqual(universesInView(all, first, CALM_VIEW).map(({ id }) => id), ['u-616'])
  const added = withSets(CALM_VIEW, ['canon-spider-verse'], all)
  assert.deepEqual(added.universes, ['u-1610', 'u-65'])
  assert.deepEqual(universesInView(all, setsInView(sets, added), added).map(({ id }) => id), ['u-616', 'u-1610', 'u-65'])
  assert.deepEqual(withoutSet(added, 'canon-spider-verse', all), CALM_VIEW)
  const ids = new Set(['u-616'])
  const inView = setsInView(sets, CALM_VIEW)
  assert.ok(segmentInView({ universeId: 'u-616', canonSet: 'canon-mcu', canonStatus: 'core' }, inView, ids))
  assert.ok(segmentInView({ universeId: 'u-616', canonSet: 'canon-marvel-tv', canonStatus: 'treated-as-mcu' }, inView, ids))
  assert.ok(!segmentInView({ universeId: 'u-616', canonSet: 'canon-mcu-tie-ins', canonStatus: 'disputed' }, inView, ids))
  assert.ok(!segmentInView({ universeId: 'u-1610', canonSet: 'canon-mcu', canonStatus: 'core' }, inView, ids))
})

test('with storage turned off, the view still works for as long as the page is open', () => {
  const view = createSaved({
    key: 'x', version: 2, empty: CALM_VIEW, parse: parseTimelineView,
    storage: (): SavedStorage => {
      throw new Error('storage is off')
    },
  })
  view.update((now) => ({ ...now, everything: true }))
  assert.equal(view.get().value.everything, true)
  assert.equal(view.get().stored, false)
})
