// The calm timeline's columns and bands. One era at a time, one year open at a time.
import type { Segment } from '../data/queries.ts'
import { nextYear, type Era } from './axis.ts'
import { edgeYears, segmentsFor, spanOf, spineRows, type SpineRow } from './years.ts'

/** An era this long or shorter has a column for every year. A longer one joins its empty stretches. */
const EVERY_YEAR = 40
const DENSE_FROM = 2008

export type Column = SpineRow

/** Columns for an era. The last era goes on past the present, for whatever is set there. */
export function columnsOf(segments: Segment[], era: Era, isLast: boolean): Column[] {
  const { from, to } = era
  const columns: Column[] = []
  if (to - from > EVERY_YEAR) columns.push(...spineRows(segments, from, to))
  else for (let year = from; year < to; year = nextYear(year)) columns.push({ from: year, to: year, segments: segmentsFor(segments, year) })
  const last = edgeYears(segments).at(-1) ?? to
  if (isLast && last >= to) columns.push(...spineRows(segments, to, last + 1).filter((row) => row.segments.length > 0))
  return columns
}

export const columnOf = (columns: Column[], year: number) =>
  columns.findIndex(({ from, to }) => from <= year && year <= to)

export const eraOf = (eras: Era[], year: number) => {
  const index = eras.findIndex(({ to }) => year < to)
  return index === -1 ? eras.length - 1 : index
}

/** The year the page opens on: the first from 2008 that has something in it, as far as anyone has entered. */
export const openingYear = (segments: Segment[], present: number) => {
  for (let year = DENSE_FROM; year <= present; year++) if (segmentsFor(segments, year).length > 0) return year
  return DENSE_FROM
}

export type Band = { segment: Segment; from: number; to: number; row: number }

/** A segment in two columns or more is also one thin band over them. Longest first, and only as many rows as stay calm. */
export function bandsOf(columns: Column[], rows: number): { bands: Band[]; rows: number; left: number } {
  const reach = new Map<Segment, { from: number; to: number }>()
  columns.forEach(({ segments }, i) => {
    for (const segment of segments) {
      const found = reach.get(segment)
      if (found) found.to = i
      else reach.set(segment, { from: i, to: i })
    }
  })
  const long = [...reach].filter(([, { from, to }]) => to > from)
    .sort(([, a], [, b]) => b.to - b.from - (a.to - a.from) || a.from - b.from)
  const taken: { from: number; to: number }[][] = []
  const bands: Band[] = []
  for (const [segment, { from, to }] of long) {
    let row = taken.findIndex((inRow) => inRow.every((other) => to < other.from || from > other.to))
    if (row === -1 && taken.length < rows) row = taken.push([]) - 1
    if (row === -1) continue
    taken[row]!.push({ from, to })
    bands.push({ segment, from, to, row })
  }
  return { bands, rows: taken.length, left: long.length - bands.length }
}

/** How many of them are in an era, or have no year at all. */
export const countInEra = (segments: Segment[], era: Era, isLast: boolean) =>
  segments.filter((segment) => {
    const span = spanOf(segment)
    return span !== null && (isLast || span.start.year < era.to) && span.end.year >= era.from
  }).length
export const withoutYear = (segments: Segment[]) => segments.filter((segment) => spanOf(segment) === null)

/** One bar or row: a part by itself, or two or more parts of one title drawn as one. */
export type Gathered = Segment[]

/**
 * The parts in a year, with those of one title drawn as one where there is no room for each: the title with most parts first,
 * one at a time, only until they fit in `room`. Each stays where its title's first part was. Whatever still has no room is
 * counted, never left out without a word.
 */
export function gatherByTitle(segments: Segment[], room: number): { shown: Gathered[]; hidden: number } {
  const byTitle = new Map<string, Segment[]>()
  for (const segment of segments) byTitle.set(segment.titleId, [...(byTitle.get(segment.titleId) ?? []), segment])
  const together = new Set<string>()
  let count = segments.length
  for (const [titleId, parts] of [...byTitle].sort(([, a], [, b]) => b.length - a.length)) {
    if (count <= room || parts.length < 2) break
    together.add(titleId)
    count -= parts.length - 1
  }
  const items = segments.flatMap((segment): Gathered[] => {
    if (!together.has(segment.titleId)) return [[segment]]
    const parts = byTitle.get(segment.titleId)!
    return parts[0] === segment ? [parts] : []
  })
  // Still too many: the biggest marks stay, in their order, and single parts give way first, since one left out counts all its parts.
  const kept = new Set([...items.keys()].sort((a, b) => items[b]!.length - items[a]!.length || a - b).slice(0, Math.max(0, room)))
  const shown = items.filter((_, i) => kept.has(i))
  return { shown, hidden: items.filter((_, i) => !kept.has(i)).reduce((sum, item) => sum + item.length, 0) }
}

/** The fewest bars a closed year shows before it gathers, alone and beside other lanes, and the most it may grow to. */
export const STACK = { alone: 8, together: 4 }

/** A closed year's bars in one lane. Beside other lanes a full one may grow to the height it would have alone, never further. */
export function stackOf(segments: Segment[], alone: boolean) {
  const first = gatherByTitle(segments, alone ? STACK.alone : STACK.together)
  return first.hidden > 0 && !alone ? gatherByTitle(segments, STACK.alone) : first
}

/** The rows of the open year, shared between its lanes. */
export const OPEN_ROWS = 8

/**
 * The open year's rows when several lanes have something in it. Each lane after the first brings a row of its own, so showing
 * another universe never takes room from the lanes already there. With one lane it is OPEN_ROWS, as at first.
 */
export const openRows = (lanes: Segment[][]) => OPEN_ROWS + Math.max(0, lanes.filter((segments) => segments.length > 0).length - 1)

/**
 * How many rows each lane of the open year gets. A lane with nothing set then needs none, so the others have its share. Each
 * part has a row if all fit; failing that each title, with what is left going to the fullest lanes; failing that, the rows
 * are shared out by how many titles each lane has.
 */
export function shareRows(lanes: Segment[][], rows = OPEN_ROWS): number[] {
  const parts = lanes.map((segments) => segments.length)
  if (parts.reduce((a, b) => a + b, 0) <= rows) return parts
  const titles = lanes.map((segments) => new Set(segments.map(({ titleId }) => titleId)).size)
  const everyTitle = titles.reduce((a, b) => a + b, 0) <= rows
  const share = everyTitle ? [...titles] : titles.map(() => 0)
  const wants = everyTitle ? parts : titles
  let left = rows - share.reduce((a, b) => a + b, 0)
  while (left > 0) {
    let most = -1
    for (let i = 0; i < lanes.length; i++) {
      // Every lane with something in it gets a row before any gets a second.
      const need = wants[i]! - share[i]!
      if (need <= 0) continue
      if (most === -1 || (share[i] === 0) > (share[most] === 0) || ((share[i] === 0) === (share[most] === 0) && need > wants[most]! - share[most]!)) most = i
    }
    if (most === -1) break
    share[most]!++
    left--
  }
  return share
}
