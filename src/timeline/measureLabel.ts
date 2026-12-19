import { useEffect, useState } from 'react'

/** Must match .mark-label and .shape in timeline.css. */
const FONT = "700 12px 'Atkinson Hyperlegible', system-ui, sans-serif"

const widths = new Map<string, number>()
let context: CanvasRenderingContext2D | null = null

/** Width of a label in pixels, without touching the page's layout. */
export function measureLabel(text: string): number {
  const known = widths.get(text)
  if (known !== undefined) return known
  if (!context) {
    context = document.createElement('canvas').getContext('2d')!
    context.font = FONT
  }
  const width = Math.ceil(context.measureText(text).width)
  widths.set(text, width)
  return width
}

/** Becomes true when the label font arrives. Anything measured before that used a stand-in and is forgotten. */
export function useFontsReady(): boolean {
  const [ready, setReady] = useState(() => document.fonts.check(FONT))
  useEffect(() => {
    if (ready) return
    let current = true
    document.fonts.load(FONT).then(
      () => {
        if (!current) return
        widths.clear()
        context = null
        setReady(true)
      },
      () => {
        // The stand-in font stays on screen, so its measurements stay right.
      },
    )
    return () => {
      current = false
    }
  }, [ready])
  return ready
}
