// Pages that later versions build. Each says what is coming, and shows no sample data.
import { useCallback, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import type { Database } from 'sql.js'
import { BackToTimeline, ComingSoon, DatabaseResult, NotEnteredYet, NothingHere } from '../components/States.tsx'
import { findPlace, findTitle } from '../data/queries.ts'
import { useDatabase } from '../data/useDatabase.ts'
import { usePageTitle } from '../usePageTitle.ts'

export function TimelinePage() {
  usePageTitle(null)
  return (
    <ComingSoon
      title="The timeline"
      when="0.3.0"
      actions={<Link to="/proof" className="bt bt-primary">See the entries so far</Link>}
    >
      Every film and episode laid out year by year, with a lane for each universe. Until then, the entries so far are
      on a plain list.
    </ComingSoon>
  )
}

export function BuilderPage() {
  usePageTitle('Build a list')
  return (
    <ComingSoon title="Build a list" when="0.4.0" actions={<BackToTimeline />}>
      Pick the films, series and universes you want, and get a watch list in story or release order.
    </ComingSoon>
  )
}

export function ChecklistPage() {
  usePageTitle('Checklist')
  return (
    <ComingSoon title="Checklist" when="0.4.0" actions={<BackToTimeline />}>
      Tick off what you’ve watched and see how much is left. Your progress will stay on your device.
    </ComingSoon>
  )
}

/** Looks the id up for real, so a wrong link says so instead of promising a page that will never come. */
function DetailStub({ id, find, what, children }: {
  id: string
  find: (db: Database, id: string) => { name: string; context: string | null } | 'not-found' | 'nothing-entered'
  what: 'title' | 'place'
  children: ReactNode
}) {
  const state = useDatabase(useCallback((db: Database) => find(db, id), [find, id]))
  const found = state.status === 'ready' && typeof state.data === 'object' ? state.data : null
  usePageTitle(found?.name ?? (state.status === 'ready' ? `No such ${what}` : null))

  return (
    <DatabaseResult state={state}>
      {(result) =>
        result === 'nothing-entered' ? (
          <NotEnteredYet as="h1">The database loaded, but nobody has added a {what} to it yet.</NotEnteredYet>
        ) : result === 'not-found' ? (
          <NothingHere as="h1" title={`No such ${what}`}>
            <p>
              No {what} has the id <span className="mono id">{id}</span>.
            </p>
            <Link to="/" className="state-link">Back to timeline</Link>
          </NothingHere>
        ) : (
          <ComingSoon title={result.name} actions={<BackToTimeline />}>
            {result.context && (
              <>
                <b>{result.context}</b>
                <br />
              </>
            )}
            {children}
          </ComingSoon>
        )
      }
    </DatabaseResult>
  )
}

export function TitlePage() {
  // A splat, because season and episode ids contain slashes: series-loki/s01/e01.
  const { '*': id = '' } = useParams()
  return (
    <DetailStub id={id} find={findTitle} what="title">
      This one is in the database. Its own page, with every dated part, source, filming place and recap, isn’t built yet.
    </DetailStub>
  )
}

export function PlacePage() {
  const { id = '' } = useParams()
  return (
    <DetailStub id={id} find={findPlace} what="place">
      This place is in the database. Its own page, with everything filmed here and what it stood in for, isn’t built yet.
    </DetailStub>
  )
}

export function NotFoundPage() {
  usePageTitle('Page not found')
  return (
    <NothingHere as="h1" title="Page not found">
      <p>There is no page at this address.</p>
      <Link to="/" className="state-link">Back to timeline</Link>
    </NothingHere>
  )
}
