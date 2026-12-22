// What the time heist needs from the model: visitors from another year, putting something back, one thing inside another, a
// disputed placement, a date taken from another scene, an event a later title tells of, a gap closed by vanishing, and an
// entry or variant that a title introduces. Each is tried on a copy of the data, outside the repo, so the tests don't depend on what the real data happens to use.
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { DataError, loadDataset } from '../scripts/lib/validate.ts'
import { countCompendium } from '../src/compendium/counts.ts'
import { hrefOf } from '../src/compendium/links.ts'
import { findEntry, listSegments, loadCatalog } from '../src/data/queries.ts'
import { buildTimeline, type Row, type World } from '../src/entity/model.ts'
import { hiddenIn, introducedName, listable, shieldEntry, shownInSegment, type Shield } from '../src/shield/shield.ts'
import {
  AVENGERS, copyData, GAUNTLET, LOKI, LOKI_INTRODUCED, MASTER, MASTER_WHEN, NEW_YORK, NY_APPEARS, NY_CUSTODY, RAID, RAID_EVENTS, ULTRON, writeHeistData,
} from './fixtures/heist-data.ts'
import { castOfAll, loadSplit } from './fixtures/split-data.ts'

const realData = join(import.meta.dirname, '..', 'data')
const temp = mkdtempSync(join(tmpdir(), 'mcu-heist-'))
after(() => {
  rmSync(temp, { recursive: true, force: true })
})

let copies = 0
/** A fresh copy of the real data, with `edits` made: [file, from, to]. */
const copy = (edits: [file: string, from: string, to: string][] = []) => copyData(realData, join(temp, `data-${copies++}`), edits)
const write = (dir: string, file: string, text: string) => writeFileSync(join(dir, file), text)

function problems(dir: string): string {
  try {
    loadDataset(dir)
  } catch (error) {
    assert.ok(error instanceof DataError, String(error))
    return error.message
  }
  return ''
}

const heist = () => writeHeistData(realData, join(temp, `data-${copies++}`))

const dir = heist()
const loaded = await loadSplit(dir)
const { compendium } = loaded
const names = compendium.watchableNames
const segments = listSegments(loaded.core)
const { watchables, universes } = loadCatalog(loaded.core)
const shield = (watched: string[] = [], on = true): Shield => ({ on, watched: new Set(watched), revealed: new Set() })
const timeline = (id: string, with_ = shield([], false)) => {
  const { lives, cast } = loaded.entry(id)
  const world: World = { compendium, lives, cast, segments, watchables, universes, shield: with_ }
  return buildTimeline(loaded.full(id), world)
}
const rowsOf = (model: ReturnType<typeof timeline>): Row[] => [...model.rows, ...model.extras.flatMap(({ rows }) => rows)]

test('the heist fixture is valid data', () => {
  assert.equal(problems(dir), '')
})

// G1
test('travelled_from: a visitor is listed beside themselves, on a row of their own, tagged with the year, and never first', () => {
  const cast = castOfAll(loaded).get(NEW_YORK)!
  const steves = cast.filter(({ id }) => id === 'character-captain-america')
  assert.deepEqual(steves.map(({ travelledFrom }) => travelledFrom), [null, RAID])
  const listed = shownInSegment({ id: NEW_YORK, watchableId: 'film-the-avengers-2012' }, castOfAll(loaded), compendium, shield([], false))
  assert.deepEqual(listed.filter(({ id }) => id === 'character-captain-america').map(({ travelledFrom }) => travelledFrom), [null, RAID])

  const model = timeline('character-captain-america')
  const visits = model.extras.find(({ id }) => id === 'visits')!
  // Endgame's own trips are rows here too; the fixture's is the one into New York.
  const visit = visits.rows.find(({ items }) => items.some(({ segment }) => segment?.id === NEW_YORK))
  assert.equal(visit!.name, 'Steve Rogers, from 2015'.replace('Steve Rogers', model.rows[0]!.name))
  assert.deepEqual(visit!.items.map(({ segment }) => segment!.id), [NEW_YORK])
  assert.ok(visit!.items[0]!.tags.some(({ kind, text }) => kind === 'visit' && text === 'From 2015.'))
  assert.ok(visit!.items.every(({ tags }) => tags.every(({ kind }) => kind !== 'first')))
  // The main row is as it was: one New York mark, his own.
  assert.equal(model.rows[0]!.items.filter(({ segment }) => segment?.id === NEW_YORK).length, 1)
})

