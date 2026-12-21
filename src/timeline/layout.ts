// Turns each lane's segments into shapes and packs them into rows, so nothing is drawn on top of anything else.
// Positions are fractions of the plot, so a zoom can stretch it without laying it out again.
import { formatYears, type DateParts } from '../data/formatDate.ts'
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
const MAX_ROWS = 16
/**
 * A lane where every shape gets its label may be taller than that: then none is waiting for the room. The parts of one year
 * need a row each, however far you zoom in, so a lane whose busiest year has more than this may have a row for each, and a
 * few to spare for the years either side. 2016 alone has 25.
 */
const ALL_LABELLED_ROWS = 20
const SPARE_ROWS = 4

/** The most segments in any one year of the lane, counting a range or window in every year it covers. */
function busiestYear(segments: Segment[]): number {
  const counts = new Map<number, number>()
  for (const segment of segments) {
    const span = spanOf(segment)
    if (!span) continue
    // A long range shares each year with others, but only its own row: one count is enough past a few years.
    const last = Math.min(span.end.year, span.start.year + 10)
    for (let year = span.start.year; year <= last; year = nextYear(year)) counts.set(year, (counts.get(year) ?? 0) + 1)
  }
  return Math.max(0, ...counts.values())
}
const DIAMOND_WIDTH = 20
const MIN_WIDTH = 22
/**
 * A range narrower than this would look like a single year. It is drawn to scale as two end caps instead, always with
 * its years beside it.
 */
const BAR_WIDTH = 44
/** Between the middles of the end caps of the shortest ranges, so both can be seen. */
const CAPS_WIDTH = 5
const CAP = 3
/** Border and padding either side of a label inside a shape. */
const INSIDE_PADDING = 20
/** Gap and padding of a label beside a shape. */
const BESIDE_PADDING = 10
/** Clear space between neighbours in a row. */
const SPACING = 4
const MORE_WIDTH = 46
/** How far into the other lane a crossover line reaches. */
const LINE_END = 7

