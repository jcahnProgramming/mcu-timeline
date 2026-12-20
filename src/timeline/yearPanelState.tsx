// Opening, pinning and closing the year panel, and where it sits on each size of screen. Both densities use it.
import { scale } from '../size.ts'
import {
  useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode,
} from 'react'
import type { Screen } from '../useScreen.ts'
import type { Selection } from './years.ts'
import './panel-frame.css'

/** A place in the window, for putting the year panel near what was pointed at. */
export type Point = { x: number; y: number }

export type Panel = { selection: Selection; pinned: boolean; point: Point }

export const pointOf = (event: MouseEvent<HTMLElement>): Point => {
  // A click made by the keyboard has no position, so use the button's.
  if (event.detail > 0) return { x: event.clientX, y: event.clientY }
  const box = event.currentTarget.getBoundingClientRect()
  return { x: box.left + box.width / 2, y: box.top }
}

/** `onYear` hears about each year that is pinned. `restore` gives focus back once a pinned panel has closed. */
export function usePanel({ mode, onYear, restore }: {
  mode: Screen
  onYear: (year: number) => void
  /** Gets what opened the panel. Null means the year on the timeline. */
  restore: (opener: HTMLElement | null) => void
}) {
  const [panel, setPanel] = useState<Panel | null>(null)
  const shown = useRef<HTMLElement>(null)
  // The panel is fetched on its own, so the first one can arrive after it was opened. It still gets the focus then.
  const owedFocus = useRef(false)
  const element = useCallback((node: HTMLElement | null) => {
    shown.current = node
    if (node && owedFocus.current) node.focus({ preventScroll: true })
    if (node) owedFocus.current = false
  }, [])
  const timer = useRef(0)
  const opener = useRef<HTMLElement | null>(null)

  const settle = () => clearTimeout(timer.current)
  const wait = (milliseconds: number, then: () => void) => {
    settle()
    timer.current = window.setTimeout(then, milliseconds)
  }
  useEffect(() => {
    return () => {
      clearTimeout(timer.current)
    }
  }, [])

  const pin = (selection: Selection, point: Point, from: HTMLElement | null) => {
    settle()
    opener.current = from
    setTakeFocus((count) => count + 1)
    // Pinning the preview that is already open leaves it where it is.
    setPanel({ selection, pinned: true, point: panel?.selection === selection ? panel.point : point })
    if (typeof selection === 'number') onYear(selection)
  }
  const go = (year: number) => {
    onYear(year)
    // Keeps its place while stepping, so the buttons don't move away from the pointer.
    setPanel((open) => open && { ...open, selection: year, pinned: true })
  }
  const close = () => {
    settle()
    const wasPinned = panel?.pinned
    owedFocus.current = false
    setPanel(null)
    if (wasPinned) setReturnFocus((count) => count + 1)
  }

  // Focus moves after the panel has gone, because the phone's dialog holds on to it until then.
  const [returnFocus, setReturnFocus] = useState(0)
  const restoreFocus = useEffectEvent(() => restore(opener.current))
  useEffect(() => {
    if (returnFocus > 0) restoreFocus()
  }, [returnFocus])

  // Pinning moves focus into the panel, even from one pinned year to another. The preview never takes it.
  const [takeFocus, setTakeFocus] = useState(0)
  useEffect(() => {
    if (takeFocus === 0) return
    if (shown.current) shown.current.focus({ preventScroll: true })
    else owedFocus.current = true
  }, [takeFocus])

  const onEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'Escape' && panel && mode !== 'phone') close()
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onEscape(event)
    document.addEventListener('keydown', listener)
    return () => {
      document.removeEventListener('keydown', listener)
    }
  }, [])

  return { panel, setPanel, element, wait, settle, pin, go, close }
}

/** Less room than this on either side, and the panel goes below and runs past the bottom of the window. */
const LEAST_ROOM = 240

/**
 * Floats under the pointer's row, or over it when there is more room above, so the row itself stays free to move along.
 * It never rises above the stage, because the axis is there.
 */
export function Popover({ point, children }: { point: Point; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  // Unseen until it is placed, but not `visibility: hidden`, which would refuse the focus that pinning gives it.
  const [place, setPlace] = useState<CSSProperties>({ opacity: 0 })
  useLayoutEffect(() => {
    const stage = box.current!.offsetParent!.getBoundingClientRect()
    // Sizes of the design, in px at 100%, grown with the interface.
    const s = scale()
    const [gap, edge, least, plenty] = [30 * s, 12 * s, LEAST_ROOM * s, 360 * s]
    const below = innerHeight - point.y - gap - edge
    const above = point.y - gap - Math.max(edge, stage.top)
    const left = Math.max(0, Math.min(stage.width - box.current!.offsetWidth, point.x - stage.left - box.current!.offsetWidth / 2))
    setPlace(
      below >= plenty || below >= above || above < least
        ? { left, top: point.y + gap - stage.top, '--room': `${Math.max(least, below)}px` } as CSSProperties
        // Measured from the top, which stays put when zooming changes the height of the lanes.
        : { left, top: point.y - gap - stage.top, transform: 'translateY(-100%)', '--room': `${above}px` } as CSSProperties,
    )
  }, [point])
  return <div ref={box} className="popover" style={place}>{children}</div>
}

/** The phone's sheet covers the page, so it is a real modal: the rest goes inert and Esc closes it. */
export function ModalSheet({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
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
