// The saved list, the default filters, the watched ticks and the preferences, shared by every page and every open tab.
import { useMemo, useSyncExternalStore } from 'react'
import { loadCatalog, type Catalog } from '../data/queries.ts'
import { useCore, type QueryState } from '../data/useDatabase.ts'
import { createFirstVisit } from '../firstVisit.ts'
import { createPreferences } from '../preferences.ts'
import { createSaved, type SavedDocument } from '../saved.ts'
import { createSize } from '../size.ts'
import { createTimelineView } from '../timeline/view.ts'
import { EVERYTHING, FILTER_UPGRADES, FILTERS_VERSION, NO_FILTERS, parseSavedFilters, type Filters } from './filters.ts'
import {
  NO_PROGRESS, parseProgress, PROGRESS_VERSION, readWatched, setWatched, watchedCount, type Counts, type Watched,
} from './progress.ts'

const storage = () => localStorage

export const savedFilters = createSaved({
  key: 'mcu-timeline:filters', version: FILTERS_VERSION, empty: NO_FILTERS, parse: parseSavedFilters, storage, upgrade: FILTER_UPGRADES,
})
export const savedProgress = createSaved({
  key: 'mcu-timeline:progress', version: PROGRESS_VERSION, empty: NO_PROGRESS, parse: parseProgress, storage,
})

export const savedPreferences = createPreferences(storage)
export const savedTimeline = createTimelineView(storage)
export const savedFirstVisit = createFirstVisit(storage)
export const savedSize = createSize(storage)

const documents = [savedFilters, savedProgress, savedPreferences, savedTimeline, savedFirstVisit, savedSize]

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

export function useWatchedCount(): QueryState<Counts> {
  const state = useCore(loadCatalog)
  const { value: progress } = useSaved(savedProgress)
  const { value: filters } = useSaved(savedFilters)
  return useMemo(
    () => (state.status === 'ready' ? { status: 'ready', data: watchedCount(progress, filters.list, state.data) } : state),
    [state, progress, filters],
  )
}
