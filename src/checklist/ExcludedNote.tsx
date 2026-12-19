import type { Watchable } from '../data/queries.ts'
import { excludedUniverses, type Filters } from './filters.ts'

/** For an entry the list keeps although some of it is set in universes the list excludes. */
export function ExcludedNote({ items, filters }: { items: Watchable[]; filters: Filters }) {
  const names = [...new Set(items.flatMap((item) => excludedUniverses(item, filters)).map(({ name }) => name))]
  if (names.length === 0) return null
  return (
    <p className="muted">
      Includes scenes in {names.length === 1 ? 'an excluded universe' : 'excluded universes'}: {names.join(', ')}
    </p>
  )
}
