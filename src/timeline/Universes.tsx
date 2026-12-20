// Picking which universes the calm timeline shows beside the main one.
import { useState } from 'react'
import { savedTimeline } from '../checklist/store.ts'
import { PopPanel } from '../components/PopPanel.tsx'
import { LaneCode } from './LaneCode.tsx'
import type { Lane } from './lanes.ts'
import { withLane, type TimelineView } from './view.ts'
import { countLabel } from './years.ts'
import './universes.css'

export const showAllUniverses = () => savedTimeline.update((view) => ({ ...view, universes: 'all' }))
const showMainOnly = () => savedTimeline.update((view) => ({ ...view, universes: [] }))

/** A checkbox for every lane but the main one, which is always there. */
export function UniverseChecks({ lanes, shown }: { lanes: Lane[]; shown: Lane[] }) {
  const isAll = shown.length === lanes.length
  return (
    <div className="universe-checks" role="group" aria-label="Universes to show">
      <p className="universe-check universe-main">
        <LaneCode lane={lanes[0]!} /> <b>{lanes[0]!.name}</b> <span>always shown</span>
      </p>
      {lanes.slice(1).map((lane) => {
        const on = shown.includes(lane)
        return (
          <label key={lane.id} className="universe-check">
            <input
              type="checkbox" checked={on}
              onChange={() => savedTimeline.update((view) => withLane(view, lanes, lane, !on))}
            />
            <LaneCode lane={lane} /> <b>{lane.name}</b> <span>{countLabel(lane.segments.length)}</span>
          </label>
        )
      })}
      <button type="button" className="bt" onClick={isAll ? showMainOnly : showAllUniverses}>
        {isAll ? `Only ${lanes[0]!.name}` : `Show all ${lanes.length}`}
      </button>
    </div>
  )
}

export function UniversePicker({ lanes, shown }: { lanes: Lane[]; shown: Lane[] }) {
  const [open, setOpen] = useState(false)
  const hidden = lanes.length - shown.length
  return (
    <PopPanel
      name="Universes" open={open} onOpen={setOpen}
      button={hidden > 0
        ? <><span aria-hidden="true">+</span> Show other universes <span className="mono">{hidden}</span></>
        : <>Universes <span className="mono">all {lanes.length}</span></>}
    >
      <UniverseChecks lanes={lanes} shown={shown} />
    </PopPanel>
  )
}

/** The lanes on show, each with a way to take it off. Nothing while there is only the main one. */
export function UniverseChips({ lanes, shown, view, onGone }: {
  lanes: Lane[]
  shown: Lane[]
  view: TimelineView
  /** A chip has gone, with the focus that was on it. */
  onGone: () => void
}) {
  if (shown.length === 1) return null
  const remove = (change: () => void) => () => {
    change()
    onGone()
  }
  return (
    <ul className="universe-chips" aria-label="Universes shown">
      <li><LaneCode lane={shown[0]!} /> {shown[0]!.name}</li>
      {view.universes === 'all' && shown.length > 2 ? (
        <li>
          All {shown.length} universes
          <button type="button" aria-label={`Show only ${shown[0]!.name}`} onClick={remove(showMainOnly)}>✕</button>
        </li>
      ) : (
        shown.slice(1).map((lane) => (
          <li key={lane.id}>
            <LaneCode lane={lane} /> {lane.name}
            <button
              type="button" aria-label={`Remove ${lane.name}`}
              onClick={remove(() => savedTimeline.update((now) => withLane(now, lanes, lane, false)))}
            >
              ✕
            </button>
          </li>
        ))
      )}
    </ul>
  )
}
