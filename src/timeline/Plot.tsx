// The horizontal timeline: lane labels, axis, shapes and the No-year column. It owns scrolling and zooming, and
// reports which year the pointer or keyboard is on. What to do about it is up to Timeline.tsx.
import {
  memo, useEffect, useEffectEvent, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState,
  type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type Ref,
} from 'react'
import { formatYear } from '../data/formatDate.ts'
import { rem, scale } from '../size.ts'
import { useScale, type Screen } from '../useScreen.ts'
import { erasOf, nextYear, ticksFor, yearAt, yearWidth, type Axis } from './axis.ts'
import { LaneCode, laneColour } from './LaneCode.tsx'
import { shortName, type Lane } from './lanes.ts'
import { groupWidth, labelLimits, layOut, rowTop, scaleLayout, type LaneLayout, type Mark, type TimelineLayout } from './layout.ts'
import { measureLabel, useFontsReady } from './measureLabel.ts'
import { pointOf, type Point } from './yearPanelState.tsx'
import { countLabel, nearestYear, type Selection, type YearContents } from './years.ts'
import { placementLook } from '../components/terms.ts'

/** timeline.css repeats these sizes as --label and --no-year. */
const SIZES: Record<Screen, { label: number; lane: number }> = {
  desktop: { label: 228, lane: 52 },
  tablet: { label: 64, lane: 48 },
  phone: { label: 56, lane: 44 },
}
const NO_YEAR = 128
/** Room past the end of the axis for entries set after the present. Only there when some exist. */
const MARGIN = 76
/** Width of a year from 2008 on, on a touch screen. It is a tap target. */
const TOUCH_YEAR = 44
const LARGEST_ZOOM = 32
const ZOOM_STEP = 1.5
const GLIDE_MS = 200
/** A year narrower than this can't be aimed at, so the pointer goes to the nearest one that has something in it. */
const AIMABLE = 8
const REACH = 14
/** Space left of an era that has been jumped to, so its first year can be read. */
const ERA_INDENT = 24
const TAG_ROOM = 44

/** What is on screen, as fractions of the plot. `atEnd` is scrolled as far as it goes, to the No-year column. */
export type View = { from: number; to: number; canZoomIn: boolean; canZoomOut: boolean; atEnd: boolean }

export type PlotHandle = {
  focusYear: () => void
  scrollTo: (fraction: number) => void
  scrollToYear: (year: number) => void
  scrollToNoYear: () => void
  zoom: (direction: -1 | 1) => void
  /** Back to the size it started at. */
  fit: () => void
}

type Props = {
  ref: Ref<PlotHandle>
  mode: Screen
  lanes: Lane[]
  axis: Axis
  edges: number[]
  contentsOf: (selection: Selection) => YearContents
  /** The keyboard's year. */
  cursor: number
  /** The year to mark, if any, and a second one the pointer is on while the panel is pinned elsewhere. */
  marked: number | null
  alsoMarked: number | null
  pinned: boolean
  /** The year to keep at full strength while everything else steps back. */
  lit: number | null
  onHover: (year: number, point: Point) => void
  onLeave: () => void
  onPin: (selection: Selection, point: Point, opener: HTMLElement | null) => void
  onStep: (key: YearKey) => void
  /** `ring` is whether the browser shows the focus ring for it. */
  onYearFocus: (focused: boolean, ring: boolean) => void
  onView: (view: View) => void
}

export type YearKey = 'back' | 'forward' | 'back-to-entry' | 'forward-to-entry' | 'first' | 'last'

const percent = (fraction: number) => `${fraction * 100}%`
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

