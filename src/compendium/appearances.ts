import type { AppearanceKind, Segment } from '../data/queries.ts'
import { shieldSegment, type Shield, type ShownEntry } from '../shield/shield.ts'
import { spanOf } from '../timeline/years.ts'

export type ShownAppearance = {
  /** Through the shield already: a hidden one keeps its title, date and universe. */
  segment: Segment
  /** "mentioned" only when nothing of the entry is really there. */
  kind: AppearanceKind
  /** Which of the entry's variants are in it. Hidden ones are in here as their stand-ins. */
  variants: ShownEntry[]
  /** How each of those is in it, by variant id. */
  kinds: ReadonlyMap<string, AppearanceKind>
}

const STRENGTH: Record<AppearanceKind, number> = { appears: 0, setting: 1, mentioned: 2 }

/** Dated parts first, in order, then those outside time, then those nobody can date. */
const position = (segment: Segment): [number, number, number] => {
  const span = spanOf(segment)
  return span
    ? [0, span.start.year, (span.start.month ?? 0) * 100 + (span.start.day ?? 0)]
    : [segment.date.kind === 'outside-time' ? 1 : 2, 0, 0]
}

/** One row per segment that an entry or any of its variants is in, in timeline order. */
export function appearancesOf(entry: ShownEntry, segments: Segment[], shield: Shield): ShownAppearance[] {
  const tags = [entry, ...entry.variants].flatMap((owner) => owner.appearances.map((one) => ({ ...one, owner })))
  const bySegment = Map.groupBy(tags, ({ segmentId }) => segmentId)
  return segments
    .filter(({ id }) => bySegment.has(id))
    .map((segment) => {
      const here = bySegment.get(segment.id)!
      const variants = here.filter(({ owner }) => owner !== entry)
      return {
        segment: shieldSegment(segment, shield),
        kind: here.reduce((best, { kind }) => (STRENGTH[kind] < STRENGTH[best] ? kind : best), here[0]!.kind),
        variants: variants.map(({ owner }) => owner),
        kinds: new Map(variants.map(({ owner, kind }) => [owner.id, kind])),
      }
    })
    .sort((a, b) => {
      const [x, y] = [position(a.segment), position(b.segment)]
      return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]
    })
}
