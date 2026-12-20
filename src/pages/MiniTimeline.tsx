import { rem } from '../size.ts'
import { formatSegmentDate, formatYear } from '../data/formatDate.ts'
import type { Segment } from '../data/queries.ts'
import { laneColour } from '../timeline/LaneCode.tsx'
import { laneStyle } from '../timeline/lanes.ts'
import { spanOf } from '../timeline/years.ts'
import { miniColumns } from './miniAxis.ts'

/** Hidden from screen readers: the table below it says the same, in words. Names have been through the shield already. */
export function MiniTimeline({ segments }: { segments: Segment[] }) {
  const columns = miniColumns(segments)
  const at = (year: number) => columns.findIndex((column) => column.year === year)
  const share = 100 / Math.max(1, columns.length)
  return (
    <div className="panel mini" aria-hidden="true">
      {segments.map((segment) => {
        const span = spanOf(segment)
        const style = laneColour(laneStyle({ id: segment.universeId, name: segment.universeName }).token)
        const approximate = segment.date.kind === 'dated' && segment.date.approximate
        const single = span !== null && !approximate && span.start.year === span.end.year
        return (
          <div key={segment.id} className="mini-row" style={style}>
            <span className="mini-name">{segment.name}</span>
            <div className="mini-track">
              {columns.map(({ year, gap }, i) => i > 0 && <i key={year} className={gap ? 'mini-gap' : undefined} style={{ left: `${i * share}%` }} />)}
              {span === null ? (
                <span className="mini-none">{formatSegmentDate(segment.date)}</span>
              ) : (
                <span
                  className={`mark mark-${single ? 'single' : approximate ? 'approximate' : 'range'} mark-${segment.placement}`}
                  style={
                    single
                      ? { left: `calc(${(at(span.start.year) + 0.5) * share}% - ${rem(10)})` }
                      : { left: `${at(span.start.year) * share}%`, width: `${(at(span.end.year) - at(span.start.year) + 1) * share}%` }
                  }
                >
                  <span className="shape">{approximate && '≈'}</span>
                </span>
              )}
            </div>
          </div>
        )
      })}
      {columns.length > 0 && (
        <div className="mini-row mini-axis">
          <span className="mini-name muted">Not to scale. <span className="mono">//</span> skips years.</span>
          <div className="mini-track">
            {columns.map(({ year, gap }, i) => (
              <span key={year} className="mini-year mono" style={{ left: `${i * share}%`, width: `${share}%` }}>
                {gap && <b>//</b>}{formatYear(year)}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
