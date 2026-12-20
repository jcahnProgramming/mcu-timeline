// The Everything view: the full timeline, with every universe and every label at once. Hover to preview a year, click to pin it.
import { useCallback, useMemo, useRef, useState, type RefObject } from 'react'
import type { Segment, Universe } from '../data/queries.ts'
import type { Screen } from '../useScreen.ts'
import { eraAxis, erasOf, lensAxis, logAxis, type AxisKind, type Lens } from './axis.ts'
import { DrawnMark } from './DrawnMark.tsx'
import { buildLanes } from './lanes.ts'
import { Plot, type PlotHandle, type View, type YearKey } from './Plot.tsx'
import { Scrubber } from './Scrubber.tsx'
import { YearPanel } from './LazyYearPanel.tsx'
import { ModalSheet, Popover, usePanel, type Point } from './yearPanelState.tsx'
import { edgeYears, nearestYear, spanOf, stepYear, yearContents, type Selection } from './years.ts'
import './timeline.css'

const HOVER_MS = 150
/** Long enough to move from the timeline into the preview without losing it. */
const LEAVE_MS = 250

export default function Everything({ plot, segments, universes, mode, start, axisKind, onView }: {
  /** For the zoom buttons, which are in View options. */
  plot: RefObject<PlotHandle | null>
  segments: Segment[]
  universes: Universe[]
  mode: Screen
  /** The first year on the axis. */
  start: number
  axisKind: AxisKind
  onView: (view: View) => void
}) {
  const [lens, setLens] = useState<Lens>({ from: 0.62, to: 0.92 })

  const present = new Date().getFullYear()
  const { lanes, edges, titleCount } = useMemo(
    () => ({
      lanes: buildLanes(universes, segments),
      edges: edgeYears(segments),
      titleCount: new Set(segments.map((segment) => segment.titleId)).size,
    }),
    [segments, universes],
  )
  const end = present + 1
  const eraScale = useMemo(() => eraAxis(start, end), [start, end])
  // The alternatives are for the desktop. Smaller screens use era breaks, which the era buttons jump between.
  const kind = mode === 'desktop' ? axisKind : 'eras'
  const axis = useMemo(
    () => (kind === 'eras' ? eraScale : kind === 'log' ? logAxis(start, end) : lensAxis(start, end, lens)),
    [kind, eraScale, start, end, lens],
  )
  const eras = erasOf(start, end)

  const [view, setView] = useState<View>({ from: 0, to: 1, canZoomIn: true, canZoomOut: false, atEnd: false })
  const [cursor, setCursor] = useState(() => edges.findLast((year) => year <= present) ?? present)
  const [hovered, setHovered] = useState<number | null>(null)
  const [yearFocused, setYearFocused] = useState(false)
  const [ringShown, setRingShown] = useState(false)
  const pointer = useRef<Point>({ x: 0, y: 0 })
  const { panel, setPanel, element, wait, settle, pin, go, close } = usePanel({
    mode,
    onYear: setCursor,
    restore: (opener) => {
      if (opener?.isConnected) opener.focus()
      else plot.current?.focusYear()
    },
  })

  const leave = () => {
    wait(LEAVE_MS, () => {
      setHovered(null)
      setPanel((open) => (open?.pinned ? open : null))
    })
  }
  const hover = (year: number, point: Point) => {
    pointer.current = point
    if (year === hovered) {
      // Back from the preview, or from just outside: call off the closing, and leave things as they are.
      if (panel?.selection === year) settle()
      return
    }
    setHovered(year)
    if (panel?.pinned || mode !== 'desktop') {
      settle()
      return
    }
    wait(HOVER_MS, () => setPanel({ selection: year, pinned: false, point: pointer.current }))
  }

  const yearFrom = (year: number, direction: -1 | 1) => stepYear(year, direction, start, present, edges)
  const step = (key: YearKey) => {
    const starts = () => [...new Set(segments.flatMap((segment) => spanOf(segment)?.start.year ?? []))].sort((a, b) => a - b)
    const year = {
      back: () => yearFrom(cursor, -1),
      forward: () => yearFrom(cursor, 1),
      'back-to-entry': () => starts().findLast((year) => year < cursor),
      'forward-to-entry': () => starts().find((year) => year > cursor),
      first: () => start,
      last: () => Math.max(present, edges.at(-1) ?? present),
    }[key]()
    if (year === null || year === undefined) return
    settle()
    setHovered(null)
    setCursor(year)
    setPanel((open) => (open?.pinned ? { ...open, selection: year } : null))
  }

  const contentsOf = useCallback((selection: Selection) => yearContents(segments, universes, selection), [segments, universes])
  const pinnedYear = panel?.pinned && typeof panel.selection === 'number' ? panel.selection : null
  const marked = pinnedYear ?? hovered ?? (yearFocused ? cursor : null)

  // Under the pointer or the keyboard's ring. A year with nothing in it has nothing to bring forward.
  const at = hovered ?? (ringShown ? cursor : null)
  const lit = at !== null && contentsOf(at).total > 0 ? at : null

  const yearPanel = panel && (
    <YearPanel
      ref={element}
      selection={panel.selection}
      contents={contentsOf(panel.selection)}
      pinned={panel.pinned}
      inModal={mode === 'phone'}
      titleCount={titleCount}
      nearest={typeof panel.selection === 'number' ? nearestYear(edges, panel.selection) : null}
      previous={typeof panel.selection === 'number' ? yearFrom(panel.selection, -1) : null}
      next={typeof panel.selection === 'number' ? yearFrom(panel.selection, 1) : null}
      onGo={go}
      onClose={close}
    />
  )

  // The era near the left edge, which is where jumping to one puts it.
  const reading = view.from + (view.to - view.from) * 0.09
  const currentEra = view.atEnd ? null : eras.findIndex(({ to }) => reading < axis.at(to))
  const report = (next: View) => {
    setView(next)
    onView(next)
  }

  return (
    <>
      {mode !== 'desktop' && (
        <div role="group" aria-label="Era" className="era-tabs">
          {eras.map(({ shortName, from }, i) => (
            <button key={shortName} type="button" aria-pressed={i === currentEra} onClick={() => plot.current!.scrollToYear(from)}>
              {shortName}
            </button>
          ))}
          <button type="button" className="era-none" aria-pressed={currentEra === null} onClick={() => plot.current!.scrollToNoYear()}>
            No year
          </button>
        </div>
      )}

      {kind === 'lens' && (
        <Scrubber
          axis={eraScale}
          segments={segments}
          window={lens}
          label="Lens · drag, or ← → to move and [ ] to resize"
          onMove={(from) => setLens({ from, to: from + lens.to - lens.from })}
          onResize={setLens}
        />
      )}

      <div className="stage">
        <Plot
          // A different layout starts again from its own first view.
          key={mode}
          ref={plot}
          mode={mode}
          lanes={lanes}
          axis={axis}
          edges={edges}
          contentsOf={contentsOf}
          cursor={cursor}
          marked={marked}
          alsoMarked={pinnedYear !== null && hovered !== pinnedYear ? hovered : null}
          pinned={panel?.pinned ?? false}
          onHover={hover}
          onLeave={leave}
          onPin={pin}
          onStep={step}
          lit={lit}
          onYearFocus={(focused, ring) => {
            setYearFocused(focused)
            setRingShown(ring)
          }}
          onView={report}
        />
        {panel && mode === 'desktop' && (
          <Popover point={panel.point}>
            <div onPointerEnter={settle} onPointerLeave={leave}>{yearPanel}</div>
          </Popover>
        )}
        <p id="timeline-keys" className="sr">
          Left and right arrows move one year, with Shift to the next year where something starts. Enter opens the year.
          Plus and minus zoom.
        </p>
      </div>

      {mode === 'phone' && (
        <Scrubber
          axis={eraScale}
          segments={segments}
          window={{ from: Math.max(0, Math.min(1, view.from)), to: Math.min(1, view.to) }}
          label="Scrubber · drag the lens"
          onMove={(from) => plot.current!.scrollTo(from)}
        />
      )}
      {panel && mode === 'tablet' && <div className="sheet sheet-docked">{yearPanel}</div>}
      {panel && mode === 'phone' && (
        <ModalSheet label="Year details" onClose={close}>{yearPanel}</ModalSheet>
      )}
      <DrawnMark />
    </>
  )
}
