// The calm timeline: a quiet column for every year of one era, and one of them open with its segments listed.
import { rem } from '../size.ts'
import {
  Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent,
  type PointerEvent,
} from 'react'
import { Link } from 'react-router'
import { formatYear, formatYears } from '../data/formatDate.ts'
import { KIND_NAMES } from '../data/names.ts'
import type { Segment } from '../data/queries.ts'
import { watchableName } from '../shield/shield.ts'
import { bandsOf, gatherByTitle, openRows, shareRows, stackOf, type Column, type Gathered } from './calm.ts'
import { LaneCode, laneColour } from './LaneCode.tsx'
import type { Lane } from './lanes.ts'
import type { YearKey } from './Plot.tsx'
import { countLabel, relationTo } from './years.ts'
import './calm.css'
import { placementLook, placementName, placementOfMany } from '../components/terms.ts'

const BAND_ROWS = 3
const LANE_LABEL = 64
/** Least width of a year, and of a stretch of them, whose name is longer. */
const LEAST = { year: 44, stretch: 92 }

const LARGEST_ZOOM = 4
const ZOOM_STEP = 1.5
export const zoomed = (level: number, direction: -1 | 1) =>
  Math.min(LARGEST_ZOOM, Math.max(1, level * (direction === 1 ? ZOOM_STEP : 1 / ZOOM_STEP)))
export const canZoom = (level: number) => ({ in: level < LARGEST_ZOOM, out: level > 1 })

const isApproximate = ({ date }: Segment) => date.kind === 'dated' && date.approximate
const look = (segment: Segment) => `calm-${placementLook(segment.placement)}${isApproximate(segment) ? ' calm-approximate' : ''}`
/** Parts drawn as one look approximate if any is, and fan-placed unless all are official. */
const lookOfMany = (parts: Gathered) =>
  `calm-${placementOfMany(parts.map(({ placement }) => placement)).look}${parts.some(isApproximate) ? ' calm-approximate' : ''}`
const inLane = (segments: Segment[], lane: Lane) =>
  segments.filter(({ universeId }) => lane.universes.some(({ id }) => id === universeId))

/**
 * One small bar for each segment, and how many there are. Where there is no room for each, the parts of one title are one
 * taller bar with their count in it. Only what still has no room is counted in a "+N".
 */
function Stack({ lane, segments, alone }: { lane: Lane; segments: Segment[]; alone: boolean }) {
  const { shown, hidden } = stackOf(segments, alone)
  return (
    <span className="calm-stack" style={laneColour(lane.token)}>
      {hidden > 0 && <span className="calm-extra mono">+{hidden}</span>}
      {shown.map((parts) => parts.length === 1
        ? <span key={parts[0]!.id} className={`calm-bar ${look(parts[0]!)}`} />
        : <span key={parts[0]!.id} className={`calm-bar calm-bar-group ${lookOfMany(parts)}`}><span className="mono">{parts.length}</span></span>)}
      {segments.length > 0 && <span className="calm-count mono">{segments.length}</span>}
    </span>
  )
}

/** Parts of one title in the open year, as one row, where the year has no room for a row each. The year panel lists each. */
function TitleRow({ parts, year }: { parts: Gathered; year: number }) {
  const first = parts[0]!
  const placement = placementOfMany(parts.map(({ placement }) => placement))
  const relations = new Set(parts.map((segment) => relationTo(segment, year)))
  return (
    <li>
      <Link to={`/title/${first.titleId}`} className="calm-row">
        <span className={`calm-bar calm-bar-group ${lookOfMany(parts)}`} />
        <span className="calm-what">
          <b>{first.titleName}</b>
          <span className="sr">. </span>
          <span>{KIND_NAMES[first.titleKind]} · {countLabel(parts.length, 'part')} in this year</span>
          {relations.has('possible') && <span className="calm-relation">≈ {relations.size === 1 ? 'Possibly' : 'Some possibly'} this year</span>}
          {!relations.has('possible') && relations.has('continuing') && (
            <span className="calm-relation">
              {relations.size === 1 ? 'Continuing' : 'Some continuing'} since {formatYear(Math.min(...parts.map(({ date }) => (date.kind === 'dated' ? date.start.year : year))))}
            </span>
          )}
        </span>
        <span className={`placement placement-${placement.look}`}>{placement.name}</span>
      </Link>
    </li>
  )
}

