// Made-up segments for testing the layout and measuring speed. Test code only: nothing in src/ or scripts/ may import it,
// and it never goes into data/ or public/data/.
import type { SegmentDate } from '../../src/data/formatDate.ts'
import type { Segment, Universe } from '../../src/data/queries.ts'

/** The same numbers every run. */
export function random(seed = 1): () => number {
  let state = seed
  return () => {
    state = (Math.imul(state, 48271) >>> 0) % 2147483647
    return state / 2147483647
  }
}

/** Skewed like the real thing is expected to be: three quarters since 2008, a few in antiquity, a few after the present. */
export function syntheticYear(next: () => number): number {
  const era = next()
  if (era < 0.02) return -1 - Math.floor(next() * 5000)
  if (era < 0.05) return 1 + Math.floor(next() * 1899)
  if (era < 0.18) return 1900 + Math.floor(next() * 100)
  if (era < 0.25) return 2000 + Math.floor(next() * 8)
  if (era < 0.99) return 2008 + Math.floor(next() * 19)
  return 2029 + Math.floor(next() * 3)
}

export function syntheticSegments(like: Segment, universes: Universe[], count: number): Segment[] {
  const next = random()
  const homes = universes.filter(({ kind }) => kind !== 'outside-time')
  return Array.from({ length: count }, (_, i) => {
    const year = syntheticYear(next)
    const shape = next()
    const end = shape < 0.15 && year > 0 ? year + 1 + Math.floor(next() * 4) : year
    const date: SegmentDate = {
      kind: 'dated',
      start: { year, month: null, day: null },
      end: { year: end, month: null, day: null },
      approximate: next() < 0.2,
      asStated: null,
    }
    const home = homes[next() < 0.6 ? 0 : Math.floor(next() * homes.length)]!
    const other = homes[Math.floor(next() * homes.length)]!
    const placement = next() < 0.6 ? 'official' : 'fan-placed'
    return {
      ...like,
      id: `film-synthetic/${i}`,
      name: `Synthetic segment ${i} ${'x'.repeat(Math.floor(next() * 40))}`,
      date,
      placement,
      universeId: home.id,
      universeName: home.name,
      crossovers: next() < 0.05 && other !== home ? [{ universeId: other.id, universeName: other.name, note: 'synthetic' }] : [],
    } satisfies Segment
  }).sort((a, b) => (a.date.kind === 'dated' && b.date.kind === 'dated' ? a.date.start.year - b.date.start.year : 0))
}
