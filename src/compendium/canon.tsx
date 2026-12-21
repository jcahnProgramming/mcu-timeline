// Which canon sets and universes an entry is in, as the viewer may know them, and the badges that say so. Worked out from the
// shielded entry: a hidden variant gives only the canon set of the title that brings it in, which its "A variant from …"
// already names, and never its universe.
import type { Core } from '../data/files.ts'
import { designationText } from '../data/names.ts'
import type { CanonSet, Universe } from '../data/queries.ts'
import type { ShownEntry } from '../shield/shield.ts'

type Places = { sets: string[]; universes: string[] }

/** What the Compendium needs from core to name canon sets and universes. */
export type CanonNames = {
  canonSets: CanonSet[]
  setOf: ReadonlyMap<string, string>
  universeById: ReadonlyMap<string, Universe>
  setRank: ReadonlyMap<string, number>
}

const made = new WeakMap<Core, CanonNames>()

/** Made once for each core. */
export function canonNamesOf(core: Core): CanonNames {
  let names = made.get(core)
  if (!names) {
    names = {
      canonSets: core.catalog.canonSets,
      setOf: new Map(core.catalog.watchables.map(({ id, canonSet }) => [id, canonSet])),
      universeById: core.universeById,
      setRank: new Map(core.catalog.canonSets.map(({ id }, i) => [id, i])),
    }
    made.set(core, names)
  }
  return names
}

/** The canon set a variant is listed under: the one of the title that brings it in, else its universe's. */
export function setOfVariant(variant: ShownEntry, names: CanonNames): string | null {
  if (variant.introducedBy !== null) {
    const set = names.setOf.get(variant.introducedBy)
    if (set !== undefined) return set
  }
  if (variant.hidden) return null
  if (variant.universe) return names.universeById.get(variant.universe.id)?.canonSet ?? null
  return variant.canonSets[0] ?? null
}

/** The variants by canon set, in the sets' order. Those no set is known for come last, under null. */
export function variantsBySet<T extends ShownEntry>(variants: T[], names: CanonNames): { set: CanonSet | null; variants: T[] }[] {
  const groups = Map.groupBy(variants, (variant) => setOfVariant(variant, names))
  const rank = (set: string | null) => (set === null ? Infinity : names.setRank.get(set) ?? Infinity)
  return [...groups.entries()]
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([set, list]) => ({ set: set === null ? null : names.canonSets.find(({ id }) => id === set) ?? null, variants: list }))
}

/** An entry's canon sets and universes, its variants' included, in the order of the sets and lanes. */
export function placesOf(entry: ShownEntry, names: CanonNames): Places {
  const sets = new Set<string>()
  const universes = new Set<string>()
  const add = (one: ShownEntry) => {
    if (one.hidden) {
      const set = one.introducedBy === null ? undefined : names.setOf.get(one.introducedBy)
      if (set !== undefined) sets.add(set)
      return
    }
    for (const set of one.canonSets) sets.add(set)
    for (const home of one.homes) universes.add(home)
    if (one.universe) universes.add(one.universe.id)
    for (const variant of one.variants) add(variant)
  }
  add(entry)
  const rank = (set: string) => names.setRank.get(set) ?? Infinity
  return {
    sets: [...sets].sort((a, b) => rank(a) - rank(b)),
    universes: [...universes].filter((id) => names.universeById.has(id)),
  }
}

/** "MCU" and "Spider-Verse", with the universes' numbers. Nothing for an entry no title or universe places yet. */
export function CanonBadges({ places, names, most = 2 }: { places: Places; names: CanonNames; most?: number }) {
  if (places.sets.length === 0) return null
  const numbers = [...new Set(places.universes.map((id) => designationText(names.universeById.get(id)!)).filter((one) => one !== null))]
  const shown = numbers.slice(0, most)
  return (
    <span className="canon-badges">
      {places.sets.map((set) => (
        <span key={set} className="canon-badge">{names.canonSets.find(({ id }) => id === set)?.name ?? set}</span>
      ))}
      {shown.map((number) => <span key={number} className="canon-designation mono">{number}</span>)}
      {numbers.length > shown.length && <span className="canon-designation mono">+{numbers.length - shown.length}</span>}
    </span>
  )
}