function Row({ segment, year }: { segment: Segment; year: number }) {
  const relation = relationTo(segment, year)
  return (
    <li>
      <Link to={`/title/${segment.watchableId}`} className="calm-row">
        <span className={`calm-bar ${look(segment)}`} />
        <span className="calm-what">
          <b>{watchableName(segment)}</b>
          <span className="sr">. </span>
          <span>{KIND_NAMES[segment.titleKind]} · {segment.name}</span>
          {relation !== 'here' && segment.date.kind === 'dated' && (
            <span className="calm-relation">
              {relation === 'continuing' ? `Continuing since ${formatYear(segment.date.start.year)}` : '≈ Possibly this year'}
            </span>
          )}
        </span>
        <span className={`placement placement-${placementLook(segment.placement)}`}>
          {placementName(segment.placement)}
        </span>
      </Link>
    </li>
  )
}

type Props = {
  lanes: Lane[]
  columns: Column[]
  /** The open column, and the year it was opened on. */
  open: number
  year: number
  nearest: number | null
  /** How many segments the open year has in universes that aren't shown. */
  elsewhere: number
  titleCount: number
  zoom: { level: number; to: (level: number) => void }
  onOpen: (year: number) => void
  onStep: (key: YearKey) => void
  onPanel: (event: MouseEvent<HTMLButtonElement>) => void
  onShowAll: () => void
  onNoYear: () => void
}

