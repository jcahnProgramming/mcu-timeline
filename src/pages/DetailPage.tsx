import { useCallback, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { Database } from 'sql.js'
import { DatabaseResult, NotEnteredYet, NothingHere } from '../components/States.tsx'
import type { Found, Lookup } from '../data/queries.ts'
import { useDatabase } from '../data/useDatabase.ts'
import { usePageTitle } from '../usePageTitle.ts'

/** Looks up the id in a detail page's address, and says so when there is no such thing. */
export function DetailPage<T>({ id, find, load, what, name, notFound, children }: {
  id: string
  find: (db: Database, id: string) => Lookup
  load: (db: Database, found: Found) => T
  what: 'title' | 'place' | 'Compendium entry'
  /** What to call it in the browser tab, when that isn't simply its name. Keep the shield in mind. */
  name?: (data: T) => string
  /** What else to say when there is no such thing. */
  notFound?: ReactNode
  children: (data: T) => ReactNode
}) {
  const state = useDatabase(
    useCallback(
      (db: Database) => {
        const found = find(db, id)
        return typeof found === 'string' ? found : { found, data: load(db, found) }
      },
      [id, find, load],
    ),
  )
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
