// How many parts each timeline view hides behind a "+N" at first, year by year: every era of the calm view and the Everything
// view on each of its scales, at each width, with the universes shown at first and with every one. tests/density.test.ts
// checks it; run this file to print the table: node tests/fixtures/hidden-parts.ts
import { join } from 'node:path'
import { listSegments, listUniverses, type Segment, type Universe } from '../../src/data/queries.ts'
import { eraAxis, erasOf, lensAxis, logAxis, nextYear, yearWidth, type Axis, type Era } from '../../src/timeline/axis.ts'
import { columnsOf, gatherByTitle, openRows, shareRows, stackOf } from '../../src/timeline/calm.ts'
import { buildLanes, type Lane } from '../../src/timeline/lanes.ts'
import { labelLimits, layOut } from '../../src/timeline/layout.ts'
import { CALM_VIEW, pickableLanes, segmentInView, setsInView, universesInView } from '../../src/timeline/view.ts'
import { spanOf } from '../../src/timeline/years.ts'
import { loadSplit } from './split-data.ts'

/** The window widths asked about, and the screen each is at 100%: src/size.ts. */
export const WIDTHS = [360, 768, 860, 1024, 1280, 1440, 1920]
const screenOf = (width: number) => (width <= 640 ? 'phone' : width <= 1023 ? 'tablet' : 'desktop')
/**
 * The Everything view's plot, in px of the design, at each desktop window width: read from the page's --plot in 0.11.4,
 * at 100%. Past 1,455 px the page stops growing. A touch screen opens zoomed so a year from 2008 is 44 px wide, whatever the
 * window. The test also tries every width between, so these only name the rows of the table.
 */
export const DESKTOP_PLOT: Record<number, number> = { 1024: 599, 1280: 855, 1440: 1015, 1920: 1030 }
export const touchPlot = (axis: Axis) => Math.round(44 / yearWidth(axis, 2008))

/** Roughly what the label font measures, which is all the packing needs. tests/timeline.test.ts uses the same. */
export const measure = (text: string) => text.length * 6.6

export type Choice = 'default' | 'every'
export type Row = { view: string; width: number; choice: Choice; hidden: number; worst: number; worstAt: number | null }

const START = -5000
export const PRESENT = 2026

export async function loadData() {
  const { core: db } = await loadSplit(join(import.meta.dirname, '..', '..', 'data'))
  const segments = listSegments(db)
  const universes = listUniverses(db)
  const inView = setsInView(db.catalog.canonSets, CALM_VIEW)
  const firstView = segments.filter((segment) =>
    segmentInView(segment, inView, new Set(universesInView(universes, inView, CALM_VIEW).map(({ id }) => id))))
  return { segments, universes, firstView }
}

/** The most hidden in any one year, and which, from a list of what is hidden. A range counts in every year it covers. */
function perYear(hidden: Segment[]): { worst: number; worstAt: number | null } {
  const counts = new Map<number, number>()
  for (const segment of hidden) {
    const span = spanOf(segment)
    if (!span) continue
    for (let year = span.start.year; year <= Math.min(span.end.year, PRESENT + 1); year = nextYear(year)) counts.set(year, (counts.get(year) ?? 0) + 1)
  }
  let worst = 0
  let worstAt: number | null = null
  for (const [year, count] of counts) if (count > worst) [worst, worstAt] = [count, year]
  return { worst, worstAt }
}

/**
 * The calm view's era: what each year hides, closed and open. Every year is counted as if it were the open one too, which
 * is more than the first view shows. On a phone it is a list of years, which never counts parts in a "+N".
 */
export function calmEra(lanes: Lane[], all: Segment[], era: Era, isLast: boolean) {
  const inside = all.filter(({ universeId }) => lanes.some((lane) => lane.universes.some(({ id }) => id === universeId)))
  const columns = columnsOf(inside, era, isLast)
  const alone = lanes.length === 1
  const inLane = (segments: Segment[], lane: Lane) => segments.filter(({ universeId }) => lane.universes.some(({ id }) => id === universeId))
  let hidden = 0
  let worst = 0
  let worstAt: number | null = null
  for (const column of columns) {
    const each = lanes.map((lane) => inLane(column.segments, lane))
    const closed = each.reduce((sum, segments) => sum + stackOf(segments, alone).hidden, 0)
    const shares = shareRows(each, openRows(each))
    const open = each.reduce((sum, segments, i) => sum + gatherByTitle(segments, shares[i]!).hidden, 0)
    hidden += closed
    const most = Math.max(closed, open)
    if (most > worst) [worst, worstAt] = [most, column.from]
  }
  return { hidden, worst, worstAt }
}

/** What the Everything view hides at one plot width. */
export function everything(segments: Segment[], universes: Universe[], axis: Axis, width: number, roomy: boolean) {
  const layout = layOut(buildLanes(universes, segments), axis, width, 52, measure, labelLimits(width, roomy))
  const hiddenParts = layout.lanes.flatMap((lane) => {
    if (lane.more.length === 0) return []
    const drawn = new Set(lane.marks.flatMap(({ segment, group }) => group ?? [segment]))
    return lane.lane.segments.filter((segment) => {
      const span = spanOf(segment)
      return span !== null && span.start.year < axis.end && !drawn.has(segment)
    })
  })
  return { hidden: hiddenParts.length, ...perYear(hiddenParts) }
}

export const AXES = {
  eras: eraAxis(START, PRESENT + 1),
  log: logAxis(START, PRESENT + 1),
  lens: lensAxis(START, PRESENT + 1, { from: 0.62, to: 0.92 }),
}

/** The whole table: every view, window width and choice of universes. */
export function table({ segments, universes, firstView }: Awaited<ReturnType<typeof loadData>>): Row[] {
  const rows: Row[] = []
  const eras = erasOf(START, PRESENT + 1)
  for (const choice of ['default', 'every'] as const) {
    const all = choice === 'default' ? firstView : segments
    const lanes = pickableLanes(universes, all)
    const shown = choice === 'default' ? lanes.slice(0, 1) : lanes
    for (const width of WIDTHS) {
      const screen = screenOf(width)
      eras.forEach((era, i) => {
        const found = screen === 'phone' ? { hidden: 0, worst: 0, worstAt: null } : calmEra(shown, all, era, i === eras.length - 1)
        rows.push({ view: `calm: ${era.shortName}`, width, choice, ...found })
      })
      for (const [name, axis] of Object.entries(AXES)) {
        // Smaller screens always use era breaks.
        if (screen !== 'desktop' && name !== 'eras') continue
        const plot = screen === 'desktop' ? DESKTOP_PLOT[width]! : touchPlot(axis)
        rows.push({ view: `everything: ${name}`, width, choice, ...everything(all, universes, axis, plot, screen === 'desktop') })
      }
    }
  }
  return rows
}

if (import.meta.main) {
  const rows = table(await loadData())
  const views = [...new Set(rows.map(({ view }) => view))]
  for (const choice of ['default', 'every'] as const) {
    console.log(`\n${choice === 'default' ? 'Universes shown at first' : 'Every universe and canon set'}: hidden in all / most in one year`)
    console.log(['view'.padEnd(22), ...WIDTHS.map((width) => String(width).padStart(9))].join(''))
    for (const view of views) {
      console.log([view.padEnd(22), ...WIDTHS.map((width) => {
        const row = rows.find((one) => one.view === view && one.width === width && one.choice === choice)
        return (row ? `${row.hidden}/${row.worst}` : '–').padStart(9)
      })].join(''))
    }
  }
}
