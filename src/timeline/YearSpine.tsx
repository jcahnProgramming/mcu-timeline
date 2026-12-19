// The phone's timeline: one row per year in an era, top to bottom.
import type { MouseEvent } from 'react'
import { NothingHere } from '../components/States.tsx'
import { formatYear } from '../data/formatDate.ts'
import type { Segment } from '../data/queries.ts'
import type { Era } from './axis.ts'
import { countLabel, LaneCode } from './LaneCode.tsx'
import type { Lane } from './lanes.ts'
import { nearestYear, segmentsFor, spineRows, type Selection } from './years.ts'

type Pick = (selection: Selection, event: MouseEvent<HTMLElement>) => void

const yearsLabel = (from: number, to: number) =>
  from === to
    ? formatYear(from)
    : to < 0
      ? `${-from}–${formatYear(to)}`
      : `${formatYear(from)}–${formatYear(to)}`

function SpineButton({ label, lanes, segments, selected, range, onClick }: {
  label: string
  lanes: Lane[]
  segments: Segment[]
  selected: boolean
  range?: { from: number; to: number }
  onClick: (event: MouseEvent<HTMLElement>) => void
}) {
  const ids = new Set(segments.map((segment) => segment.id))
  const inside = lanes.filter((lane) => lane.segments.some(({ id }) => ids.has(id)))
  return (
    <button
      type="button"
      className={selected ? 'spine-row spine-selected' : 'spine-row'}
      data-from={range?.from}
      data-to={range?.to}
      aria-haspopup="dialog"
      aria-label={`${label}, ${countLabel(segments.length)}: ${inside.map((lane) => lane.name).join(', ')}`}
      onClick={onClick}
    >
      <span className="spine-year mono">{label}</span>
      <span className="spine-dot" />
      <span className="spine-lanes">{inside.map((lane) => <LaneCode key={lane.id} lane={lane} />)}</span>
      <span className="mono">{segments.length}</span>
      <span aria-hidden="true">›</span>
    </button>
  )
}

export function YearSpine({ segments, lanes, era, edges, selection, onPick }: {
  segments: Segment[]
  lanes: Lane[]
  /** Null for the entries with no year. */
  era: Era | null
  edges: number[]
  selection: Selection | null
  onPick: Pick
}) {
  if (!era) {
    const groups = [
      { selection: 'outside-time' as const, label: 'Outside time' },
      { selection: 'undated' as const, label: 'Date unknown' },
    ].map((group) => ({ ...group, inside: segmentsFor(segments, group.selection) }))
    return (
      <div className="spine spine-no-year panel">
        {groups.filter(({ inside }) => inside.length > 0).map((group) => (
          <SpineButton
            key={group.label}
            label={group.label}
            lanes={lanes}
            segments={group.inside}
            selected={selection === group.selection}
            onClick={(event) => onPick(group.selection, event)}
          />
        ))}
        {groups.every(({ inside }) => inside.length === 0) && (
          <p className="spine-gap">Every entry so far has a year.</p>
        )}
      </div>
    )
  }

  const rows = spineRows(segments, era.from, era.to)
  if (rows.every((row) => row.segments.length === 0)) {
    const nearest = nearestYear(edges, era.from)
    return (
      <NothingHere title="Quiet stretch">
        <p>Nothing entered so far is set from {yearsLabel(era.from, era.to - 1 || -1)}.</p>
        {nearest !== null && (
          <button type="button" className="bt" onClick={(event) => onPick(nearest, event)}>
            Nearest: {formatYear(nearest)}
          </button>
        )}
      </NothingHere>
    )
  }
  return (
    <div className="spine panel">
      {rows.map(({ from, to, segments: inside }) =>
        inside.length === 0 ? (
          <p key={from} className="spine-gap">
            <span className="mono">{yearsLabel(from, to)}</span> · nothing entered is set here
          </p>
        ) : (
          <SpineButton
            key={from}
            label={yearsLabel(from, to)}
            lanes={lanes}
            segments={inside}
            selected={typeof selection === 'number' && from <= selection && selection <= to}
            range={{ from, to }}
            onClick={(event) => onPick(from, event)}
          />
        ),
      )}
    </div>
  )
}
