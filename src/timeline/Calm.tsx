// The calm view around the years: era tabs, the years of one era, and the year panel. On a phone the years are the spine.
import { useMemo, useRef, useState, type MouseEvent } from 'react'
import type { Segment, Universe } from '../data/queries.ts'
import type { Screen } from '../useScreen.ts'
import { erasOf, previousYear } from './axis.ts'
import { columnOf, columnsOf, countInEra, eraOf, openingYear } from './calm.ts'
import { CalmPlot } from './CalmPlot.tsx'
import { DrawnMark } from './DrawnMark.tsx'
import { LaneCode } from './LaneCode.tsx'
import type { Lane } from './lanes.ts'
import type { YearKey } from './Plot.tsx'
import { showAllUniverses } from './Universes.tsx'
import { YearPanel } from './lateParts.ts'
import { ModalSheet, pointOf, Popover, usePanel } from './yearPanelState.tsx'
import { YearSpine } from './YearSpine.tsx'
import { edgeYears, nearestYear, segmentsFor, spanOf, stepYear, yearContents, type Selection } from './years.ts'

/** The era and the year that are open, and what the chosen lanes have in them. Kept while the Everything view is on. */
export function useCalmYears({ segments, universes, shown, start, present }: {
  segments: Segment[]
  universes: Universe[]
  /** The lanes picked, the main one first. Every count and list here is for these. */
  shown: Lane[]
  start: number
  present: number
}) {
  const { inside, inUniverses, edges, titleCount } = useMemo(() => {
    const inUniverses = universes.filter(({ id }) => shown.some((lane) => lane.universes.some((universe) => universe.id === id)))
    const ids = new Set(inUniverses.map(({ id }) => id))
    const inside = segments.filter(({ universeId }) => ids.has(universeId))
    return { inside, inUniverses, edges: edgeYears(inside), titleCount: new Set(segments.map(({ titleId }) => titleId)).size }
  }, [segments, universes, shown])

  const eras = useMemo(() => erasOf(start, present + 1), [start, present])
  const [opensAt] = useState(() => openingYear(inside, present))
  const [year, setYear] = useState(opensAt)
  /** The entries with no year, in place of an era. */
  const [noYear, setNoYear] = useState(false)
  const eraIndex = eraOf(eras, year)
  const era = eras[eraIndex]!
  const isLast = eraIndex === eras.length - 1
  const columns = useMemo(() => columnsOf(inside, era, isLast), [inside, era, isLast])
  // A year past the present loses its column when its universe is taken away.
  const open = Math.max(0, columnOf(columns, year))
  return { inside, inUniverses, edges, titleCount, eras, opensAt, year, setYear, noYear, setNoYear, eraIndex, era, isLast, columns, open }
}

type Years = ReturnType<typeof useCalmYears>

export function CalmTitle({ main, mode, years: { noYear, era, isLast, opensAt } }: { main: Lane; mode: Screen; years: Years }) {
  return (
    <>
      <p className="timeline-lane">
        <LaneCode lane={main} /> <span className="cap">{main.name} · the main story</span>
      </p>
      <h1 className="disp page-title">{noYear ? 'No year' : era.name.replace(' (dense)', '')}</h1>
      <p className="muted">
        {noYear
          ? 'Parts set outside time, comics whose years slide, and parts nobody has given a date.'
          : `${isLast ? `Start at ${opensAt}. ` : ''}${mode === 'phone' ? 'Tap a year to see what’s set then.' : 'Move with ← →, or pick any year.'}`}
      </p>
    </>
  )
}

