// The data files the build writes and the app reads, and how the app turns them back into what queries.ts describes.
// scripts/lib/split.ts writes them. Change a shape here and you must bump SCHEMA_VERSION in manifest.ts.
//
// - core: titles, episodes, segments, universes, recaps, places, sources. Every page needs it, so it comes first.
// - index: every Compendium entry's name, kind, emblem and one-line description. Fetched when something first needs it.
// - details: one file per title (where its parts were filmed, who is in them), per entry (its story, appearances and what
//   happens to it), and per filming place. Fetched when a page needs that one.
//
// Fields that are usually empty are left out, and citations name their source by id: core has the sources.
import { TITLE_KINDS } from './kinds.ts'
import type {
  AppearanceType, BioChunk, CanonSet, CanonStatus, CastMember, Catalog, Designation, DesignationStatus, Citation, Compendium, CustodyRecord, DataSummary,
  EntryAppearance, EntryImage, EntrySubtype, EntryType, EventKind, Filming, FullEntry, HandoverKind, Holder, LifeEvent, Lives, Membership, Origin,
  Place, PlaceDetail, Placement, Recap, Scope, SeeThemLink, Segment, SegmentAtPlace, StoryLocation, TitleKind, Universe, Watchable, Entry,
} from './queries.ts'
import { appearanceKey } from './queries.ts'
import type { SegmentDate } from './formatDate.ts'

/** A citation: source id, then what is only there when it applies. */
export type Cite = { s: string; l?: string; v?: string; f?: 1; b?: string; o?: string }

/**
 * Who of a custody record is visiting from another year: the item, the holder or the one it came from, by the segment each
 * set off from. Left off the record when none is.
 */
export type VisitOf = { i?: string; h?: string; f?: string }

/** A list with what is left off at its end left off in the file too, so a field nearly nothing has costs nothing. */
export const trimmed = <T extends unknown[]>(tuple: T): T => {
  const list = [...tuple]
  while (list.length > 0 && (list.at(-1) === undefined || list.at(-1) === null)) list.pop()
  return list as T
}

export type CoreFile = {
  /** Every source, by id: its name and address. */
  sources: Record<string, [name: string, url: string | null]>
  /** In order. `on` is there only when it is on. */
  canonSets: { id: string; name: string; description: string; on?: 1 }[]
  /** In lane order: by canon set, then within it. `off` is there only when the universe waits to be asked for. */
  universes: {
    id: string; name: string; kind: Universe['kind']; description: string; set: string; off?: 1
    designation?: { name: string; status: DesignationStatus; note?: string; cite: Cite; aka?: [name: string, status: DesignationStatus, note: string | null, cite: Cite][] }
    distinct?: string[]
  }[]
  titles: {
    id: string; name: string; kind: TitleKind; scope: Scope; set: string; canon: [status: CanonStatus, note: string | null, cite: Cite]
    date: string; note?: string; streaming?: string[]; credits?: [role: string, name: string][]
    /** A comic issue: its run and its number. A run: its volume and publisher. */
    comic?: { run: string; issue: string; cover?: string }; run?: { volume: number; publisher: string | null }
    h: string
  }[]
  seasons: { id: string; titleId: string; number: number; name: string }[]
  /** In story order, unplaced last, as the checklist lists them. */
  watchables: {
    id: string; name: string; titleId: string; seasonId?: string; number?: number; releaseDate: string; runtime?: number; secs?: number; pages?: number; note?: string
    story?: { key: number; placement: Placement; note?: string; cite: Cite }
    crossovers?: { universeId: string; note: string }[]
  }[]
  /** In timeline order. */
  segments: {
    id: string; name: string; linked?: string; watchableId: string; part: number; parts: number; universeId: string; date: SegmentDate
    /** The segment its date is copied from. */
    same?: string
    placement: Placement; crossovers?: { universeId: string; note: string }[]; cite: Cite
  }[]
  recaps: Recap[]
  aliases: [old: string, now: string][]
  places: (Place & { h: string })[]
  summary: DataSummary
}

