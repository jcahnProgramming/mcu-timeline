// Opens every page of a built site in a real browser, with the spoiler shield on and nothing watched, and looks for anything
// the shield hides: in the text, in every attribute, in the tab's title and in the accessibility tree. Never shipped.
// node tests/fixtures/leak-check.ts <dist> [--browser <path>] [--data <data folder>] [--jobs 12] [--list <file for the addresses opened>]
//
// What is hidden is read from the whole database with the old queries (tests/fixtures/whole-db.ts), not from the split
// files, so a piece that carries too much is caught. A hidden string that is also shown somewhere on purpose, such as a
// name that is an entry's own, isn't a secret. Pages are found by following every link from the start pages, tabs included;
// on the timeline every era and year is opened, with every universe shown, and its year panel too.
import { existsSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { BROWSERS, launch, type Cdp } from './measure.ts'
import { serve } from './serve.ts'
import { loadSplit } from './split-data.ts'
import { filmingForSegment, listSegments, loadCatalog, loadCompendium, loadLives, segmentNote, type Entry } from './whole-db.ts'

const args = process.argv.slice(2)
const flag = (name: string) => {
  const at = args.indexOf(`--${name}`)
  return at < 0 ? null : args.splice(at, 2)[1]!
}
const browser = flag('browser') ?? BROWSERS.find((path) => existsSync(path))!
const dataDir = flag('data') ?? join(resolve(import.meta.dirname, '..', '..'), 'data')
const jobs = Number(flag('jobs') ?? 12)
const listFile = flag('list')
const [dist] = args as [string]

/**
 * In the page: the address the router last drew, as path and query, read from React's committed tree, or null if it can't be
 * found. The app shows no address of its own on a page without tabs, so this is what changes between two that look alike.
 */
const ROUTED = `(() => {
  const root = document.getElementById('root')
  const key = root && Object.keys(root).find((name) => name.startsWith('__reactContainer$'))
  let fiber = key ? root[key].stateNode?.current : null
  const stack = fiber ? [fiber] : []
  for (let seen = 0; stack.length > 0 && seen < 5000; seen++) {
    const one = stack.pop()
    const location = one.memoizedProps?.value?.location
    if (location && typeof location.pathname === 'string' && 'search' in location) return location.pathname + location.search
    if (one.sibling) stack.push(one.sibling)
    if (one.child) stack.push(one.child)
  }
  return null
})()`

// What the shield hides with nothing watched, and what is shown anyway.
const { db } = await loadSplit(dataDir)
const plain = (text: string) => text.replace(/\{([^|}]+)\|[^}]+\}/g, '$1').replace(/\s+/g, ' ').trim()
const secrets = new Map<string, string>()
const hide = (text: string | null | undefined, why: string, least = 12) => {
  if (!text) return
  const words = plain(text)
  if (words.length >= least && !secrets.has(words)) secrets.set(words, why)
}
const open: string[] = []
const show = (text: string | null | undefined) => {
  if (text) open.push(plain(text))
}

const catalog = loadCatalog(db)
for (const watchable of catalog.watchables) {
  show(watchable.name)
  show(watchable.titleName)
  show(watchable.episode?.seasonName)
  hide(watchable.note, `${watchable.id}: note`)
  hide(watchable.titleNote, `${watchable.titleId}: note`)
}
for (const universe of catalog.universes) show(universe.name)
for (const recap of catalog.recaps) hide(recap.label, `${recap.id}: label`)
for (const segment of listSegments(db)) {
  hide(segment.name, `${segment.id}: name`)
  hide(segmentNote(db, segment.id), `${segment.id}: note`)
  hide(segment.locator, `${segment.id}: locator`, 8)
  for (const crossover of segment.crossovers) hide(crossover.note, `${segment.id}: crossover note`)
  const filming = filmingForSegment(db, segment.id)
  if (filming?.status === 'unknown') hide(filming.note, `${segment.id}: filming note`)
  if (filming?.status === 'known') {
    for (const location of filming.locations) {
      show(location.place.name)
      hide(location.depicts, `${segment.id}: what ${location.place.id} stood in for`, 8)
      hide(location.note, `${segment.id}: filming note`)
      hide(location.locator, `${segment.id}: filming locator`, 8)
    }
  }
}
// A real place's own name and where it is stay shown, as its page shows them, even when a hidden part cites the same words.
for (const [name, city, region, country] of db.exec('SELECT name, city, region, country FROM places')[0]?.values ?? []) {
  show([city, region, country].filter((part) => part !== name).join(', '))
}
const lives = loadLives(db)
for (const event of lives.events) hide(event.text, `${event.segmentId}: event`)
for (const record of lives.custody) hide(record.text, `${record.segmentId}: custody`)

