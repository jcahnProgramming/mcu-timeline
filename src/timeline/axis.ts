// Where each year sits across the plot, as a fraction from 0 to 1. Only the ticks know about pixels.
// Years are signed, and there is no year 0: 1 BCE (-1) is followed by 1 CE (1).
import { formatYear } from '../data/formatDate.ts'

export const AXIS_KINDS = ['eras', 'log', 'lens'] as const
export type AxisKind = (typeof AXIS_KINDS)[number]

/** A window on the era-break axis, as fractions of its width. */
export type Lens = { from: number; to: number }

export type Axis = {
  /** First year shown, and the year after the last. */
  start: number
  end: number
  /** Position of the beginning of a year. `end` is 1. */
  at: (year: number) => number
  /** Years where the scale changes, marked with a break. */
  breaks: number[]
  /** Stretches where every year has the same width, so ticks can be evenly spaced. Empty when there are none. */
  linear: { from: number; to: number }[]
}

export const nextYear = (year: number) => (year === -1 ? 1 : year + 1)
export const previousYear = (year: number) => (year === 1 ? -1 : year - 1)

/** design/README.md §1, on a 1000 px plot. The last slice runs to the end of the present year. */
const ERA_YEARS = [1, 1900, 2000, 2008]
const ERA_ENDS = [0.06, 0.11, 0.39, 0.48]

/** `to` is the year after the era's last. */
export type Era = { name: string; shortName: string; from: number; to: number }

export const erasOf = (start: number, end: number): Era[] => [
  { name: 'Ancient', shortName: 'Ancient', from: start, to: 1 },
  { name: '1–1899', shortName: '1–1899', from: 1, to: 1900 },
  { name: '20th century', shortName: '1900s', from: 1900, to: 2000 },
  { name: '2000s', shortName: '2000s', from: 2000, to: 2008 },
  { name: '2008 → now (dense)', shortName: '2008 → now', from: 2008, to: end },
]

const stretches = (years: number[]) => years.slice(0, -1).map((from, i) => ({ from, to: years[i + 1]! }))

export function eraAxis(start: number, end: number): Axis {
  const years = [start, ...ERA_YEARS, end]
  const ends = [0, ...ERA_ENDS, 1]
  // The ancient slice is measured to 0, not 1, as in the README's formula.
  const length = (i: number) => (i === 0 ? -start : years[i + 1]! - years[i]!)
  const at = (year: number) => {
    if (year <= start) return 0
    if (year >= end) return 1
    let i = 0
    while (year >= years[i + 1]!) i++
    return ends[i]! + ((year - years[i]!) / length(i)) * (ends[i + 1]! - ends[i]!)
  }
  return { start, end, at, breaks: ERA_YEARS, linear: stretches(years) }
}

/**
 * Distance back from now, on a log scale. The design board's formula gives the present year no width at all
 * (log10 of 1 is 0), so this measures from one year later.
 */
export function logAxis(start: number, end: number): Axis {
  const log = (year: number) => Math.log10(end + 1 - year)
  const at = (year: number) => (year <= start ? 0 : year >= end ? 1 : 1 - log(year) / log(start))
  return { start, end, at, breaks: [], linear: [] }
}

const LENS_SHARE = 0.7

/** The era-break axis through a magnifier: what is under the lens gets most of the width, the rest shares what's left. */
export function lensAxis(start: number, end: number, lens: Lens): Axis {
  const eras = eraAxis(start, end)
  const outside = 1 - (lens.to - lens.from)
  const squeeze = (1 - LENS_SHARE) / outside
  const left = lens.from * squeeze
  const warp = (x: number) => {
    if (x < lens.from) return x * squeeze
    if (x > lens.to) return left + LENS_SHARE + (x - lens.to) * squeeze
    return left + ((x - lens.from) / (lens.to - lens.from)) * LENS_SHARE
  }
  const edges = [lens.from, lens.to].filter((x) => x > 0 && x < 1).map((x) => yearAt(eras, x))
  const years = [...new Set([start, ...ERA_YEARS, ...edges, end])].sort((a, b) => a - b)
  return { start, end, at: (year) => warp(eras.at(year)), breaks: eras.breaks, linear: stretches(years) }
}

// Years counted without a gap, for searching: 1 BCE is 0, 1 CE is 1.
const toOrdinal = (year: number) => (year < 0 ? year + 1 : year)
const fromOrdinal = (ordinal: number) => (ordinal <= 0 ? ordinal - 1 : ordinal)

/** The year whose column covers a position. */
export function yearAt(axis: Axis, x: number): number {
  let low = toOrdinal(axis.start)
  let high = toOrdinal(axis.end) - 1
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (axis.at(fromOrdinal(middle)) <= x) low = middle
    else high = middle - 1
  }
  return fromOrdinal(low)
}

export const yearWidth = (axis: Axis, year: number) => axis.at(nextYear(year)) - axis.at(year)

export type Tick = { year: number; label: string; x: number }

const CHARACTER = 7.3
const GAP = 16
const STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000]

/** As many year labels as fit `width` pixels without touching: the important ones first, then round numbers. */
export function ticksFor(axis: Axis, width: number): Tick[] {
  const placed: (Tick & { left: number; right: number })[] = []
  const add = (year: number) => {
    const label = formatYear(year)
    const size = label.length * CHARACTER
    const x = axis.at(year)
    // Centred on the year, but kept inside the plot.
    const left = Math.max(0, Math.min(width - size, x * width - size / 2))
    const right = left + size
    let i = placed.length
    while (i > 0 && placed[i - 1]!.left > left) i--
    if ((placed[i - 1]?.right ?? -Infinity) + GAP > left || right + GAP > (placed[i]?.left ?? Infinity)) return
    placed.splice(i, 0, { year, label, x, left, right })
  }
  const addMultiples = (step: number, from: number, to: number) => {
    for (let year = Math.ceil(from / step) * step; year < to; year += step) if (year !== 0) add(year)
  }

  add(axis.start)
  if (axis.linear.length > 0) {
    for (const { from } of axis.linear.toReversed()) add(from)
    for (const { from, to } of axis.linear) {
      const perYear = ((axis.at(to) - axis.at(from)) * width) / (to - from)
      const room = formatYear(from).length * CHARACTER + GAP
      const step = STEPS.find((candidate) => candidate * perYear >= room)
      if (step) addMultiples(step, from, to)
    }
  } else {
    add(previousYear(axis.end))
    for (const step of STEPS.toReversed()) addMultiples(step, axis.start, axis.end)
  }
  return placed.map(({ year, label, x }) => ({ year, label, x }))
}
