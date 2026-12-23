// Every fact the data holds about an existing title, segment, entry, variant, place, universe, source or alias, as a key and a
// short hash of its value, so that a release's data can be kept and every later release compared with it (tests/data-guard.test.ts).
// Keys are readable: "appears film-eternals-2021/main character-sersi". A list's records that have no identity of their own
// (events, custody, locations, membership, bio parts) are keyed by their whole contents: one that changes is one that is lost.
// Never shipped.
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'yaml'

type Row = Record<string, unknown>
export type Facts = Record<string, string>
/** An id the allow-list says has moved, such as an entry's mentions moving to its /616 variant. */
export type Move = { from: string; to: string }

/** The same JSON for the same value, whatever order its keys were written in. */
const canonical = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value !== null && typeof value === 'object') {
    return `{${Object.keys(value).sort().filter((key) => (value as Row)[key] !== undefined)
      .map((key) => `${JSON.stringify(key)}:${canonical((value as Row)[key])}`).join(',')}}`
  }
  return JSON.stringify(value)
}
export const hashOf = (value: unknown) => createHash('sha256').update(canonical(value)).digest('hex').slice(0, 12)

const yamlIn = (dir: string) => readdirSync(dir).filter((file) => file.endsWith('.yaml')).sort()
  .map((file) => parse(readFileSync(join(dir, file), 'utf8')) as Row)
const list = (value: unknown) => (Array.isArray(value) ? value : []) as Row[]

/** Each move undone in every string: a current mention of the new id reads as the old one, so the two can be compared. */
const undo = (moves: Move[]) => {
  const rules = moves.map(({ from, to }) => [new RegExp(`(?<![a-z0-9/-])${to.replaceAll('/', '\\/')}(?![a-z0-9/-])`, 'g'), from] as const)
  const walk = (value: unknown): unknown => {
    if (typeof value === 'string') return rules.reduce((s, [pattern, from]) => s.replace(pattern, from), value)
    if (Array.isArray(value)) return value.map(walk)
    if (value !== null && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v)]))
    return value
  }
  return walk
}

/** Every field of a row but the lists named, each as its own fact. */
function fields(facts: Facts, prefix: string, row: Row, skip: string[]) {
  for (const [key, value] of Object.entries(row)) {
    if (key === 'id' || skip.includes(key) || value === undefined) continue
    facts[`${prefix} ${key}`] = hashOf(value)
  }
}

function segmentFacts(facts: Facts, segment: Row) {
  const id = segment.id as string
  fields(facts, `segment ${id}`, segment, ['appears', 'events', 'custody', 'locations', 'membership'])
  for (const line of list(segment.appears)) {
    const visit = line.travelled_from === undefined ? '' : ` from ${line.travelled_from as string}`
    facts[`appears ${id} ${line.id as string}${visit}`] = hashOf(line)
  }
  for (const e of list(segment.events)) facts[`event ${id} ${e.who as string} ${e.kind as string} ${hashOf(e)}`] = ''
  for (const c of list(segment.custody)) {
    facts[`custody ${id} ${c.item as string} ${c.holder as string} ${c.how as string} ${hashOf(c)}`] = ''
  }
  for (const l of list(segment.locations)) facts[`location ${id} ${l.who as string} ${l.place as string} ${hashOf(l)}`] = ''
  for (const m of list(segment.membership)) {
    facts[`membership ${id} ${m.who as string} ${m.group as string} ${m.how as string} ${hashOf(m)}`] = ''
  }
}

function recapFacts(facts: Facts, owner: Row) {
  for (const recap of list(owner.recaps)) facts[`recap ${recap.id as string}`] = hashOf(recap)
}

function entryFacts(facts: Facts, entry: Row) {
  const id = entry.id as string
  fields(facts, `entry ${id}`, entry, ['variants', 'aliases', 'bio', 'links', 'related'])
  for (const alias of list(entry.aliases)) {
    const name = typeof alias === 'string' ? alias : (alias.name as string)
    facts[`alias ${id} ${name}`] = hashOf(alias)
  }
  for (const part of list(entry.bio)) facts[`bio ${id} ${hashOf(part)}`] = ''
  for (const link of list(entry.links)) facts[`link ${id} ${link.url as string}`] = hashOf(link)
  for (const related of list(entry.related)) facts[`related ${id} ${related as unknown as string}`] = ''
}

/** Every fact in a data folder. With `moves`, each is undone first, everywhere but the ids that entries and variants are defined by. */
export function factsOf(dataDir: string, moves: Move[] = []): Facts {
  const back = undo(moves)
  const facts: Facts = {}
  for (const title of yamlIn(join(dataDir, 'titles')).map((t) => back(t) as Row)) {
    fields(facts, `title ${title.id as string}`, title, ['segments', 'seasons', 'recaps'])
    recapFacts(facts, title)
    list(title.segments).forEach((segment) => { segmentFacts(facts, segment) })
    for (const season of list(title.seasons)) {
      fields(facts, `title ${season.id as string}`, season, ['episodes', 'recaps'])
      recapFacts(facts, season)
      for (const episode of list(season.episodes)) {
        fields(facts, `title ${episode.id as string}`, episode, ['segments', 'recaps'])
        recapFacts(facts, episode)
        list(episode.segments).forEach((segment) => { segmentFacts(facts, segment) })
      }
    }
  }
  for (const entry of yamlIn(join(dataDir, 'compendium'))) {
    // An entry's own id, and its variants' ids, are what it is: they are never moved.
    const moved = back(entry) as Row
    entryFacts(facts, { ...moved, id: entry.id })
    list(entry.variants).forEach((variant, i) => { entryFacts(facts, { ...list(moved.variants)[i]!, id: variant.id }) })
  }
  const rows = (file: string) => list(parse(readFileSync(join(dataDir, file), 'utf8')))
  for (const [file, kind] of [['places.yaml', 'place'], ['universes.yaml', 'universe'], ['sources.yaml', 'source']] as const) {
    for (const row of rows(file)) fields(facts, `${kind} ${row.id as string}`, back(row) as Row, [])
  }
  for (const row of rows('aliases.yaml')) facts[`id-alias ${row.old as string}`] = hashOf(row)
  return facts
}

export type Finding = { key: string; was: 'lost' | 'changed' }

/** What an older release's facts hold that the current ones don't, or hold differently. */
export function differences(old: Facts, now: Facts): Finding[] {
  const found: Finding[] = []
  for (const [key, value] of Object.entries(old)) {
    if (!(key in now)) found.push({ key, was: 'lost' })
    else if (now[key] !== value) found.push({ key, was: 'changed' })
  }
  return found
}