const compendium = loadCompendium(db)
const entryOf = (entry: Entry, hidden: boolean) => {
  const where = entry.id
  if (hidden) {
    // An entry or variant from a title not watched is hidden whole.
    const what = entry.parentId === null ? 'entry' : 'variant'
    hide(entry.name, `${where}: hidden ${what}'s name`, 4)
    hide(entry.description, `${where}: hidden ${what}'s description`)
    hide(entry.playedBy, `${where}: hidden ${what}'s player`, 4)
    for (const alias of entry.aliases) hide(alias.name, `${where}: hidden ${what}'s alias`, 4)
    for (const chunk of entry.bio) hide(chunk.text, `${where}: hidden ${what}'s story`)
    for (const link of entry.links) hide(link.label, `${where}: hidden ${what}'s link`)
    return
  }
  show(entry.name)
  show(entry.playedBy)
  if (entry.descriptionRevealedBy) hide(entry.description, `${where}: description`)
  else show(entry.description)
  for (const alias of entry.aliases) alias.revealedBy ? hide(alias.name, `${where}: alias`, 4) : show(alias.name)
  for (const chunk of entry.bio) chunk.revealedBy ? hide(chunk.text, `${where}: story`) : show(chunk.text)
  for (const link of entry.links) show(link.label)
}
for (const entry of compendium.entries) {
  // An entry a title introduces is hidden whole, with every variant it has.
  const whole = entry.introducedBy.length > 0
  entryOf(entry, whole)
  for (const variant of entry.variants) entryOf(variant, whole || variant.introducedBy.length > 0)
}
const shown = open.join('\n')
for (const secret of [...secrets.keys()]) if (shown.includes(secret)) secrets.delete(secret)
console.error(`${secrets.size} hidden strings to look for`)

// Everything a page holds: text, every attribute, the tab's title, and the accessibility tree's names, descriptions and values.
const PAGE = `(() => {
  const parts = [document.title]
  const walk = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT)
  for (let node = walk.currentNode; node; node = walk.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) parts.push(node.data)
    else for (const attribute of node.attributes) parts.push(attribute.value)
  }
  return parts.join('\\n').replace(/\\s+/g, ' ')
})()`

type Found = { page: string; secret: string; why: string; where: 'page' | 'accessibility tree' }
// A secret counts where it stands as words of its own: “Clea” is a name, and not the start of “Clear”.
const LETTER = /[\p{L}\p{N}]/u
const holds = (text: string, secret: string) => {
  for (let at = text.indexOf(secret); at >= 0; at = text.indexOf(secret, at + 1)) {
    const before = text[at - 1] ?? ' '
    const after = text[at + secret.length] ?? ' '
    if (!(LETTER.test(secret[0]!) && LETTER.test(before)) && !(LETTER.test(secret.at(-1)!) && LETTER.test(after))) return true
  }
  return false
}
const found: Found[] = []
async function look(page: Cdp, where: string) {
  const { result } = await page.send<{ result: { value: string } }>('Runtime.evaluate', { expression: PAGE, returnByValue: true })
  const { nodes } = await page.send<{ nodes: { name?: { value?: unknown }; description?: { value?: unknown }; value?: { value?: unknown } }[] }>('Accessibility.getFullAXTree')
  const tree = nodes.flatMap(({ name, description, value }) => [name?.value, description?.value, value?.value]).filter((one) => typeof one === 'string').join('\n').replace(/\s+/g, ' ')
  for (const [secret, why] of secrets) {
    if (holds(result.value, secret)) found.push({ page: where, secret, why, where: 'page' })
    else if (holds(tree, secret)) found.push({ page: where, secret, why, where: 'accessibility tree' })
  }
}

const server = await serve({ root: dist, port: 4400 })
const SETS = JSON.stringify(db.exec('SELECT id FROM canon_sets')[0]!.values.flat())

