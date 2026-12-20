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
