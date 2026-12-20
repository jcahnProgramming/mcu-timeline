// Packs a set of ids, such as everything watched, into very few bits without depending on what the data holds or its order.
//
// Ids are permanent, so a link says which ids it means, not where they are in a list. An episode's id already spells out its
// series, season and number: the series becomes a short hash of its id, and the numbers are written as numbers. Anything
// else, films included, is a hash of the whole id. Reading needs the ids the app knows, to find the one each hash stands for.
import { OutOfBitsError, type BitReader, type BitWriter } from './bits.ts'

/** Changing the hash or this width breaks every link ever shared. validate.ts rejects two ids with the same hash. */
const HASH_BITS = 26
const MAX_SEASON = 255
const MAX_EPISODE = 1023

/** FNV-1a with a final mix, cut to HASH_BITS. Ids are plain ASCII. */
export function hashId(id: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 0x01000193)
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b)
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35)
  return (hash ^ (hash >>> 16)) >>> (32 - HASH_BITS)
}

const pad = (number: number) => String(number).padStart(2, '0')
const episodeId = (series: string, season: number, episode: number) => `${series}/s${pad(season)}/e${pad(episode)}`

/** `hashed` is the part of an id that a link holds as a hash. */
function split(id: string): { hashed: string; season: number; episode: number } | { hashed: string; season: null } {
  const match = /^(.+)\/s(\d+)\/e(\d+)$/.exec(id)
  if (match) {
    const [hashed, season, episode] = [match[1]!, Number(match[2]), Number(match[3])]
    // Only when the numbers rebuild this very id. "s1" instead of "s01" would not.
    if (season <= MAX_SEASON && episode <= MAX_EPISODE && episodeId(hashed, season, episode) === id) {
      return { hashed, season, episode }
    }
  }
  return { hashed: id, season: null }
}
export const hashedPart = (id: string) => split(id).hashed

/** Seasons by number, each with its episode numbers. Null for something that is ticked as a whole. */
type Entry = { hash: number; seasons: Map<number, Set<number>> | null }

export function writeIds(out: BitWriter, ids: string[]) {
  const entries = new Map<string, Entry>()
  for (const id of ids) {
    const parts = split(id)
    const hash = hashId(parts.hashed)
    const key = `${hash}${parts.season === null ? '' : '/'}`
    let entry = entries.get(key)
    if (!entry) entries.set(key, (entry = { hash, seasons: parts.season === null ? null : new Map() }))
    if (parts.season === null) continue
    const season = entry.seasons!.get(parts.season)
    if (season) season.add(parts.episode)
    else entry.seasons!.set(parts.season, new Set([parts.episode]))
  }
  // Sorted by hash, only the gaps need writing. Rice coding: the low bits as they are, the rest counted out in ones.
  const sorted = [...entries.values()].sort((a, b) => a.hash - b.hash || Number(a.seasons !== null) - Number(b.seasons !== null))
  const low = Math.max(0, Math.floor(Math.log2(2 ** HASH_BITS / Math.max(1, sorted.length))))
  out.count(sorted.length)
  out.fixed(low, 5)
  let before = 0
  for (const { hash, seasons } of sorted) {
    const gap = hash - before
    before = hash
    for (let i = Math.floor(gap / 2 ** low); i > 0; i--) out.bit(1)
    out.bit(0)
    out.fixed(gap, low)
    out.bit(seasons !== null)
    if (seasons) writeSeasons(out, seasons)
  }
}

function writeSeasons(out: BitWriter, seasons: Map<number, Set<number>>) {
  out.count(seasons.size - 1)
  let before = -1
  for (const [season, episodes] of [...seasons].sort(([a], [b]) => a - b)) {
    out.count(season - before - 1)
    before = season
    const last = Math.max(...episodes)
    // Watched from the first episode up to some point, as most seasons are: just that point. Otherwise a bit for each.
    const unbroken = !episodes.has(0) && episodes.size === last
    out.bit(!unbroken)
    out.count(last)
    if (!unbroken) for (let episode = 0; episode < last; episode++) out.bit(episodes.has(episode))
  }
}

/**
 * The ids, and how many hashes stand for nothing in `known`. Those can't be turned back into ids. An episode of a known
 * series is always returned, even one the data doesn't have.
 */
export function readIds(from: BitReader, known: Iterable<string>): { ids: string[]; unresolved: number } {
  const names = new Map<number, string>()
  for (const id of known) names.set(hashId(hashedPart(id)), hashedPart(id))
  const ids: string[] = []
  let unresolved = 0
  const total = from.count()
  const low = from.fixed(5)
  let hash = 0
  for (let i = 0; i < total; i++) {
    let high = 0
    while (from.bit() === 1) high++
    hash += high * 2 ** low + from.fixed(low)
    const name = names.get(hash)
    if (from.bit() === 0) {
      if (name === undefined) unresolved++
      else ids.push(name)
      continue
    }
    let season = -1
    for (let seasons = from.count() + 1; seasons > 0; seasons--) {
      season += from.count() + 1
      const broken = from.bit() === 1
      const last = from.count()
      // writeIds never goes past these, so a link that does was made up. Counting up to its number could take forever.
      if (season > MAX_SEASON || last > MAX_EPISODE) throw new OutOfBitsError()
      const episodes = [last]
      for (let episode = broken ? 0 : 1; episode < last; episode++) if (!broken || from.bit() === 1) episodes.push(episode)
      if (name === undefined) unresolved += episodes.length
      else for (const episode of episodes.sort((a, b) => a - b)) ids.push(episodeId(name, season, episode))
    }
  }
  return { ids, unresolved }
}
