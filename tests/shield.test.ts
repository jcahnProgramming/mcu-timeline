// What the spoiler shield lets through. Every page draws segments and filming only after these have had them.
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { test } from 'node:test'
import { filmingOf, listSegments, loadCatalog } from '../src/data/queries.ts'
import { miniColumns } from '../src/pages/miniAxis.ts'
import { coveredBy, isHidden, noteOf, partName, shieldFilming, shieldSegment, shieldSegments, type Shield } from '../src/shield/shield.ts'
import { loadSplit } from './fixtures/split-data.ts'

const loaded = await loadSplit(join(import.meta.dirname, '..', 'data'))
const db = loaded.core
const { watchables, recaps } = loadCatalog(db)
const segments = listSegments(db)
const shield = (change: Partial<Shield> = {}): Shield => ({ on: true, watched: new Set(), revealed: new Set(), ...change })

test('nothing about a hidden segment’s story is left in it', () => {
  for (const segment of segments) {
    const shown = JSON.stringify({ ...shieldSegment(segment, shield()), id: '' })
    for (const secret of [segment.name, segment.locator, ...segment.crossovers.map(({ note }) => note)]) {
      if (secret) assert.ok(!shown.includes(JSON.stringify(secret).slice(1, -1)), `${segment.id}: ${secret}`)
    }
    // The note is in the title's file, and only noteOf hands it out.
    const details = loaded.title(segment.titleId)
    assert.equal(noteOf(details, segment, shield()), null, segment.id)
    assert.equal(noteOf(details, segment, shield({ on: false })), details.notes.get(segment.id) ?? null)
    const filming = filmingOf(loaded.title(segment.titleId).filming, segment.id)
    const where = JSON.stringify(shieldFilming(filming, true))
    const secrets = filming.status === 'unknown' ? [filming.note]
      : filming.status === 'known' ? filming.locations.flatMap(({ depicts, note }) => [depicts, note]) : []
    for (const secret of secrets) if (secret) assert.ok(!where.includes(JSON.stringify(secret).slice(1, -1)), `${segment.id}: ${secret}`)
  }
})

test('titles, dates, universes and placement stay, and the name says which part it is', () => {
  const pager = segments.find(({ id }) => id === 'film-captain-marvel-2019/pager')!
  const shown = shieldSegment(pager, shield())
  assert.equal(shown.name, 'Captain Marvel · part 3 of 3')
  for (const field of ['titleName', 'date', 'universeId', 'placement', 'source'] as const) assert.equal(shown[field], pager[field])
  assert.equal(partName(segments.find(({ id }) => id === 'series-loki/s01/e01/tva')!), 'Loki S1 E1 · part 2 of 5')
})

test('off, watched or revealed shows everything, and one reveal shows one thing', () => {
  assert.equal(shieldSegments(segments, shield({ on: false })), segments)
  const [first, second] = segments.filter(({ watchableId }) => watchableId === 'film-captain-marvel-2019')
  assert.equal(shieldSegment(first!, shield({ watched: new Set(['film-captain-marvel-2019']) })), first)
  const revealed = shield({ revealed: new Set([first!.id]) })
  assert.equal(shieldSegment(first!, revealed), first)
  assert.notEqual(shieldSegment(second!, revealed).name, second!.name)
})

test('a recap is hidden until everything entered under it is watched', () => {
  const recap = recaps.find(({ ownerId }) => ownerId === 'series-loki/s01')!
  const episode = watchables.find(({ id }) => id === 'series-loki/s01/e01')!
  const covers = coveredBy(recap, [...watchables, { ...episode, id: 'series-loki/s01/e02' }])
  assert.deepEqual(covers, ['series-loki/s01/e01', 'series-loki/s01/e02'])
  assert.ok(isHidden(shield({ watched: new Set(['series-loki/s01/e01']) }), recap.id, covers))
  assert.ok(!isHidden(shield({ watched: new Set(covers) }), recap.id, covers))
})

test('the small timeline has a column for each year something starts or ends, and marks the gaps', () => {
  const avenger = segments.filter(({ titleId }) => titleId === 'film-captain-america-the-first-avenger-2011')
  assert.deepEqual(miniColumns(avenger), [
    { year: 1942, gap: false }, { year: 1943, gap: false }, { year: 1945, gap: true }, { year: 2011, gap: true },
  ])
})
