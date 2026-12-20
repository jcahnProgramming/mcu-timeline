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

/**
 * A label in at most `lines` lines of `width` px, broken only between words. Whatever doesn't fit ends in "…", and so does a
 * single word too long for a line. `size` is the font size, in px of the design: the same font, so widths scale with it.
 * Never breaks inside a word: "Captai / n" can't happen.
 */
export function fitWords(text: string, width: number, lines: number, size = 12): { lines: string[]; cut: boolean } {
  const measure = (words: string) => (measureLabel(words) * size) / 12
  const cutDown = (words: string) => {
    let end = words.length
    while (end > 1 && measure(`${words.slice(0, end).trimEnd()}…`) > width) end--
    return `${words.slice(0, end).trimEnd()}…`
  }
  const words = text.split(/\s+/).filter(Boolean)
  const out: string[] = []
  let i = 0
  while (i < words.length && out.length < lines) {
    let line = words[i]!
    if (measure(line) > width) return { lines: [...out, cutDown(line)], cut: true }
    i++
    while (i < words.length && measure(`${line} ${words[i]}`) <= width) line += ` ${words[i++]}`
    out.push(line)
  }
  if (i < words.length) {
    out[out.length - 1] = cutDown(`${out.at(-1)} ${words[i]}`)
    return { lines: out, cut: true }
  }
  return { lines: out, cut: false }
}
