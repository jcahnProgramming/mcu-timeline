// Where the marks and spans of one row go, in pixels. Sizes repeat entity.css: change both together.
import type { Axis } from '../timeline/axis.ts'
import type { Stretch } from './axis.ts'
import { isDated, type Item } from './model.ts'
import { TAG_WORDS } from './words.ts'

export const TARGET = 44
const TAG_LINE = 26
const PADDING = 12
const MOST_LABEL = 190
/** Past this many lines of marks in a row, the labels go. The panel still has them. */
const MOST_LINES = 4

type Measure = (text: string) => number

/** A tag's width: its icon, its word and its edges. */
export const tagWidth = (kind: keyof typeof TAG_WORDS, measure: Measure) =>
  kind === 'hidden' ? 22 : Math.ceil(measure(TAG_WORDS[kind].name) * 0.92) + 31
const tagsWidth = ({ tags }: Item, measure: Measure) => tags.reduce((sum, { kind }) => sum + tagWidth(kind, measure) + 3, 0)

export type PlacedMark = {
  item: Item
  /** The middle of the shape. */
  x: number
  /** The middle of its line. */
  y: number
  /** Left of the shape when there is no room to the right. Null when there is no room at all. */
  label: 'left' | 'right' | null
  labelWidth: number
  tags: 'left' | 'right'
  /** The stretch of time it covers, when that is wide enough to see. */
  reach: { left: number; width: number } | null
}
export type MarksLayout = { kind: 'marks'; marks: PlacedMark[]; height: number }

/** Where a mark goes: in the middle of its time, or where that starts when it covers years. */
const middle = ({ from, to }: Stretch) => (to - from <= 1 ? (from + to) / 2 : from)

/** Lines of marks. Each goes on the first line with room for its shape, words and tags, so nothing overlaps. */
export function layoutMarks(items: Item[], at: (item: Item) => { x: number; reach: Stretch | null } | null, width: number, measure: Measure): MarksLayout {
  const place = (withLabels: boolean) => {
    const lines: { taken: { left: number; right: number }[]; marks: Omit<PlacedMark, 'y'>[] }[] = []
    for (const item of items) {
      const spot = at(item)
      if (!spot) continue
      const x = Math.max(TARGET / 2, Math.min(width - TARGET / 2, spot.x))
      const labelWidth = withLabels ? Math.min(MOST_LABEL, measure(item.label) + 10) : 0
      const tags = tagsWidth(item, measure)
      const label = !withLabels ? null : x + 16 + labelWidth <= width ? 'right' : x - 16 - labelWidth >= 0 ? 'left' : null
      const tagSide = x - 12 + tags <= width ? 'right' : 'left'
      const reach = spot.reach && spot.reach.to - spot.reach.from > 24 ? { left: spot.reach.from, width: spot.reach.to - spot.reach.from } : null
      const left = Math.min(x - TARGET / 2, label === 'left' ? x - 16 - labelWidth : Infinity, tagSide === 'left' ? x + 12 - tags : Infinity, reach?.left ?? Infinity)
      const right = Math.max(x + TARGET / 2, label === 'right' ? x + 16 + labelWidth : 0, tagSide === 'right' ? x - 12 + tags : 0, reach ? reach.left + reach.width : 0)
      let line = lines.find(({ taken }) => taken.every((one) => right <= one.left || one.right <= left))
      if (!line) lines.push((line = { taken: [], marks: [] }))
      line.taken.push({ left, right })
      line.marks.push({ item, x, label, labelWidth, tags: tagSide, reach })
    }
    return lines
  }
  let lines = place(true)
  if (lines.length > MOST_LINES) lines = place(false)
  let top = PADDING
  const marks = lines.flatMap(({ marks: inLine }) => {
    const y = top + (inLine.some(({ item }) => item.tags.length > 0) ? TAG_LINE : 0) + TARGET / 2
    top = y + TARGET / 2
    return inLine.map((mark) => ({ ...mark, y }))
  })
  return { kind: 'marks', marks, height: top + PADDING }
}

