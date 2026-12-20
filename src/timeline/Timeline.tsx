// The home page's timeline. Calm by default: one lane, one era, one open year. The Everything view is the full one.
import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { savedTimeline, useSaved } from '../checklist/store.ts'
import { whenIdle } from '../components/Chunk.tsx'
import { StartCard } from '../components/StartCard.tsx'
import { formatYear } from '../data/formatDate.ts'
import type { Segment, Universe } from '../data/queries.ts'
import { useStored } from '../stored.ts'
import { useScreen } from '../useScreen.ts'
import { AXIS_KINDS } from './axis.ts'
import { Calm, CalmTitle, useCalmYears } from './Calm.tsx'
import { canZoom, zoomed } from './CalmPlot.tsx'
import { Everything, fetchEverything, fetchYearPanel } from './lateParts.ts'
import type { PlotHandle, View } from './Plot.tsx'
import { UniverseChips, UniversePicker } from './Universes.tsx'
import { pickableLanes, shownLanes } from './view.ts'
import { ViewOptions, type ZoomControls } from './ViewOptions.tsx'
import { edgeYears } from './years.ts'
import './timeline.css'
import './calm.css'

// Someone who prefers it shouldn't wait for it after the database.
if (savedTimeline.get().value.everything) fetchEverything()

/** The design's axis starts here. It only moves if the data goes back further. */
const FIRST_YEAR = -5000

export function Timeline({ segments, universes }: { segments: Segment[]; universes: Universe[] }) {
  const mode = useScreen()
  const view = useSaved(savedTimeline).value
  const [axisKind, setAxisKind] = useStored('axis', AXIS_KINDS)
  const present = new Date().getFullYear()
  const lanes = useMemo(() => pickableLanes(universes, segments), [universes, segments])
  const shown = useMemo(() => shownLanes(lanes, view), [lanes, view])
  const start = useMemo(() => Math.min(FIRST_YEAR, edgeYears(segments)[0] ?? FIRST_YEAR), [segments])
  const calm = useCalmYears({ segments, universes, shown, start, present })

  useEffect(() => {
    return whenIdle(() => {
      fetchYearPanel()
      fetchEverything()
    })
  }, [])

  const plot = useRef<PlotHandle>(null)
  const [plotView, setPlotView] = useState<View | null>(null)
  const [zoom, setZoom] = useState(1)
  const zoomControls: ZoomControls | null = view.everything
    ? {
        canZoomIn: plotView?.canZoomIn ?? false,
        canZoomOut: plotView?.canZoomOut ?? false,
        by: (direction) => plot.current?.zoom(direction),
        fit: () => plot.current?.fit(),
      }
    : mode === 'phone' || calm.noYear
      ? null
      : {
          canZoomIn: canZoom(zoom).in,
          canZoomOut: canZoom(zoom).out,
          by: (direction) => setZoom(zoomed(zoom, direction)),
          fit: () => setZoom(1),
        }

  const root = useRef<HTMLDivElement>(null)
  const tools = useRef<HTMLDivElement>(null)
  const browse = () => {
    flushSync(() => {
      savedTimeline.update((now) => ({ ...now, everything: false }))
      calm.setNoYear(false)
      calm.setYear(calm.opensAt)
    })
    const year = root.current!.querySelector<HTMLElement>(`.calm-year-open, [data-from="${calm.opensAt}"]`)
    year?.focus({ preventScroll: true })
    year?.scrollIntoView({ block: 'nearest' })
  }
  return (
    <div ref={root} className={`timeline timeline-${mode} ${view.everything ? 'timeline-everything' : 'timeline-calm'}`}>
      <StartCard from={calm.opensAt} onBrowse={browse} />
      <div className="timeline-top">
        <div className="timeline-title">
          {view.everything ? (
            <>
              {mode !== 'phone' && <span className="caption">In-universe years · {formatYear(start)} → {present}</span>}
              <h1 className="disp page-title">Every universe, every year</h1>
              <p className="muted">
                {mode === 'desktop'
                  ? 'Hover a year to see what’s set then. Click or press Enter to pin the panel. Dates come from Marvel unless marked fan-placed.'
                  : 'Swipe sideways, pinch to zoom, tap a year to see what’s set then.'}
              </p>
            </>
          ) : (
            <CalmTitle main={shown[0]!} mode={mode} years={calm} />
          )}
        </div>
        <div ref={tools} className="timeline-tools">
          {!view.everything && lanes.length > 1 && <UniversePicker key="universes" lanes={lanes} shown={shown} />}
          <ViewOptions
            key="options" mode={mode} view={view} lanes={lanes} shown={shown} universes={universes} present={present}
            axisKind={axisKind} onAxis={setAxisKind} zoom={zoomControls}
          />
        </div>
      </div>
      {view.everything ? (
        <Everything
          plot={plot} segments={segments} universes={universes} mode={mode} start={start} axisKind={axisKind} onView={setPlotView}
        />
      ) : (
        <>
          <UniverseChips
            lanes={lanes} shown={shown} view={view} onGone={() => tools.current!.querySelector<HTMLElement>('button')!.focus()}
          />
          <Calm
            mode={mode} segments={segments} lanes={lanes} shown={shown} start={start} present={present}
            zoom={{ level: zoom, to: setZoom }} state={calm}
          />
        </>
      )}
    </div>
  )
}
