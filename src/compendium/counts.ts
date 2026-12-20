// How many entries the Compendium has. Every count of it that the app shows comes from here.
import type { Entry } from '../data/queries.ts'
import { countLabel } from '../timeline/years.ts'

type Counted = Pick<Entry, 'parentId' | 'promoted'>
export type CompendiumCount = { entries: number; /** Variants with a page of their own. They are never counted as entries. */ variantPages: number }

/** Counts whatever it is given: the whole Compendium, one kind, or what a search found. */
export function countCompendium(items: Iterable<Counted>): CompendiumCount {
  const count = { entries: 0, variantPages: 0 }
  for (const { parentId, promoted } of items) {
    if (parentId === null) count.entries++
    else if (promoted) count.variantPages++
  }
  return count
}

const variantPart = ({ variantPages }: CompendiumCount) => (variantPages === 0 ? [] : [countLabel(variantPages, 'variant page')])

/** "49 entries · 1 variant page". */
export const compendiumLabel = (count: CompendiumCount, noun = 'entry', plural = 'entries') =>
  (count.entries === 0 && count.variantPages > 0 ? variantPart(count) : [countLabel(count.entries, noun, plural), ...variantPart(count)]).join(' · ')

/** The same on a button that already says what is counted: "49 · 1 variant page". */
export const compendiumChip = (count: CompendiumCount) =>
  [...(count.entries > 0 ? [String(count.entries)] : count.variantPages > 0 ? [] : ['none']), ...variantPart(count)].join(' · ')
