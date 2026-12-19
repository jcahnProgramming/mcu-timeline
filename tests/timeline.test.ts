import assert from 'node:assert/strict'
import { join } from 'node:path'
import { test } from 'node:test'
import initSqlJs from 'sql.js'
import { loadDataset } from '../scripts/lib/validate.ts'
import { createDatabase } from '../scripts/lib/write-db.ts'
import { formatPrecision, type SegmentDate } from '../src/data/formatDate.ts'
import { listSegments, listUniverses, recapsForWatchable, type Segment } from '../src/data/queries.ts'
import { eraAxis, lensAxis, logAxis, nextYear, previousYear, ticksFor, yearAt, yearWidth } from '../src/timeline/axis.ts'
import { buildLanes, DESIGN_LANES } from '../src/timeline/lanes.ts'
import { layOut, longestLabel, rowTop } from '../src/timeline/layout.ts'
import { edgeYears, nearestYear, segmentsFor, spineRows, stepYear } from '../src/timeline/years.ts'
import { syntheticSegments } from './fixtures/synthetic-segments.ts'

const SQL = await initSqlJs()
const db = new SQL.Database(await createDatabase(loadDataset(join(import.meta.dirname, '..', 'data'))))
const segments = listSegments(db)
const universes = listUniverses(db)

/** The formula in design/README.md §1, on a 1000 px plot. */
const readme = (y: number) =>
  y < 1 ? ((y + 5000) / 5000) * 60
  : y < 1900 ? 60 + ((y - 1) / 1899) * 50
  : y < 2000 ? 110 + ((y - 1900) / 100) * 280
  : y < 2008 ? 390 + ((y - 2000) / 8) * 90
  : 480 + ((y - 2008) / 19) * 520

const axes = {
  eras: eraAxis(-5000, 2027),
  log: logAxis(-5000, 2027),
  lens: lensAxis(-5000, 2027, { from: 0.6, to: 0.9 }),
  'lens at the start': lensAxis(-5000, 2027, { from: 0, to: 0.3 }),
  'lens at the end': lensAxis(-5000, 2027, { from: 0.7, to: 1 }),
}

test('the era axis is the one in the design', () => {
  for (const year of [-5000, -575, -1, 1, 400, 1899, 1900, 1945, 1999, 2000, 2007, 2008, 2024, 2026, 2027]) {
    assert.ok(Math.abs(axes.eras.at(year) * 1000 - readme(year)) < 1e-9, `${year}`)
  }
})

for (const [name, axis] of Object.entries(axes)) {
  test(`${name}: years stay in order, each has some width, and a position finds its own year`, () => {
    assert.equal(axis.at(-5000), 0)
    assert.ok(Math.abs(axis.at(2027) - 1) < 1e-9)
    for (let year = -5000; year < 2027; year = nextYear(year)) {
      assert.ok(yearWidth(axis, year) > 0, `${year} has no width`)
      assert.equal(yearAt(axis, axis.at(year) + yearWidth(axis, year) / 2), year)
    }
  })

  test(`${name}: tick labels never touch, and none says year 0 or a negative year`, () => {
    for (const width of [300, 1030, 8000]) {
      const ticks = ticksFor(axis, width)
      assert.ok(ticks.length >= 3)
      ticks.forEach(({ year, label, x }, i) => {
        assert.notEqual(year, 0)
        assert.ok(!label.startsWith('-'))
        const next = ticks[i + 1]
        if (next) assert.ok((next.x - x) * width > 29, `${label} and ${next.label} at ${width}`)
      })
    }
  })
}

test('there is no year 0 to step on', () => {
  assert.equal(nextYear(-1), 1)
  assert.equal(previousYear(1), -1)
})

test('stepping stops at both ends, and jumps over the empty stretch after the present', () => {
  const edges = [-5000, 2024, 2029, 2077]
  assert.equal(stepYear(-5000, -1, -5000, 2026, edges), null)
  assert.equal(stepYear(2012, 1, -5000, 2026, edges), 2013)
  assert.equal(stepYear(2026, 1, -5000, 2026, edges), 2029)
  assert.equal(stepYear(2029, 1, -5000, 2026, edges), 2077)
  assert.equal(stepYear(2077, 1, -5000, 2026, edges), null)
  assert.equal(stepYear(2077, -1, -5000, 2026, edges), 2029)
  assert.equal(stepYear(2029, -1, -5000, 2026, edges), 2026)
  assert.equal(stepYear(2026, 1, -5000, 2026, [2024]), null)
})

test('every universe in the data has a lane in the design', () => {
  const mapped = DESIGN_LANES.flatMap((lane) => lane.universes)
  assert.deepEqual(universes.map(({ id }) => id).filter((id) => !mapped.includes(id)), [])
})

