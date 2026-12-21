// Measures a built site in a real browser: bytes, time to first draw and memory, on a fast line and on slow 4G with a
// 4× slower CPU. Each view gets a fresh profile, so nothing is cached. Never shipped.
// node tests/fixtures/measure.ts <dist> <label> <busy entry id> <title id> [--runs 3] [--size 150] [--browser <path>]
//
// Uses Edge or Chrome over the DevTools protocol, with nothing to install. The numbers are medians of --runs runs.
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { serve } from './serve.ts'

export const BROWSERS = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
]

/** Lighthouse's slow 4G: 150 ms there and back, 1.6 Mbit/s down, 750 kbit/s up, and a CPU four times slower. */
export const PROFILES = {
  local: null,
  'slow-4g': { latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8, cpu: 4 },
} as const
export type ProfileName = keyof typeof PROFILES

export type Cdp = { send: <T = Record<string, unknown>>(method: string, params?: object) => Promise<T>; on: (event: string, then: (params: any) => void) => void; close: () => void }

export async function connect(url: string): Promise<Cdp> {
  const socket = new WebSocket(url)
  await new Promise((done, fail) => {
    socket.onopen = done
    socket.onerror = fail
  })
  let id = 0
  const waiting = new Map<number, { done: (value: any) => void; fail: (error: Error) => void }>()
  const listeners = new Map<string, ((params: any) => void)[]>()
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(String(data))
    if (message.id !== undefined) {
      const one = waiting.get(message.id)!
      waiting.delete(message.id)
      if (message.error) one.fail(new Error(`${message.error.message}`))
      else one.done(message.result)
    } else for (const then of listeners.get(message.method) ?? []) then(message.params)
  }
  return {
    send: (method, params = {}) => new Promise((done, fail) => {
      waiting.set(++id, { done, fail })
      socket.send(JSON.stringify({ id, method, params }))
    }),
    on: (event, then) => listeners.set(event, [...(listeners.get(event) ?? []), then]),
    close: () => socket.close(),
  }
}

export async function launch(browser: string): Promise<{ page: Cdp; stop: () => Promise<void> }> {
  const profile = mkdtempSync(join(tmpdir(), 'mcu-measure-'))
  const child: ChildProcess = spawn(browser, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-background-networking', '--window-size=1280,900', 'about:blank',
  ], { stdio: 'ignore' })
  const portFile = join(profile, 'DevToolsActivePort')
  for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(100)
  await sleep(200)
  const [port] = readFileSync(portFile, 'utf8').split('\n')
  const targets = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as { type: string; webSocketDebuggerUrl: string }[]
  const page = await connect(targets.find(({ type }) => type === 'page')!.webSocketDebuggerUrl)
  return {
    page,
    stop: async () => {
      page.close()
      child.kill()
      await sleep(500)
      rmSync(profile, { recursive: true, force: true, maxRetries: 5 })
    },
  }
}

/** What has to be on screen for a view to count as drawn. */
export type View = { name: string; path: string; drawn: string; then?: { path: string; drawn: string } }

export type Result = { view: string; profile: ProfileName; bytesAtDraw: number; bytes: number; drawMs: number; heapMb: number; files: Record<string, number> }

const WATCH = (selector: string) => `
  (() => {
    const look = () => {
      if (window.__drawn === undefined && document.querySelector(${JSON.stringify(selector)})) {
        window.__drawn = -1
        requestAnimationFrame(() => setTimeout(() => { window.__drawn = performance.now() }, 0))
      }
    }
    new MutationObserver(look).observe(document, { subtree: true, childList: true })
  })()`