// G1 and G2
test('a visiting item is a chain of its own, brought from its year, and returned leaves it with nobody', () => {
  const model = timeline('item-lokis-sceptre')
  const visit = model.extras.find(({ id }) => id === 'visits')!.rows[0]!
  assert.equal(visit.name, `${model.rows[0]!.name}, brought from 2015`)
  const [held, put] = visit.items.filter(({ segment }) => segment !== null)
  assert.ok(held!.tags.some(({ kind, text }) => kind === 'visit' && text === 'Brought from 2015.'))
  assert.equal(held!.label, `${compendium.byId.get('character-captain-america')!.name} (from 2015)`)
  assert.deepEqual([put!.span, put!.label, put!.tags.map(({ kind }) => kind)], ['nobody', 'Put back', ['returned']])
  // Its own chain never sees the visit.
  assert.ok(model.rows[0]!.items.every(({ key }) => !key.includes(' from ')))
})

// G3
test('an item can hold another, shown as inside it', () => {
  const row = timeline('item-tesseract').rows[0]!
  const inside = row.items.find(({ label }) => label === 'Inside the Tesseract accelerator')
  assert.ok(inside, row.items.map(({ label }) => label).join(', '))
  assert.equal(inside.who?.id, 'item-tesseract-accelerator')
})

// G4
test('disputed is its own placement, counted, and needs a note', () => {
  const gauntlet = loaded.core.segmentById.get('film-avengers-age-of-ultron-2015/gauntlet')!
  assert.equal(gauntlet.placement, 'disputed')
  // The fixture's own, and Endgame's dance with Peggy.
  assert.equal(loaded.core.summary.disputed, 2)
  const noNote = copy([[ULTRON, GAUNTLET, GAUNTLET.replace('fan-placed', 'disputed')]])
  const ultron = readFileSync(join(noNote, ULTRON), 'utf8')
  const at = ultron.indexOf('placement: disputed')
  const note = ultron.indexOf('    note: >-', at)
  const end = ultron.indexOf('    facts_source:', note)
  write(noNote, ULTRON, ultron.slice(0, note) + ultron.slice(end))
  assert.match(problems(noNote), /note: is required when placement is "fan-placed" or "disputed"/)
  const order = copy([['titles/film-captain-marvel-2019.yaml', '  placement: official\n  source: { ref: source-disney-plus-timeline', '  placement: disputed\n  source: { ref: source-disney-plus-timeline']])
  assert.match(problems(order), /story_order\.placement/)
})

// The heist's dates
test('same_time_as takes the other scene’s date and precision, and says where it came from', () => {
  const master = loaded.core.segmentById.get(MASTER)!
  const newYork = loaded.core.segmentById.get(NEW_YORK)!
  assert.equal(master.sameTimeAs, NEW_YORK)
  assert.deepEqual(master.date, newYork.date)
  assert.equal(newYork.sameTimeAs, null)
})

