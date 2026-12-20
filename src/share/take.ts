// What happens to someone's own ticks when they take a shared list.
import { readWatched, setWatched, type Progress } from '../checklist/progress.ts'
import type { Catalog } from '../data/queries.ts'

/** keep: mine, untouched. merge: ticked in either. replace: theirs alone. */
export type Take = 'keep' | 'merge' | 'replace'

export function takeProgress(mine: Progress, theirs: Progress, how: Take, catalog: Catalog): Progress {
  if (how === 'keep') return mine
  const { ids, unknown } = readWatched(theirs, catalog)
  if (how === 'replace') return { watched: [...ids, ...unknown] }
  const both = setWatched(mine, [...ids], true, catalog)
  return { watched: [...new Set([...both.watched, ...unknown])] }
}