/** An entry or variant as the index has it. Variants are inside their entry, and only an entry has a file of its own. */
export type IndexEntry = {
  id: string; type: EntryType; sub?: EntrySubtype; name: string; desc: string; descBy?: string
  aka?: [name: string, revealedBy: string | null][]; uni?: string; em: [monogram: string, pattern: string, lane: string]
  /** Where it is from: its own universe, or else the universes of the segments it is in. And the canon sets of what it is in. */
  homes?: string[]; sets?: string[]
  /** What first shows it exists. Until one is watched, all of it is hidden. */
  img?: EntryImage; intro?: string[]; promoted?: 1; variants?: IndexEntry[]; h?: string
}
/** Entries in the Compendium's order: by name, leaving out "The". */
export type IndexFile = { entries: IndexEntry[] }

/** What a title's file holds, by segment id. A segment nobody has researched the filming of isn't in `filming`. */
export type TitleFile = {
  filming: Record<string, { unknown: string } | { known: [place: string, depicts: string | null, note: string | null, cite: Cite][] }>
  cast: Record<string, [entry: string, type: AppearanceType, travelledFrom?: string | null, through?: string][]>
  /** Each segment's note, with its {text|id} links. Only a detail page shows it, so it isn't in core. */
  notes?: Record<string, string>
}

/** An entry's file: the rest of the entry and its variants, and everything that happens to them or in them. */
export type EntryFile = {
  own: Record<string, {
    by?: string; bio?: [revealedBy: string | null, text: string, cite: Cite][]; links?: SeeThemLink[]; rel?: string[]; cite: Cite
    app?: [segment: string, type: AppearanceType, travelledFrom?: string | null, through?: string][]
  }>
  /** Each list's last fields are left off when they are empty (`trimmed`). */
  lives: {
    events: [segment: string, entry: string, kind: EventKind, text: string, to: string | null, cite: Cite, travelledFrom?: string | null, at?: string][]
    custody: [segment: string, item: string, holder: string, how: HandoverKind, from: string | null, text: string | null, orderNote: string | null, cite: Cite, visit?: VisitOf][]
    locations: [segment: string, entry: string, place: string, cite: Cite, travelledFrom?: string][]
    memberships: [segment: string, entry: string, group: string, how: Membership['how'], cite: Cite, travelledFrom?: string][]
    origins: [variant: string, from: string, segment: string, kind: Origin['kind'], cite: Cite][]
    sources: [segment: string, entry: string, cite: Cite, travelledFrom?: string][]
  }
  /** Who else is in this entry's segments, for those its timeline has a row for. */
  cast: [entry: string, segment: string, type: AppearanceType, travelledFrom?: string | null, through?: string][]
}

export type PlaceFile = {
  note?: string
  from: { s: string; l?: string }
  uses: [segment: string, depicts: string | null, note: string | null, cite: Cite][]
}

// ---- Reading them back ----

export type Sources = ReadonlyMap<string, { name: string; url: string | null }>

export function citation(sources: Sources, cite: Cite): Citation {
  const source = sources.get(cite.s)!
  const via = cite.v === undefined ? null : sources.get(cite.v)!
  return {
    source: source.name, sourceUrl: source.url, locator: cite.l ?? null, via: via?.name ?? null, viaUrl: via?.url ?? null,
    verification: cite.f ? 'first-hand' : 'secondary', verifiedBy: cite.b ?? null, verifiedOn: cite.o ?? null,
  }
}

/** What a title's or place's file is called: the path holds a hash of what is in it, so a new version is a new file. */
export const titleFile = (id: string, hash: string) => `t/${id}.${hash}.json`
export const entryFile = (id: string, hash: string) => `e/${id}.${hash}.json`
export const placeFile = (id: string, hash: string) => `p/${id}.${hash}.json`

