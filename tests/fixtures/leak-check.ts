// Opens every page of a built site in a real browser, with the spoiler shield on and nothing watched, and looks for anything
// the shield hides: in the text, in every attribute, in the tab's title and in the accessibility tree. Never shipped.
// node tests/fixtures/leak-check.ts <dist> [--browser <path>] [--data <data folder>]
//
// What is hidden is read from the whole database with the old queries (tests/fixtures/whole-db.ts), not from the split
// files, so a piece that carries too much is caught. A hidden string that is also shown somewhere on purpose, such as a
// name that is an entry's own, isn't a secret. Pages are found by following every link from the start pages, tabs included;
// on the timeline every era and year is opened, with every universe shown, and its year panel too.
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { BROWSERS, launch, type Cdp } from './measure.ts'
import { serve } from './serve.ts'
import { loadSplit } from './split-data.ts'
import { filmingForSegment, listSegments, loadCatalog, loadCompendium, loadLives, type Entry } from './whole-db.ts'

const args = process.argv.slice(2)
const flag = (name: string) => {
  const at = args.indexOf(`--${name}`)
  return at < 0 ? null : args.splice(at, 2)[1]!
}
const browser = flag('browser') ?? BROWSERS.find((path) => existsSync(path))!
const dataDir = flag('data') ?? join(resolve(import.meta.dirname, '..', '..'), 'data')
const [dist] = args as [string]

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
  hide(segment.note, `${segment.id}: note`)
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
const lives = loadLives(db)
for (const event of lives.events) hide(event.text, `${event.segmentId}: event`)
for (const record of lives.custody) hide(record.text, `${record.segmentId}: custody`)

