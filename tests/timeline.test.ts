import assert from 'node:assert/strict'
import { join } from 'node:path'
import { test } from 'node:test'
import { formatPrecision, formatYears, type SegmentDate } from '../src/data/formatDate.ts'
import { listSegments, listUniverses, type Segment } from '../src/data/queries.ts'
import { eraAxis, lensAxis, logAxis, nextYear, previousYear, ticksFor, yearAt, yearWidth } from '../src/timeline/axis.ts'
import { buildLanes, DESIGN_LANES } from '../src/timeline/lanes.ts'
import { groupWidth, labelLimits, layOut, rowTop } from '../src/timeline/layout.ts'
import { countLabel, edgeYears, nearestYear, relationTo, segmentsFor, spineRows, stepYear, yearContents } from '../src/timeline/years.ts'
import { syntheticSegments } from './fixtures/synthetic-segments.ts'
import { CALM_VIEW, segmentInView, setsInView, universesInView } from '../src/timeline/view.ts'
import { loadSplit } from './fixtures/split-data.ts'

const { core: db } = await loadSplit(join(import.meta.dirname, '..', 'data'))
const segments = listSegments(db)
const universes = listUniverses(db)
/** What the timeline draws before anyone adds a canon set: the MCU, and what Marvel counts as MCU. */
const inView = setsInView(db.catalog.canonSets, CALM_VIEW)
const firstView = segments.filter((segment) =>
  segmentInView(segment, inView, new Set(universesInView(universes, inView, CALM_VIEW).map(({ id }) => id))))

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
  assert.deepEqual(lanes.map(({ code }) => code), ['616', 'LOKI', 'BR', '10005', '838', 'OTHER', '∞', 'RAIMI', 'WEBB', 'SONY', 'SV', 'C616', '?'])
  assert.equal(lanes.reduce((sum, lane) => sum + lane.segments.length, 0), segments.length)
  const unknown = buildLanes([...universes, { ...universes[0]!, id: 'universe-new', name: 'Some New Place', description: 'A test' }], segments)
  assert.ok(unknown.some(({ code, token }) => code === 'SNP' && token === '--ink'))
})

test('a year holds what covers it, and entries with no year are in none', () => {
  assert.deepEqual(segmentsFor(firstView, 2024).map(({ id }) => id).sort(), [
    'film-black-panther-wakanda-forever-2022/illness', 'film-black-widow-2021/grave', 'film-deadpool-and-wolverine-2024/wades-world',
    ...['clea', 'corpse', 'dreamwalk', 'gargantos', 'illuminati', 'illuminati-fall', 'kamar-taj', 'orchard', 'pizza-poppa', 'ruined-world', 'sara', 'third-eye', 'wedding', 'wundagore']
      .map((part) => `film-doctor-strange-in-the-multiverse-of-madness-2022/${part}`),
    'film-eternals-2021/ebony-blade', 'film-eternals-2021/emergence', 'film-eternals-2021/eros',
    ...['beacon', 'bus', 'compound', 'macau', 'new-leader', 'ta-lo'].map((part) => `film-shang-chi-and-the-legend-of-the-ten-rings-2021/${part}`),
    ...['beck', 'berlin', 'home', 'ixtenco', 'jameson', 'london', 'prague', 'school', 'skrulls', 'venice'].map((part) => `film-spider-man-far-from-home-2019/${part}`),
    ...['alone', 'bridge', 'cells', 'cures', 'forgotten', 'may', 'mirror', 'mit', 'osborn', 'research-site', 'spell', 'statue', 'three-peters', 'unmasked', 'venom']
      .map((part) => `film-spider-man-no-way-home-2021/${part}`),
  ])
  assert.equal(segmentsFor(segments, 2024).length, 5 + 6 + 10 + 15 + 14 + 1 + 6, 'and the six Daily Bugle videos, once tie-ins are added')
  assert.equal(segmentsFor(segments, 1997).length, 0)
  assert.equal(segmentsFor(segments, 'outside-time').length, 3 + 2)
  // Then the founding of Wakanda, thousands of years ago, which Black Panther gives no year, and the accident that kills
  // Ava Starr's parents, which Ant-Man and the Wasp doesn't date either.
  assert.equal(segmentsFor(segments, 'undated').length, 2 + 2 + 1 + 1 + 1 + 1)
  assert.deepEqual(segmentsFor(segments, 'sliding').map(({ id }) => id), ['comic-amazing-fantasy-1962-15/spider-man'])
  assert.equal(segmentsFor(firstView, 'sliding').length + segmentsFor(firstView, 'undated').length, 6)
  // Endgame's 2023 is now nearer 2021 than Infinity War's 2018.
  assert.equal(nearestYear(edgeYears(segments), 2021), 2023)
})

