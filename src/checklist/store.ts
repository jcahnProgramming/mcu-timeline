// The saved list, the default filters and the watched ticks, shared by every page and every open tab.
import { useMemo, useSyncExternalStore } from 'react'
import { loadCatalog, type Catalog } from '../data/queries.ts'
import { useDatabase, type QueryState } from '../data/useDatabase.ts'
import { createSaved, type SavedDocument } from '../saved.ts'
import {
  EVERYTHING, FILTERS_VERSION, matching, NO_FILTERS, parseSavedFilters, readFilters, type Filters,
} from './filters.ts'
import { NO_PROGRESS, parseProgress, PROGRESS_VERSION, readWatched, setWatched, type Watched } from './progress.ts'

const storage = () => localStorage

export const savedFilters = createSaved({
  key: 'mcu-timeline:filters', version: FILTERS_VERSION, empty: NO_FILTERS, parse: parseSavedFilters, storage,
})
export const savedProgress = createSaved({
  key: 'mcu-timeline:progress', version: PROGRESS_VERSION, empty: NO_PROGRESS, parse: parseProgress, storage,
})

const documents = [savedFilters, savedProgress]

// Only other tabs' changes arrive as events; this tab's own go through update().
addEventListener('storage', (event) => {
  for (const document of documents) if (document.owns(event.key)) document.reload()
})
// A page the browser kept in the background and brought back missed any events in between.
addEventListener('pageshow', (event) => {
  if (event.persisted) for (const document of documents) document.reload()
})

export const useSaved = <T>(document: SavedDocument<T>) => useSyncExternalStore(document.subscribe, document.get)

/** What the builder holds before anything is built. Kept while the page is open, so Settings can save it as the default. */
let draft: Filters | null = null
const draftListeners = new Set<() => void>()
const subscribeToDraft = (listener: () => void) => {
  draftListeners.add(listener)
  return () => {
    draftListeners.delete(listener)
  }
}
export function setDraft(next: Filters | null) {
  draft = next
  for (const listener of draftListeners) listener()
}

/** The builder's selection, and where it came from when nothing has been changed yet. */
export function useSelection(): { selection: Filters; from: 'draft' | 'default' | 'list' | 'nothing' } {
  const current = useSyncExternalStore(subscribeToDraft, () => draft)
  const { value } = useSaved(savedFilters)
  if (current) return { selection: current, from: 'draft' }
  if (value.default) return { selection: value.default, from: 'default' }
  if (value.list) return { selection: value.list, from: 'list' }
  return { selection: EVERYTHING, from: 'nothing' }
}

export type Watching = Watched & { mark: (ids: string[], on: boolean) => void }

/** The ticks, read against the data. Every checkbox in the app uses this. */
export function useWatched(catalog: Catalog): Watching {
  const { value } = useSaved(savedProgress)
  return useMemo(
    () => ({
      ...readWatched(value, catalog),
      mark: (ids, on) => savedProgress.update((progress) => setWatched(progress, ids, on, catalog)),
    }),
    [value, catalog],
  )
}

export type Counts = { watched: number; total: number; hasList: boolean }

/** The masthead's count: of the saved list, or of everything entered until there is one. */
export function useWatchedCount(): QueryState<Counts> {
  const state = useDatabase(loadCatalog)
  const { value: progress } = useSaved(savedProgress)
  const { value: filters } = useSaved(savedFilters)
  return useMemo(() => {
    if (state.status !== 'ready') return state
    const catalog = state.data
    const { ids } = readWatched(progress, catalog)
    const items = filters.list ? matching(catalog.watchables, readFilters(filters.list, catalog).filters) : catalog.watchables
    const watched = items.filter(({ id }) => ids.has(id)).length
    return { status: 'ready', data: { watched, total: items.length, hasList: filters.list !== null } }
  }, [state, progress, filters])
}