export function CalmPlot({
  lanes, columns, open, year, nearest, elsewhere, titleCount, zoom, onOpen, onStep, onPanel, onShowAll, onNoYear,
}: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  const opened = useRef<HTMLButtonElement>(null)
  const alone = lanes.length === 1
  const { bands, rows, left } = useMemo(() => bandsOf(columns, BAND_ROWS), [columns])
  const firstTrack = alone ? 1 : 2
  const laneRow = (i: number) => rows + 2 + i

  const column = columns[open]!
  const name = formatYears(column.from, column.to)
  const count = column.segments.length
  const isYear = column.from === column.to

  const bringIntoView = () => {
    const box = scroller.current!
    const button = opened.current!
    const label = alone ? 0 : LANE_LABEL
    const start = button.offsetLeft - label
    const end = button.offsetLeft + button.offsetWidth
    if (start < box.scrollLeft || button.offsetWidth > box.clientWidth - label) box.scrollLeft = start
    else if (end > box.scrollLeft + box.clientWidth) box.scrollLeft = end - box.clientWidth
  }
  useLayoutEffect(bringIntoView, [])

  /** Focus goes with the open year when the keyboard moved it, or when the button that did has gone. */
  const follow = useRef(false)
  const [said, setSaid] = useState('')
  const shown = useRef(column.from)
  useEffect(() => {
    if (follow.current) opened.current!.focus({ preventScroll: true })
    follow.current = false
    if (shown.current === column.from) return
    shown.current = column.from
    setSaid(`${name}, ${countLabel(count)}`)
    bringIntoView()
  })

  // What the pointer or the keyboard is on stays at full strength, with its year. The rest steps back.
  const [hovered, setHovered] = useState<number | null>(null)
  const [focused, setFocused] = useState(false)
  const at = hovered !== null && hovered < columns.length ? hovered : focused ? open : null
  const lit = at !== null && columns[at]!.segments.length > 0 ? at : null
  const onColumn = (i: number) => ({
    'data-lit': lit === i || undefined,
    onPointerEnter: (event: PointerEvent) => {
      if (event.pointerType !== 'touch') setHovered(i)
    },
  })

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const steps: Record<string, YearKey> = {
      ArrowLeft: event.shiftKey ? 'back-to-entry' : 'back',
      ArrowRight: event.shiftKey ? 'forward-to-entry' : 'forward',
      Home: 'first',
      End: 'last',
    }
    const step = steps[event.key]
    if (!step) return
    event.preventDefault()
    follow.current = true
    onStep(step)
  }

  const each = lanes.map((lane) => inLane(column.segments, lane))
  const shares = shareRows(each, openRows(each))
  const openLane = (lane: Lane, i: number) => {
    const inside = inLane(column.segments, lane)
    const { shown, hidden } = gatherByTitle(inside, shares[i]!)
    const first = i === 0
    return (
      <div key={lane.id} className="calm-lane-open" style={laneColour(lane.token)}>
        {first && (
          <p className="calm-heading">
            <span className="disp">{name}</span> <span className="mono">{countLabel(count)}</span>
          </p>
        )}
        {inside.length > 0 && !alone && <p className="sr">{lane.name}</p>}
        {shown.length > 0 && (
          <ul>
            {shown.map((parts) => parts.length === 1
              ? <Row key={parts[0]!.id} segment={parts[0]!} year={year} />
              : <TitleRow key={parts[0]!.id} parts={parts} year={year} />)}
          </ul>
        )}
        {hidden > 0 && <p className="calm-note">+{hidden} more in this year</p>}
        {inside.length === 0 && count > 0 && lane.kind === 'dated' && <p className="calm-note">Nothing entered in this lane</p>}
        {first && count === 0 && (
          <>
            <p>
              <b>Quiet {isYear ? 'year' : 'stretch'}.</b> None of the {countLabel(titleCount, 'title')} entered so far has a part set
              then{elsewhere > 0 && ' in the universes you are showing'}.
            </p>
            {nearest !== null && (
              <button
                type="button"
                className="bt"
                onClick={() => {
                  follow.current = true
                  onOpen(nearest)
                }}
              >
                Nearest: {formatYear(nearest)}
              </button>
            )}
          </>
        )}
        {first && elsewhere > 0 && (
          <p className="calm-note">
            {elsewhere} more in universes or canon sets you aren’t showing.{' '}
            <button type="button" className="text-button" onClick={onShowAll}>Show all</button>
          </p>
        )}
        {first && count > 0 && (
          <button type="button" className="bt bt-primary" aria-haspopup="dialog" onClick={onPanel}>
            Open {name} <span aria-hidden="true">→</span>
          </button>
        )}
      </div>
    )
  }

  const least = columns.some(({ from, to }) => from !== to) ? LEAST.stretch : LEAST.year
  // A year is a button: never narrower than 44 px, whatever the size.
  const leastWidth = least === LEAST.year ? `max(44px, ${rem(least)})` : rem(least)
  const tracks = columns.map((_, i) => (i === open ? 'minmax(var(--open-least), var(--open-share))' : `minmax(${leastWidth}, 1fr)`))
  const grid: CSSProperties = {
    gridTemplateColumns: [...(alone ? [] : [rem(LANE_LABEL)]), ...tracks].join(' '),
    gridTemplateRows: `auto repeat(${rows + lanes.length}, auto)`,
    // Past this the years scroll sideways inside their frame.
    minWidth: `calc(${rem(alone ? 0 : LANE_LABEL)} + ${columns.length - 1} * ${leastWidth} + var(--open-least))`,
    width: `${zoom.level * 100}%`,
  }

  return (
    <section
      className={alone ? 'calm panel' : 'calm calm-together panel'}
      aria-label="Timeline"
      onKeyDown={(event) => {
        if (event.ctrlKey || event.metaKey || event.altKey) return
        if (event.key === '+' || event.key === '=') zoom.to(zoomed(zoom.level, 1))
        else if (event.key === '-' || event.key === '_') zoom.to(zoomed(zoom.level, -1))
        else return
        event.preventDefault()
      }}
    >
      <div ref={scroller} className="calm-scroller">
        <div
          className="calm-grid"
          style={grid}
          data-dimming={lit !== null || undefined}
          onPointerLeave={() => setHovered(null)}
          onFocus={(event) => setFocused(event.target.matches(':focus-visible'))}
          onBlur={() => setFocused(false)}
          onTransitionEnd={(event) => event.target === event.currentTarget && bringIntoView()}
        >
          {!alone && lanes.map((lane, i) => (
            <div key={lane.id} className="calm-label" style={{ gridRow: laneRow(i) }} title={lane.name}>
              <LaneCode lane={lane} /><span className="sr">{lane.name}</span>
            </div>
          ))}
          {columns.map(({ from, to, segments }, i) => {
            const isOpen = i === open
            return (
              <Fragment key={from}>
                <button
                  ref={isOpen ? opened : undefined}
                  {...onColumn(i)}
                  type="button"
                  className={isOpen ? 'calm-year calm-year-open' : 'calm-year'}
                  tabIndex={isOpen ? 0 : -1}
                  aria-label={`${formatYears(from, to)}, ${countLabel(segments.length)}`}
                  aria-current={isOpen ? 'true' : undefined}
                  aria-haspopup={isOpen ? 'dialog' : undefined}
                  aria-describedby="calm-keys"
                  style={{ gridColumn: i + firstTrack }}
                  onKeyDown={onKeyDown}
                  onClick={(event) => {
                    if (isOpen) onPanel(event)
                    else onOpen(from)
                  }}
                >
                  <span className="calm-name mono">{formatYears(from, to)}</span>
                  {!isOpen && lanes.map((lane, row) => (
                    <span key={lane.id} className="calm-cell" style={{ gridRow: laneRow(row) }}>
                      <Stack lane={lane} segments={inLane(segments, lane)} alone={alone} />
                    </span>
                  ))}
                </button>
                {isOpen && (
                  <div className="calm-open" {...onColumn(i)} style={{ gridColumn: i + firstTrack, gridRow: `${laneRow(0)} / -1` }}>
                    {lanes.map(openLane)}
                  </div>
                )}
              </Fragment>
            )
          })}
          {/* The years already list what these are, so they are for the eye only. The shield never hides a title. */}
          {bands.map(({ segment, from, to, row }) => (
            <span
              key={segment.id}
              className={`calm-band ${look(segment)}`}
              aria-hidden="true"
              data-lit={(lit !== null && from <= lit && lit <= to) || undefined}
              style={{
                ...laneColour(lanes.find((lane) => inLane([segment], lane).length > 0)!.token),
                gridColumn: `${from + firstTrack} / ${to + firstTrack + 1}`,
                gridRow: row + 2,
              }}
            >
              <span>
                {isApproximate(segment) && '≈ '}{watchableName(segment)}
                {segment.date.kind === 'dated' && ` · ${formatYears(segment.date.start.year, segment.date.end.year)}`}
              </span>
            </span>
          ))}
          {lanes.map((lane, i) => (lane.kind === 'outside-time' || lane.kind === 'sliding') && lane.segments.length > 0 && (
            <div key={lane.id} className="calm-outside" style={{ gridRow: laneRow(i) }}>
              <button type="button" className="text-button" onClick={onNoYear}>
                {countLabel(lane.segments.length)} {lane.kind === 'sliding' ? 'on a sliding timescale' : 'outside time'}
              </button>
            </div>
          ))}
        </div>
      </div>
      {left > 0 && (
        <p className="calm-left">{countLabel(left, 'more long story', 'more long stories')} in this era. Open a year to see what is in it.</p>
      )}
      <p className="sr" role="status">{said}</p>
      <p id="calm-keys" className="sr">
        Left and right arrows move one year, with Shift to the next year where something starts. Home and End go to the ends of
        the era. Enter opens the year. Plus and minus zoom.
      </p>
    </section>
  )
}
