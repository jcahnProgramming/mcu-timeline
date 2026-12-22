// The data is split into files the app loads one at a time. These read every query both ways, from the split files and
// from the whole database as it was read up to 0.8.1 (tests/fixtures/whole-db.ts), and check the answers are the same.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { splitDatabase } from '../scripts/lib/split.ts'
import { loadDataset } from '../scripts/lib/validate.ts'
import { countCompendium } from '../src/compendium/counts.ts'
import { search } from '../src/compendium/search.ts'
import { entryFile, placeFile, titleFile } from '../src/data/files.ts'
import { filmingOf, findEntry, findPlace, findTitle, listSegments, listUniverses, loadCatalog, summarizeData } from '../src/data/queries.ts'
import { buildTimeline, type World } from '../src/entity/model.ts'
import { shieldEntry, shieldFullEntry, shownInSegment, type Shield } from '../src/shield/shield.ts'
import { writeBusyData, BUSY_CHARACTER, BUSY_ITEM } from './fixtures/busy-entries.ts'
import { fullScale } from './fixtures/full-scale.ts'
import { writeHeistData } from './fixtures/heist-data.ts'
import { castOfAll, loadSplit, type Loaded } from './fixtures/split-data.ts'
import * as whole from './fixtures/whole-db.ts'

const realData = join(import.meta.dirname, '..', 'data')
const temp = mkdtempSync(join(tmpdir(), 'mcu-split-'))
after(() => {
  rmSync(temp, { recursive: true, force: true })
})
writeBusyData(join(temp, 'data'))

function checkedFirstHand<T>(data: T): T {
  let n = 0
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(walk)
    else if (value && typeof value === 'object') {
      const one = value as Record<string, unknown>
      if (typeof one['ref'] === 'string' && one['via'] === undefined && n++ % 2 === 0) Object.assign(one, { verification: 'first-hand', verified_by: 'Tester', verified_on: '2026-12-20' })
      Object.values(one).forEach(walk)
    }
  }
  walk(data)
  return data
}

const OFF: Shield = { on: false, watched: new Set(), revealed: new Set() }
const ON: Shield = { ...OFF, on: true }

const sets: [name: string, load: () => Promise<Loaded>][] = [
  ['the real data', () => loadSplit(realData)],
  ['the busy fixture', () => loadSplit(join(temp, 'data'))],
  ['the heist fixture', () => loadSplit(writeHeistData(realData, join(temp, 'heist')))],
  ['a made-up tenth of the full scale, from the heist fixture', () => loadSplit(checkedFirstHand(fullScale(loadDataset(writeHeistData(realData, join(temp, 'heist-scale'))), 12, 60, 500)))],
  // Small enough to test, made the way the full-scale one is: copies of every title and entry with other ids. Nothing real is
  // checked first-hand yet, so here every other citation is, to see those fields through the files too.
  ['a made-up tenth of the full scale', () => loadSplit(checkedFirstHand(fullScale(loadDataset(realData), 12, 60, 500)))],
]