const compendium = loadCompendium(db)
const entryOf = (entry: Entry, hidden: boolean) => {
  const where = entry.id
  if (hidden) {
    // A variant from a title not watched is hidden whole.
    hide(entry.name, `${where}: hidden variant's name`, 4)
    hide(entry.description, `${where}: hidden variant's description`)
    hide(entry.playedBy, `${where}: hidden variant's player`, 4)
    for (const alias of entry.aliases) hide(alias.name, `${where}: hidden variant's alias`, 4)
    for (const chunk of entry.bio) hide(chunk.text, `${where}: hidden variant's story`)
    for (const link of entry.links) hide(link.label, `${where}: hidden variant's link`)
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
  entryOf(entry, false)
  for (const variant of entry.variants) entryOf(variant, variant.introducedBy !== null)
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
const found: Found[] = []
async function look(page: Cdp, where: string) {
  const { result } = await page.send<{ result: { value: string } }>('Runtime.evaluate', { expression: PAGE, returnByValue: true })
  const { nodes } = await page.send<{ nodes: { name?: { value?: unknown }; description?: { value?: unknown }; value?: { value?: unknown } }[] }>('Accessibility.getFullAXTree')
  const tree = nodes.flatMap(({ name, description, value }) => [name?.value, description?.value, value?.value]).filter((one) => typeof one === 'string').join('\n').replace(/\s+/g, ' ')
  for (const [secret, why] of secrets) {
    if (result.value.includes(secret)) found.push({ page: where, secret, why, where: 'page' })
    else if (tree.includes(secret)) found.push({ page: where, secret, why, where: 'accessibility tree' })
  }
}

const server = await serve({ root: dist, port: 4400 })
const { page, stop } = await launch(browser)
const evaluate = async <T,>(expression: string) =>
  (await page.send<{ result: { value: T } }>('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value
/** Waits until nothing is loading: no request out, and no loading state on the page. */
let inFlight = 0
let lastActivity = Date.now()
page.on('Network.requestWillBeSent', () => {
  inFlight++
  lastActivity = Date.now()
})
for (const event of ['Network.loadingFinished', 'Network.loadingFailed']) {
  page.on(event, () => {
    inFlight--
    lastActivity = Date.now()
  })
}
const settle = async () => {
  for (let waited = 0; waited < 20_000; waited += 50) {
    const busy = await evaluate<boolean>(`!!document.querySelector('.state [aria-label^="Loading"], .state-loading, .loading-line')`)
    if (inFlight <= 0 && Date.now() - lastActivity > 250 && !busy) return
    await sleep(50)
  }
  console.error('  still loading after 20 s')
}
const go = async (path: string) => {
  await evaluate(`history.pushState(null, '', ${JSON.stringify(path)}); dispatchEvent(new PopStateEvent('popstate')); window.scrollTo(0, 0)`)
  await sleep(50)
  await settle()
}

try {
  await page.send('Network.enable')
  await page.send('Page.enable')
  await page.send('Runtime.enable')
  await page.send('Accessibility.enable')
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  // Every canon set and universe on the timeline, and the shield on. Nothing is watched in a fresh profile.
  await page.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `if (!sessionStorage.getItem('leak-check')) { sessionStorage.setItem('leak-check', '1'); localStorage.setItem('mcu-timeline:timeline', JSON.stringify({ version: 2, universes: 'all', sets: ${JSON.stringify(db.exec('SELECT id FROM canon_sets')[0]!.values.flat())}, everything: false })); localStorage.setItem('mcu-timeline:preferences', JSON.stringify({ version: 1, shield: true, hideWatched: false })) }`,
  })
  await page.send('Page.navigate', { url: server.url + '/' })
  for (let i = 0; i < 200 && !(await evaluate<boolean>(`!!document.querySelector('.calm-row, .calm-year')`)); i++) await sleep(100)
  await settle()
  if (!(await evaluate<boolean>(`JSON.parse(localStorage.getItem('mcu-timeline:preferences')).shield === true`))) throw new Error('The shield is off')

  // The timeline: every era, every year in it, and its year panel.
  let looked = 0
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

  // Every page a link leads to, from the start pages, with every tab.
  // The Compendium with every canon set, so entries only the Spider-Verse, tie-ins or comics have are reached too.
  const queue = ['/', '/compendium', '/compendium?canon=all', '/checklist', '/build', '/settings', '/changelog', '/proof']
  const seen = new Set(queue)
  let pages = 0
  while (queue.length > 0) {
    const path = queue.shift()!
    await go(path)
    if (path === '/compendium') {
      // Draws every batch of the list.
      for (let i = 0; i < 400; i++) {
        const left = await evaluate<number>(`window.scrollBy(0, 1500), document.querySelectorAll('[data-chunk]').length`)
        await sleep(30)
        if (left === 0) break
      }
      await settle()
    }
    await look(page, path)
    pages++
    const links = await evaluate<string[]>(`[...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href'))`)
    for (const link of links) {
      if (!link.startsWith('/') || link.startsWith('//') || link.startsWith('/data/') || link.startsWith('/assets/')) continue
      const next = link.split('#')[0]!
      if (!seen.has(next)) {
        seen.add(next)
        queue.push(next)
      }
    }
    if (pages % 100 === 0) console.error(`  ${pages} pages, ${queue.length} to go`)
  }

  // The full timeline, every label at once.
  await evaluate(`localStorage.setItem('mcu-timeline:timeline', JSON.stringify({ version: 1, universes: 'all', everything: true }))`)
  await page.send('Page.navigate', { url: server.url + '/' })
  for (let i = 0; i < 200 && !(await evaluate<boolean>(`!!document.querySelector('.stage')`)); i++) await sleep(100)
  await settle()
  await look(page, '/ everything view')

  console.log(`${pages} pages, ${looked} timeline views and the everything view; ${secrets.size} hidden strings looked for`)
  if (found.length === 0) console.log('nothing hidden was found')
  for (const one of found.slice(0, 50)) console.log(`LEAK ${one.page} (${one.where}): ${one.why}: “${one.secret.slice(0, 80)}”`)
  process.exitCode = found.length === 0 ? 0 : 1
} finally {
  await stop()
  await server.close()
}
