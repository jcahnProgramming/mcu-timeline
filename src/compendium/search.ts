// Finding an entry by what someone types. Only ever given entries that have been through the shield.
import { sortingName } from '../data/queries.ts'
import type { ShownEntry } from '../shield/shield.ts'

/** "S.H.I.E.L.D." and "shield" are the same thing to look for, and so are "Tønsberg" and "tonsberg". */
export const bare = (text: string) =>
  text.normalize('NFD').toLowerCase().replace(/ø/g, 'o').replace(/[^\p{L}\p{N}]+/gu, '')

export type Match = { entry: ShownEntry; /** The other name that matched, when its own didn't. */ alias: string | null }

export function search(entries: ShownEntry[], query: string): Match[] {
  const wanted = bare(query)
  if (wanted === '' && query.trim() !== '') return []
  const matches = entries.flatMap((entry): Match[] => {
    if (bare(entry.name).includes(wanted)) return [{ entry, alias: null }]
    const alias = entry.aliases.find((one) => bare(one).includes(wanted))
    return alias === undefined ? [] : [{ entry, alias }]
  })
  // "shield" is S.H.I.E.L.D. before it is anyone's shield.
  const exact = ({ entry }: Match) => bare(entry.name) === wanted
  return [...matches.filter(exact), ...matches.filter((match) => !exact(match))]
}

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) {
      next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)))
    }
    row = next
  }
  return row[b.length]!
}

/** The entries someone most likely meant, best first. None when nothing is close. */
export function closest(entries: ShownEntry[], query: string, most = 3): ShownEntry[] {
  const wanted = bare(query)
  if (wanted.length < 3) return []
  return entries
    .map((entry) => {
      const names = [entry.name, sortingName(entry.name), ...entry.aliases].flatMap((name) => [name, ...name.split(/[\s-]+/)]).map(bare)
      return { entry, off: Math.min(...names.filter((name) => name.length > 2).map((name) => distance(wanted, name) / Math.max(wanted.length, name.length))) }
    })
    .filter(({ off }) => off <= 0.4)
    .sort((a, b) => a.off - b.off)
    .slice(0, most)
    .map(({ entry }) => entry)
}