/** One browser with the shield on, nothing watched and every canon set and universe on the timeline. */
async function openBrowser() {
  const { page, stop } = await launch(browser)
  const evaluate = async <T,>(expression: string) =>
    (await page.send<{ result: { value: T } }>('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value
  const out = new Set<string>()
  let lastActivity = Date.now()
  page.on('Network.requestWillBeSent', ({ requestId }) => {
    out.add(requestId)
    lastActivity = Date.now()
  })
  for (const event of ['Network.loadingFinished', 'Network.loadingFailed']) {
    page.on(event, ({ requestId }) => {
      out.delete(requestId)
      lastActivity = Date.now()
    })
  }
  /** Waits until nothing is loading and the page has stopped changing. */
  const settle = async () => {
    let before = -1
    for (const start = Date.now(); Date.now() - start < 20_000; await sleep(50)) {
      const size = await evaluate<number>(`document.querySelector('.state [aria-label^="Loading"], .state-loading, .loading-line') ? -1 : document.documentElement.outerHTML.length`)
      if (size >= 0 && size === before && out.size === 0 && Date.now() - lastActivity > 200) return
      before = size
    }
    unsettled.push(await evaluate<string>('location.pathname + location.search'))
  }
  const go = async (path: string) => {
    const heading = await evaluate<string>(`document.querySelector('h1')?.textContent ?? ''`)
    await evaluate(`history.pushState(null, '', ${JSON.stringify(path)}); dispatchEvent(new PopStateEvent('popstate')); window.scrollTo(0, 0)`)
    // The old page stays up until the new one is ready, so wait for the new one's own open tab. A comic run's page and the
    // page of an entry a title introduces have no tabs at all, and two of them in a row can have the same heading: for those,
    // wait until the router has drawn the new address, which React keeps in the location it last committed (ROUTED).
    if (/^\/(title|compendium)\//.test(path)) {
      for (let i = 0; i < 100; i++) {
        if (await evaluate<boolean>(`(() => {
          const path = ${JSON.stringify(path.split('&')[0])}
          const links = [...document.querySelectorAll('.page-tabs a')]
          if (links.length === 0) {
            const routed = ${ROUTED}
            const heading = document.querySelector('h1')?.textContent ?? ''
            return heading !== '' && (routed === null ? heading !== ${JSON.stringify(heading)} : routed === ${JSON.stringify(path)})
          }
          const own = links.find((a) => a.getAttribute('href') === path) ?? links.find((a) => a.getAttribute('href') === path.split('?')[0])
          return own?.getAttribute('aria-current') === 'page'
        })()`)) break
        if (i === 99) noTab.push(path)
        await sleep(20)
      }
    } else await sleep(100)
    await settle()
  }
  for (const domain of ['Network', 'Page', 'Runtime', 'Accessibility']) await page.send(`${domain}.enable`)
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  await page.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `if (!sessionStorage.getItem('leak-check')) { sessionStorage.setItem('leak-check', '1'); localStorage.setItem('mcu-timeline:timeline', JSON.stringify({ version: 2, universes: 'all', sets: ${SETS}, everything: false })); localStorage.setItem('mcu-timeline:preferences', JSON.stringify({ version: 1, shield: true, hideWatched: false })) }`,
  })
  await page.send('Page.navigate', { url: server.url + '/' })
  for (let i = 0; i < 200 && !(await evaluate<boolean>(`!!document.querySelector('.calm-row, .calm-year')`)); i++) await sleep(100)
  await settle()
  if (!(await evaluate<boolean>(`JSON.parse(localStorage.getItem('mcu-timeline:preferences')).shield === true`))) throw new Error('The shield is off')
  return { page, stop, evaluate, settle, go }
}
type Tab = Awaited<ReturnType<typeof openBrowser>>
const unsettled: string[] = []
const noTab: string[] = []
let looked = 0
let pages = 0

