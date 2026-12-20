// How components read the data: one hook per piece, each with its own loading and failed states. See db.ts.
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react'
import type { EntryDetails, Core, PlaceDetails, TitleDetails } from './files.ts'
import {
  getManifestState, getPieceState, LoadError, loadManifest, retry, show, subscribe,
  type Key, type ManifestState, type PieceState, type Progress,
} from './db.ts'
import { fileOwner, type Compendium } from './queries.ts'

export type QueryState<T> =
  | { status: 'loading'; progress: Progress | null }
  | { status: 'failed'; error: LoadError; retry: () => void }
  | { status: 'ready'; data: T }

function usePiece<T>(key: Key | null): PieceState<T> | null {
  const state = useSyncExternalStore(subscribe, useCallback(() => (key === null ? null : getPieceState(key)), [key]))
  useEffect(() => {
    if (key !== null) return show(key)
  }, [key])
  return state as PieceState<T> | null
}

const failed = <T>(state: { error: LoadError }, key: Key): QueryState<T> => ({ status: 'failed', error: state.error, retry: () => retry(key) })

function asQuery<T>(state: PieceState<T>, key: Key): QueryState<T> {
  return state.status === 'failed' ? failed(state, key) : state
}

function run<T>(query: () => T): QueryState<T> {
  try {
    const data = query()
    // Read with performance.getEntriesByName('mcu:first-query')[0].startTime (ms since page load).
    if (performance.getEntriesByName('mcu:first-query').length === 0) performance.mark('mcu:first-query')
    return { status: 'ready', data }
  } catch (cause) {
    console.error(cause)
    return { status: 'failed', error: new LoadError(`The data could not be read: ${String(cause)}`, null, { cause }), retry: () => location.reload() }
  }
}

/** For useCore, when a page wants core itself. */
export const itself = <T>(core: T) => core

/** Runs `query` once core is here. Keep `query` the same between renders: define it outside, or useCallback. */
export function useCore<T>(query: (core: Core) => T): QueryState<T> {
  const state = usePiece<Core>('core')!
  return useMemo(() => (state.status === 'ready' ? run(() => query(state.data)) : asQuery(state, 'core')), [state, query])
}

/** The Compendium's index: every entry's name, kind, emblem and one-line description. */
export function useCompendium(): QueryState<Compendium> {
  const state = usePiece<Compendium>('index')!
  return useMemo(() => asQuery(state, 'index'), [state])
}

/** Where a title's parts were filmed and who is in them. Null while there is no title to ask about. */
export function useTitleDetails(titleId: string | null): QueryState<TitleDetails> | null {
  const key: Key | null = titleId === null ? null : `title:${titleId}`
  const state = usePiece<TitleDetails>(key)
  return useMemo(() => (state === null ? null : asQuery(state, key!)), [state, key])
}

/** All of an entry or variant: the file it is in has its entry and all of that entry's variants. */
export function useEntryDetails(compendium: Compendium, id: string): QueryState<EntryDetails> {
  const key: Key = `entry:${fileOwner(compendium, id)}`
  const state = usePiece<EntryDetails>(key)!
  return useMemo(() => asQuery(state, key), [state, key])
}

export function usePlaceDetails(id: string): QueryState<PlaceDetails> {
  const key: Key = `place:${id}`
  const state = usePiece<PlaceDetails>(key)!
  return useMemo(() => asQuery(state, key), [state, key])
}

/** Ready once both are. The first that failed, or is still loading, says so for both. */
export function both<A, B>(a: QueryState<A>, b: QueryState<B>): QueryState<[A, B]> {
  if (a.status === 'failed') return a
  if (b.status === 'failed') return b
  if (a.status === 'loading') return a
  if (b.status === 'loading') return b
  return { status: 'ready', data: [a.data, b.data] }
}

/** The manifest alone is tiny, so the footer can show the data version without loading anything else. */
export function useManifest(): ManifestState {
  const state = useSyncExternalStore(subscribe, getManifestState)
  useEffect(() => {
    loadManifest().catch((error: unknown) => {
      console.error(error)
    })
  }, [])
  return state
}