export type TitleRow = CoreFile['titles'][number]
export type Core = {
  catalog: Catalog
  canonSetById: ReadonlyMap<string, CanonSet>
  segments: Segment[]
  summary: DataSummary
  titles: ReadonlyMap<string, TitleRow>
  seasons: ReadonlyMap<string, { name: string; titleId: string }>
  places: ReadonlyMap<string, Place & { h: string }>
  sources: Sources
  universeById: ReadonlyMap<string, Universe>
  segmentById: ReadonlyMap<string, Segment>
}

export function readCore(file: CoreFile): Core {
  const sources: Sources = new Map(Object.entries(file.sources).map(([id, [name, url]]) => [id, { name, url }]))
  const canonSets: CanonSet[] = file.canonSets.map(({ id, name, description, on }) => ({ id, name, description, on: on === 1 }))
  const universes: Universe[] = file.universes.map((one) => ({
    id: one.id, name: one.name, kind: one.kind, description: one.description, canonSet: one.set, on: one.off !== 1, distinctFrom: one.distinct ?? [],
    designation: one.designation
      ? ({
          name: one.designation.name, status: one.designation.status, note: one.designation.note ?? null, ...citation(sources, one.designation.cite),
          aliases: (one.designation.aka ?? []).map(([name, status, note, cite]) => ({ name, status, note, ...citation(sources, cite) })),
        } satisfies Designation)
      : null,
  }))
  const universeById = new Map(universes.map((universe) => [universe.id, universe]))
  const laneOrder = new Map(file.universes.map(({ id }, i) => [id, i]))
  const titles = new Map(file.titles.map((title) => [title.id, title]))
  const seasons = new Map(file.seasons.map((season) => [season.id, season]))
  const crossovers = (list: { universeId: string; note: string }[] | undefined) =>
    (list ?? []).map(({ universeId, note }) => ({ universeId, universeName: universeById.get(universeId)!.name, note }))

  const watchableById = new Map(file.watchables.map((one) => [one.id, one]))
  const segments: Segment[] = file.segments.map((one) => {
    const watchable = watchableById.get(one.watchableId)!
    const title = titles.get(watchable.titleId)!
    const season = watchable.seasonId === undefined ? null : seasons.get(watchable.seasonId)!
    const universe = universeById.get(one.universeId)!
    return {
      id: one.id, name: one.name, linkedName: one.linked ?? one.name, part: one.part, parts: one.parts, watchableId: one.watchableId,
      titleId: title.id, titleName: title.name, titleKind: title.kind,
      episode: season === null ? null : { season: season.number, number: watchable.number!, name: watchable.name },
      universeId: universe.id, universeName: universe.name, universeDesignation: universe.designation?.name ?? null,
      canonSet: title.set, canonStatus: title.canon[0],
      date: one.date, sameTimeAs: one.same ?? null, placement: one.placement, crossovers: crossovers(one.crossovers),
      ...citation(sources, one.cite),
    }
  })
  const universesOf = Map.groupBy(segments, ({ watchableId }) => watchableId)
  const watchables: Watchable[] = file.watchables.map((one) => {
    const title = titles.get(one.titleId)!
    const season = one.seasonId === undefined ? null : seasons.get(one.seasonId)!
    const lanes = [...new Set((universesOf.get(one.id) ?? []).map(({ universeId }) => universeId))].sort((a, b) => laneOrder.get(a)! - laneOrder.get(b)!)
    return {
      id: one.id, name: one.name, titleId: title.id, titleName: title.name, kind: title.kind, scope: title.scope,
      type: TITLE_KINDS[title.kind].type, verb: TITLE_KINDS[title.kind].verb, canonSet: title.set,
      canon: { status: title.canon[0], note: title.canon[1], ...citation(sources, title.canon[2]) },
      episode: season === null ? null : { seasonId: one.seasonId!, seasonName: season.name, season: season.number, number: one.number! },
      issue: title.comic ? { runId: title.comic.run, number: title.comic.issue } : null,
      releaseDate: one.releaseDate, runtimeMinutes: one.runtime ?? (one.secs === undefined ? null : one.secs / 60), pages: one.pages ?? null,
      storyOrder: one.story ? { key: one.story.key, placement: one.story.placement, note: one.story.note ?? null, ...citation(sources, one.story.cite) } : null,
      streaming: title.streaming ?? [],
      universes: lanes.map((id) => ({ id, name: universeById.get(id)!.name })),
      titleNote: title.note ?? null, note: one.note ?? null, crossovers: crossovers(one.crossovers),
    }
  })
  return {
    catalog: {
      watchables,
      canonSets,
      universes,
      aliases: new Map(file.aliases),
      recaps: file.recaps,
    },
    segments,
    summary: file.summary,
    titles,
    seasons,
    places: new Map(file.places.map((place) => [place.id, place])),
    sources,
    canonSetById: new Map(canonSets.map((set) => [set.id, set])),
    universeById,
    segmentById: new Map(segments.map((segment) => [segment.id, segment])),
  }
}