/** The timeline: every era, every year in it, and its year panel. Then the full timeline, every label at once. */
async function timelines({ page, evaluate, settle }: Tab) {
  const eras = await evaluate<number>(`document.querySelectorAll('.era-tabs button').length`)
  for (let era = 0; era < eras; era++) {
    await evaluate(`document.querySelectorAll('.era-tabs button')[${era}]?.click()`)
    await settle()
    const years = await evaluate<number>(`document.querySelectorAll('button.calm-year').length`)
    for (let year = 0; year < years; year++) {
      await evaluate(`document.querySelectorAll('button.calm-year')[${year}]?.click()`)
      await settle()
      await look(page, `/ era ${era + 1}, year ${year + 1}`)
      // The open year's button opens its panel.
      await evaluate(`document.querySelector('button.calm-year-open')?.click()`)
      await settle()
      await look(page, `/ era ${era + 1}, year ${year + 1}, its panel`)
      await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
      await settle()
      looked += 2
    }
  }
  console.error(`timeline: ${eras} eras, ${looked} views`)

  // The full timeline, every label at once.
  await evaluate(`localStorage.setItem('mcu-timeline:timeline', JSON.stringify({ version: 1, universes: 'all', everything: true }))`)
  await page.send('Page.navigate', { url: server.url + '/' })
  for (let i = 0; i < 200 && !(await evaluate<boolean>(`!!document.querySelector('.stage')`)); i++) await sleep(100)
  await settle()
  await look(page, '/ everything view')
}

// Every page a link leads to, from the start pages, with every tab. All the browsers take from one queue.
// The Compendium with every canon set, so entries only the Spider-Verse, tie-ins or comics have are reached too.
const queue = ['/compendium', '/compendium?canon=all', '/', '/checklist', '/build', '/settings', '/changelog', '/proof',
  // No link leads to an entry a title introduces while that title is unwatched, so its page is opened by its address.
  ...compendium.entries.filter(({ introducedBy }) => introducedBy.length > 0).map(({ id }) => `/compendium/${id}`),
  // Nor to a variant's own page while it is hidden, but its address still works for someone who has it.
  ...compendium.entries.flatMap(({ variants }) => variants).filter(({ promoted, introducedBy }) => promoted && introducedBy.length > 0)
    .map(({ id }) => `/compendium/${id}`)]
const seen = new Set(queue)
let busy = 0
async function crawl({ page, evaluate, settle, go }: Tab) {
  while (queue.length > 0 || busy > 0) {
    const path = queue.shift()
    if (path === undefined) {
      await sleep(50)
      continue
    }
    busy++
    try {
      await go(path)
      if (path.split('?')[0] === '/compendium') {
        // Draws every batch of the list. Each one not drawn yet is scrolled to in turn, since scrolling by a fixed step can
        // pass one before it draws.
        for (let i = 0; i < 400; i++) {
          const left = await evaluate<number>(`document.querySelector('[data-chunk]')?.scrollIntoView(), document.querySelectorAll('[data-chunk]').length`)
          await sleep(30)
          if (left === 0) break
        }
        await settle()
      }
      await look(page, path)
      const links = await evaluate<string[]>(`[...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href'))`)
      for (const link of links) {
        if (!link.startsWith('/') || link.startsWith('//') || link.startsWith('/data/') || link.startsWith('/assets/')) continue
        const next = link.split('#')[0]!
        if (!seen.has(next)) {
          seen.add(next)
          queue.push(next)
        }
      }
      if (++pages % 200 === 0) console.error(`  ${pages} pages, ${queue.length} to go`)
    } finally {
      busy--
    }
  }
}

const tabs = await Promise.all(Array.from({ length: jobs }, openBrowser))
try {
  await Promise.all(tabs.map((tab, i) => (i === 0 ? timelines(tab) : crawl(tab))))
  if (listFile) writeFileSync(listFile, [...seen].sort().join('\n') + '\n')
  // Every title, entry and place has a page, and a link that leads there. One that was never opened wasn't checked.
  const titles = db.exec('SELECT id FROM titles')[0]!.values.flat().map((id) => `/title/${id}`)
  const missed = [...titles, ...compendium.entries.map((entry) => `/compendium/${entry.id}`), ...db.exec('SELECT id FROM places')[0]!.values.flat().map((id) => `/place/${id}`)].filter((path) => !seen.has(path))
  console.log(`${pages} pages, ${looked} timeline views and the everything view; ${secrets.size} hidden strings looked for`)
  console.log(`never opened: ${missed.length}; never settled: ${unsettled.length}; tab never opened: ${noTab.length}`)
  for (const path of [...missed, ...unsettled, ...noTab].slice(0, 30)) console.log(`  ${path}`)
  if (found.length === 0) console.log('nothing hidden was found')
  for (const one of found.slice(0, 50)) console.log(`LEAK ${one.page} (${one.where}): ${one.why}: “${one.secret.slice(0, 80)}”`)
  process.exitCode = found.length + missed.length + unsettled.length === 0 ? 0 : 1
} finally {
  await Promise.all(tabs.map((tab) => tab.stop()))
  await server.close()
}
