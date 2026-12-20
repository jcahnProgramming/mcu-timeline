// The year panel brings the Compendium's words and the recaps with it, and none of that is on the screen at first.
import { lazy, useState, type ComponentProps } from 'react'
import { Chunk, fetchAhead } from '../components/Chunk.tsx'

type Panel = typeof import('./YearPanel.tsx').YearPanel
/** Set once it is here. `lazy` would still show its loading state for a moment, and a key pressed then would miss the panel. */
let fetched: Panel | null = null
const fetchPanel = async () => (fetched = (await import('./YearPanel.tsx')).YearPanel)
const LatePanel = lazy(async () => ({ default: await fetchPanel() }))

/** Fetches it once the timeline is drawn and the browser has nothing better to do, so the first year opens at once. */
export function fetchYearPanelSoon(): () => void {
  const fetchQuietly = () => void fetchAhead(fetchPanel)
  if (!('requestIdleCallback' in window)) {
    const timer = setTimeout(fetchQuietly, 500)
    return () => clearTimeout(timer)
  }
  const idle = requestIdleCallback(fetchQuietly, { timeout: 2000 })
  return () => cancelIdleCallback(idle)
}

export function YearPanel(props: ComponentProps<Panel>) {
  const [Panel] = useState(() => fetched ?? LatePanel)
  return <Chunk><Panel {...props} /></Chunk>
}
