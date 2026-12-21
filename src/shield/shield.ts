// The spoiler shield's rules. Hidden text is taken out here, before anything is drawn, so it is never in the page: not for
// a screen reader, not in a label or tooltip, not for "find in page". Never hide text with CSS instead.
import type { Emblem } from '../compendium/emblem.ts'
import type { AppearanceType, Compendium, Entry, Filming, FullEntry, Recap, Segment, Watchable } from '../data/queries.ts'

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
    linkedName: partName(segment),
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

/** What an entry's card, name and emblem are drawn from. Whatever is hidden isn't in here at all. */
export type ShownEntry = Omit<Entry, 'description' | 'aliases' | 'variants'> & {
  /**
   * True for a variant that nobody has revealed. It has no name, emblem, universe or picture then. Its id stays, to reveal it
   * by: never put that in an address or an attribute.
   */
  hidden: boolean
  description: string | null
  aliases: string[]
  variants: ShownEntry[]
}

/** What an entry's page is drawn from, once its file is here. A hidden variant has no actor, story or links either. */
export type ShownFullEntry = Omit<ShownEntry, 'variants'> & Omit<FullEntry, keyof Entry | 'bio'> & {
  bio: (Omit<FullEntry['bio'][number], 'text'> & { /** Its name for the shield. */ id: string; text: string | null })[]
  /** Kept for a hidden variant too: they go through `shieldSegment`. */
  appearances: FullEntry['appearances']
  variants: ShownFullEntry[]
}

/** The same for every hidden variant, so it says nothing about which one it is. */
const HIDDEN_EMBLEM: Emblem = { monogram: '?', pattern: 'hatch', lane: 'unknown' }

export const hidesVariant = (shield: Shield, { id, introducedBy }: Pick<Entry, 'id' | 'introducedBy'>) =>
  introducedBy !== null && isHidden(shield, id, [introducedBy])

/**
 * An entry as it may be shown. Its name, type and emblem always stay. A one-line description or another name goes while the
 * title that gives it away is unwatched.
 *
 * A variant is different: that it exists at all can be the surprise. So until the title that brings it in is watched, only
 * "A variant from …" is left, and the count.
 *
 * Built field by field, never by copying the entry: given a whole entry, nothing of its story may come along unshielded.
 */
export function shieldEntry(entry: Entry, shield: Shield, names: Compendium['watchableNames']): ShownEntry {
  const { id, type, subtype, parentId, introducedBy, promoted, descriptionRevealedBy } = entry
  const kept = { id, type, subtype, parentId, introducedBy, promoted, descriptionRevealedBy }
  // Where a variant is from would say what it is: a hidden one has no universe and no canon set of its own.
  const places = { homes: entry.homes, canonSets: entry.canonSets }
  const shows = (part: string, revealedBy: string | null) => revealedBy === null || !isHidden(shield, part, [revealedBy])
  if (hidesVariant(shield, entry)) {
    return {
      ...kept,
      hidden: true,
      homes: [], canonSets: [],
      name: `A variant from ${names.get(introducedBy!) ?? 'another title'}`,
      description: null, aliases: [], universe: null, emblem: HIDDEN_EMBLEM, image: null, variants: [],
    }
  }
  const described = shows(`${id}#description`, descriptionRevealedBy)
  return {
    ...kept,
    ...places,
    hidden: false,
    name: entry.name,
    universe: entry.universe,
    emblem: entry.emblem,
    description: described ? entry.description : null,
    aliases: entry.aliases.filter(({ revealedBy }, i) => shows(`${id}#alias-${i}`, revealedBy)).map(({ name }) => name),
    // An alt text says what the picture shows, so it waits for the same title as the description.
    image: described ? entry.image : null,
    variants: entry.variants.map((variant) => shieldEntry(variant, shield, names)),
  }
}