export type Mark = {
  segment: Segment
  shape: 'range' | 'short-range' | 'single' | 'approximate'
  /** Edges of a range or approximate window. For a single year, both are its centre. */
  left: number
  right: number
  row: number
  label: 'inside' | 'right' | 'left' | 'none'
  text: string
  /** Width of a label beside the shape, in pixels. Narrower than the text when that is cut short. */
  labelWidth: number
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

/** x is a fraction of the plot; from and to are pixels from its top. `from` is the segment's own lane. `years` are its own. */
export type CrossoverLine = { id: string; x: number; from: number; to: number; years: { from: number; to: number } }

export type TimelineLayout = { lanes: LaneLayout[]; crossovers: CrossoverLine[]; height: number }

/** A point within a date's year: `part` 0 is the start of the year or of the month it names, 1 the end. */
function within(axis: Axis, { year, month }: DateParts, part: number): number {
  const left = axis.at(year)
  const share = month === null ? part : (month - 1 + part) / 12
  return left + (axis.at(nextYear(year)) - left) * share
}

/**
 * How long labels may get, longest first. A lane uses the first that leaves every shape with a label, so it only starts
 * cutting names short when it runs out of rows. Those then grow into any space left beside them. A small screen can't
 * show a long one whole, so it has one size. The full name is always in the year panel.
 */
export const labelLimits = (width: number, roomy: boolean): number[] =>
  roomy ? [440, 240, 160] : [width < 1600 ? 160 : width < 4000 ? 240 : 400]

/** One way to draw a segment, and the space it takes. */
type Option = { label: Mark['label']; text: string; left: number; right: number }

type Interval = [left: number, right: number]

/** Where crossover lines leave a lane, and where other lanes' lines pass through it, in pixels. */
type Lines = { down: Set<Segment>; through: number[] }

function layOutLane(
  lane: Lane, axis: Axis, width: number, measure: (text: string) => number, lines: Lines, limit: number,
): Omit<LaneLayout, 'top'>
/** With `labelAll`, null as soon as one shape would have to go without its label. */
function layOutLane(
  lane: Lane, axis: Axis, width: number, measure: (text: string) => number, lines: Lines, limit: number, labelAll: boolean,
): Omit<LaneLayout, 'top'> | null
function layOutLane(
  lane: Lane, axis: Axis, width: number, measure: (text: string) => number, lines: Lines, limit: number, labelAll = false,
): Omit<LaneLayout, 'top'> | null {
  const allLabelled = Math.max(ALL_LABELLED_ROWS, busiestYear(lane.segments) + SPARE_ROWS)
  const rows: Interval[][] = Array.from({ length: labelAll ? allLabelled : MAX_ROWS }, () => [])
  const isFree = (row: number, left: number, right: number) =>
    !rows[row]!.some(([l, r]) => l < right + SPACING && left < r + SPACING)
  /** Crossover lines that have been promised a clear way down from a row. */
  const drops: { x: number; row: number }[] = []
  /** The first row with room. `line` is where a crossover drops from it, which needs the rows below clear too. */
  const claimRow = (left: number, right: number, line: number | null, last: number): number | null => {
    for (let row = 0; row < last; row++) {
      if (!isFree(row, left, right)) continue
      if (line !== null && rows.some((_, below) => below > row && !isFree(below, line, line))) continue
      rows[row]!.push([left, right])
      if (line !== null) drops.push({ x: line, row })
      return row
    }
    return null
  }
  const crossesLine = (left: number, right: number) => lines.through.some((x) => left < x + SPACING && x - SPACING < right)

  const marks: Mark[] = []
  const cut: { mark: Mark; box: Interval; full: number }[] = []
  const leftOver: { from: number; to: number; x: number; mark: Omit<Mark, 'row'> }[] = []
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
    const single = !approximate && start.year === end.year
    const continues = end.year >= axis.end
    const left = within(axis, start, single ? 0.5 : 0)
    const right = single ? left : continues ? 1 : within(axis, end, 1)
    const shape = approximate ? 'approximate' : single ? 'single' : (right - left) * width < BAR_WIDTH ? 'short-range' : 'range'

    // The shape's box in pixels. One too narrow to see is widened, and one at the right edge is pulled inside.
    const size = shape === 'single' ? DIAMOND_WIDTH
      : shape === 'short-range' ? Math.max(CAPS_WIDTH, (right - left) * width) + CAP
      : Math.max(MIN_WIDTH, (right - left) * width)
    const wanted = shape === 'single' || shape === 'short-range' ? ((left + right) * width - size) / 2 : left * width
    const boxLeft = Math.max(0, Math.min(width - size, wanted))
    const boxRight = boxLeft + size

    const years = formatYears(start.year, end.year)
    const text = `${shape === 'short-range' ? `${years} · ` : ''}${approximate ? '≈ ' : ''}${segment.name}${continues ? ' →' : ''}`
    const whole = measure(text)
    const beside = Math.min(whole, limit) + BESIDE_PADDING

    // With its label if a row has room, best of all clear of other lanes' crossover lines. Otherwise the bare shape.
    const box = { text, left: boxLeft, right: boxRight }
    const besideBox = (text: string, room: number) =>
      [
        { text, label: 'right' as const, left: boxLeft, right: boxRight + room },
        { text, label: 'left' as const, left: boxLeft - room, right: boxRight },
      ].filter(({ left, right }) => left >= 0 && right <= width)
    const labelled: Option[] =
      (shape === 'range' || shape === 'approximate') && whole + INSIDE_PADDING <= size
        ? [{ ...box, label: 'inside' }]
        : besideBox(text, beside)
    // A short range keeps its years whatever happens.
    const bare: Option[] = shape === 'short-range' ? besideBox(years, measure(years) + BESIDE_PADDING) : [{ ...box, label: 'none' }]
    const options = [
      ...labelled.filter(({ left, right }) => !crossesLine(left, right)),
      ...labelled.filter(({ left, right }) => crossesLine(left, right)),
      ...bare,
    ]
    let chosen = options[0]!
    let row: number | null = null
    for (const line of lines.down.has(segment) ? [left * width, null] : [null]) {
      for (const option of options) {
        row = claimRow(option.left, option.right, line, bare.includes(option) ? MAX_ROWS : labelAll ? allLabelled : LABEL_ROWS)
        chosen = option
        if (row !== null) break
      }
      if (row !== null) break
    }
    if (labelAll && (row === null || bare.includes(chosen))) return null
    if (row === null) {
      const mark: Omit<Mark, 'row'> = { segment, shape, left, right, label: 'none', text, labelWidth: 0, from: start.year, to: end.year }
      leftOver.push({ from: start.year, to: end.year, x: (boxLeft + boxRight) / 2, mark })
    }
    else {
      const { label, text } = chosen
      const full = measure(text)
      const mark: Mark = {
        segment, shape, left, right, row, label, text, labelWidth: Math.min(full, limit), from: start.year, to: end.year,
      }
      marks.push(mark)
      if ((label === 'left' || label === 'right') && full > limit) cut.push({ mark, box: rows[row]!.at(-1)!, full })
    }
  }

  // Labels that were cut short take whatever is still free beside them, up to the next shape, label or crossover line.
  for (const { mark, box, full } of cut) {
    const walls: Interval[] = [
      ...rows[mark.row]!.filter((other) => other !== box),
      ...drops.filter(({ row }) => row < mark.row).map(({ x }): Interval => [x, x]),
      ...lines.through.map((x): Interval => [x, x]),
    ]
    const room = mark.label === 'right'
      ? Math.min(width, ...walls.filter(([left]) => left >= box[1]).map(([left]) => left - SPACING)) - box[1]
      : box[0] - Math.max(0, ...walls.filter(([, right]) => right <= box[0]).map(([, right]) => right + SPACING))
    const extra = Math.max(0, Math.min(full - mark.labelWidth, room))
    mark.labelWidth += extra
    box[mark.label === 'right' ? 1 : 0] += mark.label === 'right' ? extra : -extra
  }

  const gathered: (More & { edge: number; only: Omit<Mark, 'row'> })[] = []
  for (const { from, to, x, mark } of leftOver.sort((a, b) => a.x - b.x)) {
    const last = gathered.at(-1)
    if (last && x - MORE_WIDTH / 2 < last.edge) {
      last.count++
      last.from = Math.min(last.from, from)
      last.to = Math.max(last.to, to)
    } else {
      const centre = Math.max(MORE_WIDTH / 2, Math.min(width - MORE_WIDTH / 2, x))
      gathered.push({ from, to, count: 1, x: centre / width, edge: centre + MORE_WIDTH / 2 + SPACING, only: mark })
    }
  }

  const used = rows.findLastIndex((row) => row.length > 0) + 1
  // The chips have a row of their own. A single year left over alone is drawn there itself: it takes less room than a "+1".
  const alone = ({ count, only }: (typeof gathered)[number]) => count === 1 && only.shape === 'single'
  for (const chip of gathered) if (alone(chip)) marks.push({ ...chip.only, row: used })
  const more = gathered.filter((chip) => !alone(chip))
  const rowCount = Math.max(1, used) + (gathered.length > 0 ? 1 : 0)
  return {
    lane,
    marks,
    more,
    beyond,
    rows: rowCount,
    height: rowCount * ROW_HEIGHT + LANE_PADDING,
  }
}

