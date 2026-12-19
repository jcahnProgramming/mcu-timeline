import { useEffect } from 'react'
import type { Database } from 'sql.js'
import { DatabaseResult, NotEnteredYet } from '../components/States.tsx'
import { listSegments, listUniverses } from '../data/queries.ts'
import { useDatabase } from '../data/useDatabase.ts'
import { Timeline } from '../timeline/Timeline.tsx'
import { usePageTitle } from '../usePageTitle.ts'

const loadTimeline = (db: Database) => ({ segments: listSegments(db), universes: listUniverses(db) })

/** Marks the first frame with the timeline in it. Compare with mcu:database-ready, which db.ts marks. */
function DrawnMark() {
  useEffect(() => {
    if (performance.getEntriesByName('mcu:timeline-drawn').length > 0) return
    // The second callback runs once the first frame has been handed over.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        performance.mark('mcu:timeline-drawn')
      })
    })
  }, [])
  return null
}

export function TimelinePage() {
  usePageTitle(null)
  return (
    <DatabaseResult state={useDatabase(loadTimeline)}>
      {({ segments, universes }) =>
        segments.length === 0 ? (
          <NotEnteredYet as="h1">The database loaded, but nothing has been added to it.</NotEnteredYet>
        ) : (
          <>
            <Timeline segments={segments} universes={universes} />
            <DrawnMark />
          </>
        )
      }
    </DatabaseResult>
  )
}
