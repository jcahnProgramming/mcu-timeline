// The design's lanes, and which universes in the data belong to each. A new universe in data/universes.yaml
// must be added here too; tests/timeline.test.ts fails until it is.
import type { Segment, Universe } from '../data/queries.ts'

type DesignLane = {
  code: string
  name: string
  /** Colour token in tokens.css. */
  token: string
  /** Empty when the data has no such universe yet. The lane is then not drawn. */
  universes: string[]
}

export const DESIGN_LANES: DesignLane[] = [
  { code: '616', name: 'Sacred Timeline', token: '--lane-616', universes: ['universe-earth-616'] },
  { code: 'LOKI', name: 'Loki’s branches', token: '--lane-loki', universes: ['universe-loki-2012-branch'] },
  { code: '10005', name: 'Fox X-Men universe', token: '--lane-x10005', universes: ['universe-earth-10005'] },
  { code: 'SONY', name: 'Sony’s universe', token: '--lane-ssu', universes: [] },
  { code: 'RAIMI', name: 'Raimi Spider-Man', token: '--lane-raimi', universes: [] },
  { code: 'WEBB', name: 'Webb Spider-Man', token: '--lane-webb', universes: [] },
  { code: 'WHAT', name: 'What If…', token: '--lane-whatif', universes: [] },
  { code: 'TV', name: 'Marvel TV era', token: '--lane-tv', universes: [] },
  { code: '828', name: 'Earth-828', token: '--lane-e828', universes: [] },
  { code: 'FOX', name: 'Other Fox films', token: '--lane-foxother', universes: [] },
  { code: '∞', name: 'Outside time', token: '--lane-outside', universes: ['universe-tva', 'universe-the-void'] },
]
const DATE_UNKNOWN = { code: '?', name: 'Date unknown', token: '--lane-unknown' }

const designLaneOf = (id: string) => DESIGN_LANES.find(({ universes }) => universes.includes(id))

/** Names too long for the No-year column. */
const SHORT_NAMES: Record<string, string> = { 'universe-tva': 'TVA', 'universe-the-void': 'The Void' }
export const shortName = ({ id, name }: { id: string; name: string }) => SHORT_NAMES[id] ?? name

export type LaneStyle = { code: string; token: string }

/** A universe nobody has given a lane yet still shows, in plain ink with its initials. It is never dropped. */
export function laneStyle({ id, name }: { id: string; name: string }): LaneStyle {
  const lane = designLaneOf(id)
  if (lane) return { code: lane.code, token: lane.token }
  const initials = name.split(/\s+/).map((word) => word[0]).join('').slice(0, 5).toUpperCase()
  return { code: initials, token: '--ink' }
}

export type Lane = LaneStyle & {
  id: string
  name: string
  universes: Universe[]
  /** Only dated lanes have anything on the plot. The other two fill the No-year column. */
  kind: 'dated' | 'outside-time' | 'undated'
  segments: Segment[]
}

/** One lane per universe, in lane order. Universes that share a design lane share it here. Date unknown is last. */
export function buildLanes(universes: Universe[], segments: Segment[]): Lane[] {
  const lanes = new Map<string, Lane>()
  const laneOf = new Map<string, Lane>()
  for (const universe of universes) {
    const design = designLaneOf(universe.id)
    const id = design?.code ?? universe.id
    let lane = lanes.get(id)
    if (lane) {
      lane.universes.push(universe)
      lane.name = design!.name
    } else {
      lane = {
        ...laneStyle(universe),
        id,
        name: universe.name,
        universes: [universe],
        kind: universe.kind === 'outside-time' ? 'outside-time' : 'dated',
        segments: [],
      }
      lanes.set(id, lane)
    }
    laneOf.set(universe.id, lane)
  }

  const undated: Segment[] = []
  for (const segment of segments) {
    if (segment.date.kind === 'undated') undated.push(segment)
    else laneOf.get(segment.universeId)!.segments.push(segment)
  }
  const unknown: Lane = { ...DATE_UNKNOWN, id: DATE_UNKNOWN.code, universes: [], kind: 'undated', segments: undated }
  return [...lanes.values(), ...(undated.length > 0 ? [unknown] : [])]
}