for (const [name, load] of sets) {
  const data = await load()
  const { db, core, compendium } = data

  test(`${name}: titles, episodes, segments, universes, recaps and aliases are as the whole database had them`, () => {
    assert.deepEqual(loadCatalog(core), whole.loadCatalog(db))
    assert.deepEqual(listSegments(core), whole.listSegments(db))
    assert.deepEqual(listUniverses(core), whole.listUniverses(db))
    for (const id of core.titles.keys()) assert.deepEqual(listSegments(core, id), whole.listSegments(db, id), id)
    assert.deepEqual(summarizeData(core), whole.summarizeData(db))
  })

  test(`${name}: each segment's note and where it was filmed, and what was filmed at each place`, () => {
    for (const segment of listSegments(core)) {
      assert.deepEqual(filmingOf(data.title(segment.titleId).filming, segment.id), whole.filmingForSegment(db, segment.id), segment.id)
      assert.equal(data.title(segment.titleId).notes.get(segment.id) ?? null, whole.segmentNote(db, segment.id), segment.id)
    }
    for (const id of core.places.keys()) {
      assert.deepEqual(data.place(id).place, whole.placeDetail(db, id), id)
      assert.deepEqual(data.place(id).uses, whole.segmentsFilmedAt(db, id), id)
    }
  })

  test(`${name}: every id finds the same thing, retired ones and missing ones too`, () => {
    const titles = [...core.titles.keys(), ...core.seasons.keys(), ...loadCatalog(core).watchables.map(({ id }) => id), ...core.catalog.aliases.keys(), 'film-nope']
    for (const id of titles) assert.deepEqual(findTitle(core, id), whole.findTitle(db, id), id)
    for (const id of [...core.places.keys(), 'place-nope']) assert.deepEqual(findPlace(core, id), whole.findPlace(db, id), id)
    for (const id of [...compendium.byId.keys(), 'character-nope']) assert.deepEqual(findEntry(core, compendium, id), whole.findEntry(db, id), id)
  })

  const old = whole.loadCompendium(db)

  test(`${name}: every entry and variant, in the same order, with all of it once its file is read`, () => {
    assert.deepEqual(compendium.entries.map(({ id }) => id), old.entries.map(({ id }) => id))
    assert.deepEqual(compendium.watchableNames, old.watchableNames)
    for (const [id, entry] of old.byId) assert.deepEqual(data.full(id), entry, id)
    // The index alone has the card: everything but the story, the links, the actor and the sources.
    for (const [id, entry] of compendium.byId) {
      const { bio: _, links: __, related: ___, playedBy: ____, appearances: _____, variants, source, sourceUrl, locator, via, viaUrl, verification, verifiedBy, verifiedOn, ...card } = old.byId.get(id)!
      const { variants: own, ...mine } = entry
      assert.deepEqual(mine, card, id)
      assert.deepEqual(own.map(({ id }) => id), variants.map(({ id }) => id), id)
    }
  })

  test(`${name}: who is in each segment, for the year panel and title pages`, () => {
    assert.deepEqual(castOfAll(data), old.inSegment)
    const cast = castOfAll(data)
    for (const shield of [OFF, ON]) {
      for (const segment of listSegments(core)) {
        // The cast as it was listed before, from the whole Compendium.
        const before = shownInSegment(segment, old.inSegment, old as never, shield)
        assert.deepEqual(shownInSegment(segment, cast, compendium, shield), before, segment.id)
      }
    }
  })

  test(`${name}: counts and search come out the same`, () => {
    assert.deepEqual(countCompendium(compendium.byId.values()), countCompendium(old.byId.values()))
    const shown = compendium.entries.map((one) => shieldEntry(one, ON, compendium.watchableNames))
    const before = old.entries.map((one) => shieldEntry(one, ON, old.watchableNames))
    for (const query of ['', 'a', 'loki', 'shield', 'the', 'tesseract', 'zz', 'made', 'up']) {
      assert.deepEqual(search(shown, query), search(before, query), query)
    }
  })

  test(`${name}: every entry's timeline, drawn from its own file, is what the whole data drew`, () => {
    const catalog = loadCatalog(core)
    const segments = listSegments(core)
    const lives = whole.loadLives(db)
    const everyone: World['cast'] = new Map([...old.byId].map(([id, entry]) => [id, entry.appearances]))
    const shields = [OFF, ON, ...catalog.watchables.slice(0, 8).map(({ id }) => ({ ...ON, watched: new Set([id]) }))]
    for (const entry of compendium.entries) {
      const own = data.entry(entry.id)
      // Nothing in the file that isn't in the whole data.
      for (const kind of ['events', 'custody', 'locations', 'memberships', 'origins'] as const) {
        for (const record of own.lives[kind]) assert.ok(lives[kind].some((one) => JSON.stringify(one) === JSON.stringify(record)), `${entry.id}: ${kind}`)
      }
      for (const shield of shields) {
        const base = { compendium, segments, watchables: catalog.watchables, universes: catalog.universes, shield }
        const fromFile = buildTimeline(data.full(entry.id), { ...base, lives: own.lives, cast: own.cast })
        const fromWhole = buildTimeline(data.full(entry.id), { ...base, lives, cast: everyone })
        assert.deepEqual(fromFile, fromWhole, `${entry.id}, shield ${shield.on ? [...shield.watched].join() || 'on' : 'off'}`)
      }
      // And the page drawn from it, through the shield.
      assert.deepEqual(shieldFullEntry(data.full(entry.id), ON, compendium.watchableNames).name, shieldEntry(entry, ON, compendium.watchableNames).name)
    }
  })

  test(`${name}: every file is named by what is in it, and every file is listed by the one that leads to it`, () => {
    const named = new Set<string>([data.split.core, data.split.index])
    for (const [id, { h }] of core.titles) named.add(titleFile(id, h))
    for (const [id, { h }] of core.places) named.add(placeFile(id, h))
    for (const [id, h] of compendium.files) named.add(entryFile(id, h))
    assert.deepEqual([...data.split.files.keys()].sort(), [...named].sort())
    assert.deepEqual(splitDatabase(db).files, data.split.files, 'the same database gives the same files')
  })
}

test('the busy fixture is in the busy set', async () => {
  const data = await loadSplit(join(temp, 'data'))
  assert.ok(data.compendium.byId.has(BUSY_CHARACTER) && data.compendium.byId.has(BUSY_ITEM))
})
