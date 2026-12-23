// The typed data layer. Components read the data through these types and functions, and never care which file it came from:
// see files.ts for the files and db.ts for loading them. There is no SQL in the app: the build runs it (scripts/lib/read-db.ts).
import type { Emblem } from '../compendium/emblem.ts'
import { citation, type Core } from './files.ts'
import type { SegmentDate } from './formatDate.ts'

import type { CanonStatus, DesignationStatus, Scope, TitleKind, TypeId, Verb } from './kinds.ts'
export type { CanonStatus, DesignationStatus, Scope, TitleKind, TypeId, Verb } from './kinds.ts'

/** disputed: sources with standing disagree, and the note says who says what. Only a segment can be disputed. */
export type Placement = 'official' | 'fan-placed' | 'disputed'

/** first-hand = checked in the source itself; secondary = read somewhere else, so far. */
export type Verification = 'secondary' | 'first-hand'

export type Citation = {
  source: string
  sourceUrl: string | null
  locator: string | null
  /** Where it was actually read, when that wasn't the source itself. */
  via: string | null
  viaUrl: string | null
  verification: Verification
  verifiedBy: string | null
  verifiedOn: string | null
}

export type Crossover = { universeId: string; universeName: string; note: string }

/** A family of titles and universes, such as the MCU or the comics. `on`: shown to someone who hasn't chosen. */
export type CanonSet = { id: string; name: string; description: string; on: boolean }

/** A universe's number and how sure we are of it. Universes without one have none: it is never made up. */
export type Designation = {
  name: string
  status: DesignationStatus
  note: string | null
  /** Other numbers it has been given, each with its own standing. */
  aliases: ({ name: string; status: DesignationStatus; note: string | null } & Citation)[]
} & Citation

export type Universe = {
  id: string
  name: string
  /** sliding-time: a history that slides along, as the comics' does. Its stories are placed by when they were published. */
  kind: 'universe' | 'branch' | 'outside-time' | 'sliding-time'
  /** What it is, in a line. Never what happens in it, because the shield doesn't hide this. */
  description: string
  canonSet: string
  /** Offered without adding its canon set. */
  on: boolean
  designation: Designation | null
  /** Universes with the same number that are other histories, such as the MCU's Earth-616 and the comics'. */
  distinctFrom: string[]
}

/** Where a title stands as canon, and who says so. */
export type TitleCanon = { status: CanonStatus; note: string | null } & Citation

/** Something you can tick off: a film, special, short, comic issue, novel or game, or one episode. */
export type Watchable = {
  id: string
  name: string
  /** The film or series it belongs to. For anything but an episode, that is itself. */
  titleId: string
  titleName: string
  kind: TitleKind
  /** The builder's Type chip. */
  type: TypeId
  /** Whether it is watched, read or played. */
  verb: Verb
  scope: Scope
  canonSet: string
  canon: TitleCanon
  /** Null for anything that isn't an episode. */
  episode: { seasonId: string; seasonName: string; season: number; number: number } | null
  /** A comic issue's run and number as printed. */
  issue: { runId: string; number: string } | null
  releaseDate: string
  /** Null when sources disagree, nobody has entered it, or it isn't watched. Never guess one. May hold seconds, as a fraction. */
  runtimeMinutes: number | null
  /** Something read: its pages, when a source says. Null otherwise. */
  pages: number | null
  /** Null when nobody has placed it in story order yet. */
  storyOrder: ({ key: number; placement: Placement; note: string | null } & Citation) | null
  /** Where the film or series can be watched. Empty when that hasn't been entered. */
  streaming: string[]
  /** Every universe one of its segments is set in, in lane order. */
  universes: { id: string; name: string }[]
  /** A caveat about the film or series, such as what hasn't been entered yet. */
  titleNote: string | null
  /** A caveat about this episode. */
  note: string | null
  crossovers: Crossover[]
}

export type Segment = {
  id: string
  /** As read, for labels and anything else that can't hold a link. */
  name: string
  /** The name with its {text|id} links to the Compendium. Show it with `Linked`, and the note too. */
  linkedName: string
  /** Where it comes among the parts of its film or episode, from 1, and how many there are. */
  part: number
  parts: number
  watchableId: string
  /** The film or series it belongs to. */
  titleId: string
  titleName: string
  titleKind: TitleKind
  /** Null for anything that isn't an episode. */
  episode: { season: number; number: number; name: string } | null
  universeId: string
  universeName: string
  universeDesignation: string | null
  /** The canon set of its title, and where that title stands as canon. */
  canonSet: string
  canonStatus: CanonStatus
  date: SegmentDate
  /** Set when its date is another segment's: the same moment, seen again. The date above is that one's. */
  sameTimeAs: string | null
  placement: Placement
  crossovers: Crossover[]
} & Citation

