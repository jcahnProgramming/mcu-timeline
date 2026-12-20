// The scales of a Compendium timeline. Positions are fractions from 0 to 1, as on the home page's: see timeline/axis.ts.
import { formatYear, formatYears, type DateParts, type SegmentDate } from '../data/formatDate.ts'
import { eraAxis, erasOf, ticksFor, type Axis, type Tick } from '../timeline/axis.ts'

/** A stretch of time in years and parts of years. `to` is where it has ended: 1943 is from 1943 to 1944. */
export type Stretch = { from: number; to: number }

const DAYS = 372
const within = ({ month, day }: DateParts) => (month === null ? 0 : (month - 1) / 12 + (day === null ? 0 : (day - 1) / DAYS))

export function stretchOf(date: SegmentDate): Stretch | null {
  if (date.kind !== 'dated') return null
  const { start, end } = date
  const length = end.month === null ? 1 : end.day === null ? 1 / 12 : 1 / DAYS
  return { from: start.year + within(start), to: end.year + within(end) + length }
}

export type Band = { from: number; to: number; name: string }
export type Scale = {
  axis: Axis
  /** What the stretches of the axis are called, above the years. */
  bands: Band[]
  ticks: (width: number) => Tick[]
}

export const firstYearOf = (stretches: Stretch[], least: number) => Math.min(least, ...stretches.map(({ from }) => Math.floor(from)))

/** The home page's axis, so a life can be held against it. */
export function wholeScale(start: number, end: number): Scale {
  const axis = eraAxis(start, end)
  return {
    axis,
    bands: erasOf(start, end).map(({ from, to, shortName }) => ({ from, to, name: shortName })),
    ticks: (width) => ticksFor(axis, width),
  }
}

/** One era, or any other stretch, with every year as wide as the next. */
export function plainScale(from: number, to: number, name: string): Scale {
  const axis: Axis = {
    start: from, end: to, breaks: [], linear: [{ from, to }],
    at: (year) => Math.min(1, Math.max(0, (year - from) / (to - from))),
  }
  return { axis, bands: [{ from, to, name }], ticks: (width) => ticksFor(axis, width) }
}

/** How much room a stretch gets: one for each thing in it, and a little for one with nothing. */
const QUIET = { long: 1.1, short: 0.3 }
/** Years. A gap this long is named, and things further apart than this aren't one busy time. */
const LONG_GAP = 5

const clusterName = ({ from, to }: Stretch) => {
  const [first, last] = [Math.floor(from), Math.ceil(to) - 1]
  const decade = Math.floor(first / 10) * 10
  return first >= 1000 && last < decade + 10 ? `${decade}s` : formatYears(first, Math.max(first, last))
}

/**
 * "Fit to its story": the years in which something happens get the room, and the quiet ones between are squeezed. `busy` has
 * how many things each stretch needs room for. Null when nothing has a date.
 */
export function fitScale(busy: (Stretch & { count: number })[]): Scale | null {
  if (busy.length === 0) return null
  const edges = [...new Set(busy.flatMap(({ from, to }) => [from, to]))].sort((a, b) => a - b)
  const start = Math.floor(edges[0]!) - 1
  const end = Math.ceil(edges.at(-1)!) + 1
  const knots = [...new Set([start, ...edges, end])].sort((a, b) => a - b)
  const weights = knots.slice(0, -1).map((from, i) => {
    const to = knots[i + 1]!
    const load = busy.filter((one) => one.from <= from && to <= one.to)
      .reduce((sum, one) => sum + one.count * ((to - from) / (one.to - one.from)), 0)
    return load > 0 ? Math.max(load, QUIET.short) : to - from >= LONG_GAP || i === 0 || i === knots.length - 2 ? QUIET.long : QUIET.short
  })
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  let sum = 0
  const at = [0, ...weights.map((weight) => (sum += weight) / total)]
  const axis: Axis = {
    start, end, breaks: [], linear: [],
    at: (year) => {
      if (year <= start) return 0
      if (year >= end) return 1
      let i = 0
      while (year >= knots[i + 1]!) i++
      return at[i]! + ((year - knots[i]!) / (knots[i + 1]! - knots[i]!)) * (at[i + 1]! - at[i]!)
    },
  }

  const clusters: Stretch[] = []
  for (const { from, to } of busy.toSorted((a, b) => a.from - b.from)) {
    const last = clusters.at(-1)
    if (last && from - last.to < LONG_GAP) last.to = Math.max(last.to, to)
    else clusters.push({ from, to })
  }
  axis.breaks = clusters.slice(1).map(({ from }) => from)
  const bands = clusters.flatMap((cluster, i): Band[] => [
    ...(i > 0 ? [{ from: clusters[i - 1]!.to, to: cluster.from, name: 'Quiet years' }] : []),
    { ...cluster, name: clusterName(cluster) },
  ])
  return { axis, bands, ticks: (width) => fitTicks(axis, clusters, busy, width) }
}

const CHARACTER = 7.3
const GAP = 12

/** The first year of each busy time, then every other year something starts, then each one's last: whatever fits. */
function fitTicks(axis: Axis, clusters: Stretch[], busy: Stretch[], width: number): Tick[] {
  const starts = busy.map(({ from }) => Math.floor(from))
  const years = new Set([...clusters.map(({ from }) => Math.floor(from)), ...starts, ...clusters.map(({ to }) => Math.ceil(to) - 1)])
  const placed: (Tick & { left: number; right: number })[] = []
  for (const year of years) {
    if (year === 0) continue
    const label = formatYear(year)
    const size = label.length * CHARACTER
    // A year that starts in a squeezed stretch is marked where the first thing in it is.
    const firsts = busy.filter(({ from }) => Math.floor(from) === year).map(({ from }) => from)
    const x = axis.at(firsts.length > 0 ? Math.min(...firsts) : year)
    const left = Math.max(0, Math.min(width - size, x * width - size / 2))
    if (placed.some((one) => left < one.right + GAP && one.left < left + size + GAP)) continue
    placed.push({ year, label, x, left, right: left + size })
  }
  return placed.sort((a, b) => a.x - b.x).map(({ year, label, x }) => ({ year, label, x }))
}

/** Eras that hold something, each with how much. */
export function erasWith(stretches: Stretch[], start: number, end: number) {
  return erasOf(start, end)
    .map((era) => ({ ...era, count: stretches.filter(({ from, to }) => from < era.to && to > era.from).length }))
    .filter(({ count }) => count > 0)
}
