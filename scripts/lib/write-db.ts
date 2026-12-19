// Turns a validated dataset into SQLite bytes. Same data in, same bytes out.
import { readFileSync } from 'node:fs'
import initSqlJs, { type SqlValue } from 'sql.js'
import { parseDate } from './dates.ts'
import type { Citation, Crossover, Recap, Segment, StoryOrder, Title } from './schema.ts'
import type { Dataset } from './validate.ts'

type Watchable = {
  id: string
  name: string
  release_date: string
  runtime_minutes?: number | undefined
  story_order?: StoryOrder | undefined
  crossovers: Crossover[]
  segments: Segment[]
}

type Position = {
  title_id: string
  season_id?: string
  episode_number?: number
  note?: string | undefined
}

function titlePlacement(title: Title): 'official' | 'fan-placed' | 'unplaced' {
  const watchables = title.kind === 'series' ? title.seasons.flatMap((s) => s.episodes) : [title]
  if (watchables.some((w) => !w.story_order)) return 'unplaced'
  return watchables.some((w) => w.story_order?.placement === 'fan-placed') ? 'fan-placed' : 'official'
}

export async function createDatabase(data: Dataset): Promise<Uint8Array> {
  const SQL = await initSqlJs()
  const db = new SQL.Database()

  const insert = (table: string, row: Record<string, SqlValue | undefined>) => {
    const columns = Object.keys(row)
    db.run(
      `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
      columns.map((c) => row[c] ?? null),
    )
  }

  const cite = (prefix: string, citation: Citation | undefined) => ({
    [`${prefix}source_id`]: citation?.ref,
    [`${prefix}source_locator`]: citation?.locator,
    [`${prefix}source_via_id`]: citation?.via,
    [`${prefix}verification`]: citation?.verification,
    [`${prefix}verified_by`]: citation?.verified_by,
    [`${prefix}verified_on`]: citation?.verified_on,
  })

  const insertRecaps = (recaps: Recap[], owner: Record<string, string>) => {
    for (const recap of recaps) insert('recaps', { ...recap, ...owner })
  }

  const insertSegment = (s: Segment, watchableId: string, position: number) => {
    const dated = 'start' in s.when ? s.when : null
    const start = dated && parseDate(dated.start)
    const end = dated && parseDate(dated.end ?? dated.start)
    insert('segments', {
      id: s.id,
      watchable_id: watchableId,
      position,
      name: s.name,
      universe_id: s.universe,
      time_kind: dated ? 'dated' : 'outside_time' in s.when ? 'outside-time' : 'undated',
      start_year: start?.year,
      start_month: start?.month,
      start_day: start?.day,
      end_year: end?.year,
      end_month: end?.month,
      end_day: end?.day,
      date_precision: dated?.precision,
      as_stated: dated?.as_stated,
      placement: s.placement,
      ...cite('', s.source),
      note: s.note,
      filming_status: !s.filming ? 'not-researched' : Array.isArray(s.filming) ? 'known' : 'unknown',
      filming_note: s.filming && !Array.isArray(s.filming) ? s.filming.note : undefined,
    })
    if (Array.isArray(s.filming)) {
      s.filming.forEach((f, i) => {
        insert('filming_locations', {
          segment_id: s.id,
          place_id: f.place,
          position: i,
          depicts: f.depicts,
          ...cite('', f.source),
          note: f.note,
        })
      })
    }
    for (const c of s.crossovers) {
      insert('crossovers', { segment_id: s.id, universe_id: c.universe, note: c.note })
    }
  }

  const insertWatchable = (w: Watchable, position: Position) => {
    insert('watchables', {
      id: w.id,
      ...position,
      name: w.name,
      release_date: w.release_date,
      runtime_minutes: w.runtime_minutes,
      story_order: w.story_order?.key,
      story_placement: w.story_order?.placement,
      ...cite('story_', w.story_order?.source),
      story_note: w.story_order?.note,
    })
    for (const c of w.crossovers) {
      insert('crossovers', { watchable_id: w.id, universe_id: c.universe, note: c.note })
    }
    w.segments.forEach((s, position) => insertSegment(s, w.id, position))
  }

  try {
    db.run(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
    db.run('BEGIN')

    for (const source of data.sources) insert('sources', source)
    for (const { coordinates, ...place } of data.places) {
      insert('places', {
        ...place,
        latitude: coordinates.latitude,
        longitude: coordinates.longitude,
        coordinates_source_id: coordinates.source.ref,
        coordinates_source_locator: coordinates.source.locator,
      })
    }
    for (const { parent, ...universe } of data.universes) insert('universes', { ...universe, parent_id: parent })
    for (const a of data.aliases) insert('id_aliases', { old_id: a.old, new_id: a.new, reason: a.reason })

    for (const title of data.titles) {
      insert('titles', {
        id: title.id,
        name: title.name,
        kind: title.kind,
        scope: title.scope,
        release_date: title.release_date,
        placement: titlePlacement(title),
        note: title.note,
      })
      for (const service of new Set(title.where_to_stream)) insert('title_streaming', { title_id: title.id, service })
      insertRecaps(title.recaps, { title_id: title.id })

      if (title.kind !== 'series') {
        insertWatchable(title, { title_id: title.id })
        continue
      }
      for (const season of title.seasons) {
        insert('seasons', {
          id: season.id,
          title_id: title.id,
          number: season.number,
          name: season.name,
          release_date: season.release_date,
        })
        insertRecaps(season.recaps, { season_id: season.id })
        for (const episode of season.episodes) {
          insertWatchable(episode, {
            title_id: title.id,
            season_id: season.id,
            episode_number: episode.number,
            note: episode.note,
          })
          insertRecaps(episode.recaps, { watchable_id: episode.id })
        }
      }
    }

    db.run('COMMIT')
    db.run('VACUUM')
    return db.export()
  } finally {
    db.close()
  }
}