export type Place = {
  id: string
  name: string
  kind: 'studio' | 'backlot' | 'on-location'
  city: string
  region: string
  country: string
  latitude: number
  longitude: number
}

export type FilmingLocation = {
  place: Place
  /** What it stood in for on screen. Null when the place plays itself. */
  depicts: string | null
  note: string | null
} & Citation

/** "Nobody has looked" and "looked, found nothing reliable" are different answers. Keep them apart. */
export type Filming =
  | { status: 'not-researched' }
  | { status: 'unknown'; note: string }
  | { status: 'known'; locations: FilmingLocation[] }

/** official = posted by a Marvel channel. curated = anyone else's, picked by the owner. */
export type Recap = {
  id: string
  url: string
  kind: 'official' | 'curated'
  /** The video's own title. */
  label: string
  channel: string
  /** The day someone opened the link and read who posted it. */
  checkedOn: string
  /** The title, season or episode it is a recap of. */
  ownerId: string
  ownerKind: 'title' | 'season' | 'episode'
}

/** One thing filmed at a place, with the segment it is in. */
export type SegmentAtPlace = { segment: Segment; filming: Omit<FilmingLocation, 'place'> }

export type PlaceDetail = Place & { note: string | null; coordinatesFrom: { source: string; url: string | null; locator: string | null } }

export type EntryType = 'character' | 'item' | 'group' | 'concept' | 'place'
export type EntrySubtype = 'book' | 'tool' | 'organisation' | 'universe' | 'time' | 'event'

/**
 * The part someone or something plays in a segment. unknown: it is there, and no source says what part it has. mentioned: only
 * talked about, or seen in a photo. setting: the segment is set in the universe the entry is about, worked out by the build.
 */
export type AppearanceType = 'lead' | 'supporting' | 'guest' | 'cameo' | 'voice' | 'flashback' | 'unknown' | 'mentioned' | 'setting'

export type EventKind =
  | 'dies' | 'returns' | 'missing' | 'blip' | 'unblip' | 'crosses' | 'becomes'
  | 'formed' | 'disbanded' | 'reformed' | 'built' | 'destroyed' | 'restored'

/**
 * Something that happens to a character, group or place. A first appearance is never one of these: the app works it out.
 * `at`: where it happened, when this segment only tells of it later. `travelledFrom`: it happens to them as a visitor.
 */
export type LifeEvent = {
  segmentId: string; entryId: string; kind: EventKind; text: string; /** Only for crossing over. */ to: string | null
  travelledFrom: string | null; at: string | null
} & Citation

export type HandoverKind =
  | 'held' | 'kept' | 'found' | 'given' | 'taken' | 'traded' | 'created' | 'copied' | 'split' | 'destroyed' | 'restored' | 'lost'
  | 'returned' | 'unknown'

/** An entry or variant, nobody at all, or nobody knows. The last two are different answers. */
export type Holder = { kind: 'entry'; id: string } | { kind: 'nobody' } | { kind: 'unknown' }

export type CustodyRecord = {
  segmentId: string
  itemId: string
  holder: Holder
  how: HandoverKind
  /** Null when no source says who had it just before. */
  from: Holder | null
  text: string | null
  /** Set when nobody knows whether this came before or after the record next to it. */
  orderNote: string | null
  /**
   * Which of them is visiting from another year, by the segment each set off from. A visiting item's records are a chain of
   * their own, apart from its life in its own time.
   */
  travelled: Visit
} & Citation

export type Visit = { item: string | null; holder: string | null; from: string | null }

export type StoryLocation = { segmentId: string; entryId: string; placeId: string; travelledFrom: string | null } & Citation

/** joined: here. member: is one now. still: is one, and never stopped since last time. left: here. */
export type Membership = {
  segmentId: string; entryId: string; groupId: string; how: 'joined' | 'member' | 'still' | 'left'; travelledFrom: string | null
} & Citation

/** Where one variant splits off from another, is copied from it, or turns into it. */
export type Origin = { id: string; fromId: string; segmentId: string; kind: 'branch' | 'copy' | 'becomes' } & Citation

