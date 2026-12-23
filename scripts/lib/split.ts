// Reads the whole database and writes the files the app loads: core, the Compendium index, and one file per title, entry and
// filming place. The database is built and checked whole first (write-db.ts, validate.ts), so splitting weakens no check.
// Same database in, same files out. The shapes are in src/data/files.ts.
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { Database, SqlValue } from 'sql.js'
import type {
  CoreFile, Cite, EntryFile, IndexEntry, IndexFile, PlaceFile, TitleFile, VisitOf,
} from '../../src/data/files.ts'
import { entryFile, placeFile, titleFile, trimmed } from '../../src/data/files.ts'
import { SCHEMA_VERSION, type Manifest } from '../../src/data/manifest.ts'
import type { SegmentDate } from '../../src/data/formatDate.ts'
import type { CanonStatus } from '../../src/data/kinds.ts'
import { sortingName, type AppearanceType, type DataSummary, type EntryImage } from '../../src/data/queries.ts'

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
/** Left out of the file when there is nothing there. */
const optional = <T>(value: T | null): T | undefined => (value === null ? undefined : value)
const listOrNone = <T>(list: T[]): T[] | undefined => (list.length === 0 ? undefined : list)

/** A citation from the columns that every cited table has, or those with a prefix, such as canon_source_id. */
function citeWith(row: Row, prefix: string): Cite {
  return {
    s: text(row, `${prefix}source_id`),
    l: optional(textOrNull(row, `${prefix}source_locator`)),
    v: optional(textOrNull(row, `${prefix}source_via_id`)),
    f: text(row, `${prefix}verification`) === 'first-hand' ? 1 : undefined,
    b: optional(textOrNull(row, `${prefix}verified_by`)),
    o: optional(textOrNull(row, `${prefix}verified_on`)),
  }
}
const cite = (row: Row) => citeWith(row, '')
const CITED = 'f.source_id, f.source_locator, f.source_via_id, f.verification, f.verified_by, f.verified_on'

function groupBy<T>(rows: Row[], key: string, read: (row: Row) => T): Map<string, T[]> {
  const groups = new Map<string, T[]>()
  for (const row of rows) {
    const group = groups.get(text(row, key))
    if (group) group.push(read(row))
    else groups.set(text(row, key), [read(row)])
  }
  return groups
}

const STORY_ORDER = 'w.story_order IS NULL, w.story_order, g.position'

