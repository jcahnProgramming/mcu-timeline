// Every entry's emblem, worked out from its id and name unless its file says otherwise. Same entry in, same emblem out.
import { laneStyle } from '../timeline/lanes.ts'

/** The first seven are handed out by id. The rest are only used when an entry's file asks, so adding one moves no emblem. */
export const PATTERNS = ['dots', 'stripes', 'rings', 'checks', 'burst', 'grid', 'hatch', 'waves', 'bars'] as const
const AUTO_PATTERNS = PATTERNS.slice(0, 7)
export type Pattern = (typeof PATTERNS)[number]

/** The lane colours in tokens.css, without their "--lane-". */
export const EMBLEM_LANES = [
  '616', 'loki', 'x10005', 'ssu', 'raimi', 'webb', 'whatif', 'tv', 'e828', 'foxother', 'outside', 'unknown', 'spiderverse', 'comics',
] as const
export type EmblemLane = (typeof EMBLEM_LANES)[number]

export type Emblem = { monogram: string; pattern: Pattern; lane: EmblemLane }

const SKIPPED = new Set(['a', 'an', 'the', 'of', 'and', 'dr', 'mr', 'ms', 'mrs'])

/** "Nick Fury" → "NF", "The Avengers" → "AV". */
export function defaultMonogram(name: string): string {
  const all = name.normalize('NFD').split(/[\s-]+/).map((word) => word.replace(/[^A-Za-z0-9]/g, '')).filter(Boolean)
  const words = all.filter((word) => !SKIPPED.has(word.toLowerCase()))
  const used = words.length > 0 ? words : all
  const letters = used.length === 1 ? used[0]!.slice(0, 2) : used.slice(0, 3).map((word) => word[0]).join('')
  return (letters || '?').toUpperCase()
}

/** Scattered, so neighbours in the alphabet don't all get the same one. */
function patternAt(id: string, step: number): Pattern {
  let hash = 0x811c9dc5
  for (const character of id) hash = Math.imul(hash ^ character.codePointAt(0)!, 0x01000193) >>> 0
  return AUTO_PATTERNS[(hash + step) % AUTO_PATTERNS.length]!
}

type Emblemed = { name: string; emblem?: { [K in keyof Emblem]?: Emblem[K] | undefined } | undefined }
type Universe = { id: string; name: string } | null

function emblemFor(entry: Emblemed, pattern: Pattern, universe: Universe): Emblem {
  const token = universe === null ? '--lane-unknown' : laneStyle(universe).token
  return {
    monogram: entry.emblem?.monogram ?? defaultMonogram(entry.name),
    pattern: entry.emblem?.pattern ?? pattern,
    lane: entry.emblem?.lane ?? EMBLEM_LANES.find((one) => `--lane-${one}` === token) ?? 'unknown',
  }
}

/**
 * An entry's emblem and its variants'. An entry takes the colour of the main universe unless it says otherwise; a variant
 * takes its own universe's. Each variant steps on to the next pattern, so no two in a family look alike.
 */
export function emblemsOf(
  entry: Emblemed & { id: string; variants: (Emblemed & { universe: Universe })[]; universe: Universe }, main: Universe,
): { own: Emblem; variants: Emblem[] } {
  return {
    own: emblemFor(entry, patternAt(entry.id, 0), entry.universe ?? main),
    variants: entry.variants.map((variant, i) => emblemFor(variant, patternAt(entry.id, i), variant.universe)),
  }
}

/** Two variants of one thing have to differ in at least two ways, so nobody needs to see colour to tell them apart. */
export const tooAlike = (a: Emblem, b: Emblem) =>
  [a.monogram !== b.monogram, a.pattern !== b.pattern, a.lane !== b.lane].filter(Boolean).length < 2