function MarkShape({ mark, top }: { mark: Mark; top: number }) {
  const { segment, group, shape, label, text } = mark
  const across = group ? groupWidth(group.length, measureLabel) : 0
  const style: CSSProperties =
    shape === 'group'
      ? { top, left: `clamp(0px, calc(${percent(mark.left)} - ${rem(across / 2)}), calc(100% - ${rem(across)}))`, width: rem(across) }
      : shape === 'single'
      ? { top, left: `clamp(0px, calc(${percent(mark.left)} - ${rem(10)}), calc(100% - ${rem(20)}))` }
      : shape === 'short-range'
        // To scale and centred on its real middle, down to the width where its two ends would meet.
        ? { top, left: `calc(${percent((mark.left + mark.right) / 2)} - max(${rem(5)}, ${percent(mark.right - mark.left)}) / 2)`, width: `max(${rem(5)}, ${percent(mark.right - mark.left)})` }
        : { top, left: `min(${percent(mark.left)}, calc(100% - ${rem(22)}))`, width: `max(${rem(22)}, ${percent(mark.right - mark.left)})` }
  return (
    <div
      className={`mark mark-${shape} mark-${placementLook(group?.every(({ placement }) => placement === 'official') === false ? 'fan-placed' : segment.placement)}${group && shape !== 'group' ? ' mark-stacked' : ''}`}
      data-from={mark.from} data-to={mark.to} style={style}
    >
      <span className="shape">{shape === 'group' ? group!.length : label === 'inside' ? text : shape === 'approximate' && '≈'}</span>
      {(label === 'left' || label === 'right') && (
        <span className={`mark-label mark-label-${label}`} style={{ maxWidth: `calc(${mark.labelWidth}px + ${rem(6)})` }}>{text}</span>
      )}
    </div>
  )
}

/** Only what is on screen or near it is drawn. Memoised, so moving the pointer doesn't touch it. */
const Lanes = memo(function Lanes({ layout, width, from, to }: {
  layout: TimelineLayout
  width: number
  from: number
  to: number
}) {
  const inView = (left: number, right: number, beside = 0) => {
    const slack = (beside + 40 * scale()) / width
    return right + slack >= from && left - slack <= to
  }
  return (
    <div className="lanes" aria-hidden="true">
      {layout.crossovers.filter(({ x }) => inView(x, x)).map((line) => (
        <div
          key={line.id}
          className={line.to > line.from ? 'crossover' : 'crossover crossover-up'}
          data-from={line.years.from}
          data-to={line.years.to}
          style={{ left: percent(line.x), top: Math.min(line.from, line.to), height: Math.abs(line.to - line.from) }}
        />
      ))}
      {layout.lanes.map((lane) => (
        <div key={lane.lane.id} className="lane" style={{ ...laneColour(lane.lane.token), top: lane.top, height: lane.height }}>
          {lane.marks.filter((mark) => inView(mark.left, mark.right, mark.labelWidth)).map((mark) => (
            <MarkShape key={mark.segment.id} mark={mark} top={rowTop(lane, mark.row, scale())} />
          ))}
          {lane.more.filter(({ x }) => inView(x, x)).map(({ from, to, count, x }) => (
            <span
              key={`${from}:${x}`}
              className="more mono"
              data-from={from}
              data-to={to}
              style={{ left: percent(x), top: rowTop(lane, lane.rows - 1, scale()) }}
            >
              +{count}
            </span>
          ))}
        </div>
      ))}
    </div>
  )
})

/** The tint over a year, its tag on the axis, and the button that opens the panel. */
function YearMarker({ year, axis, label, onOpen }: {
  year: number
  axis: Axis
  label: string | null
  onOpen?: (event: MouseEvent<HTMLButtonElement>) => void
}) {
  const left = axis.at(year)
  const right = year >= axis.end ? null : axis.at(nextYear(year))
  const column = right === null ? { left: '100%', width: rem(MARGIN) } : { left: percent(left), width: percent(right - left) }
  const middle = right === null ? `calc(100% + ${rem(MARGIN / 2)})` : percent((left + right) / 2)
  return (
    <>
      <div className={onOpen ? 'year-tint' : 'year-tint year-tint-other'} style={column} aria-hidden="true" />
      <span className="year-tag mono" style={{ '--x': middle } as CSSProperties} aria-hidden="true">
        {formatYear(year)}
      </span>
      {onOpen && label && (
        <button
          type="button"
          className="year-open mono"
          style={{ '--x': middle } as CSSProperties}
          aria-haspopup="dialog"
          onClick={(event) => {
            event.stopPropagation()
            onOpen(event)
          }}
        >
          {label} <span aria-hidden="true">▸</span>
        </button>
      )}
    </>
  )
}

/** Entries after the present go in the margin past the axis, which has no place for them. Opens on the first such year. */
function BeyondChip({ lane, onPick }: { lane: LaneLayout; onPick: (year: number, event: MouseEvent<HTMLElement>) => void }) {
  if (!lane.beyond) return null
  const { from, to, count, placement } = lane.beyond
  return (
    <button
      type="button"
      className={`beyond beyond-${placement} mono`}
      style={{ top: lane.top + lane.height / 2 }}
      aria-haspopup="dialog"
      aria-label={`${from === to ? from : `${from} to ${to}`}, ${countLabel(count)} in ${lane.lane.name}`}
      onClick={(event) => onPick(from, event)}
    >
      {from} →{to !== from && <span>to {to}</span>}
    </button>
  )
}