/**
 * Top of a row inside its lane. A lane with room to spare keeps its rows centred. `s` is the interface size, for a lane
 * whose height has been scaled by `scaleLayout`.
 */
export const rowTop = ({ rows, height }: { rows: number; height: number }, row: number, s = 1) =>
  (height - rows * ROW_HEIGHT * s) / 2 + (row * ROW_HEIGHT + (ROW_HEIGHT - MARK_HEIGHT) / 2) * s

/**
 * A layout done in px of the design, in px on screen at interface size `s`. Positions along the axis are fractions, so only
 * heights, tops and label widths change.
 */
export function scaleLayout(layout: TimelineLayout, s: number): TimelineLayout {
  if (s === 1) return layout
  return {
    height: layout.height * s,
    lanes: layout.lanes.map((lane) => ({
      ...lane, top: lane.top * s, height: lane.height * s, marks: lane.marks.map((mark) => ({ ...mark, labelWidth: mark.labelWidth * s })),
    })),
    crossovers: layout.crossovers.map((line) => ({ ...line, from: line.from * s, to: line.to * s })),
  }
}

export function layOut(
  lanes: Lane[], axis: Axis, width: number, minimumHeight: number, measure: (text: string) => number, limits: number[],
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
    const fits = (limit: number) => layOutLane(lane, axis, width, measure, lines[i]!, limit, true)
    let layout: Omit<LaneLayout, 'top'> | null = null
    for (const limit of limits) layout ??= fits(limit)
    layout ??= layOutLane(lane, axis, width, measure, lines[i]!, limits.at(-1)!)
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
          years: { from: mark.from, to: mark.to },
        }
      }),
    ),
  )
  return { lanes: laid, crossovers, height }
}
