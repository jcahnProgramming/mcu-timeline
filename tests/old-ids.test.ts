// Every id a release shipped still opens in this one: checklists, share links and addresses people saved key on them.
// tests/fixtures/ids/ holds one file a release, written by tests/fixtures/write-id-snapshot.ts from that release's data.
// Add the new release's file when it ships, and never edit an old one.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { findEntry, findPlace, findTitle, type Lookup } from '../src/data/queries.ts'
import { loadSplit } from './fixtures/split-data.ts'

const loaded = await loadSplit(join(import.meta.dirname, '..', 'data'))
const folder = join(import.meta.dirname, 'fixtures', 'ids')
const snapshots = readdirSync(folder).filter((file) => file.endsWith('.json')).map((file) =>
  JSON.parse(readFileSync(join(folder, file), 'utf8')) as { version: string; titles: string[]; entries: string[]; places: string[] })

const missing = (ids: string[], find: (id: string) => Lookup) => ids.filter((id) => typeof find(id) === 'string')

test('there is a list of the ids of 0.11.1 at least', () => {
  assert.ok(snapshots.some(({ version }) => version === '0.11.1'))
})

for (const { version, titles, entries, places } of snapshots) {
  test(`every title, season and episode of ${version} still opens, through aliases.yaml if it was renamed`, () => {
    assert.deepEqual(missing(titles, (id) => findTitle(loaded.core, id)), [])
  })
  test(`every Compendium entry and variant of ${version} still opens, a variant on its entry's page`, () => {
    assert.deepEqual(missing(entries, (id) => findEntry(loaded.core, loaded.compendium, id)), [])
  })
  test(`every filming place of ${version} still opens`, () => {
    assert.deepEqual(missing(places, (id) => findPlace(loaded.core, id)), [])
  })
}
