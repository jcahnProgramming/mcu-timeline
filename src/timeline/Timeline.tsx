// Puts the timeline together for the size of the screen, and runs the year panel: hover to preview, click to pin.
import {
  useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore,
  type CSSProperties, type ReactNode,
} from 'react'
import { formatYear } from '../data/formatDate.ts'
import type { Segment, Universe } from '../data/queries.ts'
import { useStored } from '../stored.ts'
import { AXIS_KINDS, eraAxis, erasOf, lensAxis, logAxis, type AxisKind, type Lens } from './axis.ts'
import { Key } from './Key.tsx'
import { buildLanes } from './lanes.ts'
import { Plot, type PlotHandle, type PlotMode, type Point, type View, type YearKey } from './Plot.tsx'
import { Scrubber } from './Scrubber.tsx'
import { YearPanel } from './YearPanel.tsx'
import { YearSpine } from './YearSpine.tsx'
import { edgeYears, nearestYear, spanOf, stepYear, yearContents, type Selection } from './years.ts'
import './timeline.css'

const HOVER_MS = 150
/** Long enough to move from the timeline into the preview without losing it. */
const LEAVE_MS = 250
/** The design's axis starts here. It only moves if the data goes back further. */
const FIRST_YEAR = -5000

const AXIS_NAMES: Record<AxisKind, string> = { eras: 'Era breaks', log: 'Log scale', lens: 'Focus lens' }
const PHONE_VIEWS = ['spine', 'lanes'] as const

const phone = matchMedia('(max-width: 640px)')
const tablet = matchMedia('(max-width: 1023px)')
const subscribeToSize = (onChange: () => void) => {
  phone.addEventListener('change', onChange)
  tablet.addEventListener('change', onChange)
  return () => {
    phone.removeEventListener('change', onChange)
    tablet.removeEventListener('change', onChange)
  }
}
const useMode = (): PlotMode =>
  useSyncExternalStore(subscribeToSize, () => (phone.matches ? 'phone' : tablet.matches ? 'tablet' : 'desktop'))

type Panel = { selection: Selection; pinned: boolean; point: Point }

/** Less room than this on either side, and the panel goes below and runs past the bottom of the window. */
const LEAST_ROOM = 240

/**
 * Floats under the pointer's row, or over it when there is more room above, so the row itself stays free to move along.
 * It never rises above the stage, because the axis and zoom buttons are there.
 */
