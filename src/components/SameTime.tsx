// Where a segment's date comes from, when it is set inside a scene another title already dates.
import { Link } from 'react-router'
import type { Core } from '../data/files.ts'
import type { Segment } from '../data/queries.ts'
import { useCore } from '../data/useDatabase.ts'
import { watchableName } from '../shield/shield.ts'

const bySegment = (core: Core) => core.segmentById

/**
 * "Its date comes from The Avengers, which shows the same moment." Only the title is named, never the other segment's own name,
 * which can give its story away. Nothing while core is on its way: the date beside it is already drawn.
 */
export function SameTime({ segment, className }: { segment: Pick<Segment, 'sameTimeAs'>; className?: string }) {
  const segments = useCore(bySegment)
  if (segment.sameTimeAs === null || segments.status !== 'ready') return null
  const target = segments.data.get(segment.sameTimeAs)
  if (!target) return null
  return (
    <span className={className}>
      Its date comes from <Link to={`/title/${target.watchableId}`}>{watchableName(target)}</Link>, which shows the same moment.
    </span>
  )
}
