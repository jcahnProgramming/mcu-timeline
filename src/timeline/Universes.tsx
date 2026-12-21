// Picking which universes the calm timeline shows beside the main one, grouped by canon set. Sets that are off by default are
// one click away: "Add" puts the whole set in view, and then each of its universes has a checkbox like any other.
import { useState } from 'react'
import { savedTimeline, useSaved } from '../checklist/store.ts'
import { PopPanel } from '../components/PopPanel.tsx'
import type { CanonSet, Segment, Universe } from '../data/queries.ts'
import { LaneCode } from './LaneCode.tsx'
import type { Lane } from './lanes.ts'
import { withLane, withoutSet, withSets, type TimelineView } from './view.ts'
import { countLabel } from './years.ts'
import './universes.css'

/** Shows every universe in view, after adding these canon sets. */
export const showAllUniverses = (sets: string[] = [], universes: Universe[] = []) =>
  savedTimeline.update((view) => ({ ...withSets(view, sets, universes), universes: 'all' }))
const showMainOnly = () => savedTimeline.update((view) => ({ ...view, universes: [] }))

type Props = { lanes: Lane[]; shown: Lane[]; canonSets: CanonSet[]; universes: Universe[]; segments: Segment[] }

/** A checkbox for every lane but the main one, which is always there, under its canon set; and the sets not added yet. */
export function UniverseChecks({ lanes, shown, canonSets, universes, segments }: Props) {
  const { sets: added } = useSaved(savedTimeline).value
  const isAll = shown.length === lanes.length
  const setOf = (lane: Lane) => lane.universes[0]!.canonSet
  const inView = canonSets.filter(({ id, on }) => on || added.includes(id))
  const waiting = canonSets.filter((set) => !inView.includes(set))
  const universesIn = (set: CanonSet) => universes.filter(({ canonSet }) => canonSet === set.id)
  // Parts that Marvel counts as MCU are on show already, so adding their set brings nothing new.
  const partsIn = (set: CanonSet) => segments.filter(({ canonSet, canonStatus }) => canonSet === set.id && canonStatus !== 'treated-as-mcu').length
  const alreadyIn = (set: CanonSet) => segments.filter(({ canonSet, canonStatus }) => canonSet === set.id && canonStatus === 'treated-as-mcu').length
  return (
    <div className="universe-checks" role="group" aria-label="Universes to show">
      {inView.map((set) => {
        const own = lanes.filter((lane) => setOf(lane) === set.id)
        return (
          <section key={set.id} className="universe-set" aria-labelledby={`set-${set.id}`}>
            <h3 id={`set-${set.id}`} className="cap universe-set-name">
              <span>{set.name}</span>
              {!set.on && (
                <button
                  type="button" className="text-button" aria-label={`Take away ${set.name}`}
                  onClick={() => savedTimeline.update((view) => withoutSet(view, set.id, universes))}
                >
                  Take away
                </button>
              )}
            </h3>
            {own.length === 0 && <p className="universe-check muted">Its parts are set in the universes above.</p>}
            {own.map((lane) => {
              if (lane === lanes[0]) {
                return (
                  <p key={lane.id} className="universe-check universe-main">
                    <LaneCode lane={lane} /> <b>{lane.name}</b> <span>always shown</span>
                  </p>
                )
              }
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
          </section>
        )
      })}
      {lanes.length > 1 && (
        <button type="button" className="bt" onClick={isAll ? showMainOnly : () => showAllUniverses()}>
          {isAll ? `Only ${lanes[0]!.name}` : `Show all ${lanes.length}`}
        </button>
      )}
      {waiting.length > 0 && (
        <section className="universe-set universe-more" aria-labelledby="more-sets">
          <h3 id="more-sets" className="cap universe-set-name"><span>Other canon sets</span></h3>
          {waiting.map((set) => {
            const count = partsIn(set)
            const worlds = universesIn(set).length
            return (
              <div key={set.id} className="universe-check universe-add">
                <span className="universe-add-text">
                  <b>{set.name}</b>
                  <span>
                    {count === 0 && worlds === 0
                      ? alreadyIn(set) > 0 ? `${countLabel(alreadyIn(set))} shown already: Marvel counts ${alreadyIn(set) === 1 ? 'it' : 'them'} as MCU` : 'Nothing entered yet'
                      : `${countLabel(worlds, 'universe')} of its own · ${countLabel(count)}`}
                  </span>
                </span>
                {(count > 0 || worlds > 0) && (
                  <button
                    type="button" className="bt" aria-label={`Add ${set.name}`}
                    onClick={() => savedTimeline.update((view: TimelineView) => withSets(view, [set.id], universes))}
                  >
                    Add
                  </button>
                )}
              </div>
            )
          })}
        </section>
      )}
    </div>
  )
}

export function UniversePicker(props: Props) {
  const { lanes, shown } = props
  const [open, setOpen] = useState(false)
  const hidden = lanes.length - shown.length
  return (
    <PopPanel
      name="Universes" open={open} onOpen={setOpen}
      button={hidden > 0
        ? <><span aria-hidden="true">+</span> Show other universes <span className="mono">{hidden}</span></>
        : lanes.length > 1
          ? <>Universes <span className="mono">all {lanes.length}</span></>
          : <><span aria-hidden="true">+</span> Show other universes</>}
    >
      <UniverseChecks {...props} />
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
