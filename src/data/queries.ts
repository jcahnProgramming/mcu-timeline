// Every SQL statement the app runs lives here. Components call these functions instead.
import type { Database, SqlValue } from 'sql.js'
import type { SegmentDate } from './formatDate.ts'

export type Placement = 'official' | 'fan-placed'
export type TitleKind = 'film' | 'series' | 'special' | 'short' | 'one-shot'
export type Scope = 'marvel-studios' | 'marvel-tv' | 'sony-ssu' | 'fox'

export type Citation = {
  source: string
  sourceUrl: string | null
  locator: string | null
  /** Where it was actually read, when that wasn't the source itself. */
  via: string | null
  viaUrl: string | null
}

export type Crossover = { universeName: string; note: string }

export type Watchable = {
  id: string
  name: string
  kind: TitleKind
  scope: Scope
  /** Null for anything that isn't an episode. */
  episode: { title: string; season: number; number: number } | null
  releaseDate: string
  runtimeMinutes: number | null
  /** Null when nobody has placed it in story order yet. */
  storyOrder: ({ key: number; placement: Placement; note: string | null } & Citation) | null
  recapCount: number
  /** Caveats about the title or episode, such as what hasn't been entered yet. */
  notes: string[]
  crossovers: Crossover[]
}

export type Segment = {
  id: string
  name: string
  watchableId: string
  universeId: string
  universeName: string
  universeDesignation: string | null
  date: SegmentDate
  placement: Placement
  note: string | null
  crossovers: Crossover[]
} & Citation

type Row = Record<string, SqlValue>

function all(db: Database, sql: string): Row[] {
  const statement = db.prepare(sql)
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

const citation = (row: Row): Citation => ({
  source: text(row, 'source'),
  sourceUrl: textOrNull(row, 'source_url'),
  locator: textOrNull(row, 'source_locator'),
  via: textOrNull(row, 'via'),
  viaUrl: textOrNull(row, 'via_url'),
})

/** Crossovers grouped by the watchable or segment that owns them. */
function crossoversBy(db: Database, owner: 'watchable_id' | 'segment_id'): Map<string, Crossover[]> {
  const rows = all(
    db,
    `SELECT c.${owner} AS owner, u.name, c.note
       FROM crossovers c JOIN universes u ON u.id = c.universe_id
      WHERE c.${owner} IS NOT NULL
      ORDER BY u.lane_order`,
  )
  const groups = new Map<string, Crossover[]>()
  for (const row of rows) {
    const crossover = { universeName: text(row, 'name'), note: text(row, 'note') }
    const group = groups.get(text(row, 'owner'))
    if (group) group.push(crossover)
    else groups.set(text(row, 'owner'), [crossover])
  }
  return groups
}

/** Everything that can be ticked off, in story order, with unplaced entries last. */
export function listWatchables(db: Database): Watchable[] {
  const crossovers = crossoversBy(db, 'watchable_id')
  const rows = all(
    db,
    `SELECT w.id, w.name, t.kind, t.scope, t.name AS title_name, s.number AS season_number,
            w.episode_number, w.release_date, w.runtime_minutes, w.note, t.note AS title_note,
            w.story_order, w.story_placement, w.story_note,
            src.name AS source, src.url AS source_url, w.story_source_locator AS source_locator,
            via.name AS via, via.url AS via_url,
            (SELECT count(*) FROM recaps r
              WHERE r.watchable_id = w.id OR r.season_id = w.season_id OR r.title_id = t.id) AS recap_count
       FROM watchables w
       JOIN titles t ON t.id = w.title_id
       LEFT JOIN seasons s ON s.id = w.season_id
       LEFT JOIN sources src ON src.id = w.story_source_id
       LEFT JOIN sources via ON via.id = w.story_source_via_id
      ORDER BY w.story_order IS NULL, w.story_order, w.release_date, w.id`,
  )
  return rows.map((row) => {
    const season = numberOrNull(row, 'season_number')
    const key = numberOrNull(row, 'story_order')
    return {
      id: text(row, 'id'),
      name: text(row, 'name'),
      kind: text(row, 'kind') as TitleKind,
      scope: text(row, 'scope') as Scope,
      episode:
        season === null ? null : { title: text(row, 'title_name'), season, number: number(row, 'episode_number') },
      releaseDate: text(row, 'release_date'),
      runtimeMinutes: numberOrNull(row, 'runtime_minutes'),
      storyOrder:
        key === null
          ? null
          : {
              key,
              placement: text(row, 'story_placement') as Placement,
              note: textOrNull(row, 'story_note'),
              ...citation(row),
            },
      recapCount: number(row, 'recap_count'),
      notes: [textOrNull(row, 'title_note'), textOrNull(row, 'note')].filter((note) => note !== null),
      crossovers: crossovers.get(text(row, 'id')) ?? [],
    }
  })
}

function segmentDate(row: Row): SegmentDate {
  const kind = text(row, 'time_kind')
  if (kind === 'outside-time' || kind === 'undated') return { kind }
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

/** Every segment: dated ones by start date, then outside time, then undated; by lane within each. */
export function listSegments(db: Database): Segment[] {
  const crossovers = crossoversBy(db, 'segment_id')
  const rows = all(
    db,
    `SELECT g.id, g.name, g.watchable_id, g.universe_id, u.name AS universe_name, u.designation,
            g.time_kind, g.start_year, g.start_month, g.start_day, g.end_year, g.end_month, g.end_day,
            g.date_precision, g.as_stated, g.placement, g.note,
            src.name AS source, src.url AS source_url, g.source_locator,
            via.name AS via, via.url AS via_url
       FROM segments g
       JOIN universes u ON u.id = g.universe_id
       JOIN watchables w ON w.id = g.watchable_id
       JOIN sources src ON src.id = g.source_id
       LEFT JOIN sources via ON via.id = g.source_via_id
      ORDER BY CASE g.time_kind WHEN 'dated' THEN 0 WHEN 'outside-time' THEN 1 ELSE 2 END,
               g.start_year, u.lane_order, g.start_month, g.start_day,
               w.story_order IS NULL, w.story_order, g.position, g.id`,
  )
  return rows.map((row) => ({
    id: text(row, 'id'),
    name: text(row, 'name'),
    watchableId: text(row, 'watchable_id'),
    universeId: text(row, 'universe_id'),
    universeName: text(row, 'universe_name'),
    universeDesignation: textOrNull(row, 'designation'),
    date: segmentDate(row),
    placement: text(row, 'placement') as Placement,
    note: textOrNull(row, 'note'),
    crossovers: crossovers.get(text(row, 'id')) ?? [],
    ...citation(row),
  }))
}
