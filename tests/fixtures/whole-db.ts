// The data layer as it was up to 0.8.1: SQL over the whole database. Kept for tests only, as the answer the split files
// must give: tests/split.test.ts reads every query both ways and compares them. Never shipped, and never change what it says.
import type { Database, SqlValue } from 'sql.js'
import type { Emblem } from '../../src/compendium/emblem.ts'
import type { SegmentDate } from '../../src/data/formatDate.ts'

export type Placement = 'official' | 'fan-placed' | 'disputed'
import { TITLE_KINDS, type CanonStatus, type DesignationStatus, type Scope, type TitleKind, type TypeId, type Verb } from '../../src/data/kinds.ts'
export type { Scope, TitleKind }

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

export type CanonSet = { id: string; name: string; description: string; on: boolean }

export type Designation = {
  name: string
  status: DesignationStatus
  note: string | null
  aliases: ({ name: string; status: DesignationStatus; note: string | null } & Citation)[]
} & Citation

export type Universe = {
  id: string
  name: string
  kind: 'universe' | 'branch' | 'outside-time' | 'sliding-time'
  /** What it is, in a line. Never what happens in it, because the shield doesn't hide this. */
  description: string
  canonSet: string
  on: boolean
  designation: Designation | null
  distinctFrom: string[]
}

/** Something you can tick off: a film, special or short, or one episode. */
export type Watchable = {
  id: string
  name: string
  /** The film or series it belongs to. For anything but an episode, that is itself. */
  titleId: string
  titleName: string
  kind: TitleKind
  type: TypeId
  verb: Verb
  scope: Scope
  canonSet: string
  canon: { status: CanonStatus; note: string | null } & Citation
  /** Null for anything that isn't an episode. */
  episode: { seasonId: string; seasonName: string; season: number; number: number } | null
  issue: { runId: string; number: string } | null
  releaseDate: string
  /** Null when sources disagree or nobody has entered it. Never guess one. */
  runtimeMinutes: number | null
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
  canonSet: string
  canonStatus: CanonStatus
  date: SegmentDate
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

/** Something that happens to a character, group or place. A first appearance is never one of these: the app works it out. */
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
  travelled: { item: string | null; holder: string | null; from: string | null }
} & Citation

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
export const appearanceKey = (segmentId: string, entryId: string, travelledFrom: string | null = null) =>
  travelledFrom === null ? `${segmentId} ${entryId}` : `${segmentId} ${entryId} from ${travelledFrom}`

/** One paragraph of a bio. Null `revealedBy` is safe for anyone; otherwise that film or episode gives it away. */
export type BioChunk = { revealedBy: string | null; text: string } & Citation

export type SeeThemLink = { kind: 'marvel' | 'wikipedia' | 'disney-plus' | 'other'; label: string; url: string; checkedOn: string }

export type EntryImage = {
  file: string; width: number; height: number; alt: string; credit: string; sourceUrl: string; licence: string | null
}

/** A Compendium entry, or one variant of one. */
export type Entry = {
  id: string
  type: EntryType
  subtype: EntrySubtype | null
  name: string
  description: string
  descriptionRevealedBy: string | null
  aliases: { name: string; revealedBy: string | null }[]
  playedBy: string | null
  /** A variant's home, or the universe an entry is about. Null when neither applies or no source says. */
  universe: { id: string; name: string } | null
  emblem: Emblem
  image: EntryImage | null
  /** Empty when nobody has written it yet. */
  bio: BioChunk[]
  links: SeeThemLink[]
  related: string[]
  /** Null for anything but a variant. */
  parentId: string | null
  /** What first shows that it exists. Until one is watched, all of it is hidden. */
  introducedBy: string[]
  /** A variant with a page of its own. */
  promoted: boolean
  variants: Entry[]
  /** The universes it is from, and the canon sets it is in, worked out here in SQL apart from split.ts. */
  homes: string[]
  canonSets: string[]
  /** Its own. An entry with variants has none: see `appearancesOf`. */
  appearances: { segmentId: string; type: AppearanceType; travelledFrom: string | null; through: string | null }[]
} & Citation

type Row = Record<string, SqlValue>

function all(db: Database, sql: string, params: SqlValue[] = []): Row[] {
  const statement = db.prepare(sql, params)
  try {
    const rows: Row[] = []
    while (statement.step()) rows.push(statement.getAsObject())
    return rows
  } finally {
    statement.free()
  }
}

// The columns' types and allowed values are enforced by STRICT tables and CHECKs in schema.sql.
const text = (row: Row, column: string) => row[column] as string
const textOrNull = (row: Row, column: string) => row[column] as string | null
const number = (row: Row, column: string) => row[column] as number
const numberOrNull = (row: Row, column: string) => row[column] as number | null

