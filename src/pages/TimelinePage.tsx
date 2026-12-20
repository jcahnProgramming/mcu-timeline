import { useEffect, useMemo } from 'react'
import type { Database } from 'sql.js'
import { DatabaseResult, NotEnteredYet } from '../components/States.tsx'
import { listSegments, listUniverses, type Segment, type Universe } from '../data/queries.ts'
import { useDatabase } from '../data/useDatabase.ts'
import { shieldSegments } from '../shield/shield.ts'
import { useShield } from '../shield/ShieldProvider.tsx'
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

/** The shield goes on here, so neither the plot nor the panel is ever handed a name it shouldn't show. */
function ShieldedTimeline({ segments, universes }: { segments: Segment[]; universes: Universe[] }) {
  const { shield } = useShield()
  const shown = useMemo(() => shieldSegments(segments, shield), [segments, shield])
  return <Timeline segments={shown} universes={universes} />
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
            <ShieldedTimeline segments={segments} universes={universes} />
            <DrawnMark />
          </>
        )
      }
    </DatabaseResult>
  )
}
