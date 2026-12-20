// A list and its ticks, packed into the part of a URL after the "#". Browsers never send that part to a server.
//
//   /l#1.<contents>.<checksum>
//
// 1 is the format's version. The contents are bits (see ids.ts) as base64url. The checksum is last, so a link that was cut
// short anywhere is caught. If the format changes, raise SHARE_VERSION and keep reading the old one: links don't expire.
import { parseFilters, type Choices, type Filters } from '../checklist/filters.ts'
import type { Progress } from '../checklist/progress.ts'
import type { Catalog } from '../data/queries.ts'
import { UnreadableError } from '../saved.ts'
import { BitReader, BitWriter, fromBase64Url, OutOfBitsError, toBase64Url } from './bits.ts'
import { readIds, writeIds } from './ids.ts'

export const SHARE_VERSION = 1
export const SHARE_PATH = '/l'

/** What is being shared. Either can be left out. */
export type Shared = { filters: Filters | null; progress: Progress | null }
export type OpenedShare = Shared & {
  /** Ticks and seasons for things this data doesn't have. Only their number can be recovered from a link. */
  unresolved: { watched: number; seasons: number }
}

/** `future`: made by a newer version of the site. `broken`: cut short, mistyped, or not a link we made. */
export class ShareError extends Error {
  readonly kind: 'broken' | 'future' | 'empty'
  constructor(kind: 'broken' | 'future' | 'empty', message: string) {
    super(message)
    this.kind = kind
  }
}

/** CRC-32 in base 36: letters and digits only, so nothing trims the end of a link as if it were punctuation. */
function checksum(text: string): string {
  let crc = 0xffffffff
  for (let i = 0; i < text.length; i++) {
    crc ^= text.charCodeAt(i)
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(36).padStart(7, '0')
}

const GROUPS = ['types', 'scopes', 'universes'] as const
const UNIVERSE = 'universe-'

// A season is written as its own first episode, so a set of seasons packs the same way as a set of episodes.
const FIRST = '/e01'

function writeFilters(out: BitWriter, filters: Filters) {
  out.bit(filters.order === 'release')
  for (const group of GROUPS) {
    const choices = Object.entries(filters[group])
    out.count(choices.length)
    for (const [id, choice] of choices) {
      const short = group === 'universes' && id.startsWith(UNIVERSE)
      out.bit(choice === 'out')
      if (group === 'universes') out.bit(short)
      out.text(short ? id.slice(UNIVERSE.length) : id)
    }
  }
  writeIds(out, filters.skippedSeasons.map((id) => id + FIRST))
}

function readFilters(from: BitReader, known: string[]): { filters: Filters; unresolved: number } {
  const order = from.bit() ? 'release' : 'story'
  const [types, scopes, universes] = GROUPS.map((group) => {
    const choices: Choices = {}
    for (let left = from.count(); left > 0; left--) {
      const choice = from.bit() ? 'out' : 'in'
      const prefix = group === 'universes' && from.bit() ? UNIVERSE : ''
      choices[prefix + from.text()] = choice
    }
    return choices
  })
  const { ids, unresolved } = readIds(from, known)
  const skippedSeasons = ids.map((id) => id.slice(0, -FIRST.length))
  // The same check saved filters get.
  return { filters: parseFilters({ order, types, scopes, universes, skippedSeasons }), unresolved }
}

/** Everything after the "#". */
export function encodeShare({ filters, progress }: Shared): string {
  const out = new BitWriter()
  out.bit(filters !== null)
  out.bit(progress !== null)
  if (filters) writeFilters(out, filters)
  if (progress) writeIds(out, progress.watched)
  const body = `${SHARE_VERSION}.${toBase64Url(out.finish())}`
  return `${body}.${checksum(body)}`
}

export const shareUrl = (shared: Shared, origin: string) => `${origin}${SHARE_PATH}#${encodeShare(shared)}`

/** Checks a link as far as it can be without the data, and returns its contents still packed. */
export function checkShare(hash: string): Uint8Array {
  const code = hash.replace(/^#/, '')
  if (code === '') throw new ShareError('empty', 'the link has nothing after its “#”')
  const version = /^(\d{1,4})\./.exec(code)
  if (version && Number(version[1]) > SHARE_VERSION) {
    throw new ShareError('future', `the link is in format ${version[1]}, and this copy of the site reads up to ${SHARE_VERSION}`)
  }
  const parts = /^(1\.([\w-]+))\.([0-9a-z]{7})$/.exec(code)
  if (!parts) throw new ShareError('broken', 'it doesn’t have the shape of a link from this site')
  if (checksum(parts[1]!) !== parts[3]) throw new ShareError('broken', 'its checksum doesn’t match its contents')
  try {
    return fromBase64Url(parts[2]!)
  } catch {
    throw new ShareError('broken', 'its contents can’t be unpacked')
  }
}

/** Reads checked contents against the data. Retired ids come back as they were shared; whoever uses them follows aliases. */
export function openShare(packed: Uint8Array, { watchables, aliases }: Pick<Catalog, 'watchables' | 'aliases'>): OpenedShare {
  const from = new BitReader(packed)
  try {
    const [hasFilters, hasProgress] = [from.bit(), from.bit()]
    const retired = [...aliases.keys()]
    const seasons = [...new Set(watchables.flatMap(({ episode }) => episode?.seasonId ?? [])), ...retired]
    const filters = hasFilters ? readFilters(from, seasons.map((id) => id + FIRST)) : null
    const progress = hasProgress ? readIds(from, [...watchables.map(({ id }) => id), ...retired]) : null
    return {
      filters: filters?.filters ?? null,
      progress: progress && { watched: progress.ids },
      unresolved: { watched: progress?.unresolved ?? 0, seasons: filters?.unresolved ?? 0 },
    }
  } catch (error) {
    if (error instanceof OutOfBitsError || error instanceof UnreadableError) {
      throw new ShareError('broken', 'its contents don’t make sense')
    }
    throw error
  }
}
