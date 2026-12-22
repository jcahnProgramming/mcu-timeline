// The interface size, chosen in Settings: one number that scales everything, by setting the root font size. All lengths in
// the CSS are in rem, and code that lays things out in px multiplies by `scale()`.
//
// 100% is the design as drawn, and the largest size: the others only make things smaller, to fit more. Settings previews a
// size and puts it on only when Apply is pressed.
//
// The screen sizes the CSS and useScreen go by are worked out here too, from the width the interface has: at 70% a 640 px
// window holds what a 914 px one holds at 100%, so it gets the tablet layout. The browser's own text size counts as well. They are attributes on <html>,
// because a media query can't know the size: data-screen is phone (up to 640), tablet (up to 1,023) or desktop, data-narrow
// is up to 820, data-huge is from 1,800, and data-tight (up to 344) and data-tighter (up to 280) are phones held at a
// large size, where the masthead has to give room.
//
// The inline script in index.html does the same before the first paint, so it repeats the key, the sizes and the widths.
// tests/size.test.ts runs it and fails if the two disagree.
import { createSaved, UnreadableError, type SavedStorage } from './saved.ts'

/** A length of the design, in px at 100%, as rem: it follows the interface size. */
export const rem = (px: number) => `${px / 16}rem`
/** A square of that size, for an icon's style. Its width and height attributes are what it falls back to. */
export const square = (px: number) => ({ width: rem(px), height: rem(px) })

export const SIZE_KEY = 'mcu-timeline:size'
export const SIZE_VERSION = 2
/**
 * Percent of the browser's own text size, which is 16 px unless someone changed it. In steps of 5, so that the sizes
 * 0.9.1 could save at or below 100% (85 and 90) are kept as they were.
 */
export const SIZES = [70, 75, 80, 85, 90, 95, 100] as const
export type SizePercent = (typeof SIZES)[number]
export const DEFAULT_SIZE: SizePercent = 100

export type SizeSetting = { percent: SizePercent }

export function parseSize({ percent }: Record<string, unknown>): SizeSetting {
  const known = SIZES.find((one) => one === percent)
  if (known === undefined) throw new UnreadableError(`the size in it, ${JSON.stringify(percent)}, isn’t one of ${SIZES.join(', ')}`)
  return { percent: known }
}

/** Version 1 (0.9.1) went up to 150%. Anything above the default comes down to it; 85 and 90 stay. */
export const SIZE_UPGRADES = {
  1: ({ percent, ...rest }: Record<string, unknown>) => ({ ...rest, percent: typeof percent === 'number' && percent > DEFAULT_SIZE ? DEFAULT_SIZE : percent }),
}

export const createSize = (storage: () => SavedStorage) =>
  createSaved({ key: SIZE_KEY, version: SIZE_VERSION, empty: { percent: DEFAULT_SIZE }, parse: parseSize, storage, upgrade: SIZE_UPGRADES, setting: true })

/**
 * The smallest text the browser will draw, in px, when someone has set a minimum in its own settings: text the app makes
 * smaller than that stays that size. Null when there is no such limit.
 */
export function browserMinimumText(): number | null {
  if (typeof document === 'undefined') return null
  const probe = document.createElement('span')
  probe.style.cssText = 'position:absolute;visibility:hidden;font-size:1px'
  document.body.append(probe)
  const size = Number.parseFloat(getComputedStyle(probe).fontSize)
  probe.remove()
  return size > 1 ? Math.round(size) : null
}

/** The widths, at 100%, where the layout changes. The same as before there was a size: layout.css's three sizes. */
export const SCREENS = { phone: 640, tablet: 1023, narrow: 820, huge: 1800, tight: 344, tighter: 280 } as const
export type Screen = 'desktop' | 'tablet' | 'phone'

const measure = () => Number.parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1
let current = typeof document === 'undefined' ? 1 : measure()
/** How many px a px of the design is now: 1 at 100% with the browser's usual text size. */
export const scale = () => current

/** Style properties whose numbers aren't lengths. */
const UNITLESS = new Set(['opacity', 'zIndex', 'flex', 'flexGrow', 'flexShrink', 'fontWeight', 'lineHeight', 'order'])

/**
 * A style laid out in px of the design, in px on screen: every length that is a number is multiplied by the size. For code
 * that places things itself, such as the entity timelines. Strings, such as colours and rem, are left as they are.
 */
export function scaled<T extends object>(style: T, s = scale()): T {
  if (s === 1) return style
  return Object.fromEntries(Object.entries(style).map(([key, value]) => [key, typeof value === 'number' && !UNITLESS.has(key) ? value * s : value])) as T
}

/** Sets the attributes on <html> that stand for the screen size, from the window's width at this interface size. */
export function fitScreen(root = document.documentElement) {
  const width = (innerWidth * 16) / (Number.parseFloat(getComputedStyle(root).fontSize) || 16)
  const screen: Screen = width <= SCREENS.phone ? 'phone' : width <= SCREENS.tablet ? 'tablet' : 'desktop'
  if (root.dataset['screen'] !== screen) root.dataset['screen'] = screen
  root.toggleAttribute('data-narrow', width <= SCREENS.narrow)
  root.toggleAttribute('data-huge', width >= SCREENS.huge)
  root.toggleAttribute('data-tight', width <= SCREENS.tight)
  root.toggleAttribute('data-tighter', width <= SCREENS.tighter)
}

/** Puts a size on the page. 100% leaves the root font size to the browser. */
export function applySize(percent: SizePercent, root = document.documentElement) {
  const fontSize = percent === DEFAULT_SIZE ? '' : `${percent}%`
  if (root.style.fontSize === fontSize) return
  // All at once: nothing eases from the old size to the new one, so nothing is ever drawn half one and half the other.
  root.setAttribute('data-resizing', '')
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      root.removeAttribute('data-resizing')
    })
  })
  root.style.fontSize = fontSize
  current = measure()
  fitScreen(root)
  for (const listener of listeners) listener()
}

const listeners = new Set<() => void>()
/** Calls back whenever the size or the screen size may have changed. */
export function onResize(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
if (typeof window !== 'undefined') {
  addEventListener('resize', () => {
    // The browser's own text size can change too, and with it the root's.
    current = measure()
    fitScreen()
    for (const listener of listeners) listener()
  })
}
