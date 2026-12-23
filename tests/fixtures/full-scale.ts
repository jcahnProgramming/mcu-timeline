// A made-up database as big as the finished one should be: 120 films, 600 episodes and 5,000 Compendium entries, each tagged as
// fully as the real titles are now. For measuring size and speed. Never shipped.
// node tests/fixtures/full-scale.ts <a copy of dist>/data [films] [episodes] [entries]
// Writes the same files the build writes, split the same way, in place of the real ones.
//
// Every title is a copy of a real one with other ids, dates, people and things, so its tagging is as dense as ours. Every text
// is made of the same number of words drawn from all our texts, so that copies don't pack down to nothing.
import { existsSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { gzipSync } from 'node:zlib'
import { loadDataset, type Dataset } from '../../scripts/lib/validate.ts'
import { createDatabase } from '../../scripts/lib/write-db.ts'
import { splitDatabase, writeSplit } from '../../scripts/lib/split.ts'
import { isSeries, isStandalone } from '../../scripts/lib/schema.ts'
import initSqlJs from 'sql.js'
import { random } from './synthetic-segments.ts'

type Json = string | number | boolean | null | undefined | Json[] | { [key: string]: Json }
type Title = Dataset['titles'][number]

const repo = resolve(import.meta.dirname, '..', '..')
const PROSE = new Set(['name', 'note', 'text', 'description', 'depicts', 'label', 'locator', 'played_by', 'order_unknown'])
const EPISODES_PER_SEASON = 10

export function fullScale(real: Dataset, films = 120, episodes = 600, atLeast = 5000): Dataset {
  // Never fewer than there really are: a title's copy names people from anywhere in the list, so the first copy has to be whole.
  const entries = Math.max(atLeast, real.entries.length)
  const next = random()
  const words: string[] = []
  const collect = (value: Json, key = ''): void => {
    if (typeof value === 'string') { if (PROSE.has(key)) words.push(...value.replace(/\{([^|}]+)\|[^}]+\}/g, '$1').split(/\s+/)) }
    else if (Array.isArray(value)) value.forEach((one) => collect(one, key))
    else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) collect(v, k)
  }
  collect([real.titles, real.entries] as unknown as Json)
  const word = () => words[Math.floor(next() * words.length)]!
  const prose = (value: string, id: (one: string) => string) =>
    value.split(/(\{[^|}]+\|[^}]+\})/).map((piece) => {
      const link = /^\{([^|}]+)\|([^}]+)\}$/.exec(piece)
      return link ? `{${word().replace(/[{|}]/g, '')}|${id(link[2]!)}}` : piece.replace(/[^\s]+/g, word)
    }).join('')

  /** A name starts with a letter, as the Compendium's list needs. */
  const capital = (name: string) => (/^\{?\p{L}/u.test(name) ? name : `Made-up ${name}`)

  /** The same thing with every id and text in it replaced. */
  const copy = <T>(value: T, id: (one: string) => string): T => {
    const walk = (one: Json, key: string): Json =>
      typeof one === 'string' ? (PROSE.has(key) ? (key === 'name' ? capital(prose(one, id)) : prose(one, id)) : id(one))
      : Array.isArray(one) ? one.map((each) => walk(each, key))
      : one && typeof one === 'object' ? Object.fromEntries(Object.entries(one).map(([k, v]) => [k, walk(v, k)]))
      : one
    return walk(value as Json, '') as T
  }

  // Copies are made of what has a place in story order, since each copy gets one. A comic issue's number can't repeat either.
  const realFilms = real.titles.filter((title) => isStandalone(title) && title.story_order !== undefined)
  const realEpisodes = real.titles.flatMap((title) => (isSeries(title) ? title.seasons.flatMap((season) => season.episodes.filter((episode) => episode.story_order !== undefined).map((episode) => ({ title, season, episode }))) : []))
  const copies = Math.ceil(entries / real.entries.length)
  const inCopy = (n: number) => real.entries.filter((_, i) => n * real.entries.length + i < entries)
  const isEntry = new Set(real.entries.map(({ id }) => id))
  const entryId = (one: string, n: number) => {
    const [base, variant] = one.split('/') as [string, string?]
    // The last copy may be a part of one, so anyone missing from it is taken from the first.
    const there = n * real.entries.length + real.entries.findIndex(({ id }) => id === base) < entries ? n : 0
    return `${base}-${there}${variant ? `/${variant}` : ''}`
  }
  // Some turn up in far more titles than others.
  const pick = () => Math.floor(next() ** 2 * copies)
  const idsFor = (from: string, to: string) => {
    const chosen = new Map<string, number>()
    return (one: string) => {
      if (one === from || one.startsWith(`${from}/`)) return to + one.slice(from.length)
      const base = one.split('/')[0]!
      if (!isEntry.has(base)) return one
      if (!chosen.has(base)) chosen.set(base, pick())
      return entryId(one, chosen.get(base)!)
    }
  }
  const moveDates = (segments: { when: object }[]) => {
    const by = Math.floor(next() * 30) - 20
    for (const { when } of segments) {
      if (!('start' in when)) continue
      const dates = when as { start: string; end?: string }
      const move = (date: string) => (Number.parseInt(date, 10) < 1900 ? date : String(Math.min(2026, Number.parseInt(date, 10) + by)) + date.slice(4))
      dates.start = move(dates.start)
      if (dates.end) dates.end = move(dates.end)
    }
  }
  /**
   * A visit or an event told later names a segment of another title, which the copy doesn't have. It is pointed at another
   * segment of the same copy instead: the build only needs it to exist, and the shapes stay as busy as the real ones.
   */
  const keepInside = (segments: { id: string }[]) => {
    const own = segments.map(({ id }) => id)
    const inside = (one: string, self: string) => (own.includes(one) ? one : own.find((id) => id !== self) ?? self)
    const visit = (value: Json, self: string): Json => {
      if (Array.isArray(value)) return value.map((each) => visit(each, self))
      if (!value || typeof value !== 'object') return value
      return Object.fromEntries(Object.entries(value).map(([key, v]) => [key,
        key === 'at' && typeof v === 'string' ? inside(v, self)
        : key === 'travelled_from' && typeof v === 'string' ? inside(v, self)
        : key === 'travelled_from' && v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, one]) => [k, inside(one as string, self)]))
        : visit(v as Json, self)]))
    }
    for (const segment of segments) Object.assign(segment, visit(segment as unknown as Json, segment.id))
  }
  let order = 0
  const films_ = Array.from({ length: films }, (_, i): Title => {
    const from = realFilms[i % realFilms.length]!
    const title = copy(from, idsFor(from.id, `film-made-up-${i}-2000`)) as Title & { segments: { when: object }[] }
    Object.assign(title, { story_order: { ...(from as { story_order?: object }).story_order, key: ++order * 1000 } })
    moveDates(title.segments)
    keepInside(title.segments as unknown as { id: string }[])
    return title
  })
  const series = Array.from({ length: Math.ceil(episodes / EPISODES_PER_SEASON) }, (_, i): Title => {
    const { title, season } = realEpisodes[i % realEpisodes.length]!
    const id = `series-made-up-${i}`
    return {
      ...copy({ ...title, seasons: [] }, idsFor(title.id, id)),
      seasons: [{
        ...copy({ ...season, episodes: [] }, idsFor(title.id, id)),
        episodes: Array.from({ length: Math.min(EPISODES_PER_SEASON, episodes - i * EPISODES_PER_SEASON) }, (_, n) => {
          const { episode } = realEpisodes[(i + n) % realEpisodes.length]!
          const made = copy(episode, idsFor(episode.id, `${id}/s01/e${String(n + 1).padStart(2, '0')}`))
          Object.assign(made, { number: n + 1, story_order: { ...episode.story_order, key: ++order * 1000 } })
          moveDates(made.segments)
          keepInside(made.segments as unknown as { id: string }[])
          return made
        }),
      }],
    } as unknown as Title
  })
  const watchables = [...films_.map(({ id }) => id), ...series.flatMap((one) => (isSeries(one) ? one.seasons.flatMap((season) => season.episodes.map(({ id }) => id)) : []))]
  const segmentIds = [...films_.flatMap((one) => (isStandalone(one) ? one.segments.map(({ id }) => id) : []))]
  // Every real one, placed or not, so that nothing an entry names is left pointing at a title the copy doesn't have.
  const isWatchable = new Set(real.titles.flatMap((one) => (isSeries(one) ? one.seasons.flatMap((season) => season.episodes.map(({ id }) => id)) : isStandalone(one) ? [one.id] : [])))
  const isSegment = new Set(real.titles.flatMap((one) => (isSeries(one) ? one.seasons.flatMap((season) => season.episodes) : isStandalone(one) ? [one] : []).flatMap(({ segments }) => segments.map(({ id }) => id))))
  return {
    ...real,
    aliases: [],
    titles: [...films_, ...series],
    entries: Array.from({ length: copies }, (_, n) => inCopy(n).map((entry) => {
      const made = copy(entry, (one) =>
        isWatchable.has(one) ? watchables[Math.floor(next() * watchables.length)]!
        : isSegment.has(one) ? segmentIds[Math.floor(next() * segmentIds.length)]!
        : isEntry.has(one.split('/')[0]!) ? entryId(one, n) : one)
      made.related = [...new Set(made.related)]
      // A list of titles can draw the same copy twice; it names each once.
      made.introduced_by = [...new Set(made.introduced_by)]
      made.variants?.forEach((variant) => { variant.introduced_by = [...new Set(variant.introduced_by)] })
      // Only one entry is about each universe.
      if (n > 0) delete made.universe
      return made
    })).flat(),
  }
}

