import { useEffect, useState } from 'react'
import type { Database } from 'sql.js'
import { loadDatabase } from './db.ts'

export type QueryState<T> =
  | { status: 'loading' }
  | { status: 'failed'; reason: string }
  | { status: 'ready'; data: T }

/** Runs `query` once the database is open. Define `query` outside the component so it stays the same. */
export function useDatabase<T>(query: (db: Database) => T): QueryState<T> {
  const [state, setState] = useState<QueryState<T>>({ status: 'loading' })

  useEffect(() => {
    let current = true
    loadDatabase()
      .then((db) => {
        const data = query(db)
        // Read with performance.getEntriesByName('mcu:first-query')[0].startTime (ms since page load).
        if (performance.getEntriesByName('mcu:first-query').length === 0) performance.mark('mcu:first-query')
        if (current) setState({ status: 'ready', data })
      })
      .catch((error: unknown) => {
        console.error(error)
        if (current) setState({ status: 'failed', reason: error instanceof Error ? error.message : String(error) })
      })
    return () => {
      current = false
    }
  }, [query])

  return state
}