function NoYearChips({ lane, onPick }: { lane: Lane; onPick: (selection: Selection, event: MouseEvent<HTMLElement>) => void }) {
  if (lane.kind === 'undated') {
    return (
      <button type="button" className="no-year-chip no-year-unknown" aria-haspopup="dialog" onClick={(event) => onPick('undated', event)}>
        ? · {lane.segments.length} <span>unplaced</span>
      </button>
    )
  }
  if (lane.kind === 'sliding' && lane.segments.length > 0) {
    return (
      <button type="button" className="no-year-chip" aria-haspopup="dialog" onClick={(event) => onPick('sliding', event)}>
        <span>{lane.code} · {lane.segments.length}</span> <span>sliding timescale</span>
      </button>
    )
  }
  if (lane.kind !== 'outside-time' || lane.segments.length === 0) return null
  return (
    <button type="button" className="no-year-chip" aria-haspopup="dialog" onClick={(event) => onPick('outside-time', event)}>
      {lane.universes.map((universe) => {
        const count = lane.segments.filter((segment) => segment.universeId === universe.id).length
        return count > 0 && <span key={universe.id}>{shortName(universe)} · {count}</span>
      })}
    </button>
  )
}

export function Plot({
  ref, mode, lanes, axis, edges, contentsOf, cursor, marked, alsoMarked, pinned, lit,
  onHover, onLeave, onPin, onStep, onYearFocus, onView,
}: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const plot = useRef<HTMLDivElement>(null)
  const slider = useRef<HTMLDivElement>(null)
  // The sizes above are px of the design. Measured widths, scrolling and the pointer are px on screen, which is s times as many.
  const s = useScale()
  const { label: designLabel, lane: laneHeight } = SIZES[mode]
  const labelWidth = designLabel * s
  const sticky = mode === 'desktop' ? NO_YEAR * s : 0

  const [viewport, setViewport] = useState(0)
  /** Null until someone zooms, so the starting size can follow the window's. */
  const [chosenZoom, setChosenZoom] = useState<number | null>(null)
  /** The stretch of the plot that is drawn. */
  const [drawn, setDrawn] = useState({ from: 0, to: 1 })
  const fontsReady = useFontsReady()

  const margin = lanes.some((lane) => lane.segments.some(({ date }) => date.kind === 'dated' && date.start.year >= axis.end))
    ? MARGIN * s
    : 0
  const visible = Math.max(160 * s, viewport - labelWidth - sticky)
  const base = visible - (mode === 'desktop' ? margin : 0)
  const startingZoom = mode === 'desktop' ? 1 : Math.max(1, (TOUCH_YEAR * s) / (yearWidth(axis, 2008) * base))
  const zoom = chosenZoom ?? startingZoom
  const width = Math.round(base * zoom)
  /** The plot's width in px of the design, which the layout and the ticks work in. */
  const designWidth = width / s

  const limits = useMemo(() => labelLimits(designWidth, mode === 'desktop'), [designWidth, mode])
  const layout = useMemo(
    () => scaleLayout(layOut(lanes, axis, designWidth, laneHeight, measureLabel, limits), s),
    // fontsReady is here because measureLabel answers differently once the font arrives.
    [lanes, axis, designWidth, laneHeight, limits, fontsReady, s],
  )
  const ticks = useMemo(() => ticksFor(axis, designWidth), [axis, designWidth])

  useLayoutEffect(() => {
    const element = scroller.current!
    const measure = () => {
      setViewport(element.clientWidth)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => {
      observer.disconnect()
    }
  }, [])

  // Width on screen now, which trails `width` during a glide.
  const shown = useRef<number | null>(null)
  /** The point of the plot that stays put through the next change of width, and where in the view it is. */
  const anchor = useRef<{ fraction: number; offset: number } | null>(null)
  const glideNext = useRef(false)
  const frame = useRef(0)

  const viewNow = () => {
    const from = scroller.current!.scrollLeft / shown.current!
    return { from, to: from + visible / shown.current! }
  }
  const report = () => {
    const view = viewNow()
    if (view.from < drawn.from || view.to > drawn.to) {
      const spare = view.to - view.from
      setDrawn({ from: view.from - spare, to: view.to + spare })
    }
    const { scrollLeft, clientWidth, scrollWidth } = scroller.current!
    onView({
      ...view,
      canZoomIn: zoom < LARGEST_ZOOM,
      canZoomOut: zoom > 1,
      atEnd: scrollLeft + clientWidth >= scrollWidth - 2,
    })
  }

  const applyWidth = useEffectEvent((target: number, stretchOnly = false) => {
    const { fraction, offset } = anchor.current!
    shown.current = target
    grid.current!.style.setProperty('--plot', `${target}px`)
    scroller.current!.scrollLeft = fraction * target - offset
    if (!stretchOnly) report()
  })

  useLayoutEffect(() => {
    if (viewport === 0) return
    const before = shown.current
    if (before === null) {
      // First sight on a small screen: 2008 at the left edge.
      anchor.current = mode === 'desktop' ? { fraction: 0, offset: 0 } : { fraction: axis.at(2008), offset: ERA_INDENT * s }
      applyWidth(width)
      return
    }
    anchor.current ??= { fraction: scroller.current!.scrollLeft / before, offset: 0 }
    const glide = glideNext.current && !reducedMotion()
    glideNext.current = false
    const finish = () => {
      applyWidth(width)
      anchor.current = null
    }
    if (!glide) {
      finish()
      return
    }
    // Draw everything the glide passes over: where it starts and where it ends.
    const { fraction, offset } = anchor.current
    const now = viewNow()
    const end = (fraction * width - offset) / width
    setDrawn({ from: Math.min(now.from, end) - 0.1, to: Math.max(now.to, end + visible / width) + 0.1 })
    const started = performance.now()
    const tick = (time: number) => {
      const done = Math.min(1, (time - started) / GLIDE_MS)
      if (done >= 1) {
        finish()
        return
      }
      applyWidth(before + (width - before) * (1 - (1 - done) ** 3), true)
      frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame.current)
    }
  }, [width, viewport, mode])

  const zoomTo = (next: number, offset: number, glide: boolean) => {
    const target = Math.min(LARGEST_ZOOM, Math.max(1, next))
    if (target === zoom) return
    anchor.current = { fraction: (scroller.current!.scrollLeft + offset) / shown.current!, offset }
    glideNext.current = glide
    setChosenZoom(target)
  }
  const zoomBy = (direction: -1 | 1) => {
    // Around the marked year when it is on screen, otherwise the middle.
    const box = scroller.current!
    const year = marked ?? (document.activeElement === slider.current ? cursor : null)
    const x = year === null || year >= axis.end ? -1 : (axis.at(year) + yearWidth(axis, year) / 2) * shown.current! - box.scrollLeft
    zoomTo(zoom * (direction === 1 ? ZOOM_STEP : 1 / ZOOM_STEP), x >= 0 && x <= visible ? x : visible / 2, true)
  }

  // Set by hand, so that Lanes, which can hold thousands of shapes, isn't drawn again for every year the pointer passes.
  useLayoutEffect(() => {
    const area = plot.current!
    area.toggleAttribute('data-dimming', lit !== null)
    if (lit === null) return
    for (const shape of area.querySelectorAll<HTMLElement>('.lanes [data-from]')) {
      shape.toggleAttribute('data-lit', Number(shape.dataset.from) <= lit && lit <= Number(shape.dataset.to))
    }
  }, [lit, layout, drawn])

  const scrollTo = (left: number, glide: boolean) => {
    scroller.current!.scrollTo({ left, behavior: glide && !reducedMotion() ? 'smooth' : 'instant' })
  }
  useImperativeHandle(ref, () => ({
    focusYear: () => slider.current!.focus({ preventScroll: true }),
    scrollTo: (fraction) => scrollTo(fraction * shown.current!, false),
    scrollToYear: (year) => scrollTo(axis.at(year) * shown.current! - ERA_INDENT * s, true),
    scrollToNoYear: () => scrollTo(scroller.current!.scrollWidth, true),
    zoom: zoomBy,
    fit: () => zoomTo(startingZoom, 0, true),
  }))

  // Keeps the keyboard's year in view as it moves.
  const shownCursor = useRef(cursor)
  useEffect(() => {
    if (shownCursor.current === cursor || shown.current === null) return
    shownCursor.current = cursor
    const box = scroller.current!
    const left = axis.at(cursor) * shown.current
    const right = cursor >= axis.end ? shown.current + MARGIN * s : axis.at(nextYear(cursor)) * shown.current
    const room = 24 * s
    if (left < box.scrollLeft + room) box.scrollLeft = left - room
    else if (right > box.scrollLeft + visible - room) box.scrollLeft = right - visible + room
  }, [cursor, axis, visible, s])

  // Pinching, on a touch screen or a trackpad. React's own listeners are passive, and these have to stop the page zooming.
  const pinch = useRef<{ distance: number; zoom: number } | null>(null)
  const onWheel = useEffectEvent((event: WheelEvent) => {
    if (!event.ctrlKey) return
    event.preventDefault()
    const offset = event.clientX - scroller.current!.getBoundingClientRect().left - labelWidth
    zoomTo(zoom * Math.exp(-event.deltaY / 200), Math.min(visible, Math.max(0, offset)), false)
  })
  const onTouchMove = useEffectEvent((event: TouchEvent) => {
    const [one, two] = event.touches
    if (!one || !two) return
    event.preventDefault()
    const distance = Math.hypot(one.clientX - two.clientX, one.clientY - two.clientY)
    pinch.current ??= { distance, zoom }
    const offset = (one.clientX + two.clientX) / 2 - scroller.current!.getBoundingClientRect().left - labelWidth
    zoomTo((pinch.current.zoom * distance) / pinch.current.distance, Math.min(visible, Math.max(0, offset)), false)
  })
  useEffect(() => {
    const element = scroller.current!
    const endPinch = () => {
      pinch.current = null
    }
    const wheel = (event: WheelEvent) => onWheel(event)
    const touchMove = (event: TouchEvent) => onTouchMove(event)
    element.addEventListener('wheel', wheel, { passive: false })
    element.addEventListener('touchmove', touchMove, { passive: false })
    element.addEventListener('touchend', endPinch)
    element.addEventListener('touchcancel', endPinch)
    return () => {
      element.removeEventListener('wheel', wheel)
      element.removeEventListener('touchmove', touchMove)
      element.removeEventListener('touchend', endPinch)
      element.removeEventListener('touchcancel', endPinch)
    }
  }, [])

  /** The year under the pointer. Anywhere on a shape or its label means that segment's own years. */
  const yearUnder = (event: MouseEvent): number | null => {
    const box = plot.current!.getBoundingClientRect()
    const x = event.clientX - box.left
    if (x < 0 || x > box.width) return null
    const year = yearAt(axis, x / box.width)
    const shape = (event.target as Element).closest<HTMLElement>('[data-from]')
    if (shape) return Math.min(Number(shape.dataset.to), Math.max(Number(shape.dataset.from), year))
    if (yearWidth(axis, year) * box.width >= AIMABLE * s) return year
    const near = edges.filter((edge) => Math.abs(axis.at(edge) * box.width - x) <= REACH * s)
    return nearestYear(near, year) ?? year
  }
  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return
    const year = yearUnder(event)
    if (year !== null) onHover(year, { x: event.clientX, y: event.clientY })
  }
  const onClick = (event: MouseEvent) => {
    const year = yearUnder(event)
    if (year !== null) onPin(year, { x: event.clientX, y: event.clientY }, null)
  }

  const belowAxis = (): Point => {
    const box = slider.current!.getBoundingClientRect()
    return { x: box.left + box.width / 2, y: box.top }
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const steps: Record<string, YearKey> = {
      ArrowLeft: event.shiftKey ? 'back-to-entry' : 'back',
      ArrowRight: event.shiftKey ? 'forward-to-entry' : 'forward',
      Home: 'first',
      End: 'last',
    }
    const step = steps[event.key]
    if (step) onStep(step)
    else if (event.key === 'Enter' || event.key === ' ') onPin(cursor, belowAxis(), null)
    else return
    event.preventDefault()
  }

  const yearLabel = (year: number) => `${formatYear(year)} · ${contentsOf(year).summary}`
  const heights = { height: layout.height }
  const eras = erasOf(axis.start, axis.end)
  // A year's own tag replaces the tick labels it would sit on.
  const tagged = [marked, alsoMarked].filter((year) => year !== null).map((year) => axis.at(year) + yearWidth(axis, year) / 2)
  return (
    <section
      className={`plot plot-${mode} panel`}
      aria-label="Timeline"
      onKeyDown={(event) => {
        if (event.ctrlKey || event.metaKey || event.altKey) return
        if (event.key === '+' || event.key === '=') zoomBy(1)
        else if (event.key === '-' || event.key === '_') zoomBy(-1)
        else return
        event.preventDefault()
      }}
    >
      <div ref={scroller} className="plot-scroller" onScroll={report}>
        <div ref={grid} className="plot-grid" style={{ '--margin': `${margin}px` } as CSSProperties}>
          <div className="plot-labels">
            <div className="plot-head ht"><span className="cap backed">Universe</span></div>
            <ul style={heights}>
              {layout.lanes.map(({ lane, height }) => (
                <li key={lane.id} style={{ height }}>
                  <LaneCode lane={lane} />
                  <span className="lane-name">
                    <b>{lane.name}</b>
                    <span>{countLabel(lane.segments.length)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div
            ref={plot}
            className="plot-area"
            onPointerMove={onPointerMove}
            onPointerLeave={onLeave}
            onClick={onClick}
            // The whole area, because the marked year's button is only there while the year is marked.
            onFocus={(event) => onYearFocus(true, event.target.matches(':focus-visible'))}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) onYearFocus(false, false)
            }}
          >
            <div className="plot-axis" aria-hidden="true">
              {eras.map(({ name, from, to }) => {
                const share = axis.at(to) - axis.at(from)
                return (
                  share * width >= name.length * 6.5 * s && (
                    <span key={name} className="era-name cap" style={{ left: percent(axis.at(from)), width: percent(share) }}>
                      {name}
                    </span>
                  )
                )
              })}
              {ticks.filter(({ x }) => !tagged.some((tag) => Math.abs(tag - x) * width < TAG_ROOM * s)).map(({ year, label, x }) => (
                <span key={year} className={x === 0 ? 'tick tick-first mono' : 'tick mono'} style={{ '--x': percent(x) } as CSSProperties}>{label}</span>
              ))}
              {axis.breaks.map((year) => (
                <span key={year} className="break-mark mono" style={{ left: percent(axis.at(year)) }}>//</span>
              ))}
            </div>

            <div className="plot-lanes" style={heights}>
              <div className="compressed ht" style={{ width: percent(axis.at(1900)) }} />
              <div className="dense" style={{ left: percent(axis.at(2008)) }} />
              {axis.breaks.map((year) => (
                <div key={year} className="break" style={{ left: percent(axis.at(year)) }} />
              ))}
              {layout.lanes.map(({ lane, top, height }) => (
                <div key={lane.id} className={`lane-line lane-line-${lane.kind}`} style={{ top, height }} />
              ))}
              {viewport > 0 && <Lanes layout={layout} width={width} from={drawn.from} to={drawn.to} />}
              {layout.lanes.map((lane) => (
                <BeyondChip
                  key={lane.lane.id}
                  lane={lane}
                  onPick={(year, event) => {
                    event.stopPropagation()
                    onPin(year, pointOf(event), event.currentTarget)
                  }}
                />
              ))}
            </div>

            <div
              ref={slider}
              role="slider"
              tabIndex={0}
              className="year-slider"
              aria-label="Year"
              aria-valuemin={axis.start}
              aria-valuemax={Math.max(axis.end - 1, edges.at(-1) ?? 0)}
              aria-valuenow={cursor}
              aria-valuetext={`${formatYear(cursor)}, ${contentsOf(cursor).summary}`}
              aria-haspopup="dialog"
              aria-describedby="timeline-keys"
              style={
                cursor >= axis.end
                  ? { left: '100%', width: MARGIN * s }
                  : { left: percent(axis.at(cursor)), width: percent(yearWidth(axis, cursor)) }
              }
              onKeyDown={onKeyDown}
            />
            {alsoMarked !== null && <YearMarker year={alsoMarked} axis={axis} label={null} />}
            {marked !== null && (
              <YearMarker
                year={marked}
                axis={axis}
                label={pinned ? null : yearLabel(marked)}
                onOpen={(event) => onPin(marked, pointOf(event), null)}
              />
            )}
          </div>

          <div className="plot-no-year">
            <div className="plot-head ht">
              <span className="cap backed">No year</span>
              <span className="backed">outside / unknown</span>
            </div>
            <ul style={heights}>
              {layout.lanes.map(({ lane, height }) => (
                <li key={lane.id} style={{ ...laneColour(lane.token), height }} className={`no-year-${lane.kind}`}>
                  <NoYearChips lane={lane} onPick={(selection, event) => onPin(selection, pointOf(event), event.currentTarget)} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}
