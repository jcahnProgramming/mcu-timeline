// An open page has to survive a deploy. The rest of this is checked in a browser: see "After a deploy" in CLAUDE.md.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { claimReload, filesIn, TRIED_KEY } from '../src/newVersion.ts'

const read = (path: string) => readFileSync(join(import.meta.dirname, '..', path), 'utf8')
const storage = (start: string | null = null) => {
  let value = start
  return { getItem: () => value, setItem: (_: string, next: string) => void (value = next) }
}

test('each reason to reload is used once, so a page can’t reload round and round', () => {
  const tab = storage()
  assert.deepEqual(['a', 'b', 'a', 'b', 'c', 'a'].map((why) => claimReload(tab, why)), [true, true, false, false, true, false])
})

test('with nowhere to remember a reload, there is none', () => {
  const blocked = { getItem: () => null, setItem: () => { throw new Error('blocked') } }
  assert.equal(claimReload(blocked, 'a'), false)
  assert.equal(claimReload(storage('not json'), 'a'), false)
})

test('the file that failed is read from the browser’s message', () => {
  assert.deepEqual(filesIn('Failed to fetch dynamically imported module: https://example.com/assets/SettingsPage-IreaBVZB.js'), ['https://example.com/assets/SettingsPage-IreaBVZB.js'])
  assert.deepEqual(filesIn('error loading dynamically imported module: https://example.com/assets/A-1_b.js'), ['https://example.com/assets/A-1_b.js'])
  assert.deepEqual(filesIn('Unable to preload CSS for /assets/detail-abc.css'), ['/assets/detail-abc.css'])
  assert.deepEqual(filesIn('Importing a module script failed.'), [])
})

test('index.html does the same for the first file, with the same memory, before anything it watches', () => {
  const html = read('index.html')
  assert.ok(html.includes(`'${TRIED_KEY}'`))
  assert.ok(html.indexOf(TRIED_KEY) < html.indexOf('type="module"'))
})

test('the host never tells a browser to keep a file for good: it says so of missing ones too', () => {
  const { headers } = JSON.parse(read('vercel.json')) as { headers: { source: string; headers: { key: string; value: string }[] }[] }
  for (const { source, headers: pairs } of headers) {
    for (const { key, value } of pairs) {
      if (key !== 'Cache-Control') continue
      assert.doesNotMatch(value, /immutable/, source)
      assert.ok(Number(/max-age=(\d+)/.exec(value)![1]) <= 86400, source)
    }
  }
})

test('every kind of file the data is split into has its cache header, and only the manifest is asked for again each time', () => {
  const { headers } = JSON.parse(read('vercel.json')) as { headers: { source: string; headers: { key: string; value: string }[] }[] }
  const cacheOf = (path: string) =>
    headers.filter(({ source }) => new RegExp(`^${source}$`).test(path)).flatMap(({ headers: pairs }) => pairs).find(({ key }) => key === 'Cache-Control')?.value
  const DAY = 'public, max-age=86400, stale-while-revalidate=31536000'
  for (const path of [
    '/data/core.0123456789abcdef.json', '/data/index.0123456789abcdef.json', '/data/t/film-iron-man-2008.0123456789.json',
    '/data/e/character-loki.0123456789.json', '/data/p/place-pinewood-studios.0123456789.json', '/data/images/character-loki.0123456789abcdef.webp',
    '/assets/index-AbCd1234.js',
  ]) {
    assert.equal(cacheOf(path), DAY, path)
  }
  assert.equal(cacheOf('/data/manifest.json'), 'public, max-age=0, must-revalidate')
})

test('a missing data file is asked for again past the cache, and a data-only deploy reloads the page once', () => {
  const db = read('src/data/db.ts')
  for (const kind of ['core', 'index', 'title', 'entry', 'place']) assert.match(db, new RegExp(`${kind}: (?:async )?\\(`), kind)
  // Every fetch of a data file goes through persist, which asks past the browser's cache after a "not found".
  assert.equal((db.match(/fetchJson<\w+File>/g) ?? []).length, (db.match(/persist\(/g) ?? []).length)
  assert.match(db, /claimReload\(sessionStorage, `data \$\{error\.version\}`\)/)
  // Only for something on screen: a file fetched ahead, on a hover, never reloads the page.
  assert.match(db, /error\.outdated && \(shown\.get\(key\) \?\? 0\) > 0/)
})
