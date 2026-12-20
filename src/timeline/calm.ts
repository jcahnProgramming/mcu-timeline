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
