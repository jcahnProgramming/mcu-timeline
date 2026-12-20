// Scrolls the Compendium's list from top to bottom in a real browser and records every frame, then times an A–Z jump and a
// search. For the 5,000-entry fixture (tests/fixtures/full-scale.ts). Never shipped.
// node tests/fixtures/scroll-check.ts <dist> [--cpu 4] [--port 4500] [--browser <path>]
//
// Scrolling is a real wheel gesture, 1,200 px a step, as fast as the page lets it, for 90 s at most. A frame is the time between two
// animation frames; over 50 ms is a long one, and over 100 ms is one somebody notices.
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
const cpu = Number(flag('cpu') ?? 1)
const port = Number(flag('port') ?? 4500)
const [dist] = args as [string]

const server = await serve({ root: dist, port })
const { page, stop } = await launch(browser)
const evaluate = async <T,>(expression: string) =>
  (await page.send<{ result: { value: T } }>('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value
const percentile = (values: number[], p: number) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * p))]!
const round = (ms: number) => Math.round(ms * 10) / 10

try {
  await page.send('Page.enable')
  await page.send('Runtime.enable')
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  await page.send('Page.navigate', { url: `${server.url}/compendium` })
  for (let i = 0; i < 300 && !(await evaluate<boolean>(`!!document.querySelector('.comp-card')`)); i++) await sleep(100)
  await sleep(1500)
  if (cpu > 1) await page.send('Emulation.setCPUThrottlingRate', { rate: cpu })
  const cards = await evaluate<number>(`document.querySelectorAll('.comp-card').length`)
  const nodes = await evaluate<number>(`document.getElementsByTagName('*').length`)

  // Every frame while the wheel goes down the whole list.
  await evaluate(`window.__frames = []; (function frame(at) { window.__frames.push(at); requestAnimationFrame(frame) })(performance.now())`)
  const started = Date.now()
  for (let step = 0; step < 2000; step++) {
    await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 700, y: 500, deltaX: 0, deltaY: 1200 })
    await sleep(16)
    if (await evaluate<boolean>(`innerHeight + scrollY >= document.documentElement.scrollHeight - 2`)) break
    if (Date.now() - started > 90_000) break
  }
  const seconds = (Date.now() - started) / 1000
  await sleep(500)
  const stamps = await evaluate<number[]>(`window.__frames`)
  const frames = stamps.slice(1).map((at, i) => at - stamps[i]!)
  const drawn = await evaluate<number>(`document.querySelectorAll('.comp-card').length`)
  const nodesAfter = await evaluate<number>(`document.getElementsByTagName('*').length`)
  const heap = await page.send<{ usedSize: number }>('Runtime.getHeapUsage')

  // To the top, then the letter Z: how long until its cards are drawn.
  await evaluate(`scrollTo(0, 0)`)
  await sleep(500)
  const jump = await evaluate<number>(`new Promise((done) => {
    const start = performance.now()
    const button = [...document.querySelectorAll('.comp-letters button')].reverse().find((one) => !one.disabled && one.textContent !== '#')
    button.click()
    const letter = button.textContent
    const look = () => {
      const heading = document.querySelector('[data-letter="' + letter + '"]')
      // 0.8.1 has no chunks: its heading and cards are in one list.
      const list = heading?.parentElement?.querySelector('.comp-card')
      if (list || performance.now() - start > 5000) requestAnimationFrame(() => setTimeout(() => done(performance.now() - start), 0))
      else requestAnimationFrame(look)
    }
    look()
  })`)
  // A search over every entry: typed as one keystroke, then drawn.
  await evaluate(`scrollTo(0, 0); document.querySelector('.comp-search input').focus(); window.__before = document.querySelectorAll('.comp-card').length`)
  await evaluate(`window.__typed = performance.now()`)
  await page.send('Input.insertText', { text: 'loki' })
  const search = await evaluate<{ ms: number; found: number; field: string }>(`new Promise((done) => {
    const look = () => {
      const now = document.querySelectorAll('.comp-card').length
      const ms = performance.now() - window.__typed
      if (now !== window.__before || ms > 5000) requestAnimationFrame(() => setTimeout(() => done({ ms: performance.now() - window.__typed, found: now, field: document.querySelector('.comp-search input').value }), 0))
      else requestAnimationFrame(look)
    }
    look()
  })`)

  // The same search on a page just opened, as someone who searches first would.
  await page.send('Emulation.setCPUThrottlingRate', { rate: 1 })
  await page.send('Page.navigate', { url: `${server.url}/compendium` })
  for (let i = 0; i < 300 && !(await evaluate<boolean>(`!!document.querySelector('.comp-card')`)); i++) await sleep(100)
  await sleep(1500)
  if (cpu > 1) await page.send('Emulation.setCPUThrottlingRate', { rate: cpu })
  await evaluate(`document.querySelector('.comp-search input').focus(); window.__before = document.querySelectorAll('.comp-card').length; window.__typed = performance.now()`)
  await page.send('Input.insertText', { text: 'loki' })
  const fresh = await evaluate<{ ms: number }>(`new Promise((done) => {
    const look = () => {
      if (document.querySelectorAll('.comp-card').length !== window.__before || performance.now() - window.__typed > 5000) requestAnimationFrame(() => setTimeout(() => done({ ms: performance.now() - window.__typed }), 0))
      else requestAnimationFrame(look)
    }
    look()
  })`)

  const result = {
    cpu, cards: { atFirst: cards, afterScrolling: drawn }, elements: { atFirst: nodes, afterScrolling: nodesAfter },
    scroll: {
      seconds: round(seconds), frames: frames.length, medianMs: round(percentile(frames, 0.5)), p95Ms: round(percentile(frames, 0.95)),
      p99Ms: round(percentile(frames, 0.99)), maxMs: round(Math.max(...frames)), over50: frames.filter((ms) => ms > 50).length,
      over100: frames.filter((ms) => ms > 100).length,
    },
    heapMb: round(heap.usedSize / 1024 / 1024), jumpToLastLetterMs: round(jump), search: { afterScrollingMs: round(search.ms), onAFreshPageMs: round(fresh.ms), cardsDrawn: search.found, typed: search.field },
  }
  console.log(JSON.stringify(result, null, 2))
} finally {
  await stop()
  await server.close()
}