const citation = (row: Row, prefix = ''): Citation => ({
  source: text(row, `${prefix}source`),
  sourceUrl: textOrNull(row, `${prefix}source_url`),
  locator: textOrNull(row, `${prefix}source_locator`),
  via: textOrNull(row, `${prefix}via`),
  viaUrl: textOrNull(row, `${prefix}via_url`),
  verification: text(row, `${prefix}verification`) as Verification,
  verifiedBy: textOrNull(row, `${prefix}verified_by`),
  verifiedOn: textOrNull(row, `${prefix}verified_on`),
})

/** Crossovers grouped by the watchable or segment that owns them. */
function crossoversBy(db: Database, owner: 'watchable_id' | 'segment_id'): Map<string, Crossover[]> {
  const rows = all(
    db,
    `SELECT c.${owner} AS owner, u.id, u.name, c.note
       FROM crossovers c JOIN universes u ON u.id = c.universe_id
      WHERE c.${owner} IS NOT NULL
      ORDER BY u.lane_order`,
  )
  return groupByOwner(rows, (row) => ({
    universeId: text(row, 'id'),
    universeName: text(row, 'name'),
    note: text(row, 'note'),
  }))
}

/** Rows grouped by their `owner` column. */
function groupByOwner<T>(rows: Row[], read: (row: Row) => T): Map<string, T[]> {
  const groups = new Map<string, T[]>()
  for (const row of rows) {
    const group = groups.get(text(row, 'owner'))
    if (group) group.push(read(row))
    else groups.set(text(row, 'owner'), [read(row)])
  }
  return groups
}

/** Everything that can be ticked off, in story order, with unplaced entries last. */
export function listWatchables(db: Database): Watchable[] {
  const crossovers = crossoversBy(db, 'watchable_id')
  const streaming = groupByOwner(
    all(db, 'SELECT title_id AS owner, service FROM title_streaming ORDER BY title_id, service'),
    (row) => text(row, 'service'),
  )
  const universes = groupByOwner(
    all(
      db,
      `SELECT DISTINCT g.watchable_id AS owner, u.id, u.name, u.lane_rank
         FROM segments g JOIN universes u ON u.id = g.universe_id
        ORDER BY u.lane_rank`,
    ),
    (row) => ({ id: text(row, 'id'), name: text(row, 'name') }),
  )
  const rows = all(
    db,
    `SELECT w.id, w.name, t.id AS title_id, t.name AS title_name, t.kind, t.scope, t.canon_set_id, t.run_id, t.issue,
            t.canon_status, t.canon_note, csrc.name AS canon_source, csrc.url AS canon_source_url,
            t.canon_source_locator, cvia.name AS canon_via, cvia.url AS canon_via_url, t.canon_verification,
            t.canon_verified_by, t.canon_verified_on,
            s.id AS season_id, s.name AS season_name, s.number AS season_number,
            w.episode_number, w.release_date, w.runtime_minutes, w.runtime_seconds, w.pages, w.note, t.note AS title_note,
            w.story_order, w.story_placement, w.story_note,
            src.name AS source, src.url AS source_url, w.story_source_locator AS source_locator,
            via.name AS via, via.url AS via_url, w.story_verification AS verification,
            w.story_verified_by AS verified_by, w.story_verified_on AS verified_on
       FROM watchables w
       JOIN titles t ON t.id = w.title_id
       JOIN sources csrc ON csrc.id = t.canon_source_id
       LEFT JOIN sources cvia ON cvia.id = t.canon_source_via_id
       LEFT JOIN seasons s ON s.id = w.season_id
       LEFT JOIN sources src ON src.id = w.story_source_id
       LEFT JOIN sources via ON via.id = w.story_source_via_id
      ORDER BY w.story_order IS NULL, w.story_order, w.release_date, w.id`,
  )
  return rows.map((row) => {
    const seasonId = textOrNull(row, 'season_id')
    const key = numberOrNull(row, 'story_order')
    return {
      id: text(row, 'id'),
      name: text(row, 'name'),
      titleId: text(row, 'title_id'),
      titleName: text(row, 'title_name'),
      kind: text(row, 'kind') as TitleKind,
      type: TITLE_KINDS[text(row, 'kind') as TitleKind].type,
      verb: TITLE_KINDS[text(row, 'kind') as TitleKind].verb,
      scope: text(row, 'scope') as Scope,
      canonSet: text(row, 'canon_set_id'),
      canon: { status: text(row, 'canon_status') as CanonStatus, note: textOrNull(row, 'canon_note'), ...citation(row, 'canon_') },
      issue: textOrNull(row, 'run_id') === null ? null : { runId: text(row, 'run_id'), number: text(row, 'issue') },
      episode:
        seasonId === null
          ? null
          : {
              seasonId,
              seasonName: text(row, 'season_name'),
              season: number(row, 'season_number'),
              number: number(row, 'episode_number'),
            },
      releaseDate: text(row, 'release_date'),
      runtimeMinutes: numberOrNull(row, 'runtime_minutes') ?? (numberOrNull(row, 'runtime_seconds') === null ? null : number(row, 'runtime_seconds') / 60),
      pages: numberOrNull(row, 'pages'),
      storyOrder:
        key === null
          ? null
          : {
              key,
              placement: text(row, 'story_placement') as Placement,
              note: textOrNull(row, 'story_note'),
              ...citation(row),
            },
      streaming: streaming.get(text(row, 'title_id')) ?? [],
      universes: universes.get(text(row, 'id')) ?? [],
      titleNote: textOrNull(row, 'title_note'),
      note: textOrNull(row, 'note'),
      crossovers: crossovers.get(text(row, 'id')) ?? [],
    }
  })
}