/** All of an entry as it may be shown on its page: what shieldEntry keeps, and its story, links and sources. */
export function shieldFullEntry(entry: FullEntry, shield: Shield, names: Compendium['watchableNames']): ShownFullEntry {
  const { variants: _, ...summary } = shieldEntry(entry, shield, names)
  const variants = entry.variants.map((variant) => shieldFullEntry(variant, shield, names))
  if (summary.hidden) {
    return {
      ...summary, playedBy: null, bio: [], links: [], related: [], appearances: entry.appearances, variants: [],
      source: '', sourceUrl: null, locator: null, via: null, viaUrl: null, verification: entry.verification, verifiedBy: null, verifiedOn: null,
    }
  }
  const shows = (part: string, revealedBy: string | null) => revealedBy === null || !isHidden(shield, part, [revealedBy])
  return {
    ...summary,
    playedBy: entry.playedBy,
    links: entry.links,
    related: entry.related,
    appearances: entry.appearances,
    source: entry.source, sourceUrl: entry.sourceUrl, via: entry.via, viaUrl: entry.viaUrl,
    verification: entry.verification, verifiedBy: entry.verifiedBy, verifiedOn: entry.verifiedOn,
    // A locator can be a name that isn't out yet.
    locator: shield.on ? null : entry.locator,
    bio: entry.bio.map((chunk, i) => {
      const id = `${entry.id}#bio-${i}`
      const shown = shows(id, chunk.revealedBy)
      const locator = shown && (chunk.revealedBy !== null || !shield.on) ? chunk.locator : null
      return { ...chunk, id, text: shown ? chunk.text : null, locator }
    }),
    variants,
  }
}

/** Everything on an entry's page that a reveal can open, the hidden parts of its variants included. */
export function hiddenIn(entry: FullEntry, shield: Shield): string[] {
  const parts: [id: string, revealedBy: string | null][] = [
    [entry.id, entry.introducedBy],
    [`${entry.id}#description`, entry.descriptionRevealedBy],
    ...entry.aliases.map(({ revealedBy }, i): [string, string | null] => [`${entry.id}#alias-${i}`, revealedBy]),
    ...entry.bio.map(({ revealedBy }, i): [string, string | null] => [`${entry.id}#bio-${i}`, revealedBy]),
  ]
  return [
    ...parts.filter(([id, revealedBy]) => revealedBy !== null && isHidden(shield, id, [revealedBy])).map(([id]) => id),
    ...entry.variants.flatMap((variant) => hiddenIn(variant, shield)),
  ]
}

/**
 * Who and what to list for a segment, from its title's file. Nobody while the segment itself is hidden, because who turns up is
 * part of its story. A hidden variant goes as its entry. The universe the segment is set in is left out: the row already says so.
 */
export function shownInSegment(
  segment: Pick<Segment, 'id' | 'watchableId'>, cast: ReadonlyMap<string, { id: string; type: AppearanceType }[]>,
  compendium: Pick<Compendium, 'byId'>, shield: Shield,
): { id: string; name: string; type: AppearanceType }[] {
  if (hidesSegment(shield, segment)) return []
  const shown: { id: string; name: string; type: AppearanceType }[] = []
  const named = new Set<string>()
  for (const { id, type } of cast.get(segment.id) ?? []) {
    if (type === 'setting') continue
    const entry = compendium.byId.get(id)!
    const parent = entry.parentId === null ? null : compendium.byId.get(entry.parentId)!
    if (parent && hidesVariant(shield, entry)) {
      if (!named.has(parent.id)) shown.push({ id: parent.id, name: parent.name, type })
      named.add(parent.id)
      continue
    }
    // "Loki", not "Loki who got away in 2012". The link goes to the right one. A second variant needs its own name.
    const own = parent === null || entry.promoted || named.has(parent.id)
    if (parent && !own) named.add(parent.id)
    shown.push({ id, name: own ? entry.name : parent.name, type })
  }
  return shown
}