export function readIndex(file: IndexFile, core: Core): Compendium {
  const byId = new Map<string, Entry>()
  const files = new Map<string, string>()
  const read = (one: IndexEntry, parentId: string | null): Entry => {
    const entry: Entry = {
      id: one.id, type: one.type, subtype: one.sub ?? null, name: one.name, description: one.desc, descriptionRevealedBy: one.descBy ?? null,
      aliases: (one.aka ?? []).map(([name, revealedBy]) => ({ name, revealedBy })),
      universe: one.uni === undefined ? null : { id: one.uni, name: core.universeById.get(one.uni)!.name },
      homes: one.homes ?? [], canonSets: one.sets ?? [],
      emblem: { monogram: one.em[0], pattern: one.em[1] as Entry['emblem']['pattern'], lane: one.em[2] as Entry['emblem']['lane'] },
      image: one.img ?? null, parentId, introducedBy: one.intro ?? [], promoted: one.promoted === 1, variants: [],
    }
    byId.set(entry.id, entry)
    if (one.h) files.set(entry.id, one.h)
    entry.variants = (one.variants ?? []).map((variant) => read(variant, one.id))
    return entry
  }
  const entries = file.entries.map((one) => read(one, null))
  return {
    entries,
    byId,
    files,
    watchableNames: new Map(core.catalog.watchables.map(({ id, titleName, episode }) => [id, episode ? `${titleName} S${episode.season} E${episode.number}` : titleName])),
  }
}

export type TitleDetails = {
  /** Where each segment was filmed. One nobody has researched isn't in it: see `filmingOf`. */
  filming: ReadonlyMap<string, Filming>
  /** Who and what is in each segment, in the order it was entered. */
  cast: ReadonlyMap<string, CastMember[]>
  /** Each segment's note. Draw it through `noteOf` in shield.ts, never straight from here. */
  notes: ReadonlyMap<string, string>
}

export function readTitle(file: TitleFile, core: Core): TitleDetails {
  return {
    filming: new Map(Object.entries(file.filming).map(([id, filming]): [string, Filming] => [
      id,
      'unknown' in filming
        ? { status: 'unknown', note: filming.unknown }
        : {
            status: 'known',
            locations: filming.known.map(([place, depicts, note, cite]) => {
              const { h: _, ...plain } = core.places.get(place)!
              return { place: plain, depicts, note, ...citation(core.sources, cite) }
            }),
          },
    ])),
    cast: new Map(Object.entries(file.cast).map(([id, list]) => [id, list.map(([entry, type, from, through]): CastMember => ({ id: entry, type, travelledFrom: from ?? null, through: through ?? null }))])),
    notes: new Map(Object.entries(file.notes ?? {})),
  }
}

export type PlaceDetails = { place: PlaceDetail; uses: SegmentAtPlace[] }

