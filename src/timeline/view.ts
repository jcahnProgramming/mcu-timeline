// What the timeline shows, remembered on the device: which universes, and Calm or Everything. Versioned like the other saved data.
import type { Segment, Universe } from '../data/queries.ts'
import { createSaved, UnreadableError, type SavedStorage } from '../saved.ts'
import { buildLanes, type Lane } from './lanes.ts'

export type TimelineView = {
  /** Ids of universes shown beside the main one, or all there are. Ids that aren't in the data are kept, and ignored. */
  universes: 'all' | string[]
  /** The full timeline, every label at once. */
  everything: boolean
}

export const CALM_VIEW: TimelineView = { universes: [], everything: false }

export function parseTimelineView({ universes, everything }: Record<string, unknown>): TimelineView {
  if (typeof everything !== 'boolean') throw new UnreadableError('a setting in it is neither on nor off')
  if (universes === 'all') return { universes, everything }
  if (!Array.isArray(universes) || universes.some((id) => typeof id !== 'string')) {
    throw new UnreadableError('the list of universes in it isn’t a list of ids')
  }
  return { universes, everything }
}

export const createTimelineView = (storage: () => SavedStorage) =>
  createSaved({ key: 'mcu-timeline:timeline', version: 1, empty: CALM_VIEW, parse: parseTimelineView, storage })

const MAIN_UNIVERSE = 'universe-earth-616'

/** Every lane that can be picked, the main one first. Unlike on the full timeline, undated segments stay with their universe. */
export function pickableLanes(universes: Universe[], segments: Segment[]): Lane[] {
  const lanes = buildLanes(universes, segments)
    .filter(({ kind }) => kind !== 'undated')
    .map((lane) => {
      const ids = new Set(lane.universes.map(({ id }) => id))
      return { ...lane, segments: segments.filter(({ universeId }) => ids.has(universeId)) }
    })
  const isMain = (lane: Lane) => lane.universes.some(({ id }) => id === MAIN_UNIVERSE)
  return [...lanes.filter(isMain), ...lanes.filter((lane) => !isMain(lane))]
}

/** The first is always shown. */
export const shownLanes = (lanes: Lane[], { universes }: TimelineView) =>
  universes === 'all' ? lanes : lanes.filter((lane, i) => i === 0 || lane.universes.some(({ id }) => universes.includes(id)))

/** Adds or takes away one lane. Picking the last one by hand isn't "all": a universe added later stays out until it is asked for. */
export function withLane(view: TimelineView, lanes: Lane[], lane: Lane, on: boolean): TimelineView {
  const ids = lane.universes.map(({ id }) => id)
  const now = view.universes === 'all' ? lanes.slice(1).flatMap((one) => one.universes.map(({ id }) => id)) : view.universes
  const others = now.filter((id) => !ids.includes(id))
  return { ...view, universes: on ? [...others, ...ids] : others }
}