export function Calm({ mode, all, universes, lanes, shown, start, present, zoom, state }: {
  mode: Screen
  /** Every segment, in every canon set, for saying there is more elsewhere. */
  all: Segment[]
  universes: Universe[]
  lanes: Lane[]
  shown: Lane[]
  start: number
  present: number
  zoom: { level: number; to: (level: number) => void }
  state: Years
}) {
  const { inside, inUniverses, edges, titleCount, eras, year, setYear, noYear, setNoYear, eraIndex, era, isLast, columns, open } = state
  const column = columns[open]!
  const spine = mode === 'phone' || noYear

  const years = useRef<HTMLDivElement>(null)
  const { panel, setPanel, element, pin, go, close } = usePanel({
    mode,
    onYear: (next) => {
      setYear(next)
      setNoYear(false)
    },
    // Stepping through the years in the panel may have left the one it was opened from.
    restore: (opener) => {
      const rows = [...years.current!.querySelectorAll<HTMLElement>('[data-from]')]
      const now = rows.find(({ dataset }) => Number(dataset.from) <= year && year <= Number(dataset.to))
      const back = opener?.isConnected && opener.dataset.from === undefined && opener.tabIndex === 0
        ? opener
        : (now ?? years.current!.querySelector<HTMLElement>('.calm-year-open, button'))
      back?.focus()
    },
  })

  const goToYear = (next: number) => {
    setYear(next)
    setNoYear(false)
    setPanel((now) => now && { ...now, selection: next })
  }
  const step = (key: YearKey) => {
    const starts = () => [...new Set(inside.flatMap((segment) => spanOf(segment)?.start.year ?? []))].sort((a, b) => a - b)
    const next = {
      back: () => columns[open - 1]?.from ?? (eraIndex > 0 ? previousYear(era.from) : undefined),
      forward: () => columns[open + 1]?.from ?? (isLast ? undefined : era.to),
      'back-to-entry': () => starts().findLast((one) => one < column.from),
      'forward-to-entry': () => starts().find((one) => one > column.to),
      // The end of the era first. From there, the end of the whole timeline.
      first: () => (open > 0 ? columns[0]!.from : start),
      last: () => (open < columns.length - 1 ? columns.at(-1)!.from : Math.max(present, edges.at(-1) ?? present)),
    }[key]()
    if (next !== undefined) goToYear(next)
  }
  const pickEra = (index: number | null) => {
    setPanel(null)
    setNoYear(index === null)
    if (index === null || index === eraIndex) return
    const picked = columnsOf(inside, eras[index]!, index === eras.length - 1)
    setYear((picked.find((one) => one.segments.length > 0) ?? picked[0]!).from)
  }

  const hiddenIn = (selection: Selection) => segmentsFor(all, selection).length - segmentsFor(inside, selection).length
  /** Shows every universe, and adds the canon sets of what is set then and isn't in view. */
  const showAllFor = (selection: Selection) => () => {
    const shownIds = new Set(segmentsFor(inside, selection).map(({ id }) => id))
    showAllUniverses([...new Set(segmentsFor(all, selection).filter(({ id }) => !shownIds.has(id)).map(({ canonSet }) => canonSet))], universes)
  }
  const yearFrom = (selection: Selection, direction: -1 | 1) =>
    typeof selection === 'number' ? stepYear(selection, direction, start, present, edges) : null
  const yearPanel = panel && (
    <YearPanel
      ref={element}
      selection={panel.selection}
      contents={yearContents(inside, inUniverses, panel.selection)}
      pinned
      inModal={mode === 'phone'}
      titleCount={titleCount}
      elsewhere={{ count: hiddenIn(panel.selection), onShow: showAllFor(panel.selection) }}
      nearest={typeof panel.selection === 'number' ? nearestYear(edges, panel.selection) : null}
      previous={yearFrom(panel.selection, -1)}
      next={yearFrom(panel.selection, 1)}
      onGo={go}
      onClose={close}
    />
  )

  const counts = [...eras.map((one, i) => countInEra(inside, one, i === eras.length - 1)), inside.filter((one) => !spanOf(one)).length]
  const count = (i: number) => <span className="mono">{counts[i] || 'none'}</span>
  const hasBands = columns.some(({ segments: here }, i) => here.some((segment) => columns[i + 1]?.segments.includes(segment)))
  return (
    <>
      <div role="group" aria-label="Era" className="era-tabs">
        {eras.map(({ shortName }, i) => (
          <button key={shortName} type="button" aria-pressed={!noYear && i === eraIndex} onClick={() => pickEra(i)}>
            {shortName} {count(i)}
          </button>
        ))}
        <button type="button" className="era-none" aria-pressed={noYear} onClick={() => pickEra(null)}>No year {count(eras.length)}</button>
      </div>

      <div className="stage" ref={years}>
        {spine ? (
          <YearSpine
            segments={inside}
            lanes={shown}
            era={noYear ? null : era}
            edges={edges}
            selection={panel?.selection ?? null}
            onPick={(picked, event) => pin(picked, pointOf(event), event.currentTarget)}
          />
        ) : (
          <CalmPlot
            lanes={shown}
            columns={columns}
            open={open}
            year={year}
            nearest={nearestYear(edges, year)}
            elsewhere={column.from === column.to ? hiddenIn(column.from) : 0}
            titleCount={titleCount}
            zoom={zoom}
            onOpen={goToYear}
            onStep={step}
            onPanel={(event: MouseEvent<HTMLButtonElement>) => pin(year, pointOf(event), event.currentTarget)}
            onShowAll={showAllFor(column.from === column.to ? column.from : year)}
            onNoYear={() => pickEra(null)}
          />
        )}
        {panel && mode === 'desktop' && <Popover point={panel.point}>{yearPanel}</Popover>}
      </div>
      {panel && mode === 'tablet' && <div className="sheet sheet-docked">{yearPanel}</div>}
      {panel && mode === 'phone' && <ModalSheet label="Year details" onClose={close}>{yearPanel}</ModalSheet>}

      <p className="timeline-foot">
        Showing {shown.length} of {lanes.length} universes.
        {!spine && columns.some((one) => one.segments.length === 0) && ' A year without bars has nothing entered yet.'}
        {!spine && hasBands && ' Long stories appear as one thin band above the years.'}
      </p>
      <DrawnMark />
    </>
  )
}
