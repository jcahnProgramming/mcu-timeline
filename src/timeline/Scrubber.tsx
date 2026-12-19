// A strip of the whole timeline with a window you drag. It moves the lens on a desktop, and the view on a phone.
import { useMemo, useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { formatYear } from '../data/formatDate.ts'
import type { Segment } from '../data/queries.ts'
import { yearAt, type Axis, type Lens } from './axis.ts'
import { spanOf } from './years.ts'

const BARS = 120
const STEP = 0.02
const SMALLEST = 0.06
const LARGEST = 0.6

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

type Props = {
  /** Always the era-break axis: on a linear strip, 2008 to now would be three pixels wide. */
  axis: Axis
  segments: Segment[]
  window: Lens
  label: string
  onMove: (from: number) => void
  /** Leave out when the window's size follows from something else. */
  onResize?: (window: Lens) => void
}

/** How many segments start in each slice of the strip, from 0 to 1. */
function Density({ axis, segments }: Pick<Props, 'axis' | 'segments'>) {
  const bars = useMemo(() => {
    const counts = new Array<number>(BARS).fill(0)
    for (const segment of segments) {
      const span = spanOf(segment)
      if (span) counts[Math.min(BARS - 1, Math.floor(axis.at(span.start.year) * BARS))]!++
    }
    const most = Math.max(1, ...counts)
    return counts.map((count) => count / most)
  }, [axis, segments])
  return bars.map((height, i) =>
    height === 0 ? null : (
      <span key={i} className="scrubber-bar" style={{ left: `${(i / BARS) * 100}%`, height: `${20 + height * 70}%` }} />
    ),
  )
}

export function Scrubber({ axis, segments, window, label, onMove, onResize }: Props) {
  const track = useRef<HTMLDivElement>(null)
  /** Where on the window it was picked up, as a fraction of the strip. */
  const grip = useRef<number | null>(null)
  const size = window.to - window.from
  const move = (from: number) => onMove(clamp(from, 0, 1 - size))

  const fraction = (event: PointerEvent) => {
    const box = track.current!.getBoundingClientRect()
    return (event.clientX - box.left) / box.width
  }
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const x = fraction(event)
    const inside = x >= window.from && x <= window.to
    grip.current = inside ? x - window.from : size / 2
    event.currentTarget.setPointerCapture(event.pointerId)
    if (!inside) move(x - size / 2)
  }
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (grip.current !== null) move(fraction(event) - grip.current)
  }
  const drop = () => {
    grip.current = null
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const resize = (change: number) => {
      const next = clamp(size + change, SMALLEST, LARGEST)
      const from = clamp(window.from - (next - size) / 2, 0, 1 - next)
      onResize?.({ from, to: from + next })
    }
    const actions: Record<string, () => void> = {
      ArrowLeft: () => move(window.from - STEP),
      ArrowRight: () => move(window.from + STEP),
      Home: () => move(0),
      End: () => move(1),
      ...(onResize && { '[': () => resize(-0.04), ']': () => resize(0.04) }),
    }
    const action = actions[event.key]
    if (!action) return
    event.preventDefault()
    action()
  }

  const from = formatYear(yearAt(axis, window.from))
  const to = formatYear(yearAt(axis, window.to))
  return (
    <div className="scrubber">
      <p className="cap">{label}</p>
      <div
        ref={track}
        className="scrubber-track"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={drop}
        onPointerCancel={drop}
      >
        <Density axis={axis} segments={segments} />
        {axis.breaks.map((year) => (
          <span key={year} className="scrubber-break" style={{ left: `${axis.at(year) * 100}%` }} />
        ))}
        <div
          role="slider"
          tabIndex={0}
          className="scrubber-window"
          aria-label={onResize ? 'Lens' : 'Years in view'}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(window.from * 100)}
          aria-valuetext={`${from} to ${to}`}
          style={{ left: `${window.from * 100}%`, width: `${size * 100}%` }}
          onKeyDown={onKeyDown}
        />
      </div>
      <p className="scrubber-years mono">{from} → {to}</p>
    </div>
  )
}
