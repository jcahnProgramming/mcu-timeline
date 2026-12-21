// Measures every target a finger or pointer can hit, on every page given, and lists those under 44 × 44 px. Never shipped.
// node tests/fixtures/targets.ts <dist> --pages /,/settings --widths 390,1440 --sizes 70 [--open-year] [--port 4620] [--browser <path>]
//
// A target is a link, button, input, select, summary or anything else focusable, measured as drawn. Left out, as CLAUDE.md
// allows: a link inside a sentence, and a checkbox or radio whose label is the target (the label is measured instead).
// Also left out: what can't be seen or hit, such as text only for screen readers until it has the focus. --open-year opens
// the year panel on the timeline first, so its targets are measured too.
import { existsSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { BROWSERS, launch } from './measure.ts'
import { serve } from './serve.ts'

const args = process.argv.slice(2)
const flag = (name: string) => {
  const at = args.indexOf(`--${name}`)
  return at < 0 ? null : args.splice(at, 2)[1]!
}
const openYear = args.includes('--open-year')
if (openYear) args.splice(args.indexOf('--open-year'), 1)
const browser = flag('browser') ?? BROWSERS.find((path) => existsSync(path))!
const list = (name: string, otherwise: string) => (flag(name) ?? otherwise).split(',')
const pages = list('pages', '/')
const widths = list('widths', '390,1440').map(Number)
const sizes = list('sizes', '70').map(Number)
const port = Number(flag('port') ?? 4620)
const [dist] = args as [string]

const MEASURE = `(() => {
  const small = []
  let counted = 0
  const targets = document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"]), [role="button"], [role="slider"], label:has(input[type=checkbox], input[type=radio])')
  for (const one of targets) {
    const style = getComputedStyle(one)
    if (style.visibility === 'hidden' || style.display === 'none' || one.closest('[inert], [hidden]')) continue
    const box = one.getBoundingClientRect()
    if (box.width === 0 || box.height === 0) continue
    // Only for screen readers until focused.
    if (one.matches('.sr:not(:focus)')) continue
    if (one.tagName === 'A' && style.display === 'inline') continue
    if (one.matches('input[type=checkbox], input[type=radio]') && one.closest('label')) continue
    counted++
    if (box.width < 43.5 || box.height < 43.5) {
      small.push({ what: one.tagName.toLowerCase() + (one.className && typeof one.className === 'string' ? '.' + one.className.trim().split(/\\s+/).join('.') : ''), text: (one.getAttribute('aria-label') || one.textContent || '').trim().slice(0, 40), size: Math.round(box.width * 10) / 10 + ' × ' + Math.round(box.height * 10) / 10 })
    }
  }
  return { counted, small }
})()`

const server = await serve({ root: dist, port })
let found = 0
let counted = 0
try {
  for (const size of sizes) for (const width of widths) {
    const { page, stop } = await launch(browser)
    try {
      await page.send('Runtime.enable')
      await page.send('Page.enable')
      const phone = width < 640
      await page.send('Emulation.setDeviceMetricsOverride', { width, height: phone ? 844 : 900, deviceScaleFactor: 1, mobile: phone })
      await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('mcu-timeline:size', JSON.stringify({ version: 1, percent: ${size} }))` })
      const evaluate = async <T,>(expression: string) =>
        (await page.send<{ result: { value: T } }>('Runtime.evaluate', { expression, returnByValue: true })).result.value
      for (const path of pages) {
        await page.send('Page.navigate', { url: server.url + path })
        await sleep(1800)
        const views: [string, string | null][] = [[path, null]]
        if (openYear && path === '/') views.push([`${path} with the year panel open`, `document.querySelector('button.calm-year-open, .calm-years button')?.click()`])
        for (const [name, action] of views) {
          if (action) {
            await evaluate(action)
            await sleep(800)
          }
          const { counted: here, small } = await evaluate<{ counted: number; small: { what: string; text: string; size: string }[] }>(MEASURE)
          counted += here
          found += small.length
          console.log(`${small.length === 0 ? 'ok   ' : 'SMALL'} ${size}% ${width} px ${name}: ${here} targets${small.length ? `, ${small.length} under 44 px` : ''}`)
          for (const one of small) console.log(`        ${one.size}  ${one.what}  “${one.text}”`)
        }
      }
    } finally {
      await stop()
    }
  }
} finally {
  await server.close()
}
console.log(found === 0 ? `all ${counted} targets measured are 44 × 44 px or more` : `${found} targets under 44 px, of ${counted}`)
process.exitCode = found === 0 ? 0 : 1
