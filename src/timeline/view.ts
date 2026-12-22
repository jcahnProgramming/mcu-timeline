// What the timeline shows, remembered on the device: which canon sets and universes, and Calm or Everything. Versioned like the
// other saved data. Version 2 (0.10.0) added canon sets; a version 1 view gets none added, which shows what it always showed.
import type { CanonSet, Segment, Universe } from '../data/queries.ts'
import { createSaved, UnreadableError, type SavedStorage } from '../saved.ts'
import { buildLanes, type Lane } from './lanes.ts'

export type TimelineView = {
  /** Ids of universes shown beside the main one, or all there are. Ids that aren't in the data are kept, and ignored. */
  universes: 'all' | string[]
  /**
   * Canon sets added beyond those on by default, such as the Spider-Verse films. The Compendium follows them too. Ids that
   * aren't in the data are kept, and ignored.
   */
  sets: string[]
  /** The full timeline, every label at once. */
  everything: boolean
}

export const CALM_VIEW: TimelineView = { universes: [], sets: [], everything: false }

export function parseTimelineView({ universes, sets, everything }: Record<string, unknown>): TimelineView {
  if (typeof everything !== 'boolean') throw new UnreadableError('a setting in it is neither on nor off')
  if (!Array.isArray(sets) || sets.some((id) => typeof id !== 'string')) throw new UnreadableError('the list of canon sets in it isn’t a list of ids')
  if (universes === 'all') return { universes, sets: [...new Set<string>(sets)], everything }
  if (!Array.isArray(universes) || universes.some((id) => typeof id !== 'string')) {
    throw new UnreadableError('the list of universes in it isn’t a list of ids')
  }
  return { universes, sets: [...new Set<string>(sets)], everything }
}

export const TIMELINE_VERSION = 2
export const TIMELINE_UPGRADES = { 1: (view: Record<string, unknown>) => ({ ...view, sets: [] }) }

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** What a saved view showed, in a few words, for a copy in Settings. It may be given anything, so it checks every field. */
export function describeTimelineView({ universes, sets, everything }: Record<string, unknown>): string | null {
  const parts = [everything === true ? 'the Everything view' : everything === false ? 'the calm view' : null]
  if (universes === 'all') parts.push('every universe')
  else if (Array.isArray(universes)) parts.push(universes.length === 0 ? 'the main universe alone' : `${plural(universes.length, 'other universe')} beside the main one`)
  if (Array.isArray(sets) && sets.length > 0) parts.push(`${plural(sets.length, 'canon set')} added`)
  const known = parts.filter((part): part is string => part !== null)
  return known.length === 0 ? null : known.join(', ')
}

/** A setting: a copy that reads fine is an earlier choice than the one stored, and goes. */
export const createTimelineView = (storage: () => SavedStorage) =>
  createSaved({
    key: 'mcu-timeline:timeline', version: TIMELINE_VERSION, empty: CALM_VIEW, parse: parseTimelineView, storage, upgrade: TIMELINE_UPGRADES,
    setting: true, describe: describeTimelineView,
  })

/** The canon sets in view: those on by default, and those added. */
export const setsInView = (canonSets: CanonSet[], { sets }: Pick<TimelineView, 'sets'>) =>
  new Set(canonSets.filter(({ id, on }) => on || sets.includes(id)).map(({ id }) => id))

/** The universes that can be shown: those of the sets in view, apart from any that wait to be asked for until their set is added. */
export const universesInView = (universes: Universe[], inView: Set<string>, { sets }: Pick<TimelineView, 'sets'>) =>
  universes.filter(({ canonSet, on }) => inView.has(canonSet) && (on || sets.includes(canonSet)))

/**
 * Whether a segment is in view: its universe can be shown, and its title is in a set in view, or Marvel counts it as MCU.
 * A tie-in comic set in the Sacred Timeline waits for its own set to be added.
 */
export const segmentInView = (segment: Pick<Segment, 'universeId' | 'canonSet' | 'canonStatus'>, inView: Set<string>, universeIds: Set<string>) =>
  universeIds.has(segment.universeId) && (inView.has(segment.canonSet) || segment.canonStatus === 'treated-as-mcu')

/** Adds canon sets, and puts their universes on show beside the main one. */
export function withSets(view: TimelineView, ids: string[], universes: Universe[]): TimelineView {
  const added = universes.filter(({ canonSet }) => ids.includes(canonSet)).map(({ id }) => id)
  return {
    ...view,
    sets: [...new Set([...view.sets, ...ids])],
    universes: view.universes === 'all' ? 'all' : [...new Set([...view.universes, ...added])],
  }
}

/** Takes a canon set away, with its universes from the list of those shown. */
export function withoutSet(view: TimelineView, set: string, universes: Universe[]): TimelineView {
  const gone = new Set(universes.filter(({ canonSet }) => canonSet === set).map(({ id }) => id))
  return { ...view, sets: view.sets.filter((id) => id !== set), universes: view.universes === 'all' ? 'all' : view.universes.filter((id) => !gone.has(id)) }
}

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
