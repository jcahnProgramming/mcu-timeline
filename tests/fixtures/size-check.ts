// Applies 70% in Settings the way a person does, with the slider and "Apply size", then opens every kind of page and checks
// that the size holds: after moving around inside the app, and after a hard reload of each page. Never shipped.
// node tests/fixtures/size-check.ts <dist> [--browser <path>] [--size 70]
//
// On each page it reads the root font size and measures one element that is sized in rem, against the same element at 100%,
// so a page that kept its own size, or a stylesheet written in px, shows up as a ratio that isn't the size.
import { existsSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { BROWSERS, launch } from './measure.ts'
import { serve } from './serve.ts'

const args = process.argv.slice(2)
const flag = (name: string) => {
  const at = args.indexOf(`--${name}`)
  return at < 0 ? null : args.splice(at, 2)[1]!
}
const browser = flag('browser') ?? BROWSERS.find((path) => existsSync(path))!
const size = Number(flag('size') ?? 70)
const [dist] = args as [string]

/** Every kind of page, and what to measure on it: something whose size is set in rem. */
const ROUTES: [path: string, measured: string][] = [
  ['/', '.era-tabs button'],
  ['/checklist', 'h1'],
  ['/build', 'h1'],
  ['/compendium', '.comp-search input'],
  ['/compendium/character-loki', 'h1'],
  ['/compendium/character-spider-man?tab=variants', 'h1'],
  ['/title/film-captain-marvel-2019', 'h1'],
  ['/title/comic-amazing-fantasy-1962-15', 'h1'],
  ['/title/comic-series-amazing-fantasy-1962', 'h1'],
  ['/title/series-loki/s01/e01', 'h1'],
  ['/place/place-pinewood-studios', 'h1'],
  ['/settings', 'h1'],
  ['/changelog', 'h1'],
  ['/proof', 'h1'],
]

const server = await serve({ root: dist, port: 4410 })
const { page, stop } = await launch(browser)
const evaluate = async <T,>(expression: string) =>
  (await page.send<{ result: { value: T } }>('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value
const waitFor = async (selector: string) => {
  for (let i = 0; i < 150; i++) {
    if (await evaluate<boolean>(`!!document.querySelector(${JSON.stringify(selector)})`)) return true
    await sleep(100)
  }
  return false
}
const open = async (path: string, selector: string) => {
  await page.send('Page.navigate', { url: server.url + path })
  await sleep(300)
  return waitFor(selector)
}
/** The root's font size in px, and the measured element's height and font size. */
const read = (selector: string) =>
  evaluate<{ root: number; height: number; font: number; saved: string | null }>(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)})
    const style = element && getComputedStyle(element)
    return {
      root: parseFloat(getComputedStyle(document.documentElement).fontSize),
      height: element ? element.getBoundingClientRect().height : 0,
      font: style ? parseFloat(style.fontSize) : 0,
      saved: localStorage.getItem('mcu-timeline:size'),
    }
  })()`)

let failed = 0
const check = (ok: boolean, what: string) => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`)
}

try {
  await page.send('Page.enable')
  await page.send('Runtime.enable')
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false })

  // Everything at 100% first, as the yardstick. A fresh profile has nothing saved.
  const full = new Map<string, { root: number; font: number }>()
  for (const [path, selector] of ROUTES) {
    if (!(await open(path, selector))) throw new Error(`${path}: ${selector} never appeared`)
    full.set(path, await read(selector))
  }
  const browserRoot = full.get('/')!.root

  // Settings: the slider only previews. Nothing changes until "Apply size".
  await open('/settings', '#size-range')
  await evaluate(`(() => {
    const slider = document.querySelector('#size-range')
    const sizes = [70, 75, 80, 85, 90, 95, 100]
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(slider, String(sizes.indexOf(${size})))
    slider.dispatchEvent(new Event('input', { bubbles: true }))
    slider.dispatchEvent(new Event('change', { bubbles: true }))
  })()`)
  await sleep(200)
  const previewed = await read('h1')
  check(previewed.root === browserRoot && previewed.saved === null, `moving the slider changes nothing yet (root ${previewed.root}px)`)
  check(await evaluate<boolean>(`document.querySelector('#size-status')?.textContent.startsWith('Not applied yet') ?? false`), 'Settings says "Not applied yet"')
  await evaluate(`[...document.querySelectorAll('button')].find((one) => one.textContent.trim() === 'Apply size').click()`)
  await sleep(200)
  const applied = await read('h1')
  check(Math.abs(applied.root - (browserRoot * size) / 100) < 0.05, `Apply size puts ${size}% on (root ${applied.root}px)`)
  check(applied.saved === JSON.stringify({ version: 2, percent: size }), `and saves it: ${applied.saved}`)
  check(await evaluate<boolean>(`document.querySelector('#size-status[role="status"]')?.textContent.startsWith('Saved: ${size}%') ?? false`), `Settings says "Saved: ${size}%" in a status`)

  const expected = (browserRoot * size) / 100
  const sized = (path: string, got: { root: number; font: number }, how: string) => {
    const was = full.get(path)!
    const ratio = got.font / was.font
    check(Math.abs(got.root - expected) < 0.05 && Math.abs(ratio - size / 100) < 0.03, `${path}, ${how}: root ${got.root}px, measured ${(ratio * 100).toFixed(1)}%`)
  }

  // Inside the app: links, as a person goes from page to page.
  for (const [path, selector] of ROUTES) {
    await evaluate(`history.pushState(null, '', ${JSON.stringify(path)}); dispatchEvent(new PopStateEvent('popstate'))`)
    await waitFor(selector)
    await sleep(200)
    sized(path, await read(selector), 'reached by a link')
  }
  // A hard reload of each, past the cache.
  for (const [path, selector] of ROUTES) {
    await page.send('Network.enable')
    await page.send('Network.setCacheDisabled', { cacheDisabled: true })
    await open(path, selector)
    await sleep(200)
    sized(path, await read(selector), 'after a hard reload')
  }

  // Reset to default applies and saves 100% the same way.
  await open('/settings', '#size-range')
  await evaluate(`[...document.querySelectorAll('button')].find((one) => one.textContent.trim() === 'Reset to default').click()`)
  await sleep(200)
  const reset = await read('h1')
  check(reset.root === browserRoot && reset.saved === JSON.stringify({ version: 2, percent: 100 }), `Reset to default saves 100% (${reset.saved})`)
} finally {
  await stop()
  await server.close()
}
console.log(failed === 0 ? `\nAll checks passed at ${size}%.` : `\n${failed} check(s) failed.`)
process.exit(failed === 0 ? 0 : 1)
