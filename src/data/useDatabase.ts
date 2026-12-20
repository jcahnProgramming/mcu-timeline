import { useEffect, useMemo, useSyncExternalStore } from 'react'
import type { Database } from 'sql.js'
import {
  getDatabaseState, getManifestState, LoadError, loadManifest, startDatabase, subscribe,
  type ManifestState, type Progress,
} from './db.ts'

export type QueryState<T> =
  | { status: 'loading'; progress: Progress | null }
  | { status: 'failed'; error: LoadError }
  | { status: 'ready'; data: T }

function run<T>(query: (db: Database) => T, db: Database): QueryState<T> {
  try {
    const data = query(db)
    // Read with performance.getEntriesByName('mcu:first-query')[0].startTime (ms since page load).
    if (performance.getEntriesByName('mcu:first-query').length === 0) performance.mark('mcu:first-query')
    return { status: 'ready', data }
  } catch (cause) {
    console.error(cause)
    return { status: 'failed', error: new LoadError(`The database could not be read: ${String(cause)}`, null, { cause }) }
  }
}

/** Runs `query` once the database is open. Keep `query` the same between renders: define it outside, or useCallback. */
export function useDatabase<T>(query: (db: Database) => T): QueryState<T> {
  const state = useSyncExternalStore(subscribe, getDatabaseState)
  useEffect(() => {
    startDatabase()
  }, [])
  return useMemo(() => (state.status === 'ready' ? run(query, state.db) : state), [state, query])
}

/** The manifest alone is tiny, so the footer can show the data version without loading the database. */
export function useManifest(): ManifestState {
  const state = useSyncExternalStore(subscribe, getManifestState)
  useEffect(() => {
    loadManifest().catch((error: unknown) => {
      console.error(error)
    })
  }, [])
  return state
}
