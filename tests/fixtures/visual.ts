// Screenshots of a built site, for a visual pass: every page given, at each width, theme and interface size. Never shipped.
// node tests/fixtures/visual.ts <dist> <out folder> --pages /,/compendium --widths 390,1440 --themes newsprint,midnight --sizes 100,150
//   [--full] [--port 4600] [--browser <path>]
//
// Each picture is named <size>-<theme>-<width>-<page>.png. --full takes the whole page, not only the first screen. A size
// is saved the way Settings saves it, before the page loads. Prints what it finds on each page: a failed state, something
// wider than the screen, a masthead or era tabs that wrap, and console errors.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { BROWSERS, launch } from './measure.ts'
import { serve } from './serve.ts'

const args = process.argv.slice(2)
const flag = (name: string) => {
  const at = args.indexOf(`--${name}`)
  return at < 0 ? null : args.splice(at, 2)[1]!
}
const full = args.includes('--full')
if (full) args.splice(args.indexOf('--full'), 1)
const browser = flag('browser') ?? BROWSERS.find((path) => existsSync(path))!
const list = (name: string, otherwise: string) => (flag(name) ?? otherwise).split(',')
const pages = list('pages', '/')
const widths = list('widths', '390,1440').map(Number)
const themes = list('themes', 'newsprint,midnight')
const sizes = list('sizes', '100')
const port = Number(flag('port') ?? 4600)
const [dist, out] = args as [string, string]
mkdirSync(out, { recursive: true })

/** What is wrong on the page, if anything. */
const LOOK = `(() => {
  const wraps = (selector) => {
    const box = document.querySelector(selector)
    if (!box || !box.offsetParent) return false
    const over = box.scrollWidth > box.clientWidth + 1
    // A grid has its rows on purpose, such as the era tabs on a phone: only spilling out counts.
    if (getComputedStyle(box).display.includes('grid')) return over
    const tops = [...box.children].filter((one) => one.offsetParent).map((one) => Math.round(one.getBoundingClientRect().top))
    return new Set(tops).size > 1 || over
  }
  return {
    failed: !!document.querySelector('.state-failed'),
    overflow: document.documentElement.scrollWidth > innerWidth + 1,
    mastheadWraps: wraps('.masthead-inner') || wraps('.main-nav') || wraps('.masthead-tools'),
    eraTabsWrap: wraps('.era-tabs'),
    rootPx: getComputedStyle(document.documentElement).fontSize,
    screen: document.documentElement.dataset.screen ?? '',
  }
})()`

const server = await serve({ root: dist, port })
let problems = 0
try {
  for (const size of sizes) for (const theme of themes) for (const width of widths) {
    const { page, stop } = await launch(browser)
    try {
      const errors: string[] = []
      page.on('Runtime.exceptionThrown', (event) => errors.push(String(event.exceptionDetails?.exception?.description ?? 'exception').slice(0, 160)))
      page.on('Runtime.consoleAPICalled', (event) => {
        if (event.type === 'error') errors.push(String(event.args?.[0]?.value ?? event.args?.[0]?.description ?? '').slice(0, 160))
      })
      await page.send('Runtime.enable')
      await page.send('Page.enable')
      const phone = width < 640
      await page.send('Emulation.setDeviceMetricsOverride', { width, height: phone ? 844 : 900, deviceScaleFactor: 1, mobile: phone })
      await page.send('Page.addScriptToEvaluateOnNewDocument', {
        source: `localStorage.setItem('mcu-timeline:theme', '${theme}'); localStorage.setItem('mcu-timeline:size', JSON.stringify({ version: 1, percent: ${Number(size)} }))`,
      })
      const evaluate = async <T,>(expression: string) =>
        (await page.send<{ result: { value: T } }>('Runtime.evaluate', { expression, returnByValue: true })).result.value
      for (const path of pages) {
        await page.send('Page.navigate', { url: server.url + path })
        await sleep(1800)
        await evaluate(`document.fonts.ready.then(() => 0)`)
        const found = await evaluate<Record<string, unknown>>(LOOK)
        const name = `${size}-${theme}-${width}-${path.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'home'}.png`
        let clip
        if (full) {
          const { cssContentSize } = await page.send<{ cssContentSize: { width: number; height: number } }>('Page.getLayoutMetrics')
          clip = { x: 0, y: 0, width, height: Math.min(cssContentSize.height, 12000), scale: 1 }
        }
        const { data } = await page.send<{ data: string }>('Page.captureScreenshot', { format: 'png', ...(clip ? { clip, captureBeyondViewport: true } : {}) })
        writeFileSync(join(out, name), Buffer.from(data, 'base64'))
        const bad = found['failed'] || found['overflow'] || found['mastheadWraps'] || found['eraTabsWrap'] || errors.length > 0
        if (bad) problems++
        console.log(`${bad ? 'PROBLEM' : 'ok     '} ${name} ${JSON.stringify(found)}${errors.length ? ` errors: ${errors.join(' | ')}` : ''}`)
        errors.length = 0
      }
    } finally {
      await stop()
    }
  }
} finally {
  await server.close()
}
console.log(problems === 0 ? 'no problems found' : `${problems} pictures with problems`)