test('same_time_as refuses what it can’t inherit', () => {
  const when = (to: string) => MASTER_WHEN.replace('when: { start: 2012, precision: year, as_stated: Spring 2012 }', `when: { same_time_as: ${to} }`)
  assert.match(problems(copy([[AVENGERS, MASTER_WHEN, when('film-the-avengers-2012/nope')]])), /same_time_as: unknown segment "film-the-avengers-2012\/nope"/)
  assert.match(problems(copy([[AVENGERS, MASTER_WHEN, when(MASTER)]])), /same_time_as: is this segment itself/)
  // A chain: New York takes its date from the scene that takes its date from New York.
  const chained = copy([[AVENGERS, MASTER_WHEN, when(NEW_YORK)], [AVENGERS, "    when: { start: 2012, precision: year, as_stated: Spring 2012 }\n    placement: official\n    source: { ref: source-official-timeline-book, locator: pp. 92–97, via: source-wikipedia-mcu-timeline }\n    note: >-\n      This is {the Battle", `    when: { same_time_as: ${MASTER} }\n    placement: official\n    source: { ref: source-official-timeline-book, locator: pp. 92–97, via: source-wikipedia-mcu-timeline }\n    note: >-\n      This is {the Battle`]])
  assert.match(problems(chained), /same_time_as: "film-the-avengers-2012\/master" takes its own date from "film-the-avengers-2012\/new-york"; name that one instead/)
  // Official can't borrow a date that is only fan-placed.
  assert.match(problems(copy([[AVENGERS, MASTER_WHEN, when('film-avengers-age-of-ultron-2015/gauntlet')]])), /placement: can't be "official": its date is "film-avengers-age-of-ultron-2015\/gauntlet"'s, which is fan-placed/)
})

// G5
test('vanishing closes a gap, drawn as vanished, and hidden while either title is unwatched', () => {
  const hawkeye = (with_?: Shield) => rowsOf(timeline('group-avengers', with_)).find(({ key }) => key === 'character-hawkeye')!
  const gap = (row: Row) => row.items.find(({ key }) => key.startsWith(`character-hawkeye ${RAID}`) && key.endsWith('before'))
  assert.equal(gap(hawkeye())?.span, 'vanished')
  assert.equal(gap(hawkeye())?.label, 'Vanished')
  assert.equal(gap(hawkeye(shield(['series-loki/s01/e01'])))?.span, 'hidden')
  assert.equal(gap(hawkeye(shield(['series-loki/s01/e01', 'film-avengers-age-of-ultron-2015'])))?.span, 'vanished')
  // Any part between the blip and the unblip leaves the gap unknown: only the two parts next to each other close it.
  const earlier = rowsOf(timeline('group-avengers')).find(({ key }) => key === 'character-hawkeye')!
  assert.ok(earlier.items.filter(({ key }) => key.endsWith('before') && !key.includes(RAID)).every(({ span }) => span !== 'vanished'))
})

// G6
test('at: an event a later title tells of is drawn at the moment it happened, and hidden by the title that tells it', () => {
  const row = timeline('character-baron-strucker').rows[0]!
  const told = row.items.find(({ told }) => told)!
  assert.equal(told.shape, 'told')
  assert.equal(told.when !== 'undated' && told.when !== 'outside-time' && Math.floor(told.when.from), 2012)
  assert.deepEqual(told.tags.map(({ kind }) => kind), ['becomes'])
  const hidden = timeline('character-baron-strucker', shield(['film-the-avengers-2012'])).rows[0]!.items.find(({ told }) => told)!
  assert.deepEqual([hidden.shape, hidden.tags, hidden.text, hidden.sources], [null, [{ kind: 'hidden', text: null }], [], []])
  // Nothing is drawn at the moment it tells of, in the title that tells it.
  assert.ok(row.items.filter(({ segment, told }) => segment?.id === RAID && !told).every(({ tags }) => tags.every(({ kind }) => kind !== 'becomes')))
  assert.match(problems(copy([[ULTRON, RAID_EVENTS, `${RAID_EVENTS}      - { who: character-baron-strucker, kind: becomes, at: film-captain-america-civil-war-2016/airport, text: Test. }\n`]])), /at: "film-captain-america-civil-war-2016\/airport" comes later than this segment/)
})

// G7
test('a variant two titles introduce is shown once either is watched', () => {
  const variant = compendium.byId.get('character-loki/2012')!
  assert.deepEqual(variant.introducedBy, ['series-loki/s01/e01', 'film-the-avengers-2012'])
  assert.ok(shieldEntry(variant, shield(), names).hidden)
  assert.equal(shieldEntry(variant, shield(), names).name, `A variant from ${introducedName(names, variant.introducedBy)}`)
  assert.ok(!shieldEntry(variant, shield(['film-the-avengers-2012']), names).hidden)
  assert.ok(!shieldEntry(variant, shield(['series-loki/s01/e01']), names).hidden)
  assert.match(problems(copy([[LOKI, LOKI_INTRODUCED, 'introduced_by: [series-loki/s01/e01, none]']])), /introduced_by/)
  assert.match(problems(copy([[LOKI, LOKI_INTRODUCED, 'introduced_by: []']])), /introduced_by/)
  assert.match(problems(copy([[LOKI, LOKI_INTRODUCED, 'introduced_by: [series-loki/s01/e01, film-nope-2099]']])), /introduced_by\[1\]: "film-nope-2099"/)
})