test('a count of nothing is a word, because a slashed zero reads as a 6', () => {
  assert.equal(countLabel(0), 'No segments')
  assert.equal(yearContents(segments, universes, 1997).summary, 'No segments')
  assert.doesNotMatch(yearContents(segments, universes, 1997).summary, /\d/)
  assert.equal(countLabel(1), '1 segment')
})

test('for every year, the count in the header is the number of rows in the list', () => {
  for (const all of [segments, syntheticSegments(segments[0]!, universes, 300)]) {
    const edges = edgeYears(all)
    // Every year the panel can be stepped to, one at a time, as ← and → do it.
    const years: number[] = []
    for (let year: number | null = -5000; year !== null; year = stepYear(year, 1, -5000, 2026, edges)) years.push(year)
    for (const selection of [...years, 'outside-time', 'undated'] as const) {
      const { groups, total, summary } = yearContents(all, universes, selection)
      const rows = groups.flatMap(({ items }) => items)
      assert.equal(total, rows.length)
      assert.equal(Number.parseInt(summary.replace(/^No /, '0 ')), rows.length, `${selection}: ${summary}`)
      assert.deepEqual(rows.map(({ segment }) => segment.id).sort(), segmentsFor(all, selection).map(({ id }) => id).sort())
    }
  }
})

test('the phone’s rows count the same segments as the panel they open', () => {
  for (const [from, to] of [[-5000, 1], [1, 1900], [1900, 2000], [2000, 2008], [2008, 2027]] as const) {
    for (const row of spineRows(segments, from, to)) {
      assert.equal(row.segments.length, yearContents(segments, universes, row.from).total, `${row.from}`)
    }
  }
})

test('a range is in every year it covers, marked as continuing after its first', () => {
  const wartime = segments.find(({ id }) => id === 'film-captain-america-the-first-avenger-2011/wartime')!
  for (const year of [1943, 1944, 1945]) assert.ok(segmentsFor(segments, year).includes(wartime), `${year}`)
  for (const year of [1942, 1946]) assert.ok(!segmentsFor(segments, year).includes(wartime), `${year}`)
  assert.deepEqual([1943, 1944, 1945].map((year) => relationTo(wartime, year)), ['here', 'continuing', 'continuing'])
  assert.equal(yearContents(segments, universes, 1944).summary, '1 segment · 1 continuing')
  assert.equal(yearContents(segments, universes, 1945).summary, '4 segments · 1 continuing · 1 possible')
})

test('an approximate window says possible, never continuing, in every year it spans', () => {
  // 2015 also has the window from 2015 to 2018 when Groot is a teenager. 2014 has Endgame's three trips there. Shang-Chi's mission is placed about 2014, a single year, so it isn't a window.
  for (const [year, all, possible] of [[2014, 30, 1], [2015, 19, 2]] as const) {
    assert.equal(yearContents(segments, universes, year).summary, `${all} segments · ${possible} possible`)
  }
  // Approximate, but within one year.
  assert.equal(yearContents(segments, universes, 2011).summary, '2 segments')
})

test('a span of years reads the same way everywhere', () => {
  assert.deepEqual(
    [formatYears(1943, 1945), formatYears(-575, -525), formatYears(-20, 4), formatYears(2012, 2012)],
    ['1943–1945', '575–525 BCE', '20 BCE–4 CE', '2012'],
  )
})

