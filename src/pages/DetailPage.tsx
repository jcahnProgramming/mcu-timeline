import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router'
import { DatabaseResult, NotEnteredYet, NothingHere } from '../components/States.tsx'
import { LoadError } from '../data/db.ts'
import type { Found, Lookup } from '../data/queries.ts'
import type { QueryState } from '../data/useDatabase.ts'
import { usePageTitle } from '../usePageTitle.ts'

/** Looks up the id in a detail page's address, and says so when there is no such thing. */
export function DetailPage<S, T>({ id, source, find, load, what, name, notFound, children }: {
  id: string
  /** What `find` and `load` read: core, or core with the Compendium's index. */
  source: QueryState<S>
  find: (source: S, id: string) => Lookup
  load: (source: S, found: Found) => T
  what: 'title' | 'place' | 'Compendium entry'
  /** What to call it in the browser tab, when that isn't simply its name. Keep the shield in mind. */
  name?: (data: T) => string
  /** What else to say when there is no such thing. */
  notFound?: ReactNode
  children: (data: T) => ReactNode
}) {
  const state = useMemo((): QueryState<'not-found' | 'nothing-entered' | { found: Found; data: T }> => {
    if (source.status !== 'ready') return source
    try {
      const found = find(source.data, id)
      return { status: 'ready', data: typeof found === 'string' ? found : { found, data: load(source.data, found) } }
    } catch (cause) {
      console.error(cause)
      return { status: 'failed', error: new LoadError(`The data could not be read: ${String(cause)}`, null, { cause }), retry: () => location.reload() }
    }
  }, [source, id, find, load])
  const result = state.status === 'ready' ? state.data : null
  usePageTitle(result === null ? null : typeof result === 'string' ? `No such ${what}` : (name?.(result.data) ?? result.found.name))
  return (
    <DatabaseResult state={state} shape={what === 'Compendium entry' ? 'entries' : 'timeline'}>
      {(loaded) =>
        loaded === 'nothing-entered' ? (
          <NotEnteredYet as="h1">The database loaded, but nobody has added a {what} to it yet.</NotEnteredYet>
        ) : loaded === 'not-found' ? (
          notFound ?? (
          <NothingHere as="h1" title={`No such ${what}`}>
            <p>No {what} has the id <span className="mono id">{id}</span>.</p>
            <Link to="/" className="state-link">Back to timeline</Link>
          </NothingHere>
          )
        ) : (
          children(loaded.data)
        )
      }
    </DatabaseResult>
  )
}