// Decision 7
test('an entry a title introduces is left out of lists, counts, casts and links until it is watched', () => {
  const secret = compendium.byId.get('concept-test-secret')!
  const nothing = shield()
  const ultron = shield(['film-avengers-age-of-ultron-2015'])
  assert.ok(!listable(compendium.entries, nothing).includes(secret))
  assert.ok(listable(compendium.entries, ultron).includes(secret))
  assert.equal(countCompendium(listable(compendium.byId.values(), nothing, compendium)).entries + 1, countCompendium(listable(compendium.byId.values(), ultron, compendium)).entries)
  const shown = shieldEntry(secret, nothing, names)
  assert.equal(shown.name, 'An entry from Avengers: Age of Ultron')
  assert.ok(!JSON.stringify(shown).includes('Test Secret') && !JSON.stringify(shown).includes('Hidden Test'))
  assert.equal(hrefOf(shown), '/compendium')
  assert.deepEqual(hiddenIn(loaded.full('concept-test-secret'), nothing).includes('concept-test-secret'), true)
  // The raid is watched but the entry is still hidden only if the raid is not: watching the raid's film opens both together.
  const raid = shownInSegment({ id: RAID, watchableId: 'film-avengers-age-of-ultron-2015' }, castOfAll(loaded), compendium, shield(['film-avengers-age-of-ultron-2015']))
  assert.ok(raid.some(({ id }) => id === 'concept-test-secret'))
  const off = shownInSegment({ id: RAID, watchableId: 'film-avengers-age-of-ultron-2015' }, castOfAll(loaded), compendium, { ...nothing, revealed: new Set([RAID]) })
  assert.ok(!off.some(({ id }) => id === 'concept-test-secret'), 'a revealed segment still leaves out an entry nobody may name')
  // A link to it only from text its own title reveals.
  const linked = heist()
  const loki = readFileSync(join(linked, LOKI), 'utf8')
  assert.ok(loki.includes('{a new branch|concept-branch}'))
  write(linked, LOKI, loki.replace('{a new branch|concept-branch}', '{a new branch|concept-branch} and {The Test Secret|concept-test-secret}'))
  assert.match(problems(linked), /links to "concept-test-secret", whose name stays hidden until film-avengers-age-of-ultron-2015 is watched/)
})

