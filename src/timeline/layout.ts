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
// 17 from 0.11.5: on the log scale at its narrowest, 2012 to 2018 have about 50 px between them, and with Shang-Chi's
// flashbacks one more row is what keeps a year from counting more than three parts in a "+N" (tests/density.test.ts).
const MAX_ROWS = 17
/**
 * A lane where every shape gets its label may be taller than that: then none is waiting for the room. The parts of one year
 * need a row each, however far you zoom in, so a lane whose busiest year has more than this may have a row for each, and a
 * few to spare for the years either side. 2016 alone has 25.
 */
const ALL_LABELLED_ROWS = 20
const SPARE_ROWS = 4

/** The most marks in any one year of the lane, counting a range or window in every year it covers, and a group once. */
function busiestYear(items: Item[]): number {
  const counts = new Map<number, number>()
  for (const { segment } of items) {
    const span = spanOf(segment)
    if (!span) continue
    // A long range shares each year with others, but only its own row: one count is enough past a few years.
    const last = Math.min(span.end.year, span.start.year + 10)
    for (let year = span.start.year; year <= last; year = nextYear(year)) counts.set(year, (counts.get(year) ?? 0) + 1)
  }
  return Math.max(0, ...counts.values())
}
/**
 * A title cut short for a group's label where the whole one has no room: what comes after its colon ("Endgame"), or else its
 * first word and "…". Null when the title is short already. The year panel always has it whole.
 */
export function shortTitle(name: string): string | null {
  if (name.length <= 12) return null
  const colon = name.indexOf(': ')
  if (colon > 0) return name.slice(colon + 2)
  // "The" alone says nothing, so it keeps the next word too.
  const words = name.split(' ')
  const first = words.slice(0, /^(the|a|an)$/i.test(words[0]!) ? 2 : 1).join(' ')
  return first.length < name.length ? `${first}…` : null
}

/** A group's frame, wide enough for its count. */
export const groupWidth = (count: number, measure: (text: string) => number) => Math.max(GROUP_MIN, measure(String(count)) + GROUP_PADDING)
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
/** A group's count, with the edges of its frame and the offset copy behind it. timeline.css repeats it. */
const GROUP_PADDING = 16
const GROUP_MIN = 26

/** How far into the other lane a crossover line reaches. */
const LINE_END = 7