export function readPlace(file: PlaceFile, id: string, core: Core): PlaceDetails {
  const { h: _, ...place } = core.places.get(id)!
  const from = core.sources.get(file.from.s)!
  return {
    place: { ...place, note: file.note ?? null, coordinatesFrom: { source: from.name, url: from.url, locator: file.from.l ?? null } },
    uses: file.uses.map(([segment, depicts, note, cite]) => ({
      segment: core.segmentById.get(segment)!, filming: { depicts, note, ...citation(core.sources, cite) },
    })),
  }
}

function castOf(rows: EntryFile['cast']) {
  const cast = new Map<string, EntryAppearance[]>()
  for (const [entry, segmentId, type, from, through] of rows) {
    const one: EntryAppearance = { segmentId, type, travelledFrom: from ?? null, through: through ?? null }
    const list = cast.get(entry)
    if (list) list.push(one)
    else cast.set(entry, [one])
  }
  return cast
}

export type EntryDetails = {
  /** The entry, or the entry a variant belongs to, with all of each. */
  entry: FullEntry
  byId: ReadonlyMap<string, FullEntry>
  /** What happens to it and in its parts, for its timeline. Nothing in it has been through the shield. */
  lives: Lives
  /** For each other entry its timeline has a row for: the parts of this entry's segments they play. */
  cast: ReadonlyMap<string, EntryAppearance[]>
}

export function readEntry(file: EntryFile, summary: Entry, core: Core): EntryDetails {
  const cited = (cite: Cite) => citation(core.sources, cite)
  const byId = new Map<string, FullEntry>()
  const full = (entry: Entry): FullEntry => {
    const own = file.own[entry.id]!
    const made: FullEntry = {
      ...entry,
      playedBy: own.by ?? null,
      bio: (own.bio ?? []).map(([revealedBy, text, cite]): BioChunk => ({ revealedBy, text, ...cited(cite) })),
      links: own.links ?? [],
      related: own.rel ?? [],
      appearances: (own.app ?? []).map(([segmentId, type, from, through]): EntryAppearance => ({ segmentId, type, travelledFrom: from ?? null, through: through ?? null })),
      ...cited(own.cite),
      variants: entry.variants.map(full),
    }
    byId.set(made.id, made)
    return made
  }
  const holder = (one: string): Holder => (one === 'nobody' || one === 'unknown' ? { kind: one } : { kind: 'entry', id: one })
  const { lives } = file
  return {
    entry: full(summary),
    byId,
    lives: {
      events: lives.events.map(([segmentId, entryId, kind, text, to, cite, from, at]): LifeEvent => ({
        segmentId, entryId, kind, text, to, travelledFrom: from ?? null, at: at ?? null, ...cited(cite),
      })),
      custody: lives.custody.map(([segmentId, itemId, has, how, from, text, orderNote, cite, visit]): CustodyRecord => ({
        segmentId, itemId, holder: holder(has), how, from: from === null ? null : holder(from), text, orderNote,
        travelled: { item: visit?.i ?? null, holder: visit?.h ?? null, from: visit?.f ?? null }, ...cited(cite),
      })),
      locations: lives.locations.map(([segmentId, entryId, placeId, cite, from]): StoryLocation => ({
        segmentId, entryId, placeId, travelledFrom: from ?? null, ...cited(cite),
      })),
      memberships: lives.memberships.map(([segmentId, entryId, groupId, how, cite, from]): Membership => ({
        segmentId, entryId, groupId, how, travelledFrom: from ?? null, ...cited(cite),
      })),
      origins: lives.origins.map(([id, fromId, segmentId, kind, cite]): Origin => ({ id, fromId, segmentId, kind, ...cited(cite) })),
      appearanceSources: new Map(lives.sources.map(([segment, entry, cite, from]) => [appearanceKey(segment, entry, from ?? null), cited(cite)])),
    },
    cast: castOf(file.cast),
  }
}