test('travelled_from, returned and holders refuse what can’t be', () => {
  const twice = copy([[AVENGERS, NY_APPEARS, `${NY_APPEARS}      - { id: character-captain-america, type: guest }\n`]])
  assert.match(problems(twice), /"character-captain-america" is listed twice; if one of them is visiting from another year, give it "travelled_from"/)
  const self = copy([[AVENGERS, NY_APPEARS, `${NY_APPEARS}      - { id: character-captain-america, type: guest, travelled_from: ${NEW_YORK} }\n`]])
  assert.match(problems(self), /travelled_from: is this segment itself/)
  const nowhere = copy([[AVENGERS, NY_APPEARS, `${NY_APPEARS}      - { id: character-captain-america, type: guest, travelled_from: film-nope-2099/main }\n`]])
  assert.match(problems(nowhere), /travelled_from: unknown segment "film-nope-2099\/main"/)
  const notThere = copy([[AVENGERS, NY_APPEARS, `${NY_APPEARS}      - { id: character-captain-america, type: guest, travelled_from: ${MASTER} }\n`]])
  assert.match(problems(notThere), /"character-captain-america" is not in "film-the-avengers-2012\/master", so it can't have set off from there/)
  const unlisted = copy([[AVENGERS, NY_CUSTODY, `${NY_CUSTODY}      - { item: item-lokis-sceptre, holder: character-captain-america, how: held, travelled_from: { holder: ${RAID} }, text: Test. }\n`]])
  assert.match(problems(unlisted), /visiting from .* is not in this segment; list it under "appears" with the same "travelled_from" first/)
  const itself = copy([[AVENGERS, NY_CUSTODY, `${NY_CUSTODY}      - { item: item-tesseract/616, holder: item-tesseract/616, how: given, from: character-erik-selvig, text: Test. }\n`]])
  assert.match(problems(itself), /is the item itself/)
})

// The /616 change: an entry that gains variants keeps its id and address, and nothing needs an alias.
test('when an entry gains variants, its old id still opens it, the build lists every mention left over, and no alias is needed', () => {
  // Thanos gained his variants with Endgame. A mention left on the entry itself is refused, and the build says which.
  const split = copy()
  const war = join(split, 'titles/film-avengers-infinity-war-2018.yaml')
  const text = readFileSync(war, 'utf8')
  writeFileSync(war, text.replace('{ id: character-thanos/616, type: lead }', '{ id: character-thanos, type: lead }'))
  assert.match(problems(split), /"character-thanos" has variants; name one of them: character-thanos\/616, character-thanos\/2014/)
  writeFileSync(war, text)
  assert.equal(problems(split), '')
  // An alias from the entry's id is refused: the id is still live.
  const aliased = join(split, 'aliases.yaml')
  const before = readFileSync(aliased, 'utf8')
  writeFileSync(aliased, before.replace(/^\[\]\s*$/m, '- { old: character-thanos, new: character-thanos/616, reason: test }\n'))
  assert.match(problems(split), /character-thanos/)
  writeFileSync(aliased, before)
  const found = findEntry(loaded.core, loaded.compendium, 'character-thanos')
  assert.ok(typeof found === 'object' && found.id === 'character-thanos')
  assert.equal(hrefOf(shieldEntry(loaded.compendium.byId.get('character-thanos')!, shield(), loaded.compendium.watchableNames)), '/compendium/character-thanos')
  // Every part before Endgame is the main Thanos's; the one from 2014 is only ever in Endgame.
  const main = loaded.full('character-thanos/616').appearances.map(({ segmentId }) => segmentId)
  assert.ok(main.includes('film-avengers-infinity-war-2018/statesman'))
  const later = loaded.full('character-thanos/2014').appearances.map(({ segmentId }) => segmentId)
  assert.ok(later.length > 0 && later.every((id) => id.startsWith('film-avengers-endgame-2019/')))
})

test('one "after" places a scene against every scene of the other title, both ways round', () => {
  // Endgame's sceptre scene shares its year with all of The Avengers. Following the battle settles it against each of them.
  const ENDGAME = 'titles/film-avengers-endgame-2019.yaml'
  const SCEPTRE = 'how: unknown, after: film-the-avengers-2012/new-york, text: "Hydra'
  assert.equal(problems(copy()), '')
  const loose = problems(copy([[ENDGAME, SCEPTRE, SCEPTRE.replace('after: film-the-avengers-2012/new-york, ', '')]]))
  // One problem for each of The Avengers' four scenes with the sceptre.
  assert.equal(loose.match(/film-the-avengers-2012\.yaml → /g)?.length, 4)
  assert.match(loose, /film-the-avengers-2012\.yaml → segments\[0\]\.custody\[0\]: "item-lokis-sceptre" also changes hands in "film-avengers-endgame-2019\/2012-sceptre"/)
  // Guardians of the Galaxy's Orb follows Endgame's trip to Morag, and that places the trip before the rest of that film too.
  const GUARDIANS = 'titles/film-guardians-of-the-galaxy-2014.yaml'
  const ORB = 'after: film-avengers-endgame-2019/2014-morag, '
  assert.match(problems(copy([[GUARDIANS, ORB, '']])), /"item-power-stone" also changes hands in "film-(avengers-endgame-2019\/2014-morag|guardians-of-the-galaxy-2014\/morag)"/)
})