/** What happens to everyone and everything, for their own timelines. Nothing in it has been through the shield. */
export type Lives = {
  events: LifeEvent[]
  /** In the order it happened, item by item. */
  custody: CustodyRecord[]
  locations: StoryLocation[]
  memberships: Membership[]
  origins: Origin[]
  /** Who says what part someone plays, by `appearanceKey`. */
  appearanceSources: Map<string, Citation>
}
/** One appearance: someone in a segment, or someone visiting it from another year, who can be there as well. */
export const appearanceKey = (segmentId: string, entryId: string, travelledFrom: string | null = null) =>
  travelledFrom === null ? `${segmentId} ${entryId}` : `${segmentId} ${entryId} from ${travelledFrom}`

/** One paragraph of a bio. Null `revealedBy` is safe for anyone; otherwise that film or episode gives it away. */
export type BioChunk = { revealedBy: string | null; text: string } & Citation

export type SeeThemLink = { kind: 'marvel' | 'wikipedia' | 'disney-plus' | 'other'; label: string; url: string; checkedOn: string }

export type EntryImage = {
  file: string; width: number; height: number; alt: string; credit: string; sourceUrl: string; licence: string | null
}

/**
 * A Compendium entry, or one variant of one, as the index has it: enough to name it, file it, find it and show its card. The
 * rest is in its own file: see FullEntry.
 */
export type Entry = {
  id: string
  type: EntryType
  subtype: EntrySubtype | null
  name: string
  description: string
  descriptionRevealedBy: string | null
  aliases: { name: string; revealedBy: string | null }[]
  /** A variant's home, or the universe an entry is about. Null when neither applies or no source says. */
  universe: { id: string; name: string } | null
  /** Universes it is from: its own, or else where the segments it is in are set. Empty when it is in none yet. */
  homes: string[]
  /** The canon sets of the titles it is in, and of its homes. Empty when it is in none yet. */
  canonSets: string[]
  emblem: Emblem
  image: EntryImage | null
  /** Null for anything but a variant. */
  parentId: string | null
  /**
   * What first shows that there is such a thing. Until one of them is watched, all of it is hidden. Empty: always shown, as
   * nearly every entry is. An entry has some only when its very name gives a story away.
   */
  introducedBy: string[]
  /** A variant with a page of its own. */
  promoted: boolean
  variants: Entry[]
}

/** All of an entry or variant, once its file is here. */
export type FullEntry = Omit<Entry, 'variants'> & {
  playedBy: string | null
  /** Empty when nobody has written it yet. */
  bio: BioChunk[]
  links: SeeThemLink[]
  related: string[]
  variants: FullEntry[]
  /** Its own. An entry with variants has none: see `appearancesOf`. A visit from another year is one too, with `travelledFrom`. */
  appearances: EntryAppearance[]
} & Citation

/** `through`: seen only acting through that one's body, which is in the same part as itself. */
export type EntryAppearance = { segmentId: string; type: AppearanceType; travelledFrom: string | null; through: string | null }
/** Someone or something in a segment, from its title's file. */
export type CastMember = { id: string; type: AppearanceType; travelledFrom: string | null; through: string | null }

/** Everything a saved list or saved progress is read against. */
export type Catalog = {
  watchables: Watchable[]
  /** In order. */
  canonSets: CanonSet[]
  universes: Universe[]
  /** Retired ids, each with the live id that replaced it. */
  aliases: Map<string, string>
  recaps: Recap[]
}

export type DataSummary = {
  titles: number
  episodes: number
  segments: number
  universes: number
  places: number
  sources: number
  variants: number
  /** Segments by who placed them. The three add up to `segments`. */
  official: number
  fanPlaced: number
  disputed: number
}

/** Everything that can be ticked off, in story order, with unplaced entries last. Read once, when core arrives. */
export const loadCatalog = (core: Core): Catalog => core.catalog

/** Worked out by the build, over the whole data. */
export const summarizeData = (core: Core): DataSummary => core.summary

/** Every universe in lane order, including any with no segments yet. */
export const listUniverses = (core: Core): Universe[] => core.catalog.universes

/**
 * Every segment, or one title's: dated ones by start date, then outside time, then undated; by lane within each.
 */
export function listSegments(core: Core, titleId: string | null = null): Segment[] {
  return titleId === null ? core.segments : core.segments.filter((segment) => segment.titleId === titleId)
}

/** Where a segment was filmed, from its title's file. */
export const filmingOf = (filming: ReadonlyMap<string, Filming>, segmentId: string): Filming =>
  filming.get(segmentId) ?? { status: 'not-researched' }