/** Everything a saved list or saved progress is read against. */
export type Catalog = {
  watchables: Watchable[]
  universes: Universe[]
  canonSets: CanonSet[]
  /** Retired ids, each with the live id that replaced it. */
  aliases: Map<string, string>
  recaps: Recap[]
}

const catalogs = new WeakMap<Database, Catalog>()

/** Read once per database, because the masthead, the year panel and the checklist all need it at the same time. */
export function loadCatalog(db: Database): Catalog {
  let catalog = catalogs.get(db)
  if (!catalog) {
    const aliases = all(db, 'SELECT old_id, new_id FROM id_aliases')
    catalog = {
      watchables: listWatchables(db),
      universes: listUniverses(db),
      canonSets: all(db, 'SELECT id, name, description, default_on FROM canon_sets ORDER BY position').map((row) => ({
        id: text(row, 'id'), name: text(row, 'name'), description: text(row, 'description'), on: number(row, 'default_on') === 1,
      })),
      aliases: new Map(aliases.map((row) => [text(row, 'old_id'), text(row, 'new_id')])),
      recaps: listRecaps(db),
    }
    catalogs.set(db, catalog)
  }
  return catalog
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

export function summarizeData(db: Database): DataSummary {
  const [row] = all(
    db,
    `SELECT (SELECT count(*) FROM titles) AS titles,
            (SELECT count(*) FROM watchables WHERE season_id IS NOT NULL) AS episodes,
            (SELECT count(*) FROM segments) AS segments,
            (SELECT count(*) FROM universes) AS universes,
            (SELECT count(*) FROM places) AS places,
            (SELECT count(*) FROM sources) AS sources,
            (SELECT count(*) FROM entries WHERE parent_id IS NOT NULL) AS variants,
            (SELECT count(*) FROM segments WHERE placement = 'official') AS official,
            (SELECT count(*) FROM segments WHERE placement = 'fan-placed') AS fan_placed,
            (SELECT count(*) FROM segments WHERE placement = 'disputed') AS disputed`,
  )
  const count = (column: string) => number(row!, column)
  return {
    titles: count('titles'),
    episodes: count('episodes'),
    segments: count('segments'),
    universes: count('universes'),
    places: count('places'),
    sources: count('sources'),
    variants: count('variants'),
    official: count('official'),
    fanPlaced: count('fan_placed'),
    disputed: count('disputed'),
  }
}

function segmentDate(row: Row): SegmentDate {
  const kind = text(row, 'time_kind')
  if (kind === 'outside-time' || kind === 'undated') return { kind }
  if (kind === 'sliding') return { kind, published: text(row, 'release_date') }
  const part = (edge: 'start' | 'end') => ({
    year: number(row, `${edge}_year`),
    month: numberOrNull(row, `${edge}_month`),
    day: numberOrNull(row, `${edge}_day`),
  })
  return {
    kind: 'dated',
    start: part('start'),
    end: part('end'),
    approximate: text(row, 'date_precision') === 'approximate',
    asStated: textOrNull(row, 'as_stated'),
  }
}

/** Every universe in lane order, including any with no segments yet. */
export function listUniverses(db: Database): Universe[] {
  const cited = `src.name AS source, src.url AS source_url, x.source_locator, via.name AS via, via.url AS via_url,
                 x.verification, x.verified_by, x.verified_on`
  const aliases = groupByOwner(
    all(db, `SELECT x.universe_id AS owner, x.designation, x.status, x.note, ${cited}
               FROM designation_aliases x JOIN sources src ON src.id = x.source_id LEFT JOIN sources via ON via.id = x.source_via_id
              ORDER BY x.universe_id, x.position`),
    (row) => ({ name: text(row, 'designation'), status: text(row, 'status') as DesignationStatus, note: textOrNull(row, 'note'), ...citation(row) }),
  )
  const distinct = groupByOwner(
    all(db, `SELECT d.universe_id AS owner, d.other_id FROM distinct_universes d JOIN universes u ON u.id = d.other_id
              ORDER BY d.universe_id, u.lane_rank`),
    (row) => text(row, 'other_id'),
  )
  return all(
    db,
    `SELECT x.id, x.name, x.kind, x.description, x.canon_set_id, x.default_on, x.designation, x.designation_status,
            x.designation_note, ${cited}
       FROM universes x LEFT JOIN sources src ON src.id = x.source_id LEFT JOIN sources via ON via.id = x.source_via_id
      ORDER BY x.lane_rank`,
  ).map((row) => {
    const id = text(row, 'id')
    return {
      id,
      name: text(row, 'name'),
      kind: text(row, 'kind') as Universe['kind'],
      description: text(row, 'description'),
      canonSet: text(row, 'canon_set_id'),
      on: number(row, 'default_on') === 1,
      designation: textOrNull(row, 'designation') === null ? null : {
        name: text(row, 'designation'),
        status: text(row, 'designation_status') as DesignationStatus,
        note: textOrNull(row, 'designation_note'),
        aliases: aliases.get(id) ?? [],
        ...citation(row),
      },
      distinctFrom: distinct.get(id) ?? [],
    }
  })
}

/**
 * Every segment, or one title's: dated ones by start date, then outside time, then undated; by lane within each.
 */
/** A segment's note, which the app reads from its title's file. */
export function segmentNote(db: Database, segmentId: string): string | null {
  return textOrNull(all(db, 'SELECT note FROM segments WHERE id = ?', [segmentId])[0]!, 'note')
}

export function listSegments(db: Database, titleId: string | null = null): Segment[] {
  const crossovers = crossoversBy(db, 'segment_id')
  const rows = all(
    db,
    `SELECT g.id, g.name, g.name_linked, g.watchable_id, g.universe_id,
            row_number() OVER (PARTITION BY g.watchable_id ORDER BY g.position) AS part,
            count(*) OVER (PARTITION BY g.watchable_id) AS parts, u.name AS universe_name, u.designation,
            g.time_kind, g.start_year, g.start_month, g.start_day, g.end_year, g.end_month, g.end_day,
            g.date_precision, g.as_stated, g.same_time_as, g.placement, g.note,
            t.id AS title_id, t.name AS title_name, t.kind AS title_kind, t.canon_set_id, t.canon_status, w.release_date,
            s.number AS season_number, w.episode_number, w.name AS watchable_name,
            src.name AS source, src.url AS source_url, g.source_locator,
            via.name AS via, via.url AS via_url, g.verification, g.verified_by, g.verified_on
       FROM segments g
       JOIN universes u ON u.id = g.universe_id
       JOIN watchables w ON w.id = g.watchable_id
       JOIN titles t ON t.id = w.title_id
       LEFT JOIN seasons s ON s.id = w.season_id
       JOIN sources src ON src.id = g.source_id
       LEFT JOIN sources via ON via.id = g.source_via_id
      WHERE ?1 IS NULL OR t.id = ?1
      ORDER BY CASE g.time_kind WHEN 'dated' THEN 0 WHEN 'outside-time' THEN 1 WHEN 'sliding' THEN 2 ELSE 3 END,
               g.start_year, u.lane_rank, CASE g.time_kind WHEN 'sliding' THEN w.release_date END, g.start_month, g.start_day,
               w.story_order IS NULL, w.story_order, g.position, g.id`,
    [titleId],
  )
  return rows.map((row) => {
    const season = numberOrNull(row, 'season_number')
    return {
      id: text(row, 'id'),
      name: text(row, 'name'),
      linkedName: textOrNull(row, 'name_linked') ?? text(row, 'name'),
      part: number(row, 'part'),
      parts: number(row, 'parts'),
      watchableId: text(row, 'watchable_id'),
      titleId: text(row, 'title_id'),
      titleName: text(row, 'title_name'),
      titleKind: text(row, 'title_kind') as TitleKind,
      episode:
        season === null ? null : { season, number: number(row, 'episode_number'), name: text(row, 'watchable_name') },
      universeId: text(row, 'universe_id'),
      universeName: text(row, 'universe_name'),
      universeDesignation: textOrNull(row, 'designation'),
      canonSet: text(row, 'canon_set_id'),
      canonStatus: text(row, 'canon_status') as CanonStatus,
      date: segmentDate(row),
      sameTimeAs: textOrNull(row, 'same_time_as'),
      placement: text(row, 'placement') as Placement,
      crossovers: crossovers.get(text(row, 'id')) ?? [],
      ...citation(row),
    }
  })
}

function listRecaps(db: Database): Recap[] {
  return all(
    db,
    `SELECT id, url, kind, label, channel, checked_on, coalesce(watchable_id, season_id, title_id) AS owner_id,
            CASE WHEN watchable_id IS NOT NULL THEN 'episode' WHEN season_id IS NOT NULL THEN 'season' ELSE 'title' END AS owner_kind
       FROM recaps
      ORDER BY kind = 'curated', id`,
  ).map((row) => ({
    id: text(row, 'id'),
    url: text(row, 'url'),
    kind: text(row, 'kind') as Recap['kind'],
    label: text(row, 'label'),
    channel: text(row, 'channel'),
    checkedOn: text(row, 'checked_on'),
    ownerId: text(row, 'owner_id'),
    ownerKind: text(row, 'owner_kind') as Recap['ownerKind'],
  }))
}

const place = (row: Row): Place => ({
  id: text(row, 'id'),
  name: text(row, 'name'),
  kind: text(row, 'kind') as Place['kind'],
  city: text(row, 'city'),
  region: text(row, 'region'),
  country: text(row, 'country'),
  latitude: number(row, 'latitude'),
  longitude: number(row, 'longitude'),
})

/** Where a segment was filmed. Null if there is no such segment. */
export function filmingForSegment(db: Database, segmentId: string): Filming | null {
  const [segment] = all(db, 'SELECT filming_status, filming_note FROM segments WHERE id = ?', [segmentId])
  if (!segment) return null
  const status = text(segment, 'filming_status') as Filming['status']
  if (status === 'not-researched') return { status }
  if (status === 'unknown') return { status, note: text(segment, 'filming_note') }

  const rows = all(
    db,
    `SELECT p.id, p.name, p.kind, p.city, p.region, p.country, p.latitude, p.longitude, f.depicts, f.note,
            src.name AS source, src.url AS source_url, f.source_locator,
            via.name AS via, via.url AS via_url, f.verification, f.verified_by, f.verified_on
       FROM filming_locations f
       JOIN places p ON p.id = f.place_id
       JOIN sources src ON src.id = f.source_id
       LEFT JOIN sources via ON via.id = f.source_via_id
      WHERE f.segment_id = ?
      ORDER BY f.position`,
    [segmentId],
  )
  return {
    status,
    locations: rows.map((row) => ({
      place: place(row),
      depicts: textOrNull(row, 'depicts'),
      note: textOrNull(row, 'note'),
      ...citation(row),
    })),
  }
}

/** Everything filmed at a place, in story order. Empty if nothing was, or there is no such place. */
export function segmentsFilmedAt(db: Database, placeId: string): SegmentAtPlace[] {
  const segments = new Map(listSegments(db).map((segment) => [segment.id, segment]))
  return all(
    db,
    `SELECT f.segment_id, f.depicts, f.note,
            src.name AS source, src.url AS source_url, f.source_locator,
            via.name AS via, via.url AS via_url, f.verification, f.verified_by, f.verified_on
       FROM filming_locations f
       JOIN segments g ON g.id = f.segment_id
       JOIN watchables w ON w.id = g.watchable_id
       JOIN sources src ON src.id = f.source_id
       LEFT JOIN sources via ON via.id = f.source_via_id
      WHERE f.place_id = ?
      ORDER BY w.story_order IS NULL, w.story_order, g.position, g.id`,
    [placeId],
  ).map((row) => ({
    segment: segments.get(text(row, 'segment_id'))!,
    filming: { depicts: textOrNull(row, 'depicts'), note: textOrNull(row, 'note'), ...citation(row) },
  }))
}

/** A place findPlace has found. */
export function placeDetail(db: Database, id: string): PlaceDetail {
  const [row] = all(
    db,
    `SELECT p.*, src.name AS source, src.url AS source_url
       FROM places p JOIN sources src ON src.id = p.coordinates_source_id WHERE p.id = ?`,
    [id],
  )
  return {
    ...place(row!),
    note: textOrNull(row!, 'note'),
    coordinatesFrom: {
      source: text(row!, 'source'),
      url: textOrNull(row!, 'source_url'),
      locator: textOrNull(row!, 'coordinates_source_locator'),
    },
  }
}

/** 'not-found': there are entries, but not this one. 'nothing-entered': there are none of its kind at all. */
export type Found = {
  /** The live id, when it was looked up by a retired one. */
  id: string
  name: string
  context: string | null
}
export type Lookup = Found | 'not-found' | 'nothing-entered'

function lookUp(db: Database, table: 'titles' | 'places' | 'entries', select: string, id: string): Lookup {
  // A retired id still finds the entry that replaced it.
  const [alias] = all(db, 'SELECT new_id FROM id_aliases WHERE old_id = ?', [id])
  const live = alias ? text(alias, 'new_id') : id
  const [row] = all(db, select, [live])
  if (row) return { id: live, name: text(row, 'name'), context: textOrNull(row, 'context') }
  return all(db, `SELECT 1 FROM ${table} LIMIT 1`).length === 0 ? 'nothing-entered' : 'not-found'
}

/** Names a title, season or episode. For the last two, `context` is the series. */
export const findTitle = (db: Database, id: string): Lookup =>
  lookUp(
    db,
    'titles',
    `SELECT name, NULL AS context FROM titles WHERE id = ?1
     UNION ALL
     SELECT s.name, t.name FROM seasons s JOIN titles t ON t.id = s.title_id WHERE s.id = ?1
     UNION ALL
     SELECT w.name, t.name || ', season ' || s.number || ' episode ' || w.episode_number
       FROM watchables w JOIN seasons s ON s.id = w.season_id JOIN titles t ON t.id = w.title_id
      WHERE w.id = ?1`,
    id,
  )

/** Names a filming place. `context` is where it is. */
export const findPlace = (db: Database, id: string): Lookup =>
  lookUp(db, 'places', `SELECT name, city || ', ' || region || ', ' || country AS context FROM places WHERE id = ?1`, id)

export type Compendium = {
  /** In alphabetical order, leaving out "The", with variants inside their entry. */
  entries: Entry[]
  /** Every entry and every variant. */
  byId: Map<string, Entry>
  /** Who and what is in each segment, in the order it was entered. */
  inSegment: Map<string, { id: string; type: AppearanceType; travelledFrom: string | null; through: string | null }[]>
  /** What to call the film or episode that gives something away: "Loki S1 E1". */
  watchableNames: Map<string, string>
}

/** "The Avengers" is under A, and "S.H.I.E.L.D." under S. */
export const sortingName = (name: string) => name.replace(/^(?:the|dr\.|mr\.) /i, '').replace(/^[^\p{L}\p{N}]+/u, '')

const compendiums = new WeakMap<Database, Compendium>()

/** Read once per database. Nothing in it has been through the shield: see shield.ts. */
export function loadCompendium(db: Database): Compendium {
  const known = compendiums.get(db)
  if (known) return known

  const aliases = groupByOwner(
    all(db, 'SELECT entry_id AS owner, name, watchable_id FROM entry_aliases ORDER BY entry_id, position'),
    (row) => ({ name: text(row, 'name'), revealedBy: textOrNull(row, 'watchable_id') }),
  )
  const bios = groupByOwner(
    all(
      db,
      `SELECT b.entry_id AS owner, b.watchable_id, b.text, src.name AS source, src.url AS source_url, b.source_locator,
              via.name AS via, via.url AS via_url, b.verification, b.verified_by, b.verified_on
         FROM bio_chunks b
         JOIN sources src ON src.id = b.source_id
         LEFT JOIN sources via ON via.id = b.source_via_id
        ORDER BY b.entry_id, b.position`,
    ),
    (row): BioChunk => ({ revealedBy: textOrNull(row, 'watchable_id'), text: text(row, 'text'), ...citation(row) }),
  )
  const links = groupByOwner(
    all(db, 'SELECT entry_id AS owner, kind, label, url, checked_on FROM entry_links ORDER BY entry_id, position'),
    (row): SeeThemLink => ({
      kind: text(row, 'kind') as SeeThemLink['kind'], label: text(row, 'label'), url: text(row, 'url'), checkedOn: text(row, 'checked_on'),
    }),
  )
  const related = groupByOwner(
    all(db, 'SELECT entry_id AS owner, related_id FROM related_entries ORDER BY entry_id, position'),
    (row) => text(row, 'related_id'),
  )
  const appearances = all(
    db,
    `SELECT a.segment_id, a.entry_id, a.type, a.travelled_from, a.through_id
       FROM appearances a JOIN segments g ON g.id = a.segment_id JOIN watchables w ON w.id = g.watchable_id
      ORDER BY w.story_order IS NULL, w.story_order, g.position, a.segment_id, a.position`,
  ).map((row) => ({
    segmentId: text(row, 'segment_id'), id: text(row, 'entry_id'), type: text(row, 'type') as AppearanceType, travelledFrom: textOrNull(row, 'travelled_from'), through: textOrNull(row, 'through_id'),
  }))
  const introductions = groupByOwner(
    all(db, 'SELECT entry_id AS owner, watchable_id FROM entry_introductions ORDER BY entry_id, position'),
    (row) => text(row, 'watchable_id'),
  )
  const appearancesOfEntry = Map.groupBy(appearances, ({ id }) => id)

  const homesOf = Map.groupBy(all(
    db,
    `SELECT e.id AS entry_id, h.universe_id FROM entries e
       JOIN (SELECT e2.id AS entry_id, e2.universe_id FROM entries e2 WHERE e2.universe_id IS NOT NULL
             UNION
             SELECT a.entry_id, g.universe_id FROM appearances a JOIN segments g ON g.id = a.segment_id
              JOIN entries e3 ON e3.id = a.entry_id
              WHERE e3.universe_id IS NULL AND a.type NOT IN ('setting', 'mentioned')) h ON h.entry_id = e.id
       JOIN universes u ON u.id = h.universe_id
      ORDER BY u.lane_rank`,
  ), (row) => text(row, 'entry_id'))
  const setsOf = Map.groupBy(all(
    db,
    `SELECT DISTINCT x.entry_id, x.canon_set_id FROM (
       SELECT a.entry_id, t.canon_set_id FROM appearances a JOIN segments g ON g.id = a.segment_id
         JOIN watchables w ON w.id = g.watchable_id JOIN titles t ON t.id = w.title_id WHERE a.type <> 'setting'
       UNION
       SELECT e.id, u.canon_set_id FROM entries e JOIN universes u ON u.id = e.universe_id
       UNION
       SELECT a.entry_id, u.canon_set_id FROM appearances a JOIN segments g ON g.id = a.segment_id
         JOIN universes u ON u.id = g.universe_id JOIN entries e ON e.id = a.entry_id
        WHERE e.universe_id IS NULL AND a.type NOT IN ('setting', 'mentioned')
     ) x JOIN canon_sets c ON c.id = x.canon_set_id ORDER BY c.position`,
  ), (row) => text(row, 'entry_id'))

  const everyone = all(
    db,
    `SELECT e.*, u.name AS universe_name, src.name AS source, src.url AS source_url, via.name AS via, via.url AS via_url
       FROM entries e
       LEFT JOIN universes u ON u.id = e.universe_id
       JOIN sources src ON src.id = e.source_id
       LEFT JOIN sources via ON via.id = e.source_via_id
      ORDER BY e.parent_id, e.position, e.id`,
  ).map((row): Entry => {
    const id = text(row, 'id')
    const universeId = textOrNull(row, 'universe_id')
    const file = textOrNull(row, 'image_file')
    return {
      id,
      type: text(row, 'type') as EntryType,
      subtype: textOrNull(row, 'subtype') as EntrySubtype | null,
      name: text(row, 'name'),
      description: text(row, 'description'),
      descriptionRevealedBy: textOrNull(row, 'description_watchable_id'),
      aliases: aliases.get(id) ?? [],
      playedBy: textOrNull(row, 'played_by'),
      universe: universeId === null ? null : { id: universeId, name: text(row, 'universe_name') },
      emblem: {
        monogram: text(row, 'monogram'), pattern: text(row, 'pattern') as Emblem['pattern'], lane: text(row, 'lane') as Emblem['lane'],
      },
      image:
        file === null
          ? null
          : {
              file, width: number(row, 'image_width'), height: number(row, 'image_height'), alt: text(row, 'image_alt'),
              credit: text(row, 'image_credit'), sourceUrl: text(row, 'image_source_url'), licence: textOrNull(row, 'image_licence'),
            },
      bio: bios.get(id) ?? [],
      links: links.get(id) ?? [],
      related: related.get(id) ?? [],
      parentId: textOrNull(row, 'parent_id'),
      introducedBy: introductions.get(id) ?? [],
      promoted: number(row, 'promoted') === 1,
      variants: [],
      homes: (homesOf.get(id) ?? []).map((one) => text(one, 'universe_id')),
      canonSets: (setsOf.get(id) ?? []).map((one) => text(one, 'canon_set_id')),
      appearances: (appearancesOfEntry.get(id) ?? []).map(({ segmentId, type, travelledFrom, through }) => ({ segmentId, type, travelledFrom, through })),
      ...citation(row),
    }
  })
  const byId = new Map(everyone.map((entry) => [entry.id, entry]))
  for (const entry of everyone) if (entry.parentId !== null) byId.get(entry.parentId)!.variants.push(entry)

  const inSegment: Compendium['inSegment'] = new Map()
  for (const { segmentId, id, type, travelledFrom, through } of appearances) {
    const inside = inSegment.get(segmentId)
    if (inside) inside.push({ id, type, travelledFrom, through })
    else inSegment.set(segmentId, [{ id, type, travelledFrom, through }])
  }

  const compendium = {
    entries: everyone
      .filter((entry) => entry.parentId === null)
      .sort((a, b) => sortingName(a.name).localeCompare(sortingName(b.name), 'en') || (a.id < b.id ? -1 : 1)),
    byId,
    inSegment,
    watchableNames: new Map(
      loadCatalog(db).watchables.map(({ id, titleName, episode }) => [id, episode ? `${titleName} S${episode.season} E${episode.number}` : titleName]),
    ),
  }
  compendiums.set(db, compendium)
  return compendium
}

const CITED = `src.name AS source, src.url AS source_url, f.source_locator, via.name AS via, via.url AS via_url,
            f.verification, f.verified_by, f.verified_on`
const CITED_FROM = 'JOIN sources src ON src.id = f.source_id LEFT JOIN sources via ON via.id = f.source_via_id'

const lives = new WeakMap<Database, Lives>()

/** Read once per database, when someone first opens a timeline in the Compendium. */
export function loadLives(db: Database): Lives {
  const known = lives.get(db)
  if (known) return known
  const holder = (row: Row, column: 'holder' | 'from'): Holder => {
    const kind = text(row, `${column}_kind`) as Holder['kind']
    return kind === 'entry' ? { kind, id: text(row, `${column}_id`) } : { kind }
  }
  const inStoryOrder = (table: string, columns: string) =>
    all(
      db,
      `SELECT f.segment_id, ${columns}, ${CITED}
         FROM ${table} f JOIN segments g ON g.id = f.segment_id JOIN watchables w ON w.id = g.watchable_id ${CITED_FROM}
        ORDER BY w.story_order IS NULL, w.story_order, g.position, f.segment_id, f.position`,
    )
  const read: Lives = {
    events: inStoryOrder('life_events', 'f.entry_id, f.kind, f.text, f.to_universe_id, f.travelled_from, f.at_segment_id').map((row) => ({
      segmentId: text(row, 'segment_id'), entryId: text(row, 'entry_id'), kind: text(row, 'kind') as EventKind, text: text(row, 'text'),
      to: textOrNull(row, 'to_universe_id'), travelledFrom: textOrNull(row, 'travelled_from'), at: textOrNull(row, 'at_segment_id'), ...citation(row),
    })),
    custody: all(db, `SELECT f.*, ${CITED} FROM custody f ${CITED_FROM} ORDER BY f.item_id, f.position`).map((row) => ({
      segmentId: text(row, 'segment_id'), itemId: text(row, 'item_id'), holder: holder(row, 'holder'), how: text(row, 'how') as HandoverKind,
      from: row['from_kind'] === null ? null : holder(row, 'from'), text: textOrNull(row, 'text'), orderNote: textOrNull(row, 'order_note'),
      travelled: { item: textOrNull(row, 'item_travelled_from'), holder: textOrNull(row, 'holder_travelled_from'), from: textOrNull(row, 'from_travelled_from') },
      ...citation(row),
    })),
    locations: inStoryOrder('story_locations', 'f.entry_id, f.place_id, f.travelled_from').map((row) => ({
      segmentId: text(row, 'segment_id'), entryId: text(row, 'entry_id'), placeId: text(row, 'place_id'), travelledFrom: textOrNull(row, 'travelled_from'),
      ...citation(row),
    })),
    memberships: inStoryOrder('memberships', 'f.entry_id, f.group_id, f.how, f.travelled_from').map((row) => ({
      segmentId: text(row, 'segment_id'), entryId: text(row, 'entry_id'), groupId: text(row, 'group_id'),
      how: text(row, 'how') as Membership['how'], travelledFrom: textOrNull(row, 'travelled_from'), ...citation(row),
    })),
    origins: all(db, `SELECT f.*, ${CITED} FROM variant_origins f ${CITED_FROM} ORDER BY f.entry_id`).map((row) => ({
      id: text(row, 'entry_id'), fromId: text(row, 'from_id'), segmentId: text(row, 'segment_id'), kind: text(row, 'kind') as Origin['kind'],
      ...citation(row),
    })),
    appearanceSources: new Map(
      all(db, `SELECT f.segment_id, f.entry_id, f.travelled_from, ${CITED} FROM appearances f ${CITED_FROM}`)
        .map((row) => [appearanceKey(text(row, 'segment_id'), text(row, 'entry_id'), textOrNull(row, 'travelled_from')), citation(row)]),
    ),
  }
  lives.set(db, read)
  return read
}

/** Names a Compendium entry or variant. */
export const findEntry = (db: Database, id: string): Lookup =>
  lookUp(db, 'entries', 'SELECT name, parent_id AS context FROM entries WHERE id = ?1', id)
