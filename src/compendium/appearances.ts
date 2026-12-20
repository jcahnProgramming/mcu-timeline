import type { AppearanceType, Segment } from '../data/queries.ts'
import { shieldSegment, type Shield, type ShownEntry, type ShownFullEntry } from '../shield/shield.ts'
import { spanOf } from '../timeline/years.ts'

export type ShownAppearance = {
  /** Through the shield already: a hidden one keeps its title, date and universe. */
  segment: Segment
  /** The largest part any of the entry plays. "mentioned" only when nothing of it is really there. */
  type: AppearanceType
  /** Which of the entry's variants are in it. Hidden ones are in here as their stand-ins. */
  variants: ShownEntry[]
  /** The part each of those plays, by variant id. */
  types: ReadonlyMap<string, AppearanceType>
}

/** From the largest part to the smallest. */
export const TYPE_NAMES: Record<AppearanceType, string> = {
  lead: 'Lead / main', supporting: 'Supporting', guest: 'Guest', cameo: 'Cameo', voice: 'Voice only', flashback: 'Flashback',
  unknown: 'Part unknown', setting: 'Set here', mentioned: 'Mentioned / photo',
}
const ORDER = Object.keys(TYPE_NAMES) as AppearanceType[]
export const byPart = (a: { type: AppearanceType }, b: { type: AppearanceType }) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type)
const larger = (a: AppearanceType, b: AppearanceType) => (ORDER.indexOf(a) <= ORDER.indexOf(b) ? a : b)

/** Whether it is really there, and isn't only talked about. */
export const isThere = (type: AppearanceType) => type !== 'mentioned'

/** Dated parts first, in order, then those outside time, then those nobody can date. */
const position = (segment: Segment): [number, number, number] => {
  const span = spanOf(segment)
  return span
    ? [0, span.start.year, (span.start.month ?? 0) * 100 + (span.start.day ?? 0)]
    : [segment.date.kind === 'outside-time' ? 1 : 2, 0, 0]
}

/** One row per segment that an entry or any of its variants is in, in timeline order. */
export function appearancesOf(entry: ShownFullEntry, segments: Segment[], shield: Shield): ShownAppearance[] {
  const tags = [entry, ...entry.variants].flatMap((owner) => owner.appearances.map((one) => ({ ...one, owner })))
  const bySegment = Map.groupBy(tags, ({ segmentId }) => segmentId)
  return segments
    .filter(({ id }) => bySegment.has(id))
    .map((segment) => {
      const here = bySegment.get(segment.id)!
      const variants = here.filter(({ owner }) => owner !== entry)
      return {
        segment: shieldSegment(segment, shield),
        type: here.map(({ type }) => type).reduce(larger),
        variants: variants.map(({ owner }) => owner),
        types: new Map(variants.map(({ owner, type }) => [owner.id, type])),
      }
    })
    .sort((a, b) => {
      const [x, y] = [position(a.segment), position(b.segment)]
      return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]
    })
}
