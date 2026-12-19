// Turns each lane's segments into shapes and packs them into rows, so nothing is drawn on top of anything else.
// Positions are fractions of the plot, so a zoom can stretch it without laying it out again.
import type { DateParts } from '../data/formatDate.ts'
import type { Placement, Segment } from '../data/queries.ts'
import { nextYear, type Axis } from './axis.ts'
import type { Lane } from './lanes.ts'
import { spanOf } from './years.ts'

// timeline.css repeats the sizes of the shapes.
export const ROW_HEIGHT = 26
export const MARK_HEIGHT = 22
/** Leaves room above and below the rows for the end of a crossover line. */
const LANE_PADDING = 20
/** Labels stop at the first; bare shapes may go on to the second before anything is counted in a "+N". */
const LABEL_ROWS = 8
const MAX_ROWS = 12
const DIAMOND_WIDTH = 20
const MIN_WIDTH = 22
/** Border and padding either side of a label inside a shape. */
const INSIDE_PADDING = 16
/** Gap and padding of a label beside a shape. */
const BESIDE_PADDING = 10
/** Clear space between neighbours in a row. */
const SPACING = 4
const MORE_WIDTH = 46
/** How far into the other lane a crossover line reaches. */
const LINE_END = 7

export type Mark = {
  segment: Segment
  shape: 'range' | 'single' | 'approximate'
  /** Edges of a range or approximate window. For a single year, both are its centre. */
  left: number
  right: number
  row: number
  label: 'inside' | 'right' | 'left' | 'none'
  text: string
  from: number
  to: number
}

/** Segments that found no free row, gathered into one "+N" chip. */
export type More = { from: number; to: number; count: number; x: number }

/** A lane's segments set after the present, gathered in the margin past the end of the axis. */
export type Beyond = { from: number; to: number; count: number; placement: Placement }

export type LaneLayout = {
  lane: Lane
  marks: Mark[]
  more: More[]
  beyond: Beyond | null
  rows: number
  top: number
  height: number
}

/** x is a fraction of the plot; from and to are pixels from its top. `from` is the segment's own lane. */
export type CrossoverLine = { id: string; x: number; from: number; to: number }

export type TimelineLayout = { lanes: LaneLayout[]; crossovers: CrossoverLine[]; height: number }

/** A point within a date's year: `part` 0 is the start of the year or of the month it names, 1 the end. */
function within(axis: Axis, { year, month }: DateParts, part: number): number {
  const left = axis.at(year)
  const share = month === null ? part : (month - 1 + part) / 12
  return left + (axis.at(nextYear(year)) - left) * share
}

/** Labels get longer as zooming in makes room. The full name is always in the year panel. */
export const longestLabel = (width: number) => (width < 1600 ? 160 : width < 4000 ? 240 : 400)

type Interval = [left: number, right: number]

/** Where crossover lines leave a lane, and where other lanes' lines pass through it, in pixels. */
type Lines = { down: Set<Segment>; through: number[] }

