// Questions about which segments fall in which year.
import type { DateParts } from '../data/formatDate.ts'
import type { Segment, Universe } from '../data/queries.ts'
import { nextYear, previousYear } from './axis.ts'

/** What the year panel is open on. */
export type Selection = number | 'outside-time' | 'sliding' | 'undated'

type Span = { start: DateParts; end: DateParts }

export const spanOf = ({ date }: Segment): Span | null => (date.kind === 'dated' ? date : null)

/** A segment is in every year it covers, not only the year it starts. This is the one place that decides it. */
const coversYear = (segment: Segment, year: number) => {
  const span = spanOf(segment)
  return span !== null && span.start.year <= year && year <= span.end.year
}

export const segmentsFor = (segments: Segment[], selection: Selection) =>
  segments.filter((segment) =>
    typeof selection === 'number' ? coversYear(segment, selection) : segment.date.kind === selection,
  )

/**
 * How a segment relates to a year it is in. `continuing` began in an earlier year. `possible` happened at some point in
 * a window of several years, so this may not be the one.
 */
export type Relation = 'here' | 'continuing' | 'possible'

export function relationTo({ date }: Segment, selection: Selection): Relation {
  if (date.kind !== 'dated' || typeof selection !== 'number' || date.start.year === date.end.year) return 'here'
  if (date.approximate) return 'possible'
  return date.start.year < selection ? 'continuing' : 'here'
}

export type YearContents = {
  groups: { universe: Universe; items: { segment: Segment; relation: Relation }[] }[]
  /** How many rows the groups hold. Counted from them, so it can't say anything else. */
  total: number
  summary: string
}

/** None is a word, never a digit: the body font's slashed zero is easily read as a 6. */
export const countLabel = (count: number, noun = 'segment', plural = `${noun}s`) =>
  `${count === 0 ? 'No' : count} ${count === 1 ? noun : plural}`

/** Everything the app says about a year: the panel's header and list, and the year's tag on the timeline. */
export function yearContents(segments: Segment[], universes: Universe[], selection: Selection): YearContents {
  const inside = segmentsFor(segments, selection).map((segment) => ({ segment, relation: relationTo(segment, selection) }))
  const groups = universes
    .map((universe) => ({ universe, items: inside.filter(({ segment }) => segment.universeId === universe.id) }))
    .filter(({ items }) => items.length > 0)
  const listed = groups.flatMap(({ items }) => items)
  const also = (['continuing', 'possible'] as const).flatMap((relation) => {
    const count = listed.filter((item) => item.relation === relation).length
    return count > 0 ? `${count} ${relation}` : []
  })
  return { groups, total: listed.length, summary: [countLabel(listed.length), ...also].join(' · ') }
}

/** First and last year of every dated segment, sorted, once each. */
export function edgeYears(segments: Segment[]): number[] {
  const years = new Set<number>()
  for (const segment of segments) {
    const span = spanOf(segment)
    if (span) years.add(span.start.year).add(span.end.year)
  }
  return [...years].sort((a, b) => a - b)
}

/** The closest year to an empty one that has something in it. The earlier on a tie. Null when nothing is dated. */
export function nearestYear(edges: number[], year: number): number | null {
  let best: number | null = null
  for (const edge of edges) if (best === null || Math.abs(edge - year) < Math.abs(best - year)) best = edge
  return best
}

/**
 * One year on, or null at either end. Past the present there is no axis to walk along, so it goes straight to the
 * next year something is set in.
 */
export function stepYear(year: number, direction: -1 | 1, start: number, present: number, edges: number[]): number | null {
  const next = direction === 1 ? nextYear(year) : previousYear(year)
  if (next < start) return null
  if (next <= present) return next
  if (direction === 1) return edges.find((edge) => edge > Math.max(year, present)) ?? null
  return edges.findLast((edge) => edge < year && edge > present) ?? present
}

/** `from` and `to` differ for an empty stretch, or a long one that holds the same segments throughout. */
export type SpineRow = { from: number; to: number; segments: Segment[] }

/** Years that hold exactly the same segments share a row past this many: 575–525 BCE is one row, not 51. */
const LONGEST_RUN = 9

/** Rows for the phone's year spine, covering every year in [from, to). Empty stretches are rows without segments. */
export function spineRows(segments: Segment[], from: number, to: number): SpineRow[] {
  const dated = segments.filter((segment) => {
    const span = spanOf(segment)
    return span !== null && span.start.year < to && span.end.year >= from
  })
  // What a year holds only changes where a segment starts, or just after one ends.
  const changes = new Set([from])
  for (const segment of dated) {
    const { start, end } = spanOf(segment)!
    if (start.year > from) changes.add(start.year)
    if (nextYear(end.year) < to) changes.add(nextYear(end.year))
  }
  const starts = [...changes].sort((a, b) => a - b)
  return starts.flatMap((start, i) => {
    const last = previousYear(starts[i + 1] ?? to)
    const inside = segmentsFor(dated, start)
    if (inside.length === 0 || last - start >= LONGEST_RUN) return [{ from: start, to: last, segments: inside }]
    const rows: SpineRow[] = []
    for (let year = start; year <= last; year = nextYear(year)) rows.push({ from: year, to: year, segments: inside })
    return rows
  })
}
