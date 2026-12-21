// What has been watched. One list of watchable ids, for films and episodes alike; nothing else records it.
import type { Catalog } from '../data/queries.ts'
import { UnreadableError } from '../saved.ts'
import { EVERYTHING, matching, readFilters, type Filters } from './filters.ts'

/** Plain data, so a share link can carry it as it is. */
export type Progress = { watched: string[] }

export const PROGRESS_VERSION = 1
export const NO_PROGRESS: Progress = { watched: [] }

export function parseProgress({ watched }: Record<string, unknown>): Progress {
  if (!Array.isArray(watched)) throw new UnreadableError('the list of watched entries is missing')
  if (!watched.every((id) => typeof id === 'string' && id !== '')) {
    throw new UnreadableError('the list of watched entries holds something that isn’t an id')
  }
  return { watched: [...new Set<string>(watched)] }
}

export type Watched = {
  /** Live ids only. */
  ids: Set<string>
  /** Stored ids that name nothing in this data. Kept as they are, because a later release may know them. */
  unknown: string[]
}

/** Follows retired ids to the entries that replaced them. */
export function readWatched({ watched }: Progress, { watchables, aliases }: Catalog): Watched {
  const live = new Set(watchables.map(({ id }) => id))
  const ids = new Set<string>()
  const unknown: string[] = []
  for (const stored of watched) {
    const id = aliases.get(stored) ?? stored
    if (live.has(id)) ids.add(id)
    else unknown.push(stored)
  }
  return { ids, unknown }
}

export type Counts = { watched: number; total: number; hasList: boolean }

/** The masthead's count: of the saved list, or of everything entered until there is one. */
export function watchedCount(progress: Progress, list: Filters | null, catalog: Catalog): Counts {
  const { ids } = readWatched(progress, catalog)
  const items = matching(catalog.watchables, readFilters(list ?? EVERYTHING, catalog).filters, catalog.canonSets)
  return { watched: items.filter(({ id }) => ids.has(id)).length, total: items.length, hasList: list !== null }
}

/** Ticks or clears some entries, including any stored under a retired id. Everything else is left alone. */
export function setWatched(progress: Progress, ids: string[], on: boolean, { aliases }: Catalog): Progress {
  const changing = new Set(ids)
  const others = progress.watched.filter((stored) => !changing.has(aliases.get(stored) ?? stored))
  return { watched: on ? [...others, ...changing] : others }
}
