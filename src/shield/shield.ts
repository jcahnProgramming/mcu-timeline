// The spoiler shield's rules. Hidden text is taken out here, before anything is drawn, so it is never in the page: not for
// a screen reader, not in a label or tooltip, not for "find in page". Never hide text with CSS instead.
import type { Filming, Recap, Segment, Watchable } from '../data/queries.ts'

export type Shield = {
  on: boolean
  /** Ids of everything ticked as watched on this device. Never anyone else's. */
  watched: ReadonlySet<string>
  /** What has been revealed in this view: ids of segments and recaps, and of titles and episodes for their notes. */
  revealed: ReadonlySet<string>
}

/** Whether one item is hidden. `covers` is every film and episode it would give away: all have to be watched to show it. */
export const isHidden = ({ on, watched, revealed }: Shield, id: string, covers: string[]) =>
  on && !revealed.has(id) && covers.some((watchable) => !watched.has(watchable))

export const hidesSegment = (shield: Shield, { id, watchableId }: Pick<Segment, 'id' | 'watchableId'>) =>
  isHidden(shield, id, [watchableId])

/** "Captain Marvel", or "Loki S1 E1". */
export const watchableName = ({ titleName, episode }: Pick<Segment, 'titleName' | 'episode'>) =>
  episode ? `${titleName} S${episode.season} E${episode.number}` : titleName

/** What a hidden segment is called: "Captain Marvel · part 2 of 3". */
export const partName = (segment: Pick<Segment, 'titleName' | 'episode' | 'part' | 'parts'>) =>
  `${watchableName(segment)} · part ${segment.part} of ${segment.parts}`

/**
 * A segment as it may be shown. Its title, dates, universe and who placed it stay. Its name, notes and what its crossovers
 * are about go, and so does the source's locator, which often names the scene.
 */
export function shieldSegment(segment: Segment, shield: Shield): Segment {
  if (!hidesSegment(shield, segment)) return segment
  return {
    ...segment,
    name: partName(segment),
    note: null,
    locator: null,
    crossovers: segment.crossovers.map((crossover) => ({ ...crossover, note: '' })),
  }
}

/** The same array when the shield is off, so the timeline isn't laid out again for nothing. */
export const shieldSegments = (segments: Segment[], shield: Shield) =>
  shield.on ? segments.map((segment) => shieldSegment(segment, shield)) : segments

/** Real places stay. What they stood in for, the notes and the locators go. The caller says that something is hidden. */
export function shieldFilming(filming: Filming, hidden: boolean): Filming {
  if (!hidden || filming.status === 'not-researched') return filming
  if (filming.status === 'unknown') return { ...filming, note: '' }
  return {
    ...filming,
    locations: filming.locations.map((location) => ({ ...location, depicts: null, note: null, locator: null })),
  }
}

/** Every film or episode a recap gives away. For a series or season, all of it that has been entered. */
export const coveredBy = ({ ownerId }: Pick<Recap, 'ownerId'>, watchables: Watchable[]) =>
  watchables.filter((item) => [item.id, item.titleId, item.episode?.seasonId].includes(ownerId)).map(({ id }) => id)
