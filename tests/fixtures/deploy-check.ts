// Opens the site in a real browser while a deploy replaces it, and while its data files are missing for a moment. Never shipped.
// node tests/fixtures/deploy-check.ts <version A> <version B, app and data> <version B, data only> [<0.8.1 build>] [--browser <path>]
// ONLY=<words> runs the cases whose names have them, and LOG=1 prints what the server was asked for.
//
// Version B differs from A in Loki's story ("Loki (B) grew up…"), his description, Pinewood's note and a filming place in
// The First Avenger ("Tønsberg, Norway (B)"), so every kind of data file has a new name, and in the app's own files.
// Each case gets a fresh profile. A case passes when the page ends up drawn with the right version's words, without the
// failed state, and with at most one reload. Holding back the app's own files too can take one more for each kind of app
// file the browser kept missing (the first file, then a chunk or its styles), as in 0.8.1: each reason is used once.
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
const [a, b, dataOnly, old] = args as [string, string, string, string | undefined]

type Page = { name: string; path: string; a: string; b: string }
const PAGES: Record<string, Page> = {
  core: { name: 'the timeline', path: '/', a: 'Sacred Timeline', b: 'Sacred Timeline' },
  index: { name: 'the Compendium', path: '/compendium', a: 'advanced weapons and tools.', b: 'advanced weapons and tools (B).' },
  title: { name: 'a title’s filming', path: '/title/film-captain-america-the-first-avenger-2011?tab=filming', a: 'Tønsberg, Norway', b: 'Tønsberg, Norway (B)' },
  entry: { name: 'an entry', path: '/compendium/character-loki', a: 'Loki grew up as a prince', b: 'Loki (B) grew up as a prince' },
  place: { name: 'a place', path: '/place/place-pinewood-studios', a: 'same complex.', b: 'same complex (B).' },
}
const FILES: Record<string, string> = { core: '/data/core\\.', index: '/data/index\\.', title: '/data/t/', entry: '/data/e/', place: '/data/p/' }

type Case = { name: string; root: string; next?: string; miss?: RegExp; first: string; then?: Page; want: Page; version: 'a' | 'b'; reloads?: number; hover?: string }
type Outcome = { name: string; ok: boolean; reloads: number; ms: number; failedShown: boolean; headerFirst?: boolean; log: string[]; why?: string }

let port = 4300
async function run(one: Case): Promise<Outcome> {
  const server = await serve({ root: one.root, next: one.next ?? null, port: port++, miss: one.miss ?? null, missFor: 2000 })
  const { page, stop } = await launch(browser)
  let reloads = -1
  page.on('Page.loadEventFired', () => {
    reloads++
  })
  const evaluate = async <T,>(expression: string) =>
    (await page.send<{ result: { value: T } }>('Runtime.evaluate', { expression, returnByValue: true })).result.value
  // Watches, in every document, for the failed state and for an entry's header drawn before its story.
  await page.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `new MutationObserver(() => {
      if (document.querySelector('.state-failed')) window.__failed = true
      if (window.__header === undefined && document.querySelector('.entry-intro h1')) window.__header = !document.body.innerText.includes('grew up as a prince')
    }).observe(document, { subtree: true, childList: true, characterData: true })`,
  })
  await page.send('Page.enable')
  await page.send('Runtime.enable')
  try {
    await page.send('Page.navigate', { url: server.url + one.first })
    const has = (text: string) => evaluate<boolean>(`document.body?.textContent.includes(${JSON.stringify(text)}) ?? false`)
    const start = Date.now()
    if (one.then) {
      for (let i = 0; i < 300 && !(await evaluate<boolean>(`!!document.querySelector('.calm-row, .comp-card, h1')`)); i++) await sleep(100)
      await sleep(1500)
      await fetch(`${server.url}/__switch`)
      await evaluate(`history.pushState(null, '', ${JSON.stringify(one.then.path)}); dispatchEvent(new PopStateEvent('popstate'))`)
    }
    if (one.hover) {
      // The pointer goes over a link whose file the deploy took away. That fetch must fail quietly, with no reload.
      for (let i = 0; i < 300 && !(await evaluate<boolean>(`!!document.querySelector(${JSON.stringify(one.hover)})`)); i++) await sleep(100)
      await sleep(1000)
      await fetch(`${server.url}/__switch`)
      await evaluate(`document.querySelector(${JSON.stringify(one.hover)}).dispatchEvent(new PointerEvent('pointerover', { bubbles: true }))`)
      await sleep(3000)
    }
    const want = one.want[one.version]
    const other = one.version === 'a' ? one.want.b : one.want.a
    let ok = false
    for (let waited = 0; waited < 20_000; waited += 100) {
      if ((await has(want)) && (want === other || !(await has(other)) || want.includes(other))) {
        ok = one.version === 'b' || !(await has('(B)'))
        if (ok) break
      }
      await sleep(100)
    }
    const failedShown = (await evaluate<boolean | undefined>('window.__failed')) === true
    const headerFirst = await evaluate<boolean | undefined>('window.__header')
    const outcome: Outcome = { name: one.name, ok: ok && reloads <= (one.reloads ?? 1), reloads, ms: Date.now() - start, failedShown, log: server.log }
    if (one.want === PAGES.entry && one.miss && !one.next) outcome.headerFirst = headerFirst === true
    if (!ok) outcome.why = `never showed “${want}”${process.env.LOG ? `; it shows:\n${(await evaluate<string>('location.href + "\\n" + document.body?.innerText')).slice(0, 1500)}` : ''}`
    else if (reloads > (one.reloads ?? 1)) outcome.why = `reloaded ${reloads} times`
    return outcome
  } finally {
    await stop()
    await server.close()
  }
}