/** Writes the made-up data into a built site's data folder, split as the build splits it. Returns the sizes. */
export async function writeData(out: string, data: Dataset) {
  const started = performance.now()
  const SQL = await initSqlJs()
  const db = new SQL.Database(await createDatabase(data))
  const split = splitDatabase(db)
  db.close()
  const manifest = writeSplit(out, split, null)
  const packed = (path: string) => gzipSync(split.files.get(path)!, { level: 6 }).length
  const details = [...split.files].filter(([path]) => path.includes('/'))
  return {
    ms: Math.round(performance.now() - started),
    core: { raw: manifest.core.bytes, packed: packed(manifest.core.file) },
    index: { raw: manifest.index.bytes, packed: packed(manifest.index.file) },
    details: { count: details.length, raw: details.reduce((sum, [, json]) => sum + json.length, 0), largest: Math.max(...details.map(([, json]) => json.length)) },
  }
}

if (process.argv[1] && import.meta.filename === resolve(process.argv[1])) {
  const out = resolve(process.argv[2] ?? '')
  if (!process.argv[2] || (out + sep).startsWith(repo + sep)) throw new Error('Give a folder outside the repo.')
  if (!existsSync(join(out, 'manifest.json'))) throw new Error(`${out} is not the data folder of a built site.`)
  const [films, episodes, entries] = process.argv.slice(3).map(Number)
  console.log(JSON.stringify(await writeData(out, fullScale(loadDataset(join(repo, 'data')), films, episodes, entries))))
}