test('lanes follow the data, and every segment is in exactly one', () => {
  const lanes = buildLanes(universes, segments)
  assert.deepEqual(lanes.map(({ code }) => code), ['616', 'LOKI', '10005', '∞', '?'])
  assert.equal(lanes.reduce((sum, lane) => sum + lane.segments.length, 0), segments.length)
  const unknown = buildLanes([...universes, { id: 'universe-new', name: 'Some New Place', kind: 'universe' }], segments)
  assert.ok(unknown.some(({ code, token }) => code === 'SNP' && token === '--ink'))
})

test('a year holds what covers it, and entries with no year are in none', () => {
  assert.deepEqual(segmentsFor(segments, 2024).map(({ id }) => id).sort(), [
    'film-deadpool-and-wolverine-2024/wades-world', 'film-eternals-2021/emergence',
  ])
  assert.equal(segmentsFor(segments, 2010).length, 0)
  assert.equal(segmentsFor(segments, 'outside-time').length, 3)
  assert.equal(segmentsFor(segments, 'undated').length, 1)
  assert.equal(nearestYear(edgeYears(segments), 2021), 2018)
})

test('the year spine covers an era without gaps, and one long run is one row', () => {
  const rows = spineRows(segments, -5000, 1)
  assert.deepEqual(rows.map(({ from, to, segments }) => [from, to, segments.length]), [
    [-5000, -5000, 1], [-4999, -576, 0], [-575, -525, 1], [-524, -1, 0],
  ])
  const recent = spineRows(segments, 2008, 2027)
  assert.equal(recent[0]!.from, 2008)
  assert.equal(recent.at(-1)!.to, 2026)
  recent.forEach((row, i) => i > 0 && assert.equal(row.from, nextYear(recent[i - 1]!.to)))
})

test('precision says how exact a date is', () => {
  const date = (start: [number, number | null], end = start, approximate = false): SegmentDate => ({
    kind: 'dated', approximate, asStated: null,
    start: { year: start[0], month: start[1], day: null }, end: { year: end[0], month: end[1], day: null },
  })
  assert.equal(formatPrecision(date([1995, null])), 'to the year')
  assert.equal(formatPrecision(date([1942, 3])), 'to the month')
  assert.equal(formatPrecision(date([1943, 6], [1945, 3])), 'month range')
  assert.equal(formatPrecision(date([2014, null], [2015, null], true)), 'approximate')
  assert.equal(formatPrecision({ kind: 'undated' }), null)
})

test('the data has no recaps yet, and asking for one finds none', () => {
  assert.deepEqual(recapsForWatchable(db, 'series-loki/s01/e01'), [])
})

/** Roughly what the label font measures, which is all the packing needs. */
const measure = (text: string) => text.length * 6.6

function checkLayout(all: Segment[], axis: typeof axes.eras, width: number) {
  const lanes = buildLanes(universes, all)
  const layout = layOut(lanes, axis, width, 52, measure)
  for (const lane of layout.lanes) {
    const rows = new Map<number, [number, number][]>()
    for (const mark of lane.marks) {
      const size = mark.shape === 'single' ? 20 : Math.max(22, (mark.right - mark.left) * width)
      const left = Math.max(0, Math.min(width - size, mark.left * width - (mark.shape === 'single' ? 10 : 0)))
      const label = Math.min(measure(mark.text), longestLabel(width)) + 10
      const box: [number, number] = [
        left - (mark.label === 'left' ? label : 0), left + size + (mark.label === 'right' ? label : 0),
      ]
      assert.ok(box[0] >= -0.01 && box[1] <= width + 0.01, `${mark.segment.id} runs off the plot`)
      assert.ok(rowTop(lane, mark.row) + 22 <= lane.height, `${mark.segment.id} runs out of its lane`)
      rows.set(mark.row, [...(rows.get(mark.row) ?? []), box])
    }
    for (const boxes of rows.values()) {
      boxes.sort((a, b) => a[0] - b[0]).forEach((box, i) => i > 0 && assert.ok(boxes[i - 1]![1] <= box[0], 'two marks overlap'))
    }
    const shown = lane.marks.length + lane.more.reduce((sum, { count }) => sum + count, 0) + (lane.beyond?.count ?? 0)
    const dated = lane.lane.segments.filter(({ date }) => date.kind === 'dated').length
    assert.equal(shown, dated, 'every dated segment is drawn or counted')
  }
  return layout
}

for (const [name, axis] of Object.entries(axes)) {
  for (const width of [300, 1030, 6000]) {
    test(`no overlaps: ${name} at ${width}px, with the real data and with 3,000 synthetic segments`, () => {
      checkLayout(segments, axis, width)
      checkLayout(syntheticSegments(segments[0]!, universes, 3000), axis, width)
    })
  }
}

test('at desktop width every real segment is drawn, none hidden behind a "+N"', () => {
  for (const axis of [axes.eras, axes.log, axes.lens]) {
    assert.ok(checkLayout(segments, axis, 1030).lanes.every(({ more }) => more.length === 0))
  }
})