export const marksOn = (axis: Axis, width: number) => ({ when }: Item) => {
  if (!isDated(when) || when.to <= axis.start || when.from >= axis.end) return null
  const reach = when.to - when.from > 1 ? { from: axis.at(when.from) * width, to: axis.at(when.to) * width } : null
  return { x: axis.at(Math.max(axis.start, middle(when))) * width, reach }
}

export type PlacedSpan = {
  /** Several when they are too narrow to tell apart. They open together, on the axis that fits the story. */
  items: Item[]
  left: number
  width: number
  /** The tag's left edge and which of the lines above the band it is on. Null when there is no tag, or no room for it. */
  tag: { left: number; line: number } | null
  /** Where the tag's stem comes down. */
  stem: number
  /** The name goes under the band when there is no room for it inside. */
  under: boolean
}
export type BandLayout = { kind: 'band'; spans: PlacedSpan[]; bandTop: number; height: number }

const LEAST_SPAN = 14
/** Room for an emblem and a name in a span, for a name under it, and how high that is. */
export const ROOM_FOR_NAME = 110
const LEAST_UNDER = 48
const UNDER = 34
const TAG_LINES = 3

/** One band, with a tag above wherever something changed. Tags take turns on the lines above it. */
export function layoutBand(items: Item[], axis: Axis, width: number, measure: Measure): BandLayout {
  const spans: PlacedSpan[] = []
  for (const item of items) {
    if (!isDated(item.when) || item.when.to <= axis.start || item.when.from >= axis.end) continue
    const [left, right] = [axis.at(Math.max(axis.start, item.when.from)) * width, axis.at(Math.min(axis.end, item.when.to)) * width]
    // Nothing is drawn for a gap too narrow to see.
    if (item.segment === null && right - left < 3) continue
    const before = spans.at(-1)
    const narrow = right - left < LEAST_SPAN
    if (before && narrow && before.width < LEAST_SPAN * 2 && before.items.every((one) => one.segment !== null) && item.segment !== null && left - (before.left + before.width) < 2) {
      before.items.push(item)
      before.width = right - before.left
      before.under = false
      continue
    }
    spans.push({ items: [item], left, width: right - left, tag: null, stem: left, under: item.span === 'held' && item.who !== null && right - left < ROOM_FOR_NAME && right - left >= LEAST_UNDER })
  }
  const ends = Array.from({ length: TAG_LINES }, () => -Infinity)
  let used = 0
  for (const span of spans) {
    const one = span.items.length === 1 ? span.items[0]! : null
    const size = one ? tagsWidth(one, measure) : 34
    if (one && one.tags.length === 0) continue
    const left = Math.max(0, Math.min(width - size, span.left - 10))
    // The line after the last one used, so neighbours aren't side by side.
    const line = [...ends.keys()].find((i) => ends[i]! + 6 <= left)
    if (line === undefined) continue
    ends[line] = left + size
    span.tag = { left, line }
    used = Math.max(used, line + 1)
  }
  const bandTop = PADDING + Math.max(used, 0) * TAG_LINE + (used > 0 ? 6 : 0)
  return { kind: 'band', spans, bandTop, height: bandTop + TARGET + (spans.some(({ under }) => under) ? UNDER : 0) + PADDING }
}

/** The years of what is outside the stretch being looked at, for its edges: "2018, 2024", or how many when they are more. */
export function beyond(items: Item[], axis: Axis): { before: number[]; after: number[] } {
  const years = (chosen: Item[]) => [...new Set(chosen.map(({ when }) => Math.floor((when as Stretch).from)))]
  const real = items.filter(({ when, segment }) => segment !== null && isDated(when))
  return {
    before: years(real.filter(({ when }) => (when as Stretch).to <= axis.start)),
    after: years(real.filter(({ when }) => (when as Stretch).from >= axis.end)),
  }
}