export async function measure(browser: string, origin: string, view: View, profile: ProfileName, size = 100): Promise<Result> {
  const { page, stop } = await launch(browser)
  try {
    const sizes = new Map<string, number>()
    const urls = new Map<string, string>()
    let inFlight = 0
    let lastActivity = Date.now()
    page.on('Network.requestWillBeSent', ({ requestId, request }) => {
      urls.set(requestId, request.url)
      inFlight++
      lastActivity = Date.now()
    })
    page.on('Network.loadingFinished', ({ requestId, encodedDataLength }) => {
      sizes.set(requestId, encodedDataLength)
      inFlight--
      lastActivity = Date.now()
    })
    page.on('Network.loadingFailed', () => {
      inFlight--
      lastActivity = Date.now()
    })
    await page.send('Network.enable')
    await page.send('Page.enable')
    await page.send('Runtime.enable')
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false })
    const conditions = PROFILES[profile]
    if (conditions) {
      await page.send('Network.emulateNetworkConditions', { offline: false, ...conditions })
      await page.send('Emulation.setCPUThrottlingRate', { rate: conditions.cpu })
    }
    const total = () => [...sizes.values()].reduce((sum, one) => sum + one, 0)
    const waitFor = async (selector: string) => {
      for (let waited = 0; waited < 180_000; waited += 100) {
        const { result } = await page.send<{ result: { value: number | undefined } }>('Runtime.evaluate', { expression: 'window.__drawn', returnByValue: true })
        if (typeof result.value === 'number' && result.value > 0) return result.value
        await sleep(100)
      }
      throw new Error(`${selector} never appeared`)
    }
    const settle = async () => {
      while (inFlight > 0 || Date.now() - lastActivity < 2000) await sleep(100)
    }

    // The interface size, as Settings saves it. Set before the page's own scripts run, as a returning visitor's would be.
    if (size !== 100) {
      await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('mcu-timeline:size', '{"version":1,"percent":${size}}')` })
    }
    const { identifier } = await page.send<{ identifier: string }>('Page.addScriptToEvaluateOnNewDocument', { source: WATCH(view.drawn) })
    await page.send('Page.navigate', { url: origin + view.path })
    let drawMs = await waitFor(view.drawn)
    let bytesAtDraw = total()
    await settle()
    if (view.then) {
      // On in the same tab, the way someone clicks through: a second page of the same session.
      await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier })
      await page.send('Runtime.evaluate', {
        expression: `window.__drawn = undefined; window.__start = performance.now(); (${WATCH(view.then.drawn)}); history.pushState(null, '', ${JSON.stringify(view.then.path)}); dispatchEvent(new PopStateEvent('popstate'))`,
      })
      const drawn = await waitFor(view.then.drawn)
      const start = await page.send<{ result: { value: number } }>('Runtime.evaluate', { expression: 'window.__start', returnByValue: true })
      drawMs = drawn - start.result.value
      bytesAtDraw = total()
      await settle()
    }
    await page.send('HeapProfiler.enable')
    await page.send('HeapProfiler.collectGarbage')
    await sleep(300)
    const heap = await page.send<{ usedSize: number; backingStorageSize?: number }>('Runtime.getHeapUsage')
    const files: Record<string, number> = {}
    for (const [id, size] of sizes) {
      // Some browsers report a request without ever saying what it was for. It still counts in the total.
      const url = urls.get(id)
      const path = url ? new URL(url).pathname : '(unnamed)'
      files[path] = (files[path] ?? 0) + size
    }
    return {
      view: view.name, profile, bytesAtDraw, bytes: total(), drawMs: Math.round(drawMs),
      heapMb: Math.round(((heap.usedSize + (heap.backingStorageSize ?? 0)) / 1024 / 1024) * 10) / 10, files,
    }
  } finally {
    await stop()
  }
}

export const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!

if (process.argv[1] && import.meta.filename === resolve(process.argv[1])) {
  const [dist, label, busy, title] = process.argv.slice(2)
  if (!dist || !label || !busy || !title) throw new Error('Usage: node tests/fixtures/measure.ts <dist> <label> <busy entry id> <title id> [--runs 3]')
  const args = process.argv.slice(2)
  const flag = (name: string) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1]! : null)
  const runs = Number(flag('runs') ?? 3)
  const size = Number(flag('size') ?? 100)
  const browser = flag('browser') ?? BROWSERS.find((one) => existsSync(one))
  if (!browser) throw new Error('No Chrome or Edge found. Pass --browser <path>.')
  const port = 4300 + Math.floor(Math.random() * 500)
  const server = await serve({ root: dist, port })
  const views: View[] = [
    { name: 'Timeline', path: '/', drawn: '.calm-row' },
    { name: 'A title page', path: `/title/${title}`, drawn: '.title-head h1' },
    { name: "A busy character's timeline", path: `/compendium/${busy}?tab=timeline`, drawn: '.ent-grid, .spine' },
    { name: 'Compendium home', path: '/compendium', drawn: '.comp-card' },
    { name: 'Timeline, then Compendium', path: '/', drawn: '.calm-row', then: { path: '/compendium', drawn: '.comp-card' } },
  ]
  const rows: Record<string, unknown>[] = []
  for (const profile of Object.keys(PROFILES) as ProfileName[]) {
    for (const view of views) {
      const results: Result[] = []
      for (let i = 0; i < runs; i++) results.push(await measure(browser, server.url, view, profile, size))
      const row = {
        label, view: view.name, profile,
        bytesAtDraw: median(results.map((one) => one.bytesAtDraw)), bytes: median(results.map((one) => one.bytes)),
        drawMs: median(results.map((one) => one.drawMs)), heapMb: median(results.map((one) => one.heapMb)),
        files: results[0]!.files,
      }
      rows.push(row)
      console.error(`${label} · ${profile} · ${view.name}: ${(row.bytesAtDraw / 1024).toFixed(0)} KB at draw, ${(row.bytes / 1024).toFixed(0)} KB settled, ${row.drawMs} ms, ${row.heapMb} MB`)
    }
  }
  console.log(JSON.stringify(rows, null, 2))
  await server.close()
}