/** 'not-found': there are entries, but not this one. 'nothing-entered': there are none of its kind at all. */
export type Found = {
  /** The live id, when it was looked up by a retired one. */
  id: string
  name: string
  context: string | null
}
export type Lookup = Found | 'not-found' | 'nothing-entered'

/** A retired id still finds the thing that replaced it. */
const live = (core: Core, id: string) => core.catalog.aliases.get(id) ?? id

/** Names a title, season or episode. For the last two, `context` is the series. */
export function findTitle(core: Core, wanted: string): Lookup {
  const id = live(core, wanted)
  const title = core.titles.get(id)
  if (title) return { id, name: title.name, context: null }
  const season = core.seasons.get(id)
  if (season) return { id, name: season.name, context: core.titles.get(season.titleId)!.name }
  const episode = core.catalog.watchables.find((one) => one.id === id && one.episode !== null)
  if (episode) return { id, name: episode.name, context: `${episode.titleName}, season ${episode.episode!.season} episode ${episode.episode!.number}` }
  return core.titles.size === 0 ? 'nothing-entered' : 'not-found'
}

/** Names a filming place. `context` is where it is. */
export function findPlace(core: Core, wanted: string): Lookup {
  const id = live(core, wanted)
  const place = core.places.get(id)
  if (place) return { id, name: place.name, context: `${place.city}, ${place.region}, ${place.country}` }
  return core.places.size === 0 ? 'nothing-entered' : 'not-found'
}

export type Compendium = {
  /** In alphabetical order, leaving out "The", with variants inside their entry. */
  entries: Entry[]
  /** Every entry and every variant. */
  byId: Map<string, Entry>
  /** The hash in each entry's file name. Only an entry has one: its variants are in it. */
  files: ReadonlyMap<string, string>
  /** What to call the film or episode that gives something away: "Loki S1 E1". */
  watchableNames: Map<string, string>
}

/** "The Avengers" is under A, and "S.H.I.E.L.D." under S. */
export const sortingName = (name: string) => name.replace(/^(?:the|dr\.|mr\.) /i, '').replace(/^[^\p{L}\p{N}]+/u, '')

/** Names a Compendium entry or variant. For a variant, `context` is its entry's id. */
export function findEntry(core: Core, compendium: Compendium, wanted: string): Lookup {
  const id = live(core, wanted)
  const entry = compendium.byId.get(id)
  if (entry) return { id, name: entry.name, context: entry.parentId }
  return compendium.byId.size === 0 ? 'nothing-entered' : 'not-found'
}

/** The entry whose file holds this entry or variant. */
export const fileOwner = (compendium: Compendium, id: string) => compendium.byId.get(id)?.parentId ?? id

/** What a title page says about the title itself beyond its watchables: where it stands as canon, its credits, its comic run. */
export type TitleFacts = {
  id: string
  name: string
  kind: TitleKind
  canonSet: CanonSet
  canon: TitleCanon
  /** As printed or billed, plain text: "Writer", "Stan Lee". */
  credits: { role: string; name: string }[]
  /** A comic issue: its run, number and cover date. */
  issue: { run: { id: string; name: string; volume: number; publisher: string | null }; number: string; coverDate: string | null } | null
  /** A run: its volume and publisher, and its issues in order. */
  run: { volume: number; publisher: string | null; issues: Watchable[] } | null
}

export function titleFacts(core: Core, id: string): TitleFacts | null {
  const title = core.titles.get(id)
  if (!title) return null
  const runOf = (runId: string) => {
    const run = core.titles.get(runId)!
    return { id: runId, name: run.name, volume: run.run!.volume, publisher: run.run!.publisher }
  }
  return {
    id, name: title.name, kind: title.kind,
    canonSet: core.canonSetById.get(title.set)!,
    canon: { status: title.canon[0], note: title.canon[1], ...citation(core.sources, title.canon[2]) },
    credits: (title.credits ?? []).map(([role, name]) => ({ role, name })),
    issue: title.comic ? { run: runOf(title.comic.run), number: title.comic.issue, coverDate: title.comic.cover ?? null } : null,
    run: title.run
      ? {
          volume: title.run.volume, publisher: title.run.publisher,
          issues: core.catalog.watchables.filter(({ issue }) => issue?.runId === id)
            .sort((a, b) => a.releaseDate.localeCompare(b.releaseDate) || a.issue!.number.localeCompare(b.issue!.number, 'en', { numeric: true })),
        }
      : null,
  }
}
