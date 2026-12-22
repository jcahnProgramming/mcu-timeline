// Everything there is to set about the timeline, behind one button: universes, density, axis, zoom, the key and the words.
import { square } from '../size.ts'
import { useEffect, useEffectEvent, useState } from 'react'
import { savedTimeline } from '../checklist/store.ts'
import { Meanings } from '../components/Meanings.tsx'
import { PopPanel } from '../components/PopPanel.tsx'
import type { CanonSet, Segment, Universe } from '../data/queries.ts'
import type { Screen } from '../useScreen.ts'
import { AXIS_KINDS, type AxisKind } from './axis.ts'
import { CalmKey, Key } from './Key.tsx'
import type { Lane } from './lanes.ts'
import { UniverseChecks } from './Universes.tsx'
import { CALM_VIEW, type TimelineView } from './view.ts'
import './view-options.css'

const AXIS_NAMES: Record<AxisKind, string> = { eras: 'Era breaks', log: 'Log scale', lens: 'Focus lens' }

export type ZoomControls = { canZoomIn: boolean; canZoomOut: boolean; by: (direction: -1 | 1) => void; fit: () => void }

export function ViewOptions({ mode, view, lanes, shown, universes, present, axisKind, onAxis, zoom, picker }: {
  mode: Screen
  /** What the universe checks need beyond the lanes: every canon set, universe and segment. */
  picker: { canonSets: CanonSet[]; universes: Universe[]; segments: Segment[] }
  view: TimelineView
  lanes: Lane[]
  shown: Lane[]
  universes: Universe[]
  present: number
  axisKind: AxisKind
  onAxis: (kind: AxisKind) => void
  /** Null where there is nothing to zoom: the phone's list of years. */
  zoom: ZoomControls | null
}) {
  const [open, setOpen] = useState(false)
  // The scale only shows on the Everything view.
  const changed = [shown.length > 1, view.everything, view.everything && mode === 'desktop' && axisKind !== AXIS_KINDS[0]].filter(Boolean).length
  const setDensity = (everything: boolean) => savedTimeline.update((now) => ({ ...now, everything }))

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.key.toLowerCase() !== 'v' || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return
    const target = event.target as Element
    if (target.closest('input, textarea, select, [contenteditable], dialog, [role="menu"]')) return
    setOpen(!open)
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event)
    document.addEventListener('keydown', listener)
    return () => {
      document.removeEventListener('keydown', listener)
    }
  }, [])

  return (
    <PopPanel
      name="View options"
      className="view-options"
      open={open}
      onOpen={setOpen}
      button={
        <>
          <svg width="18" height="18" style={square(18)} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
            <path d="M4 7h9M19 7h1M4 17h1M11 17h9" /><circle cx="16" cy="7" r="2.6" /><circle cx="8" cy="17" r="2.6" />
          </svg>
          View options {changed > 0 && <span className="tool-badge mono">{changed} changed</span>}
        </>
      }
    >
      <section>
        <h2 className="cap">Density</h2>
        <div role="group" aria-label="Density" className="segmented">
          <button type="button" aria-pressed={!view.everything} onClick={() => setDensity(false)}>Calm</button>
          <button type="button" aria-pressed={view.everything} onClick={() => setDensity(true)}>Everything</button>
        </div>
        <p className="muted">Everything is the full timeline: every universe and every label at once.</p>
      </section>
      {(lanes.length > 1 || picker.canonSets.length > 1) && (
        <section>
          <h2 className="cap">Universes</h2>
          {view.everything
            ? <p className="muted">Everything always shows all {lanes.length} in the canon sets you have added.</p>
            : <UniverseChecks lanes={lanes} shown={shown} {...picker} />}
        </section>
      )}
      {mode === 'desktop' && (
        <section>
          <h2 className="cap">Axis scale</h2>
          <div role="group" aria-label="Axis scale" className="segmented">
            {AXIS_KINDS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={view.everything && option === axisKind}
                onClick={() => {
                  onAxis(option)
                  if (!view.everything) setDensity(true)
                }}
              >
                {AXIS_NAMES[option]}
              </button>
            ))}
          </div>
          {!view.everything && <p className="muted">Calm gives every year its own column. Picking a scale opens Everything.</p>}
        </section>
      )}
      {zoom && (
        <section>
          <h2 className="cap">Zoom</h2>
          <div role="group" aria-label="Zoom" className="zoom">
            <button type="button" aria-label="Zoom out" disabled={!zoom.canZoomOut} onClick={() => zoom.by(-1)}>−</button>
            <button type="button" className="zoom-fit" onClick={zoom.fit}>{view.everything ? 'Fit timeline' : 'Fit era'}</button>
            <button type="button" aria-label="Zoom in" disabled={!zoom.canZoomIn} onClick={() => zoom.by(1)}>+</button>
          </div>
          <p className="muted">Or press + and − on the timeline{view.everything && ', pinch, or scroll with Ctrl held'}.</p>
        </section>
      )}
      <details>
        <summary>Key</summary>
        {view.everything ? <Key present={present} /> : <CalmKey spine={mode === 'phone'} />}
      </details>
      <Meanings
        terms={['segment', 'universe', 'lane', 'official', 'fan-placed', 'disputed', 'approximate', 'crossover', 'outside-time', 'undated']}
        universes={universes}
      />
      <footer>
        <span className="muted">Saved on this device. Press V to open or close.</span>
        <button
          type="button"
          className="bt"
          onClick={() => {
            savedTimeline.update(() => CALM_VIEW)
            onAxis(AXIS_KINDS[0])
            zoom?.fit()
          }}
        >
          Reset to calm view
        </button>
      </footer>
    </PopPanel>
  )
}