function segmentDate(row: Row): SegmentDate {
  const kind = text(row, 'time_kind')
  if (kind === 'outside-time' || kind === 'undated') return { kind }
  // Placed by when its film, episode or issue came out: the story itself has no year that stays put.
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

/** The files, by the path they are served at under data/, and the names of the two the manifest points to. */
export type Split = { files: Map<string, string>; core: string; index: string }

const hashOf = (json: string, length: number) => createHash('sha256').update(json).digest('hex').slice(0, length)

export function splitDatabase(db: Database): Split {
  const files = new Map<string, string>()
  /** Writes a detail file and returns its hash, which goes into the file that lists it. */
  const detail = (path: (hash: string) => string, value: unknown) => {
    const json = JSON.stringify(value)
    const hash = hashOf(json, 10)
    files.set(path(hash), json)
    return hash
  }

  // ---- Everything for one title ----
  const crossovers = (owner: 'watchable_id' | 'segment_id') =>
    groupBy(
      all(db, `SELECT c.${owner} AS owner, c.universe_id, c.note FROM crossovers c JOIN universes u ON u.id = c.universe_id WHERE c.${owner} IS NOT NULL ORDER BY u.lane_rank`),
      'owner',
      (row) => ({ universeId: text(row, 'universe_id'), note: text(row, 'note') }),
    )
  const segmentCrossovers = crossovers('segment_id')
  const segmentRows = all(
    db,
    `SELECT g.*, row_number() OVER (PARTITION BY g.watchable_id ORDER BY g.position) AS part,
            count(*) OVER (PARTITION BY g.watchable_id) AS parts, w.title_id, w.release_date
       FROM segments g
       JOIN universes u ON u.id = g.universe_id
       JOIN watchables w ON w.id = g.watchable_id
      ORDER BY CASE g.time_kind WHEN 'dated' THEN 0 WHEN 'outside-time' THEN 1 WHEN 'sliding' THEN 2 ELSE 3 END,
               g.start_year, u.lane_rank, CASE g.time_kind WHEN 'sliding' THEN w.release_date END, g.start_month, g.start_day,
               w.story_order IS NULL, w.story_order, g.position, g.id`,
  )
  const locations = groupBy(
    all(db, `SELECT f.segment_id, f.place_id, f.depicts, f.note, ${CITED} FROM filming_locations f ORDER BY f.segment_id, f.position`),
    'segment_id',
    (row): [string, string | null, string | null, Cite] => [text(row, 'place_id'), textOrNull(row, 'depicts'), textOrNull(row, 'note'), cite(row)],
  )
  const appearances = all(
    db,
    `SELECT a.segment_id, a.entry_id, a.type, a.travelled_from, a.through_id
       FROM appearances a JOIN segments g ON g.id = a.segment_id JOIN watchables w ON w.id = g.watchable_id
      ORDER BY ${STORY_ORDER}, a.segment_id, a.position`,
  ).map((row) => ({
    segmentId: text(row, 'segment_id'), entryId: text(row, 'entry_id'), type: text(row, 'type') as AppearanceType,
    from: optional(textOrNull(row, 'travelled_from')), through: optional(textOrNull(row, 'through_id')),
  }))
  const castOf = Map.groupBy(appearances, ({ segmentId }) => segmentId)

  const titleFiles = new Map<string, TitleFile>()
  for (const row of all(db, 'SELECT id FROM titles ORDER BY id')) titleFiles.set(text(row, 'id'), { filming: {}, cast: {} })
  // In segment id order, so a file doesn't change when the timeline's order does.
  for (const row of [...segmentRows].sort((a, b) => (text(a, 'id') < text(b, 'id') ? -1 : 1))) {
    const id = text(row, 'id')
    const file = titleFiles.get(text(row, 'title_id'))!
    const status = text(row, 'filming_status')
    if (status === 'unknown') file.filming[id] = { unknown: text(row, 'filming_note') }
    if (status === 'known') file.filming[id] = { known: locations.get(id) ?? [] }
    const cast = castOf.get(id)
    if (cast) file.cast[id] = cast.map(({ entryId, type, from, through }) => trimmed<TitleFile['cast'][string][number]>([entryId, type, from ?? null, through]))
    const note = textOrNull(row, 'note')
    if (note !== null) (file.notes ??= {})[id] = note
  }
  const titleHashes = new Map([...titleFiles].map(([id, file]) => [id, detail((hash) => titleFile(id, hash), file)]))

  // ---- Everything for one filming place ----
  const placeRows = all(db, 'SELECT * FROM places ORDER BY id')
  const uses = groupBy(
    all(
      db,
      `SELECT f.place_id, f.segment_id, f.depicts, f.note, ${CITED}
         FROM filming_locations f JOIN segments g ON g.id = f.segment_id JOIN watchables w ON w.id = g.watchable_id
        ORDER BY ${STORY_ORDER}, g.id`,
    ),
    'place_id',
    (row): PlaceFile['uses'][number] => [text(row, 'segment_id'), textOrNull(row, 'depicts'), textOrNull(row, 'note'), cite(row)],
  )
  const placeHashes = new Map(placeRows.map((row) => {
    const id = text(row, 'id')
    const file: PlaceFile = {
      note: optional(textOrNull(row, 'note')),
      from: { s: text(row, 'coordinates_source_id'), l: optional(textOrNull(row, 'coordinates_source_locator')) },
      uses: uses.get(id) ?? [],
    }
    return [id, detail((hash) => placeFile(id, hash), file)]
  }))

  // ---- Everything for one Compendium entry and its variants ----
  const entryRows = all(db, 'SELECT * FROM entries ORDER BY parent_id, position, id')
  const aliases = groupBy(
    all(db, 'SELECT entry_id, name, watchable_id FROM entry_aliases ORDER BY entry_id, position'),
    'entry_id',
    (row): [string, string | null] => [text(row, 'name'), textOrNull(row, 'watchable_id')],
  )
  const bios = groupBy(
    all(db, `SELECT f.entry_id, f.watchable_id, f.text, ${CITED} FROM bio_chunks f ORDER BY f.entry_id, f.position`),
    'entry_id',
    (row): [string | null, string, Cite] => [textOrNull(row, 'watchable_id'), text(row, 'text'), cite(row)],
  )
  const links = groupBy(
    all(db, 'SELECT entry_id, kind, label, url, checked_on FROM entry_links ORDER BY entry_id, position'),
    'entry_id',
    (row) => ({ kind: text(row, 'kind') as 'marvel', label: text(row, 'label'), url: text(row, 'url'), checkedOn: text(row, 'checked_on') }),
  )
  const related = groupBy(all(db, 'SELECT entry_id, related_id FROM related_entries ORDER BY entry_id, position'), 'entry_id', (row) => text(row, 'related_id'))
  const introductions = groupBy(all(db, 'SELECT entry_id, watchable_id FROM entry_introductions ORDER BY entry_id, position'), 'entry_id', (row) => text(row, 'watchable_id'))
  const appearancesOf = Map.groupBy(appearances, ({ entryId }) => entryId)

  // What happens, across everything. Each entry's file takes the part its timeline reads (src/entity/model.ts).
  const inStoryOrder = (table: string, columns: string) =>
    all(db, `SELECT f.segment_id, ${columns}, ${CITED} FROM ${table} f JOIN segments g ON g.id = f.segment_id JOIN watchables w ON w.id = g.watchable_id
              ORDER BY ${STORY_ORDER}, f.segment_id, f.position`)
  const party = (row: Row, column: 'holder' | 'from') => {
    const kind = textOrNull(row, `${column}_kind`)
    return kind === 'entry' ? text(row, `${column}_id`) : kind
  }
  const events = inStoryOrder('life_events', 'f.entry_id, f.kind, f.text, f.to_universe_id, f.travelled_from, f.at_segment_id')
    .map((row) => trimmed<EntryFile['lives']['events'][number]>([
      text(row, 'segment_id'), text(row, 'entry_id'), text(row, 'kind') as 'dies', text(row, 'text'), textOrNull(row, 'to_universe_id'), cite(row),
      textOrNull(row, 'travelled_from'), optional(textOrNull(row, 'at_segment_id')),
    ]))
  const visitOf = (row: Row): VisitOf | undefined => {
    const visit: VisitOf = {
      i: optional(textOrNull(row, 'item_travelled_from')), h: optional(textOrNull(row, 'holder_travelled_from')), f: optional(textOrNull(row, 'from_travelled_from')),
    }
    return Object.values(visit).some((one) => one !== undefined) ? visit : undefined
  }
  const custody = all(db, `SELECT f.*, ${CITED} FROM custody f ORDER BY f.item_id, f.position`).map((row) => trimmed<EntryFile['lives']['custody'][number]>([
    text(row, 'segment_id'), text(row, 'item_id'), party(row, 'holder')!, text(row, 'how') as 'held', party(row, 'from'), textOrNull(row, 'text'),
    textOrNull(row, 'order_note'), cite(row), visitOf(row),
  ]))
  const storyLocations = inStoryOrder('story_locations', 'f.entry_id, f.place_id, f.travelled_from').map((row) => trimmed<EntryFile['lives']['locations'][number]>([
    text(row, 'segment_id'), text(row, 'entry_id'), text(row, 'place_id'), cite(row), optional(textOrNull(row, 'travelled_from')),
  ]))
  const memberships = inStoryOrder('memberships', 'f.entry_id, f.group_id, f.how, f.travelled_from').map((row) => trimmed<EntryFile['lives']['memberships'][number]>([
    text(row, 'segment_id'), text(row, 'entry_id'), text(row, 'group_id'), text(row, 'how') as 'member', cite(row), optional(textOrNull(row, 'travelled_from')),
  ]))
  const origins = all(db, `SELECT f.*, ${CITED} FROM variant_origins f ORDER BY f.entry_id`).map((row): EntryFile['lives']['origins'][number] => [
    text(row, 'entry_id'), text(row, 'from_id'), text(row, 'segment_id'), text(row, 'kind') as 'branch', cite(row),
  ])
  const appearanceSources = all(db, `SELECT f.segment_id, f.entry_id, f.travelled_from, ${CITED} FROM appearances f WHERE f.source_id IS NOT NULL`)
    .map((row) => trimmed<EntryFile['lives']['sources'][number]>([text(row, 'segment_id'), text(row, 'entry_id'), cite(row), optional(textOrNull(row, 'travelled_from'))]))
  const byEntry = <T extends unknown[]>(rows: T[], at: number) => Map.groupBy(rows, (row) => row[at] as string)
  const custodyOf = byEntry(custody, 1)
  const locationsAt = byEntry(storyLocations, 2)
  const membersOf = byEntry(memberships, 2)
  const originsOf = byEntry(origins, 0)
  const sourcesOf = byEntry(appearanceSources, 1)
  // An event a later title tells of is drawn where it happened.
  const eventsIn = Map.groupBy(events, ([segment, entry, , , , , , at]) => `${at ?? segment} ${entry}`)

  // Where each entry or variant is from, and the canon sets of what it is in. A variant's own universe, if its file gives one;
  // otherwise every universe a segment it is really in is set in. Being talked about doesn't make a home.
  const laneRank = new Map(all(db, 'SELECT id, lane_rank FROM universes').map((row) => [text(row, 'id'), number(row, 'lane_rank')]))
  const setRank = new Map(all(db, 'SELECT id, position FROM canon_sets').map((row) => [text(row, 'id'), number(row, 'position')]))
  const setOfUniverse = new Map(all(db, 'SELECT id, canon_set_id FROM universes').map((row) => [text(row, 'id'), text(row, 'canon_set_id')]))
  const whereIn = Map.groupBy(
    all(db, `SELECT a.entry_id, a.type, g.universe_id, t.canon_set_id FROM appearances a JOIN segments g ON g.id = a.segment_id
              JOIN watchables w ON w.id = g.watchable_id JOIN titles t ON t.id = w.title_id WHERE a.type <> 'setting'`),
    (row) => text(row, 'entry_id'),
  )
  const placesOf = (row: Row) => {
    const id = text(row, 'id')
    const rows = whereIn.get(id) ?? []
    const own = textOrNull(row, 'universe_id')
    const homes = own !== null ? [own] : [...new Set(rows.filter((one) => text(one, 'type') !== 'mentioned').map((one) => text(one, 'universe_id')))]
    homes.sort((a, b) => laneRank.get(a)! - laneRank.get(b)!)
    const sets = [...new Set([...rows.map((one) => text(one, 'canon_set_id')), ...homes.map((home) => setOfUniverse.get(home)!)])]
    sets.sort((a, b) => setRank.get(a)! - setRank.get(b)!)
    return { homes: listOrNone(homes), sets: listOrNone(sets) }
  }

  const children = Map.groupBy(entryRows.filter((row) => row['parent_id'] !== null), (row) => text(row, 'parent_id'))
  const indexOf = (row: Row): IndexEntry => {
    const id = text(row, 'id')
    const image = textOrNull(row, 'image_file')
    const img: EntryImage | undefined = image === null ? undefined : {
      file: image, width: number(row, 'image_width'), height: number(row, 'image_height'), alt: text(row, 'image_alt'),
      credit: text(row, 'image_credit'), sourceUrl: text(row, 'image_source_url'), licence: textOrNull(row, 'image_licence'),
    }
    const variants = (children.get(id) ?? []).map(indexOf)
    return {
      id, type: text(row, 'type') as IndexEntry['type'], sub: optional(textOrNull(row, 'subtype')) as IndexEntry['sub'], name: text(row, 'name'),
      desc: text(row, 'description'), descBy: optional(textOrNull(row, 'description_watchable_id')), aka: aliases.get(id),
      uni: optional(textOrNull(row, 'universe_id')), em: [text(row, 'monogram'), text(row, 'pattern'), text(row, 'lane')], img,
      intro: introductions.get(id), promoted: number(row, 'promoted') === 1 ? 1 : undefined, ...placesOf(row),
      variants: listOrNone(variants),
    }
  }
  const rowById = new Map(entryRows.map((row) => [text(row, 'id'), row]))
  const entries = entryRows.filter((row) => row['parent_id'] === null).map(indexOf)
  for (const entry of entries) {
    const ids = [entry.id, ...(entry.variants ?? []).map(({ id }) => id)]
    const own: EntryFile['own'] = {}
    for (const id of ids) {
      const row = rowById.get(id)!
      own[id] = {
        by: optional(textOrNull(row, 'played_by')), bio: bios.get(id), links: links.get(id), rel: related.get(id), cite: cite(row),
        app: listOrNone((appearancesOf.get(id) ?? []).map(({ segmentId, type, from, through }) => trimmed<NonNullable<EntryFile['own'][string]['app']>[number]>([segmentId, type, from ?? null, through]))),
      }
    }
    const every = <T>(map: Map<string, T[]>) => ids.flatMap((id) => map.get(id) ?? [])
    // The people with a row on a group's or a place's timeline, and the parts that row shows.
    const stays = [...(membersOf.get(entry.id) ?? []).map(([segment, who]) => [segment, who]), ...(locationsAt.get(entry.id) ?? []).map(([segment, who]) => [segment, who])]
    const people = new Set(stays.map(([, who]) => who!))
    const mine = new Set(ids)
    const staysEvents = new Set([...new Set(stays.map(([segment, who]) => `${segment} ${who}`))].flatMap((key) => eventsIn.get(key) ?? []))
    const there = new Set((appearancesOf.get(entry.id) ?? []).map(({ segmentId }) => segmentId))
    const file: EntryFile = {
      own,
      lives: {
        // In the order the whole list has them, so each row reads as before.
        events: events.filter((event) => mine.has(event[1]) || staysEvents.has(event)),
        custody: every(custodyOf),
        locations: storyLocations.filter((one) => mine.has(one[1]) || mine.has(one[2])),
        memberships: membersOf.get(entry.id) ?? [],
        origins: every(originsOf),
        sources: every(sourcesOf),
      },
      cast: [...people].flatMap((who) => (appearancesOf.get(who) ?? []).filter(({ segmentId }) => there.has(segmentId))
        .map(({ segmentId, type, from, through }) => trimmed<EntryFile['cast'][number]>([who, segmentId, type, from ?? null, through]))),
    }
    entry.h = detail((hash) => entryFile(entry.id, hash), file)
  }
  entries.sort((a, b) => sortingName(a.name).localeCompare(sortingName(b.name), 'en') || (a.id < b.id ? -1 : 1))
  const index: IndexFile = { entries }

  // ---- Core: what every page needs ----
  const streaming = groupBy(all(db, 'SELECT title_id, service FROM title_streaming ORDER BY title_id, service'), 'title_id', (row) => text(row, 'service'))
  const credits = groupBy(all(db, 'SELECT * FROM title_credits ORDER BY title_id, position'), 'title_id', (row): [string, string] => [text(row, 'role'), text(row, 'name')])
  const designationAliases = groupBy(
    all(db, 'SELECT * FROM designation_aliases ORDER BY universe_id, position'), 'universe_id',
    (row): [string, 'official', string | null, Cite] => [text(row, 'designation'), text(row, 'status') as 'official', textOrNull(row, 'note'), cite(row)],
  )
  const distinct = groupBy(all(db, 'SELECT d.* FROM distinct_universes d JOIN universes u ON u.id = d.other_id ORDER BY d.universe_id, u.lane_rank'), 'universe_id', (row) => text(row, 'other_id'))
  const watchableCrossovers = crossovers('watchable_id')
  const [counts] = all(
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
  const count = (column: string) => number(counts!, column)
  const summary: DataSummary = {
    titles: count('titles'), episodes: count('episodes'), segments: count('segments'), universes: count('universes'), places: count('places'),
    sources: count('sources'), variants: count('variants'), official: count('official'), fanPlaced: count('fan_placed'), disputed: count('disputed'),
  }
  const core: CoreFile = {
    sources: Object.fromEntries(all(db, 'SELECT id, name, url FROM sources ORDER BY id').map((row) => [text(row, 'id'), [text(row, 'name'), textOrNull(row, 'url')]])),
    canonSets: all(db, 'SELECT * FROM canon_sets ORDER BY position').map((row) => ({
      id: text(row, 'id'), name: text(row, 'name'), description: text(row, 'description'), on: number(row, 'default_on') === 1 ? 1 as const : undefined,
    })),
    universes: all(db, 'SELECT * FROM universes ORDER BY lane_rank').map((row) => {
      const id = text(row, 'id')
      const designation = textOrNull(row, 'designation')
      return {
        id, name: text(row, 'name'), kind: text(row, 'kind') as 'universe', description: text(row, 'description'), set: text(row, 'canon_set_id'),
        off: number(row, 'default_on') === 1 ? undefined : 1 as const,
        designation: designation === null ? undefined : {
          name: designation, status: text(row, 'designation_status') as 'official', note: optional(textOrNull(row, 'designation_note')), cite: cite(row),
          aka: listOrNone((designationAliases.get(id) ?? [])),
        },
        distinct: listOrNone(distinct.get(id) ?? []),
      }
    }),
    titles: all(db, 'SELECT * FROM titles ORDER BY id').map((row) => {
      const id = text(row, 'id')
      const run = textOrNull(row, 'run_id')
      const volume = numberOrNull(row, 'volume')
      return {
        id, name: text(row, 'name'), kind: text(row, 'kind') as 'film', scope: text(row, 'scope') as 'fox', set: text(row, 'canon_set_id'),
        canon: [text(row, 'canon_status') as 'core', textOrNull(row, 'canon_note'), citeWith(row, 'canon_')] as [CanonStatus, string | null, Cite],
        date: text(row, 'release_date'), note: optional(textOrNull(row, 'note')), streaming: streaming.get(id), credits: listOrNone(credits.get(id) ?? []),
        comic: run === null ? undefined : { run, issue: text(row, 'issue'), cover: optional(textOrNull(row, 'cover_date')) },
        run: volume === null ? undefined : { volume, publisher: textOrNull(row, 'publisher') },
        h: titleHashes.get(id)!,
      }
    }),
    seasons: all(db, 'SELECT id, title_id, number, name FROM seasons ORDER BY id').map((row) => ({
      id: text(row, 'id'), titleId: text(row, 'title_id'), number: number(row, 'number'), name: text(row, 'name'),
    })),
    watchables: all(
      db,
      `SELECT w.* FROM watchables w ORDER BY w.story_order IS NULL, w.story_order, w.release_date, w.id`,
    ).map((row) => {
      const key = numberOrNull(row, 'story_order')
      return {
        id: text(row, 'id'), name: text(row, 'name'), titleId: text(row, 'title_id'), seasonId: optional(textOrNull(row, 'season_id')),
        number: optional(numberOrNull(row, 'episode_number')), releaseDate: text(row, 'release_date'), runtime: optional(numberOrNull(row, 'runtime_minutes')),
        secs: optional(numberOrNull(row, 'runtime_seconds')), pages: optional(numberOrNull(row, 'pages')),
        note: optional(textOrNull(row, 'note')),
        story: key === null ? undefined : {
          key, placement: text(row, 'story_placement') as 'official', note: optional(textOrNull(row, 'story_note')),
          cite: {
            s: text(row, 'story_source_id'), l: optional(textOrNull(row, 'story_source_locator')), v: optional(textOrNull(row, 'story_source_via_id')),
            f: text(row, 'story_verification') === 'first-hand' ? 1 : undefined, b: optional(textOrNull(row, 'story_verified_by')),
            o: optional(textOrNull(row, 'story_verified_on')),
          },
        },
        crossovers: watchableCrossovers.get(text(row, 'id')),
      }
    }),
    segments: segmentRows.map((row) => ({
      id: text(row, 'id'), name: text(row, 'name'), linked: optional(textOrNull(row, 'name_linked')), watchableId: text(row, 'watchable_id'),
      part: number(row, 'part'), parts: number(row, 'parts'), universeId: text(row, 'universe_id'), date: segmentDate(row),
      same: optional(textOrNull(row, 'same_time_as')), placement: text(row, 'placement') as 'official', crossovers: segmentCrossovers.get(text(row, 'id')),
      cite: cite(row),
    })),
    recaps: all(
      db,
      `SELECT id, url, kind, label, channel, checked_on, coalesce(watchable_id, season_id, title_id) AS owner_id,
              CASE WHEN watchable_id IS NOT NULL THEN 'episode' WHEN season_id IS NOT NULL THEN 'season' ELSE 'title' END AS owner_kind
         FROM recaps
        ORDER BY kind = 'curated', id`,
    ).map((row) => ({
      id: text(row, 'id'), url: text(row, 'url'), kind: text(row, 'kind') as 'official', label: text(row, 'label'), channel: text(row, 'channel'),
      checkedOn: text(row, 'checked_on'), ownerId: text(row, 'owner_id'), ownerKind: text(row, 'owner_kind') as 'title',
    })),
    aliases: all(db, 'SELECT old_id, new_id FROM id_aliases ORDER BY old_id').map((row) => [text(row, 'old_id'), text(row, 'new_id')]),
    places: placeRows.map((row) => ({
      id: text(row, 'id'), name: text(row, 'name'), kind: text(row, 'kind') as 'studio', city: text(row, 'city'), region: text(row, 'region'),
      country: text(row, 'country'), latitude: number(row, 'latitude'), longitude: number(row, 'longitude'), h: placeHashes.get(text(row, 'id'))!,
    })),
    summary,
  }

  const coreJson = JSON.stringify(core)
  const indexJson = JSON.stringify(index)
  const coreName = `core.${hashOf(coreJson, 16)}.json`
  const indexName = `index.${hashOf(indexJson, 16)}.json`
  files.set(coreName, coreJson)
  files.set(indexName, indexJson)
  return { files, core: coreName, index: indexName }
}

/** The folders of detail files. Rewritten whole each time, so nothing taken out of the data is published again. */
export const DETAIL_FOLDERS = ['t', 'e', 'p']

export function writeSplit(outDir: string, split: Split, dataChanged: string | null): Manifest {
  const manifest: Manifest = {
    schemaVersion: SCHEMA_VERSION,
    version: createHash('sha256').update([...split.files.keys()].sort().join('\n')).digest('hex').slice(0, 16),
    core: { file: split.core, bytes: Buffer.byteLength(split.files.get(split.core)!) },
    index: { file: split.index, bytes: Buffer.byteLength(split.files.get(split.index)!) },
    dataChanged,
  }
  mkdirSync(outDir, { recursive: true })
  // Up to 0.8.1 the database went whole, as mcu.<hash>.db.gz.
  for (const name of readdirSync(outDir)) {
    if (/^(mcu\.[0-9a-f]+\.db(\.gz)?|(core|index)\.[0-9a-f]+\.json)$/.test(name) && !split.files.has(name)) rmSync(join(outDir, name))
  }
  for (const folder of DETAIL_FOLDERS) rmSync(join(outDir, folder), { recursive: true, force: true })
  for (const [path, json] of split.files) {
    mkdirSync(dirname(join(outDir, path)), { recursive: true })
    writeFileSync(join(outDir, path), json)
  }
  writeFileSync(join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
  return manifest
}