const cases: Case[] = []
for (const [kind, want] of Object.entries(PAGES)) {
  // Nothing deployed, the file this page needs answers 404 for two seconds: it is asked for again past the cache.
  cases.push({ name: `${want.name}, its ${kind} file missing for 2 s`, root: a, miss: new RegExp(`^${FILES[kind]}`), first: want.path, want, version: 'a' })
}
for (const kind of ['index', 'title', 'entry', 'place']) {
  const want = PAGES[kind]!
  cases.push({ name: `deploy of app and data, then ${want.name}`, root: a, next: b, first: '/', then: want, want, version: 'b' })
  cases.push({ name: `deploy of data alone, then ${want.name}`, root: a, next: dataOnly, first: '/', then: want, want, version: 'b' })
  cases.push({
    name: `deploy of app and data, new files missing for 2 s, then ${want.name}`, root: a, next: b,
    miss: /^\/(data\/(core\.|index\.|t\/|e\/|p\/)|assets\/)/, first: '/', then: want, want, version: 'b', reloads: 3,
  })
  cases.push({
    name: `deploy of data alone, new data missing for 2 s, then ${want.name}`, root: a, next: dataOnly,
    miss: /^\/data\/(core\.|index\.|t\/|e\/|p\/)/, first: '/', then: want, want, version: 'b',
  })
}
cases.push({
  name: 'deploy of data alone, then the pointer on an entry whose file is gone', root: a, next: dataOnly, first: '/compendium',
  hover: 'a[href="/compendium/group-aim"]', want: PAGES.index!, version: 'a', reloads: 0,
})
if (old) {
  for (const kind of ['index', 'entry']) {
    const want = PAGES[kind]!
    cases.push({ name: `a 0.8.1 tab, deploy of 0.9.0, then ${want.name}`, root: old, next: b, first: '/', then: want, want, version: 'b' })
  }
}

let failed = 0
const chosen = cases.filter(({ name }) => name.includes(process.env.ONLY ?? ''))
for (const one of chosen) {
  const outcome = await run(one)
  if (!outcome.ok || outcome.failedShown || outcome.headerFirst === false) failed++
  const misses = outcome.log.filter((line) => line.includes('404'))
  const retried = outcome.log.filter((line) => line.startsWith('no-cache') && line.includes('/data/'))
  console.log(
    `${outcome.ok && !outcome.failedShown && outcome.headerFirst !== false ? 'ok  ' : 'FAIL'} ${outcome.name}: ${outcome.ms} ms, ` +
      `${outcome.reloads} reload${outcome.reloads === 1 ? '' : 's'}, ${misses.length} not found, ${retried.length} asked past the cache` +
      `${outcome.failedShown ? ', showed the failed state' : ''}${outcome.headerFirst === undefined ? '' : outcome.headerFirst ? ', header drawn while its file waited' : ', header waited for its file'}` +
      `${outcome.why ? ` (${outcome.why})` : ''}`,
  )
  if (process.env.LOG) for (const line of outcome.log) console.log(`       ${line}`)
}
console.log(failed === 0 ? `all ${chosen.length} passed` : `${failed} of ${chosen.length} failed`)
process.exit(failed === 0 ? 0 : 1)