function Popover({ point, children }: { point: Point; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  // Unseen until it is placed, but not `visibility: hidden`, which would refuse the focus that pinning gives it.
  const [place, setPlace] = useState<CSSProperties>({ opacity: 0 })
  useLayoutEffect(() => {
    const stage = box.current!.offsetParent!.getBoundingClientRect()
    const gap = 30
    const edge = 12
    const below = innerHeight - point.y - gap - edge
    const above = point.y - gap - Math.max(edge, stage.top)
    const left = Math.max(0, Math.min(stage.width - box.current!.offsetWidth, point.x - stage.left - box.current!.offsetWidth / 2))
    setPlace(
      below >= 360 || below >= above || above < LEAST_ROOM
        ? { left, top: point.y + gap - stage.top, '--room': `${Math.max(LEAST_ROOM, below)}px` } as CSSProperties
        // Measured from the top, which stays put when zooming changes the height of the lanes.
        : { left, top: point.y - gap - stage.top, transform: 'translateY(-100%)', '--room': `${above}px` } as CSSProperties,
    )
  }, [point])
  return <div ref={box} className="popover" style={place}>{children}</div>
}

/** The phone's sheet covers the page, so it is a real modal: the rest goes inert and Esc closes it. */
function ModalSheet({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => {
      dialog.close()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className="sheet sheet-modal"
      aria-label={label}
      // As in Modal.tsx: StrictMode's close event arrives after the dialog has opened again.
      onClose={() => {
        if (!ref.current?.open) onClose()
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose()
      }}
    >
      {children}
    </dialog>
  )
}

export function Timeline({ segments, universes }: { segments: Segment[]; universes: Universe[] }) {
  const mode = useMode()
  const [axisKind, setAxisKind] = useStored('axis', AXIS_KINDS)
  const [phoneView, setPhoneView] = useStored('phone-view', PHONE_VIEWS)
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
  const start = Math.min(FIRST_YEAR, edges[0] ?? FIRST_YEAR)
  const end = present + 1
  const eraScale = useMemo(() => eraAxis(start, end), [start, end])
  // The alternatives are for the desktop. Smaller screens use era breaks, which the era buttons jump between.
  const kind = mode === 'desktop' ? axisKind : 'eras'
  const axis = useMemo(
    () => (kind === 'eras' ? eraScale : kind === 'log' ? logAxis(start, end) : lensAxis(start, end, lens)),
    [kind, eraScale, start, end, lens],
  )
  const eras = erasOf(start, end)

  const plot = useRef<PlotHandle>(null)
  const panelElement = useRef<HTMLElement>(null)
  const spineElement = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<View>({ from: 0, to: 1, canZoomIn: true, canZoomOut: false, atEnd: false })
  /** Null is the No-year entries. */
  const [eraIndex, setEraIndex] = useState<number | null>(eras.length - 1)

  const [cursor, setCursor] = useState(() => edges.findLast((year) => year <= present) ?? present)
  const [hovered, setHovered] = useState<number | null>(null)
  const [yearFocused, setYearFocused] = useState(false)
  const [panel, setPanel] = useState<Panel | null>(null)
  const timer = useRef(0)
  const pointer = useRef<Point>({ x: 0, y: 0 })
  /** What gets focus back when the pinned panel closes. Null means the year on the timeline. */
  const opener = useRef<HTMLElement | null>(null)

  useEffect(() => {
    return () => {
      clearTimeout(timer.current)
    }
  }, [])

  const wait = (milliseconds: number, then: () => void) => {
    clearTimeout(timer.current)
    timer.current = window.setTimeout(then, milliseconds)
  }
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
      if (panel?.selection === year) clearTimeout(timer.current)
      return
    }
    setHovered(year)
    if (panel?.pinned || mode !== 'desktop') {
      clearTimeout(timer.current)
      return
    }
    wait(HOVER_MS, () => setPanel({ selection: year, pinned: false, point: pointer.current }))
  }
  const pin = (selection: Selection, point: Point, from: HTMLElement | null) => {
    clearTimeout(timer.current)
    opener.current = from
    setTakeFocus((count) => count + 1)
    // Pinning the preview that is already open leaves it where it is.
    setPanel({ selection, pinned: true, point: panel?.selection === selection ? panel.point : point })
    if (typeof selection === 'number') setCursor(selection)
  }
  const go = (year: number) => {
    setCursor(year)
    // Keeps its place while stepping, so the buttons don't move away from the pointer.
    setPanel((open) => open && { ...open, selection: year, pinned: true })
  }
  const close = () => {
    clearTimeout(timer.current)
    const wasPinned = panel?.pinned
    setPanel(null)
    if (wasPinned) setReturnFocus((count) => count + 1)
  }

  // Focus moves after the panel has gone, because the phone's dialog holds on to it until then.
  const [returnFocus, setReturnFocus] = useState(0)
  const restoreFocus = useEffectEvent(() => {
    if (mode === 'phone' && phoneView === 'spine') {
      const rows = [...(spineElement.current?.querySelectorAll<HTMLElement>('[data-from]') ?? [])]
      const row = rows.find(({ dataset }) => Number(dataset.from) <= cursor && cursor <= Number(dataset.to))
      ;(opener.current?.dataset.from === undefined ? (opener.current ?? row) : (row ?? opener.current))?.focus()
    } else if (opener.current?.isConnected) opener.current.focus()
    else plot.current?.focusYear()
  })
  useEffect(() => {
    if (returnFocus > 0) restoreFocus()
  }, [returnFocus])

  // Pinning moves focus into the panel, even from one pinned year to another. The preview never takes it.
  const [takeFocus, setTakeFocus] = useState(0)
  useEffect(() => {
    if (takeFocus > 0) panelElement.current?.focus({ preventScroll: true })
  }, [takeFocus])

  const modal = mode === 'phone'
  const onEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'Escape' && panel && !modal) close()
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onEscape(event)
    document.addEventListener('keydown', listener)
    return () => {
      document.removeEventListener('keydown', listener)
    }
  }, [])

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
    clearTimeout(timer.current)
    setHovered(null)
    setCursor(year)
    setPanel((open) => (open?.pinned ? { ...open, selection: year } : null))
  }

  const contentsOf = useCallback((selection: Selection) => yearContents(segments, universes, selection), [segments, universes])
  const selection = panel?.selection ?? null
  const pinnedYear = panel?.pinned && typeof panel.selection === 'number' ? panel.selection : null
  const marked = pinnedYear ?? hovered ?? (yearFocused ? cursor : null)

  const yearPanel = panel && (
    <YearPanel
      ref={panelElement}
      selection={panel.selection}
      contents={contentsOf(panel.selection)}
      pinned={panel.pinned}
      inModal={modal}
      titleCount={titleCount}
      nearest={typeof panel.selection === 'number' ? nearestYear(edges, panel.selection) : null}
      previous={typeof panel.selection === 'number' ? yearFrom(panel.selection, -1) : null}
      next={typeof panel.selection === 'number' ? yearFrom(panel.selection, 1) : null}
      onGo={go}
      onClose={close}
    />
  )

  const showSpine = mode === 'phone' && phoneView === 'spine'
  // The era near the left edge, which is where jumping to one puts it.
  const reading = view.from + (view.to - view.from) * 0.09
  const currentEra = showSpine
    ? eraIndex
    : view.atEnd ? null : eras.findIndex(({ to }) => reading < axis.at(to))
  const pickEra = (index: number | null) => {
    setEraIndex(index)
    if (index === null) plot.current?.scrollToNoYear()
    else plot.current?.scrollToYear(eras[index]!.from)
  }

  return (
    <div className={`timeline timeline-${mode}`}>
      <div className="timeline-top">
        <div className="timeline-title">
          {mode !== 'phone' && <span className="caption">In-universe years · {formatYear(start)} → {present}</span>}
          <h1 className="disp page-title">Every universe, every year</h1>
          <p className="muted">
            {mode === 'desktop'
              ? 'Hover a year to see what’s set then. Click or press Enter to pin the panel. Placements are official unless marked fan-placed.'
              : showSpine
                ? 'Tap a year to see what’s set then.'
                : 'Swipe sideways, pinch to zoom, tap a year to see what’s set then.'}
          </p>
        </div>
        {mode === 'desktop' && (
          <div role="group" aria-label="Axis scale" className="segmented">
            {AXIS_KINDS.map((option) => (
              <button key={option} type="button" aria-pressed={option === axisKind} onClick={() => setAxisKind(option)}>
                {AXIS_NAMES[option]}
              </button>
            ))}
          </div>
        )}
        {mode === 'phone' && (
          <div role="group" aria-label="View" className="segmented">
            {PHONE_VIEWS.map((option) => (
              <button key={option} type="button" aria-pressed={option === phoneView} onClick={() => setPhoneView(option)}>
                {option === 'spine' ? 'Years' : 'Lanes'}
              </button>
            ))}
          </div>
        )}
        {!showSpine && (
          <div role="group" aria-label="Zoom" className="zoom">
            <button type="button" aria-label="Zoom out" disabled={!view.canZoomOut} onClick={() => plot.current!.zoom(-1)}>−</button>
            <button type="button" aria-label="Zoom in" disabled={!view.canZoomIn} onClick={() => plot.current!.zoom(1)}>+</button>
          </div>
        )}
      </div>

      {mode !== 'desktop' && (
        <div role="group" aria-label="Era" className="era-tabs">
          {eras.map(({ shortName }, i) => (
            <button key={shortName} type="button" aria-pressed={i === currentEra} onClick={() => pickEra(i)}>{shortName}</button>
          ))}
          <button type="button" className="era-none" aria-pressed={currentEra === null} onClick={() => pickEra(null)}>No year</button>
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

      {showSpine ? (
        <div ref={spineElement}>
          <YearSpine
            segments={segments}
            lanes={lanes}
            era={eraIndex === null ? null : eras[eraIndex]!}
            edges={edges}
            selection={selection}
            onPick={(picked, event) => pin(picked, { x: 0, y: 0 }, event.currentTarget)}
          />
        </div>
      ) : (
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
            onYearFocus={setYearFocused}
            onView={setView}
          />
          {panel && mode === 'desktop' && (
            <Popover point={panel.point}>
              <div onPointerEnter={() => clearTimeout(timer.current)} onPointerLeave={leave}>{yearPanel}</div>
            </Popover>
          )}
          <p id="timeline-keys" className="sr">
            Left and right arrows move one year, with Shift to the next year where something starts. Enter opens the year.
            Plus and minus zoom.
          </p>
        </div>
      )}

      {mode === 'phone' && !showSpine && (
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
      {!showSpine && <Key present={present} />}
    </div>
  )
}