test('the year spine covers an era without gaps, and one long run is one row', () => {
  const rows = spineRows(segments, -5000, 1)
  assert.deepEqual(rows.map(({ from, to, segments }) => [from, to, segments.length]), [
    [-5000, -5000, 1], [-4999, -2989, 0], [-2988, -2988, 1], [-2987, -576, 0], [-575, -525, 1], [-524, -1, 0],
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

/** Roughly what the label font measures, which is all the packing needs. */
const measure = (text: string) => text.length * 6.6

function checkLayout(all: Segment[], axis: typeof axes.eras, width: number, roomy = true) {
  const lanes = buildLanes(universes, all)
  const layout = layOut(lanes, axis, width, 52, measure, labelLimits(width, roomy))
  for (const lane of layout.lanes) {
    const rows = new Map<number, [number, number][]>()
    for (const mark of lane.marks) {
      const span = (mark.right - mark.left) * width
      const centred = mark.shape === 'single' || mark.shape === 'short-range' || mark.shape === 'group'
      const size = mark.shape === 'group' ? groupWidth(mark.group!.length, measure)
        : mark.shape === 'single' ? 20 : mark.shape === 'short-range' ? Math.max(5, span) + 3 : Math.max(22, span)
      const wanted = centred ? ((mark.left + mark.right) * width - size) / 2 : mark.left * width
      const left = Math.max(0, Math.min(width - size, wanted))
      const label = mark.labelWidth + 10
      if (mark.shape === 'range') assert.ok(span >= 44, `${mark.segment.id} is a bar too narrow to read as a range`)
      if (mark.shape === 'short-range') {
        assert.ok(mark.label !== 'none' && mark.text.startsWith(formatYears(mark.from, mark.to)), `${mark.segment.id} has lost its years`)
      }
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
    const shown = lane.marks.reduce((sum, { group }) => sum + (group?.length ?? 1), 0) + lane.more.reduce((sum, { count }) => sum + count, 0) +
      (lane.beyond?.count ?? 0)
    const dated = lane.lane.segments.filter(({ date }) => date.kind === 'dated').length
    assert.equal(shown, dated, 'every dated segment is drawn or counted')
    const drawn = lane.marks.flatMap(({ segment, group }) => group ?? [segment])
    assert.equal(new Set(drawn).size, drawn.length, 'no segment is drawn twice')
    for (const { group, shape, from, to } of lane.marks) {
      if (!group) continue
      assert.ok(group.length > 1 && group.every(({ titleId }) => titleId === group[0]!.titleId), 'a group is two or more parts of one title')
      assert.ok(group.every(({ crossovers }) => crossovers.length === 0), 'a part with a crossover line is drawn by itself')
      assert.equal(shape === 'group', from === to && group.every(({ date }) => date.kind === 'dated' && !date.approximate), 'a group in one exact year is a count')
      if (group.some(({ date }) => date.kind === 'dated' && date.approximate)) assert.equal(shape, 'approximate', 'a group with an approximate part looks approximate')
    }
  }
  return layout
}

for (const [name, axis] of Object.entries(axes)) {
  for (const width of [300, 1030, 6000]) {
    test(`no overlaps: ${name} at ${width}px, with the real data and with 3,000 synthetic segments`, () => {
      checkLayout(segments, axis, width)
      checkLayout(syntheticSegments(segments[0]!, universes, 3000), axis, width)
      checkLayout(segments, axis, width, false)
      checkLayout(syntheticSegments(segments[0]!, universes, 3000), axis, width, false)
    })
  }
}

// What is drawn at first. A stretch of a few years with more than ten parts in it can count some of them in a "+N", and
// nothing else does: 2010, or the end of the war, where a year is only 3 px wide.
// The log scale squeezes all the years since 2008 into a few pixels, so there it is the stretch that is full.
test('at desktop width a real segment is only hidden behind a "+N" in a very full stretch', () => {
  for (const axis of [axes.eras, axes.lens]) {
    for (const { from, to, count } of checkLayout(firstView, axis, 1030).lanes.flatMap(({ more }) => more)) {
      const years = Array.from({ length: to - from + 7 }, (_, i) => segmentsFor(firstView, from - 3 + i).length)
      assert.ok(years.reduce((a, b) => a + b) > 10, `${count} hidden from ${from} to ${to}, near ${years}`)
    }
  }
})

// At first, names in a busy stretch are cut short to fit. Zooming in gives each its room, except where many share one year.
test('zoomed all the way in, every real segment has its label, and none is cut short', () => {
  const { lanes } = checkLayout(firstView, axes.eras, 1030 * 32)
  for (const { marks } of lanes) {
    for (const { segment, label, text, labelWidth } of marks) {
      assert.ok(label !== 'none' && measure(text) <= labelWidth, segment.id)
    }
  }
})

test('a single year left over alone is drawn in the row of the "+N" chips, as itself', () => {
  for (const width of [1030, 2060]) {
    const { lanes } = checkLayout(firstView, axes.eras, width)
    for (const { more } of lanes) assert.ok(more.every(({ count, from, to }) => count > 1 || from !== to))
  }
})

// 0.11.2 hid 93 parts at 1440 px with every universe shown. A crowded year now draws a title's parts as one mark instead.
test('at desktop width, with every universe shown, nothing in the real data is counted in a "+N" at first', () => {
  for (const width of [944, 1030, 1500]) {
    for (const { lane, more } of checkLayout(segments, axes.eras, width).lanes) {
      assert.deepEqual(more, [], `${lane.name} at ${width}px`)
    }
  }
})

test('parts are grouped only where a lane would otherwise count some in a "+N"', () => {
  // Zoomed in, each has room, so none is grouped.
  for (const { marks } of checkLayout(segments, axes.eras, 1030 * 32).lanes) assert.ok(marks.every(({ group }) => group === null))
  // A lane with room to spare draws each part by itself.
  const quiet = segments.filter(({ titleId }) => titleId === 'film-iron-man-2008')
  for (const { marks } of checkLayout(quiet, axes.eras, 1030).lanes) assert.ok(marks.every(({ group }) => group === null))
})