function layOutLane(
  lane: Lane, axis: Axis, width: number, measure: (text: string) => number, lines: Lines,
): Omit<LaneLayout, 'top'> {
  const rows: Interval[][] = Array.from({ length: MAX_ROWS }, () => [])
  const isFree = (row: number, left: number, right: number) =>
    !rows[row]!.some(([l, r]) => l < right + SPACING && left < r + SPACING)
  /** The first row with room. `line` is where a crossover drops from it, which needs the rows below clear too. */
  const claimRow = (left: number, right: number, line: number | null, last: number): number | null => {
    for (let row = 0; row < last; row++) {
      if (!isFree(row, left, right)) continue
      if (line !== null && rows.some((_, below) => below > row && !isFree(below, line, line))) continue
      rows[row]!.push([left, right])
      return row
    }
    return null
  }
  const crossesLine = (left: number, right: number) => lines.through.some((x) => left < x + SPACING && x - SPACING < right)

  const marks: Mark[] = []
  const leftOver: { from: number; to: number; x: number }[] = []
  let beyond = null as Beyond | null

  // Segments whose crossover drops to a lane below go last, so they can go under whatever else is in that year.
  const ordered = [
    ...lane.segments.filter((segment) => !lines.down.has(segment)),
    ...lane.segments.filter((segment) => lines.down.has(segment)),
  ]
  for (const segment of ordered) {
    const span = spanOf(segment)
    if (!span) continue
    const { start, end } = span
    if (start.year >= axis.end) {
      beyond = {
        from: Math.min(beyond?.from ?? start.year, start.year),
        to: Math.max(beyond?.to ?? start.year, start.year),
        count: (beyond?.count ?? 0) + 1,
        // Solid once anything in it is official: the chip only says that something is set then.
        placement: segment.placement === 'official' ? 'official' : (beyond?.placement ?? 'fan-placed'),
      }
      continue
    }

    const approximate = segment.date.kind === 'dated' && segment.date.approximate
    const shape = approximate ? 'approximate' : start.year === end.year ? 'single' : 'range'
    const continues = end.year >= axis.end
    const left = within(axis, start, shape === 'single' ? 0.5 : 0)
    const right = shape === 'single' ? left : continues ? 1 : within(axis, end, 1)

    // The shape's box in pixels. One too narrow to see is widened, and one at the right edge is pulled inside.
    const size = shape === 'single' ? DIAMOND_WIDTH : Math.max(MIN_WIDTH, (right - left) * width)
    const wanted = left * width - (shape === 'single' ? size / 2 : 0)
    const boxLeft = Math.max(0, Math.min(width - size, wanted))
    const boxRight = boxLeft + size

    const text = `${approximate ? '≈ ' : ''}${segment.name}${continues ? ' →' : ''}`
    const full = measure(text)
    const beside = Math.min(full, longestLabel(width)) + BESIDE_PADDING

    // With its label if a row has room, best of all clear of other lanes' crossover lines. Otherwise the bare shape.
    const bare = { label: 'none' as Mark['label'], left: boxLeft, right: boxRight }
    const labelled: (typeof bare)[] =
      shape !== 'single' && full + INSIDE_PADDING <= size
        ? [{ ...bare, label: 'inside' as const }]
        : [
            { label: 'right' as const, left: boxLeft, right: boxRight + beside },
            { label: 'left' as const, left: boxLeft - beside, right: boxRight },
          ].filter(({ left, right }) => left >= 0 && right <= width)
    const options = [
      ...labelled.filter(({ left, right }) => !crossesLine(left, right)),
      ...labelled.filter(({ left, right }) => crossesLine(left, right)),
      bare,
    ]
    let label = bare.label
    let row: number | null = null
    for (const line of lines.down.has(segment) ? [left * width, null] : [null]) {
      for (const option of options) {
        row = claimRow(option.left, option.right, line, option === bare ? MAX_ROWS : LABEL_ROWS)
        label = option.label
        if (row !== null) break
      }
      if (row !== null) break
    }
    if (row === null) leftOver.push({ from: start.year, to: end.year, x: (boxLeft + boxRight) / 2 })
    else marks.push({ segment, shape, left, right, row, label, text, from: start.year, to: end.year })
  }

  const more: (More & { edge: number })[] = []
  for (const { from, to, x } of leftOver.sort((a, b) => a.x - b.x)) {
    const last = more.at(-1)
    if (last && x - MORE_WIDTH / 2 < last.edge) {
      last.count++
      last.from = Math.min(last.from, from)
      last.to = Math.max(last.to, to)
    } else {
      const centre = Math.max(MORE_WIDTH / 2, Math.min(width - MORE_WIDTH / 2, x))
      more.push({ from, to, count: 1, x: centre / width, edge: centre + MORE_WIDTH / 2 + SPACING })
    }
  }

  const used = rows.findLastIndex((row) => row.length > 0) + 1
  const rowCount = Math.max(1, used) + (more.length > 0 ? 1 : 0)
  return {
    lane,
    marks,
    more,
    beyond,
    rows: rowCount,
    height: rowCount * ROW_HEIGHT + LANE_PADDING,
  }
}

/** Top of a row inside its lane. A lane with room to spare keeps its rows centred. */
export const rowTop = ({ rows, height }: { rows: number; height: number }, row: number) =>
  (height - rows * ROW_HEIGHT) / 2 + row * ROW_HEIGHT + (ROW_HEIGHT - MARK_HEIGHT) / 2

export function layOut(
  lanes: Lane[], axis: Axis, width: number, minimumHeight: number, measure: (text: string) => number,
): TimelineLayout {
  const indexOf = new Map(lanes.flatMap((lane, i) => lane.universes.map(({ id }) => [id, i] as const)))
  const lines: Lines[] = lanes.map(() => ({ down: new Set(), through: [] }))
  lanes.forEach((lane, home) => {
    for (const segment of lane.segments) {
      const span = spanOf(segment)
      if (!span || span.start.year >= axis.end) continue
      for (const { universeId } of segment.crossovers) {
        const other = indexOf.get(universeId) ?? home
        if (other > home) lines[home]!.down.add(segment)
        const x = within(axis, span.start, span.start.year === span.end.year ? 0.5 : 0) * width
        for (let i = Math.min(home, other) + 1; i < Math.max(home, other); i++) lines[i]!.through.push(x)
      }
    }
  })

  let height = 0
  const laid = lanes.map((lane, i) => {
    const layout = layOutLane(lane, axis, width, measure, lines[i]!)
    const placed = { ...layout, top: height, height: Math.max(minimumHeight, layout.height) }
    height += placed.height
    return placed
  })

  const byUniverse = new Map(laid.flatMap((layout) => layout.lane.universes.map(({ id }) => [id, layout] as const)))
  const crossovers = laid.flatMap((home) =>
    home.marks.flatMap((mark) =>
      mark.segment.crossovers.flatMap(({ universeId }) => {
        const other = byUniverse.get(universeId)
        if (!other || other === home) return []
        return {
          id: `${mark.segment.id}>${universeId}`,
          x: mark.left,
          from: home.top + rowTop(home, mark.row) + MARK_HEIGHT / 2,
          // Just inside the near edge of the other lane, clear of what is drawn there.
          to: other.top > home.top ? other.top + LINE_END : other.top + other.height - LINE_END,
        }
      }),
    ),
  )
  return { lanes: laid, crossovers, height }
}