export type Mark = {
  /** For a group, its first part. */
  segment: Segment
  /**
   * Parts of one title with the same years, drawn as one mark when the lane has no room for each. In one year it is a 'group':
   * its count, with the title beside it. Over several, it keeps the shape of its years, with the title and the count.
   */
  group: Segment[] | null
  shape: 'range' | 'short-range' | 'single' | 'approximate' | 'group'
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

/** One way to draw a segment, and the space it takes. `rows` is how far down the lane it may go, if not the usual. */
type Option = { label: Mark['label']; text: string; left: number; right: number; rows?: number }

type Interval = [left: number, right: number]

/** Where crossover lines leave a lane, and where other lanes' lines pass through it, in pixels. */
type Lines = { down: Set<Segment>; through: number[] }

/**
 * Parts of one title drawn as one mark, over the whole of the years from the first's start to the last's end. Approximate
 * when any of them is, so it never looks more exact than its parts.
 */
type Group = { from: number; to: number; approximate: boolean; segments: Segment[] }

/** A stretch of years. */
type Stretch = { from: number; to: number; groupsToo: boolean }

/** A segment to draw, or a group of them drawn as one. */
type Item = { segment: Segment; group: Group | null }

/**
 * The parts that could be drawn as one, two or more of one title with no crossover line, before the end of the axis. Close
 * ones have the same first and last year and are all exact or all approximate. Loose ones only start in the same year.
 */
function groupable(lane: Lane, axis: Axis, loose: boolean | { from: number; to: number }): Group[] {
  const groups = new Map<string, Group>()
  for (const segment of lane.segments) {
    const span = spanOf(segment)
    if (!span || span.start.year >= axis.end || segment.crossovers.length > 0) continue
    const approximate = segment.date.kind === 'dated' && segment.date.approximate
    // A stretch: every part of a title that starts in it.
    if (typeof loose === 'object' && (span.start.year < loose.from || span.start.year > loose.to)) continue
    const key = typeof loose === 'object' ? segment.titleId
      : loose ? `${segment.titleId}|${span.start.year}` : `${segment.titleId}|${span.start.year}|${span.end.year}|${approximate}`
    const group = groups.get(key) ?? { from: span.start.year, to: span.end.year, approximate, segments: [] }
    group.from = Math.min(group.from, span.start.year)
    group.to = Math.max(group.to, span.end.year)
    group.approximate ||= approximate
    group.segments.push(segment)
    groups.set(key, group)
  }
  return [...groups.values()].filter(({ segments }) => segments.length > 1)
}

/** The lane's segments, with those in a group gathered into one item, where its first part was. An earlier group wins. */
function itemsOf(lane: Lane, groups: Group[]): Item[] {
  const inGroup = new Map<Segment, Group>()
  for (const group of groups) {
    if (group.segments.some((segment) => inGroup.has(segment))) continue
    for (const segment of group.segments) inGroup.set(segment, group)
  }
  return lane.segments.flatMap((segment): Item[] => {
    const group = inGroup.get(segment)
    if (!group) return [{ segment, group: null }]
    return group.segments[0] === segment ? [{ segment, group }] : []
  })
}

function layOutLane(
  lane: Lane, items: Item[], axis: Axis, width: number, measure: (text: string) => number, lines: Lines, limit: number,
  labelAll?: false, quiet?: Stretch[], groupRows?: number,
): Omit<LaneLayout, 'top'>
/** With `labelAll`, null as soon as one shape would have to go without its label. */
function layOutLane(
  lane: Lane, items: Item[], axis: Axis, width: number, measure: (text: string) => number, lines: Lines, limit: number, labelAll: boolean,
): Omit<LaneLayout, 'top'> | null
function layOutLane(
  lane: Lane, items: Item[], axis: Axis, width: number, measure: (text: string) => number, lines: Lines, limit: number, labelAll = false,
  quiet: Stretch[] = [], groupRows = LABEL_ROWS,
): Omit<LaneLayout, 'top'> | null {
  const allLabelled = Math.max(ALL_LABELLED_ROWS, busiestYear(items) + SPARE_ROWS)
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
  const leftOver: { from: number; to: number; x: number; weight: number; mark: Omit<Mark, 'row'> }[] = []
  let beyond = null as Beyond | null

  // Segments whose crossover drops to a lane below go last, so they can go under whatever else is in that year.
  const ordered = [
    ...items.filter(({ segment }) => !lines.down.has(segment)),
    ...items.filter(({ segment }) => lines.down.has(segment)),
  ]
  for (const { segment, group } of ordered) {
    const span = spanOf(segment)
    if (!span) continue
    // A group covers the whole of its years.
    const start = group ? { year: group.from, month: null, day: null } : span.start
    const end = group ? { year: group.to, month: null, day: null } : span.end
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

    const approximate = group ? group.approximate : segment.date.kind === 'dated' && segment.date.approximate
    const single = !approximate && start.year === end.year
    const continues = end.year >= axis.end
    const left = within(axis, start, single ? 0.5 : 0)
    const right = single ? left : continues ? 1 : within(axis, end, 1)
    const shape = approximate ? 'approximate' : single ? (group ? 'group' : 'single') : (right - left) * width < BAR_WIDTH ? 'short-range' : 'range'

    // The shape's box in pixels. One too narrow to see is widened, and one at the right edge is pulled inside.
    const size = shape === 'group' ? groupWidth(group!.segments.length, measure)
      : shape === 'single' ? DIAMOND_WIDTH
      : shape === 'short-range' ? Math.max(CAPS_WIDTH, (right - left) * width) + CAP
      : Math.max(MIN_WIDTH, (right - left) * width)
    const wanted = shape === 'single' || shape === 'short-range' || shape === 'group' ? ((left + right) * width - size) / 2 : left * width
    const boxLeft = Math.max(0, Math.min(width - size, wanted))
    const boxRight = boxLeft + size

    const years = formatYears(start.year, end.year)
    // A group's count is in its frame. Over several years it is said in words, after the title.
    const named = (title: string) => (shape === 'group' ? title : `${title} · ${group!.segments.length} parts`)
    const textOf = (name: string) => `${shape === 'short-range' ? `${years} · ` : ''}${approximate ? '≈ ' : ''}${name}${continues ? ' →' : ''}`
    const text = textOf(group ? named(segment.titleName) : segment.name)
    const short = group && shortTitle(segment.titleName)
    const whole = measure(text)
    const beside = Math.min(whole, limit) + BESIDE_PADDING
    // Where the lane is full even with parts gathered, no label takes room there, whoever's it is.
    const quietPx = quiet.filter(({ groupsToo }) => groupsToo || !group).map(({ from, to }): Interval => [
      within(axis, { year: from, month: null, day: null }, 0) * width - MORE_WIDTH,
      within(axis, { year: to, month: null, day: null }, 1) * width + MORE_WIDTH,
    ])
    const hushed = (option: Option) => option.label !== 'none' && quietPx.some(([l, r]) => option.left < r && l < option.right)

    // With its label if a row has room, best of all clear of other lanes' crossover lines. Otherwise the bare shape.
    const box = { text, left: boxLeft, right: boxRight }
    const besideBox = (text: string, room: number) =>
      [
        { text, label: 'right' as const, left: boxLeft, right: boxRight + room },
        { text, label: 'left' as const, left: boxLeft - room, right: boxRight },
      ].filter(({ left, right }) => left >= 0 && right <= width)
    const labelled: Option[] = (shape === 'range' || shape === 'approximate') && whole + INSIDE_PADDING <= size
        ? [{ ...box, label: 'inside' }]
        : (() => {
          const whole = besideBox(text, beside).map((option) => ({ ...option, rows: groupRows }))
          // A group's title cut short, before it goes without one. Short, it may go further down a lane that is that tall
          // already, and there it comes first.
          const cut = (short ? besideBox(textOf(named(short)), measure(textOf(named(short))) + BESIDE_PADDING) : [])
            .map((option) => ({ ...option, rows: groupRows }))
          return groupRows > LABEL_ROWS ? [...cut, ...whole] : [...whole, ...cut]
        })()
    // A short range keeps its years whatever happens.
    const bare: Option[] = shape === 'short-range' ? besideBox(years, measure(years) + BESIDE_PADDING) : [{ ...box, label: 'none' }]
    const options = [
      ...labelled.filter((option) => !hushed(option) && !crossesLine(option.left, option.right)),
      ...labelled.filter((option) => !hushed(option) && crossesLine(option.left, option.right)),
      ...bare,
    ]
    let chosen = options[0]!
    let row: number | null = null
    for (const line of lines.down.has(segment) ? [left * width, null] : [null]) {
      for (const option of options) {
        row = claimRow(option.left, option.right, line, bare.includes(option) ? MAX_ROWS : labelAll ? allLabelled : option.rows ?? LABEL_ROWS)
        chosen = option
        if (row !== null) break
      }
      if (row !== null) break
    }
    if (labelAll && (row === null || bare.includes(chosen))) return null
    if (row === null) {
      const mark: Omit<Mark, 'row'> = {
        segment, group: group?.segments ?? null, shape, left, right, label: 'none', text, labelWidth: 0, from: start.year, to: end.year,
      }
      leftOver.push({ from: start.year, to: end.year, x: (boxLeft + boxRight) / 2, weight: group?.segments.length ?? 1, mark })
    }
    else {
      const { label, text } = chosen
      const full = measure(text)
      const mark: Mark = {
        segment, group: group?.segments ?? null, shape, left, right, row, label, text, labelWidth: Math.min(full, limit), from: start.year, to: end.year,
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
  for (const { from, to, x, weight, mark } of leftOver.sort((a, b) => a.x - b.x)) {
    const last = gathered.at(-1)
    if (last && x - MORE_WIDTH / 2 < last.edge) {
      last.count += weight
      last.from = Math.min(last.from, from)
      last.to = Math.max(last.to, to)
    } else {
      const centre = Math.max(MORE_WIDTH / 2, Math.min(width - MORE_WIDTH / 2, x))
      gathered.push({ from, to, count: weight, x: centre / width, edge: centre + MORE_WIDTH / 2 + SPACING, only: mark })
    }
  }

  const used = rows.findLastIndex((row) => row.length > 0) + 1
  // The chips have a row of their own. A single year left over alone is drawn there itself: it takes less room than a "+1".
  const alone = ({ count, only }: (typeof gathered)[number]) =>
    (count === 1 && only.shape === 'single') || (only.shape === 'group' && only.group!.length === count)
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

const hidden = ({ more }: { more: More[] }) => more.reduce((sum, { count }) => sum + count, 0)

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
    const fit = (items: Item[], quiet: Stretch[] = []) => {
      let layout: Omit<LaneLayout, 'top'> | null = null
      if (quiet.length === 0) for (const limit of limits) layout ??= layOutLane(lane, items, axis, width, measure, lines[i]!, limit, true)
      return layout ?? layOutLane(lane, items, axis, width, measure, lines[i]!, limits.at(-1)!, false, quiet)
    }
    let layout = fit(lane.segments.map((segment) => ({ segment, group: null })))
    // A lane that would count parts in a "+N" draws parts of one title as one mark instead, a step at a time, as long as
    // something is still counted: those with the same years where the lane is full, then anywhere, then, where it is still
    // full, all that start in the same year.
    const full = ({ from, to }: Group) => layout.more.some((more) => more.from <= to && from <= more.to)
    let chosen: Group[] = []
    const close = layout.more.length > 0 ? groupable(lane, axis, false) : []
    for (const next of [() => close.filter(full), () => close]) {
      if (layout.more.length === 0) break
      const groups = next().filter((group) => !chosen.includes(group))
      if (groups.length === 0) continue
      chosen = [...chosen, ...groups]
      layout = fit(itemsOf(lane, chosen))
    }
    if (layout.more.length > 0) {
      const loose = groupable(lane, axis, true).filter(full)
      if (loose.length > 0) {
        chosen = [...loose, ...chosen]
        layout = fit(itemsOf(lane, chosen))
      }
    }
    // Still full, as on a log scale where a few years have only a few pixels: in each stretch that is, every part of a
    // title that starts there, as one mark over all their years. Gathering may move what is full, so it looks again.
    // A title gathered in one pass and again in the next is one mark over both, not two that each take a row.
    const order = new Map(lane.segments.map((segment, at) => [segment, at]))
    const stretched = new Map<string, Group>()
    const before = chosen
    for (let again = 0; again < 3 && layout.more.length > 0; again++) {
      const stretches = layout.more.flatMap((more) => groupable(lane, axis, { from: more.from, to: more.to }))
      if (stretches.length === 0) break
      for (const group of stretches) {
        const titleId = group.segments[0]!.titleId
        const earlier = stretched.get(titleId)
        stretched.set(titleId, !earlier ? group : {
          from: Math.min(earlier.from, group.from),
          to: Math.max(earlier.to, group.to),
          approximate: earlier.approximate || group.approximate,
          segments: [...new Set([...earlier.segments, ...group.segments])].sort((a, b) => order.get(a)! - order.get(b)!),
        })
      }
      chosen = [...stretched.values(), ...before]
      layout = fit(itemsOf(lane, chosen))
    }
    // Last, before anything is counted: where it is still full, labels there go, those of single parts first, so a group
    // keeps its title as long as it can. The year panel has every name.
    const quiet: Stretch[] = []
    for (const groupsToo of [false, true]) {
      for (let again = 0; again < 3 && layout.more.length > 0; again++) {
        quiet.push(...layout.more.map(({ from, to }) => ({ from, to, groupsToo })))
        layout = fit(itemsOf(lane, chosen), quiet)
      }
    }
    // A group stands for several parts, so where some have gone without a title, they go first and take the rows the lane
    // has already, and single parts' labels give way in what is then full. Kept only if the lane is no taller and nothing
    // more is counted.
    const untitled = (one: typeof layout) => one.marks.filter(({ group, label }) => group && label === 'none').length
    if (untitled(layout) > 0 && layout.rows > LABEL_ROWS) {
      // Then what spans years, which needs a long stretch of a row, and last the single years, which fit in any gap.
      const rank = ({ segment, group }: Item) => {
        const span = spanOf(segment)
        return group ? 0 : span && span.start.year === span.end.year && !(segment.date.kind === 'dated' && segment.date.approximate) ? 2 : 1
      }
      // Among groups, the biggest first: one left out counts all its parts.
      const groupsFirst = [...itemsOf(lane, chosen)]
        .sort((a, b) => rank(a) - rank(b) || (b.group?.segments.length ?? 0) - (a.group?.segments.length ?? 0))
      const rows = Math.min(MAX_ROWS, layout.rows)
      // Groups are only where the lane was full, so that is where single parts give way.
      const hush = [...quiet, ...chosen].map(({ from, to }) => ({ from, to, groupsToo: false }))
      let titled = layOutLane(lane, groupsFirst, axis, width, measure, lines[i]!, limits.at(-1)!, false, hush, rows)
      for (const groupsToo of [false, true]) {
        for (let again = 0; again < 4 && hidden(titled) > 0; again++) {
          hush.push(...titled.more.map(({ from, to }) => ({ from, to, groupsToo })))
          titled = layOutLane(lane, groupsFirst, axis, width, measure, lines[i]!, limits.at(-1)!, false, hush, rows)
        }
      }
      const better = hidden(titled) < hidden(layout) || (hidden(titled) === hidden(layout) && untitled(titled) < untitled(layout))
      if (titled.rows <= layout.rows && better) layout = titled
    }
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
