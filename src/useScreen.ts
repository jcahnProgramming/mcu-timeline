import { useSyncExternalStore } from 'react'
import { onResize, scale, type Screen } from './size.ts'

export type { Screen } from './size.ts'

/** The same three sizes as the CSS: from the window's width at the interface size chosen, set on <html> by size.ts. */
export const useScreen = (): Screen =>
  useSyncExternalStore(onResize, () => (document.documentElement.dataset['screen'] as Screen | undefined) ?? 'desktop')

/** How many px a px of the design is now, for code that lays things out in px. Draws again when the size changes. */
export const useScale = (): number => useSyncExternalStore(onResize, scale)
