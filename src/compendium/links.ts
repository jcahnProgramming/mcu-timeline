import type { ShownEntry } from '../shield/shield.ts'

/**
 * Where an entry or variant is read: its own page, or its card among its entry's variants.
 * A hidden variant's address would name it, so it gets its entry's.
 */
export function hrefOf({ id, parentId, promoted, hidden, type }: Pick<ShownEntry, 'id' | 'parentId' | 'promoted' | 'hidden' | 'type'>) {
  if (parentId === null || (promoted && !hidden)) return `/compendium/${id}`
  const tab = type === 'character' ? 'variants' : 'overview'
  return hidden ? `/compendium/${parentId}?tab=${tab}` : `/compendium/${parentId}?tab=${tab}&v=${id.slice(parentId.length + 1)}`
}

/** The universes an entry is seen in. Only those of variants that may be shown. */
export const lanesOf = ({ universe, variants }: ShownEntry) => [
  ...new Map([universe, ...variants.map((variant) => variant.universe)].filter((one) => one !== null).map((one) => [one.id, one])).values(),
]
