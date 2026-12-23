// Turns a validated dataset into SQLite bytes. Same data in, same bytes out.
import { readFileSync } from 'node:fs'
import initSqlJs, { type SqlValue } from 'sql.js'
import { emblemsOf, type Emblem } from '../../src/compendium/emblem.ts'
import { plainText } from '../../src/compendium/markup.ts'
import { parseDate } from './dates.ts'
import { custodyByItem } from './facts.ts'
import type { ReadyImage } from './images.ts'
import { isRun, isSeries, watchablesOf, type Citation, type Crossover, type Entry, type Recap, type Segment, type StoryOrder, type Title } from './schema.ts'
import type { Dataset } from './validate.ts'

type Watchable = {
  id: string
  name: string
  release_date: string
  runtime_minutes?: number | undefined
  runtime_seconds?: number | undefined
  pages?: number | undefined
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
  const watchables = watchablesOf(title)
  if (watchables.length === 0 || watchables.some((w) => !w.story_order)) return 'unplaced'
  return watchables.some((w) => w.story_order?.placement === 'fan-placed') ? 'fan-placed' : 'official'
}

export async function createDatabase(data: Dataset, images: ReadonlyMap<string, ReadyImage> = new Map()): Promise<Uint8Array> {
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
    if ('same_time_as' in s.when) throw new Error(`${s.id} takes its date from another segment, and loadDataset never copied it in`)
    const dated = 'start' in s.when ? s.when : null
    const start = dated && parseDate(dated.start)
    const end = dated && parseDate(dated.end ?? dated.start)
    insert('segments', {
      id: s.id,
      watchable_id: watchableId,
      position,
      name: plainText(s.name),
      name_linked: plainText(s.name) === s.name ? undefined : s.name,
      universe_id: s.universe,
      time_kind: dated ? 'dated' : 'outside_time' in s.when ? 'outside-time' : 'sliding' in s.when ? 'sliding' : 'undated',
      start_year: start?.year,
      start_month: start?.month,
      start_day: start?.day,
      end_year: end?.year,
      end_month: end?.month,
      end_day: end?.day,
      date_precision: dated?.precision,
      as_stated: dated?.as_stated,
      same_time_as: data.sameTimeAs.get(s.id),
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
    const setting = data.entries.find((entry) => entry.universe === s.universe)
    const cited = (line: { source?: Citation | undefined }) => cite('', line.source ?? s.facts_source)
    s.appears.forEach((line, i) => {
      insert('appearances', { segment_id: s.id, entry_id: line.id, position: i, type: line.type, travelled_from: line.travelled_from, through_id: line.through, ...cited(line) })
    })
    if (setting) insert('appearances', { segment_id: s.id, entry_id: setting.id, position: s.appears.length, type: 'setting' })
    s.events.forEach((line, i) => {
      insert('life_events', {
        segment_id: s.id, position: i, entry_id: line.who, kind: line.kind, to_universe_id: line.to, text: line.text,
        travelled_from: line.travelled_from, at_segment_id: line.at, ...cited(line),
      })
    })
    s.locations.forEach((line, i) => {
      insert('story_locations', { segment_id: s.id, position: i, entry_id: line.who, travelled_from: line.travelled_from, place_id: line.place, ...cited(line) })
    })
    s.membership.forEach((line, i) => {
      insert('memberships', {
        segment_id: s.id, position: i, entry_id: line.who, travelled_from: line.travelled_from, group_id: line.group, how: line.how, ...cited(line),
      })
    })
  }

  const insertWatchable = (w: Watchable, position: Position) => {
    insert('watchables', {
      id: w.id,
      ...position,
      name: w.name,
      release_date: w.release_date,
      runtime_minutes: w.runtime_minutes,
      runtime_seconds: w.runtime_seconds,
      pages: w.pages,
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

  const insertEntry = (
    item: Entry | Entry['variants'][number], emblem: Emblem, row: Record<string, SqlValue | undefined>,
  ) => {
    const image = images.get(item.id)
    if (item.image && !image) throw new Error(`The picture of ${item.id} was never made ready`)
    insert('entries', {
      id: item.id,
      ...row,
      name: item.name,
      description: item.description.text,
      description_watchable_id: item.description.revealed_by,
      played_by: item.played_by,
      universe_id: item.universe,
      ...emblem,
      ...cite('', item.source),
      image_file: image?.file,
      image_width: image?.width,
      image_height: image?.height,
      image_alt: item.image?.alt,
      image_credit: item.image?.credit,
      image_source_url: item.image?.source,
      image_licence: item.image?.licence,
    })
    item.aliases.forEach((alias, position) => {
      insert('entry_aliases', { entry_id: item.id, position, name: alias.name, watchable_id: alias.revealed_by })
    })
    item.bio.forEach((chunk, position) => {
      insert('bio_chunks', {
        entry_id: item.id, position, watchable_id: chunk.revealed_by, text: chunk.text, ...cite('', chunk.source),
      })
    })
    item.links.forEach((link, position) => insert('entry_links', { entry_id: item.id, position, ...link }))
    item.introduced_by.forEach((watchable, position) => insert('entry_introductions', { entry_id: item.id, position, watchable_id: watchable }))
  }

  const universeById = new Map(data.universes.map((universe) => [universe.id, universe]))
  const universe = (id: string | undefined) => (id === undefined ? null : universeById.get(id)!)
  // The first lane is the main universe, which an entry belongs to unless its file says otherwise.
  const setOrder = new Map(data.canonSets.map((set) => [set.id, set.order]))
  const main = data.universes.toSorted((a, b) => setOrder.get(a.canon_set)! - setOrder.get(b.canon_set)! || a.lane_order - b.lane_order)[0] ?? null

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
    const setById = new Map(data.canonSets.map((set) => [set.id, set]))
    data.canonSets.forEach(({ default: on, order, ...set }) => insert('canon_sets', { ...set, default_on: on ? 1 : 0, position: order }))
    const ranked = data.universes.toSorted((a, b) => setById.get(a.canon_set)!.order - setById.get(b.canon_set)!.order || a.lane_order - b.lane_order)
    for (const u of data.universes) {
      insert('universes', {
        lane_rank: ranked.indexOf(u),
        id: u.id, name: u.name, kind: u.kind, parent_id: u.parent, canon_set_id: u.canon_set,
        default_on: (u.default ?? setById.get(u.canon_set)!.default) ? 1 : 0, lane_order: u.lane_order, description: u.description,
        designation: u.designation?.name, designation_status: u.designation?.status, designation_note: u.designation?.note,
        ...cite('', u.designation?.source),
      })
      u.designation?.aliases.forEach((alias, position) => {
        insert('designation_aliases', {
          universe_id: u.id, position, designation: alias.name, status: alias.status, note: alias.note, ...cite('', alias.source),
        })
      })
    }
    for (const u of data.universes) for (const other of u.distinct_from) insert('distinct_universes', { universe_id: u.id, other_id: other })
    for (const a of data.aliases) insert('id_aliases', { old_id: a.old, new_id: a.new, reason: a.reason })

    // Entries point at films and episodes, and segments point at entries. Both are checked when it is all in.
    db.run('PRAGMA defer_foreign_keys = ON')
    for (const entry of data.entries) {
      const emblems = emblemsOf(
        {
          ...entry,
          universe: universe(entry.universe),
          variants: entry.variants.map((variant) => ({ ...variant, universe: universe(variant.universe) })),
        },
        main,
      )
      insertEntry(entry, emblems.own, { position: 0, type: entry.type, subtype: entry.subtype, promoted: 0 })
      entry.variants.forEach((variant, position) => {
        insertEntry(variant, emblems.variants[position]!, {
          parent_id: entry.id,
          position,
          type: entry.type,
          subtype: entry.subtype,
          promoted: variant.promoted ? 1 : 0,
        })
      })
      entry.related.forEach((id, position) => insert('related_entries', { entry_id: entry.id, related_id: id, position }))
    }

    for (const title of data.titles) {
      insert('titles', {
        id: title.id,
        name: title.name,
        kind: title.kind,
        scope: title.scope,
        canon_set_id: title.canon_set,
        canon_status: title.canon.status,
        canon_note: title.canon.note,
        ...cite('canon_', title.canon.source),
        release_date: title.release_date,
        placement: titlePlacement(title),
        note: title.note,
        run_id: 'comic' in title ? title.comic?.run : undefined,
        issue: 'comic' in title ? title.comic?.issue : undefined,
        cover_date: 'comic' in title ? title.comic?.cover_date : undefined,
        volume: isRun(title) ? title.volume : undefined,
        publisher: isRun(title) ? title.publisher : undefined,
      })
      title.credits.forEach((credit, position) => insert('title_credits', { title_id: title.id, position, ...credit }))
      for (const service of new Set(title.where_to_stream)) insert('title_streaming', { title_id: title.id, service })
      insertRecaps(title.recaps, { title_id: title.id })

      if (isRun(title)) continue
      if (!isSeries(title)) {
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

    const party = (prefix: 'holder' | 'from', id: string | undefined) => {
      const kind = id === undefined || id === 'nobody' || id === 'unknown' ? id : 'entry'
      return { [`${prefix}_kind`]: kind, [`${prefix}_id`]: kind === 'entry' ? id : undefined }
    }
    const segments = data.titles.flatMap((title) =>
      watchablesOf(title)
        .flatMap((watchable) => watchable.segments.map((segment) => ({ titleId: title.id, segment }))))
    // Numbered across every chain of an item: its own first, then each visit, in the order they first come up.
    const positions = new Map<string, number>()
    const chains = [...custodyByItem(segments).values()]
    for (const records of [...chains.filter((one) => !one[0]!.record.travelled_from?.item), ...chains.filter((one) => one[0]!.record.travelled_from?.item)]) {
      for (const { segment, record } of records) {
        const position = positions.get(record.item) ?? 0
        positions.set(record.item, position + 1)
        const visit = record.travelled_from ?? {}
        insert('custody', {
          item_id: record.item, position, segment_id: segment.id, item_travelled_from: visit.item,
          ...party('holder', record.holder), holder_travelled_from: visit.holder, how: record.how,
          ...party('from', record.from), from_travelled_from: visit.from,
          text: record.text, order_note: record.order_unknown, ...cite('', record.source ?? segment.facts_source),
        })
      }
    }
    for (const { variants } of data.entries) {
      for (const { id, comes_from: link } of variants) {
        if (link) insert('variant_origins', { entry_id: id, from_id: link.variant, segment_id: link.segment, kind: link.kind, ...cite('', link.source) })
      }
    }

    db.run('COMMIT')
    db.run('VACUUM')
    return db.export()
  } finally {
    db.close()
  }
}
