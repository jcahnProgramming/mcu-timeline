// What Phase 4's multiverse films need from the model, as docs/proposals/phase-4-multiverse.md recommends it. Each shape is tried
// on a copy of the data, outside the repo (tests/fixtures/multiverse-data.ts). Almost all of it works with the model as it is.
// `through` (change M3) went in in 0.11.5. The test marked "deferred" shows what the build still refuses: `pruned` waits for 0.11.6.
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { DataError, loadDataset } from '../scripts/lib/validate.ts'
import { checkStories } from '../scripts/check-changelog.js'
import { listable, shieldEntry, shownInSegment, type Shield } from '../src/shield/shield.ts'
import { listSegments, loadCatalog } from '../src/data/queries.ts'
import { buildTimeline, type EntityTimeline, type Row, type World } from '../src/entity/model.ts'
import { designationText } from '../src/data/names.ts'
import { laneStyle } from '../src/timeline/lanes.ts'
import { CALM_VIEW, pickableLanes, segmentInView, setsInView, universesInView, withSets } from '../src/timeline/view.ts'
import {
  ARRIVAL, BEYOND, BETWEEN, BOOK, FILM, NOWHERE, HOME, HOME_LIFE, IN_838, MARIA, PEGGY, PETER, SENT_HOME, SPELL, VISITOR, WHAT_IF, WHAT_IF_WORLD, WORLD_838,
  writeMultiverseData,
} from './fixtures/multiverse-data.ts'
import { castOfAll, loadSplit, type Loaded } from './fixtures/split-data.ts'

const realData = join(import.meta.dirname, '..', 'data')
const temp = mkdtempSync(join(tmpdir(), 'mcu-multiverse-'))
after(() => {
  rmSync(temp, { recursive: true, force: true })
})
let copies = 0
const fixture = (options?: { homeFilm?: boolean }) => writeMultiverseData(realData, join(temp, `data-${copies++}`), options)

function problems(dir: string): string {
  try {
    loadDataset(dir)
  } catch (error) {
    assert.ok(error instanceof DataError, String(error))
    return error.message
  }
  return ''
}

const shield = (watched: string[] = [], on = true): Shield => ({ on, watched: new Set(watched), revealed: new Set() })
const OFF = shield([], false)

const open = (loaded: Loaded) => {
  const segments = listSegments(loaded.core)
  const { watchables, universes } = loadCatalog(loaded.core)
  return (id: string, with_ = OFF): EntityTimeline => {
    const { lives, cast } = loaded.entry(id)
    const world: World = { compendium: loaded.compendium, lives, cast, segments, watchables, universes, shield: with_ }
    return buildTimeline(loaded.full(id), world)
  }
}
const rowsOf = (model: EntityTimeline): Row[] => [...model.rows, ...model.extras.flatMap(({ rows }) => rows)]
const rowOf = (model: EntityTimeline, key: string) => rowsOf(model).find((row) => row.key === key)!

const dir = fixture()
const loaded = await loadSplit(dir)
const timeline = open(loaded)
const { compendium } = loaded
const names = compendium.watchableNames

test('the multiverse fixture is valid data, with and without the visitor’s own film', () => {
  assert.equal(problems(dir), '')
  assert.equal(problems(fixture({ homeFilm: true })), '')
})

// a. Visitors from other universes
test('a visitor from another world is his home world’s variant, in the segments of the world he visits', () => {
  const cast = castOfAll(loaded)
  assert.ok(cast.get(ARRIVAL)!.some(({ id, travelledFrom }) => id === VISITOR && travelledFrom === null))
  const visitor = compendium.byId.get(VISITOR)!
  assert.deepEqual(visitor.homes, [HOME])
  // His row is his world's colour, and each of his parts is the colour of the world it is set in: time spent elsewhere shows.
  const row = rowOf(timeline('character-spider-man'), VISITOR)
  assert.deepEqual(row.lane, laneStyle({ id: HOME, name: 'Test visitors’ world' }))
  assert.ok(row.items.every(({ lane }) => lane.code === '616'))
})

test('arriving and being sent home are each a crossing, named for where they go, and nothing else', () => {
  const row = rowOf(timeline('character-spider-man'), VISITOR)
  const crossings = row.items.flatMap(({ tags }) => tags.filter(({ kind }) => kind === 'crosses').map(({ text }) => text))
  assert.deepEqual(crossings, ['Test only. He arrives from his own world. To: Sacred Timeline.', 'Test only. He is sent back to his own world. To: Test visitors’ world.'])
  // Not a visit from another year: there is no segment he set off from yet.
  assert.ok(row.items.every(({ tags }) => tags.every(({ kind }) => kind !== 'visit')))
  // Peter going to another world and back is the same: his part there is the other world's colour.
  const peter = rowOf(timeline('character-spider-man'), PETER).items.find(({ segment }) => segment?.id === IN_838)!
  assert.equal(peter.lane.code, laneStyle({ id: WORLD_838, name: 'Test counterpart world' }).code)
  assert.ok(peter.tags.some(({ kind, text }) => kind === 'crosses' && text!.endsWith('To: Test counterpart world.')))
})

test('a visitor is hidden whole until his film is watched, his name nowhere in the timeline', () => {
  const hidden = shieldEntry(compendium.byId.get(VISITOR)!, shield(), names)
  assert.ok(hidden.hidden)
  assert.equal(hidden.name, 'A variant from Test: Multiverse')
  const unwatched = JSON.stringify(timeline('character-spider-man', shield()))
  assert.ok(!unwatched.includes('Test visiting Spider-Man') && !unwatched.includes('arrives from his own world'))
  const listed = shownInSegment({ id: ARRIVAL, watchableId: FILM }, castOfAll(loaded), compendium, shield())
  assert.ok(!JSON.stringify(listed).includes('Test visiting'))
  assert.ok(!shieldEntry(compendium.byId.get(VISITOR)!, shield([FILM]), names).hidden)
})

// b. Home universes not yet placed
test('a world nobody has placed waits with its canon set, and the visitor is still listed with the MCU', () => {
  const { universes, canonSets } = loadCatalog(loaded.core)
  const ids = (view = CALM_VIEW) => universesInView(universes, setsInView(canonSets, view), view).map(({ id }) => id)
  assert.ok(!ids().includes(HOME), 'a world of a set that is off is not offered at first')
  assert.ok(ids().includes(WORLD_838), 'a world of the MCU is')
  assert.ok(!ids().includes(WHAT_IF_WORLD), 'unless it waits to be asked for')
  const sony = withSets(CALM_VIEW, ['canon-sony-live-action'], universes)
  assert.ok(ids(sony).includes(HOME))
  // Its lane has nothing set in it, and says so; nothing is made up to fill it.
  const lane = pickableLanes(universes, listSegments(loaded.core)).find((one) => one.universes.some(({ id }) => id === HOME))!
  assert.deepEqual(lane.segments, [])
  // Where he is seen is MCU, so the Compendium lists him with the MCU, and his own world's set as well.
  assert.deepEqual(compendium.byId.get(VISITOR)!.canonSets, ['canon-mcu', 'canon-sony-live-action'])
  // And the part he is in stays in view on the MCU timeline.
  const arrival = loaded.core.segmentById.get(ARRIVAL)!
  assert.ok(segmentInView(arrival, setsInView(canonSets, CALM_VIEW), new Set(ids())))
})

test('when the visitor’s own film lands later, nothing is renamed: his visit gains where he set off from', async () => {
  const later = await loadSplit(fixture({ homeFilm: true }))
  for (const id of [VISITOR, ARRIVAL, SENT_HOME, HOME]) {
    assert.ok(later.compendium.byId.has(id) || later.core.segmentById.has(id) || later.core.catalog.universes.some((one) => one.id === id), id)
  }
  const model = open(later)('character-spider-man')
  // His own row now holds his own film. The multiverse film is a visit, on a row of its own, and never his first part.
  assert.deepEqual(rowOf(model, VISITOR).items.map(({ segment }) => segment?.id), [HOME_LIFE])
  const visit = model.extras.find(({ id }) => id === 'visits')!.rows.find(({ key }) => key === `${VISITOR} from ${HOME_LIFE}`)!
  assert.deepEqual(visit.items.map(({ segment }) => segment!.id), [ARRIVAL, SENT_HOME])
  assert.ok(visit.items.every(({ tags }) => tags.every(({ kind }) => kind !== 'first')))
  // Today the visit's words speak of a year alone: "From 2004." Change M1 adds the world it came from.
  assert.ok(visit.items[0]!.tags.some(({ kind, text }) => kind === 'visit' && text === 'From 2004.'))
})

// b. A number from the people who made a title (decision 4)
test('"creator": a number its makers gave, never on screen, cites where and says who', async () => {
  const fan = `  designation:
    name: Earth-TEST
    status: fan
    source: { ref: source-wikipedia-mcu-multiverse }
    note: Test only. A made-up number, fan-assigned.`
  const as = (designation: string) => {
    const copy = join(temp, `data-${copies++}`)
    writeMultiverseData(realData, copy)
    const file = join(copy, 'universes.yaml')
    const text = readFileSync(file, 'utf8')
    assert.ok(text.includes(fan))
    writeFileSync(file, text.replace(fan, designation))
    return copy
  }
  const creator = as(fan.replace('status: fan', 'status: creator').replace('fan-assigned', 'given on a commentary'))
  assert.equal(problems(creator), '')
  const { universes } = loadCatalog((await loadSplit(creator)).core)
  assert.equal(designationText(universes.find(({ id }) => id === HOME)!), 'Earth-TEST (from its makers)')
  assert.match(problems(as(fan.replace('status: fan', 'status: creator').replace('source-wikipedia-mcu-multiverse', 'source-in-title'))), /can't be "source-in-title" for "creator"/)
  assert.match(problems(as(fan.replace('status: fan', 'status: creator').replace(/\n    note: .*/, ''))), /note: is required for "creator"/)
})

// b. Places in no world (decisions 8, 9 and 11)
test('a place in no world is a place entry, set in the outside-time setting, and drawn in the Outside time lane', () => {
  const { universes } = loadCatalog(loaded.core)
  const lane = pickableLanes(universes, listSegments(loaded.core)).find((one) => one.universes.some(({ id }) => id === BEYOND))!
  assert.equal(lane.code, '∞')
  assert.ok(lane.universes.some(({ id }) => id === 'universe-tva'), 'it shares the lane with the TVA and the Void')
  assert.deepEqual(lane.segments.filter(({ universeId }) => universeId === BEYOND).map(({ id }) => id).filter((id) => id.startsWith('film-test-')), [BETWEEN])
  // The place's name comes with its title, as any entry a title introduces.
  const place = compendium.byId.get(NOWHERE)!
  assert.ok(!listable(compendium.entries, shield()).includes(place))
  assert.ok(listable(compendium.entries, shield([FILM])).includes(place))
  // Who is there is on its timeline, outside time.
  const there = timeline(NOWHERE).rows.find(({ key }) => key === PETER)!
  assert.deepEqual(there.items.filter(({ segment }) => segment !== null).map(({ when }) => when), ['outside-time'])
})

// c. Possession and projection (change M3)
/** The fixture with Peter acting through the counterpart world's Peggy in `IN_838`, or with `line` in place of his line there. */
const withThrough = (line = `{ id: ${PETER}, type: lead, through: ${PEGGY}/test-838 }`) => {
  const through = join(temp, `data-${copies++}`)
  writeMultiverseData(realData, through)
  const file = join(through, `titles/${FILM}.yaml`)
  const text = readFileSync(file, 'utf8')
  const mine = `    universe: ${WORLD_838}`
  const at = text.indexOf(`      - { id: ${PETER}, type: lead }`, text.indexOf(mine))
  assert.ok(at > 0)
  writeFileSync(file, `${text.slice(0, at)}      - ${line}${text.slice(at + `      - { id: ${PETER}, type: lead }`.length)}`)
  return through
}

test('acting through another body: both are listed, the one acting with "through", and the tag waits for both to be known', async () => {
  const dir = withThrough()
  assert.equal(problems(dir), '')
  const split = await loadSplit(dir)
  const cast = castOfAll(split).get(IN_838)!
  assert.equal(cast.find(({ id }) => id === PETER)!.through, `${PEGGY}/test-838`)
  assert.equal(cast.find(({ id }) => id === `${PEGGY}/test-838`)!.through, null)
  const part = (with_?: Shield) => rowOf(open(split)('character-spider-man', with_), PETER).items.find(({ segment }) => segment?.id === IN_838)!
  // Still the part he plays, with a tag naming the body.
  assert.equal(part().shape, 'lead')
  assert.deepEqual(part().tags.filter(({ kind }) => kind === 'through').map(({ text }) => text), ['Through Test counterpart Peggy.'])
  // With nothing watched the part is hidden. Watching the film shows it, and the body's name with it, since the film introduces her.
  assert.ok(!JSON.stringify(part(shield())).includes('counterpart Peggy'))
  assert.ok(part(shield([FILM])).tags.some(({ kind }) => kind === 'through'))
  // The part revealed by itself, and the body not yet introduced: the tag is a "hidden" one, never her name.
  const revealed = part({ on: true, watched: new Set(), revealed: new Set([IN_838]) })
  assert.equal(revealed.hidden, false)
  assert.ok(revealed.tags.some(({ kind }) => kind === 'hidden') && !revealed.tags.some(({ kind }) => kind === 'through'))
  assert.ok(!JSON.stringify(revealed).includes('counterpart Peggy'))
})

test('"through" must name someone else, there as themselves', () => {
  assert.match(problems(withThrough(`{ id: ${PETER}, type: lead, through: ${PETER} }`)), /through: is this same one/)
  assert.match(problems(withThrough(`{ id: ${PETER}, type: lead, through: ${MARIA}/616 }`)), /through: "character-maria-rambeau\/616" is not in this segment/)
  assert.match(problems(withThrough(`{ id: ${PETER}, type: mentioned, through: ${PEGGY}/test-838 }`)), /only "mentioned"/)
})

// d. Counterparts
test('a counterpart is a variant in its own world; a branch’s is one that split off; a shared name is only an alias', () => {
  const peggy = compendium.byId.get(PEGGY)!
  assert.deepEqual(peggy.variants.map(({ id }) => id), [`${PEGGY}/616`, `${PEGGY}/838`, `${PEGGY}/test-838`, `${PEGGY}/test-what-if`])
  assert.deepEqual(compendium.byId.get(`${PEGGY}/test-838`)!.homes, [WORLD_838])
  const model = timeline(PEGGY)
  // The branch's Peggy split off from the main one; the counterpart world's Peggy has no link to her: their worlds never shared a past.
  assert.deepEqual(model.links.filter(({ kind }) => kind === 'branch').map(({ from, to }) => [from, to]), [[`${PEGGY}/616`, `${PEGGY}/test-what-if`]])
  assert.ok(!model.links.some(({ to, from }) => to === `${PEGGY}/test-838` || from === `${PEGGY}/test-838`))
  assert.ok(timeline(PEGGY, shield()).links.every(({ hidden }) => hidden))
  // Every part from before is the main Peggy's now, and none of the counterparts' are in the films that are real.
  const main = loaded.full(`${PEGGY}/616`).appearances.map(({ segmentId }) => segmentId)
  assert.ok(main.some((id) => id.startsWith('film-captain-america-the-first-avenger-2011/')))
  assert.deepEqual(loaded.full(`${PEGGY}/test-what-if`).appearances.map(({ segmentId }) => segmentId), [WHAT_IF])
  // The counterpart world's Maria is called Captain Marvel there. She is Maria's variant; Carol stays her own entry.
  assert.ok(compendium.byId.get(`${MARIA}/test-838`)!.aliases.some(({ name }) => name === 'Captain Marvel'))
  assert.ok(!compendium.byId.get('character-captain-marvel')!.variants.some(({ id }) => id.startsWith(MARIA)))
})

// e. A world-wide memory change
test('the spell everyone forgets is one entry and one line on Peter, never an event for everyone', () => {
  const spell = compendium.byId.get(SPELL)!
  assert.ok(!listable(compendium.entries, shield()).includes(spell), 'its name says what happens, so it waits for its film')
  assert.ok(listable(compendium.entries, shield([FILM])).includes(spell))
  const peter = rowOf(timeline('character-spider-man'), PETER).items.find(({ segment }) => segment?.id === SENT_HOME)!
  assert.ok(peter.tags.some(({ kind, text }) => kind === 'becomes' && text === 'Test only. Everyone forgets who he is.'))
  // MJ is in the part, and no source here says what she forgets, so she has no event.
  const mj = loaded.entry('character-mj').lives.events.filter(({ segmentId }) => segmentId === SENT_HOME)
  assert.deepEqual(mj, [])
})

// f. Long-lived items, long spans, and one book in several worlds
test('seven thousand years on one row: a long gap stays unknown unless a source says it was kept', () => {
  // The Domo, in the real data: held when the Eternals arrive in 5000 BCE, and next in 2024.
  const row = timeline('item-the-domo').rows[0]!
  const records = row.items.filter(({ segment }) => segment !== null)
  assert.deepEqual(records.map(({ segment }) => segment!.id).slice(0, 2), ['film-eternals-2021/arrival', 'film-eternals-2021/emergence'])
  assert.equal(Math.floor((records[0]!.when as { from: number }).from), -5000)
  // Between them nothing is filled in: the second record is "held", not "kept", and no source says where it was.
  const between = row.items[row.items.indexOf(records[1]!) - 1]!
  assert.deepEqual([between.segment, between.span], [null, 'unknown'])
  assert.ok((between.when as { to: number }).to - (between.when as { from: number }).from > 7000)
})

test('a book with a copy in two worlds is two chains, and both can end in one part set in a third', () => {
  const model = timeline(BOOK)
  const main = model.rows[0]!
  const other = rowOf(model, `${BOOK}/test-838`)
  for (const row of [main, other]) {
    assert.deepEqual(row.items.filter(({ segment }) => segment !== null).at(-1)!.label, 'Destroyed')
    assert.equal(row.items.at(-1)!.span, 'nobody', 'gone for good after')
  }
  // The other copy's end is in a part set in the main world: its colour says so, and its "from" stays unknown, as the part doesn't show who had it.
  const end = other.items.filter(({ segment }) => segment?.id === SENT_HOME)[0]!
  assert.equal(end.lane.code, '616')
  assert.deepEqual(end.facts.find(({ label }) => label === 'From')!.who.map(({ name }) => name), ['Unknown'])
  // With nothing watched, the other copy is hidden whole, and says only that it is there.
  const hidden = rowOf(timeline(BOOK, shield()), `${BOOK}/test-838`)
  assert.ok(hidden.items.filter(({ segment }) => segment !== null).every(({ hidden: h }) => h))
  // Its world's name stays, as every universe's does; its own name and line don't.
  const unwatched = JSON.stringify(timeline(BOOK, shield()))
  assert.ok(!unwatched.includes('counterpart world’s test book') && !unwatched.includes('counterpart world\'s test book'))
  assert.ok(!unwatched.includes('The copy in the counterpart world'))
})

// g. A death that isn't shown
test('a death the part tells of but doesn’t show is a "dies" on a mention, which is never anyone’s first part', () => {
  const row = rowOf(timeline(MARIA), `${MARIA}/test-838`)
  const told = row.items.find(({ segment }) => segment?.id === SENT_HOME)!
  assert.equal(told.shape, 'mentioned')
  assert.ok(told.tags.some(({ kind }) => kind === 'dies'))
  const first = row.items.find(({ tags }) => tags.some(({ kind }) => kind === 'first'))!
  assert.equal(first.segment!.id, IN_838)
})

// h. What If…? and the TVA
test('deferred to 0.11.6: a branch can’t be pruned yet (change G8), and a concept has no events', () => {
  const text = readFileSync(join(dir, `titles/${FILM}.yaml`), 'utf8')
  const pruned = join(temp, `data-${copies++}`)
  writeMultiverseData(realData, pruned)
  writeFileSync(join(pruned, `titles/${FILM}.yaml`), text.replace(
    `      - { id: ${PEGGY}/test-what-if, type: lead }\n`,
    `      - { id: ${PEGGY}/test-what-if, type: lead }\n      - { id: concept-branch, type: supporting }\n    events:\n      - { who: concept-branch, kind: pruned, text: Test only. }\n`,
  ))
  assert.match(problems(pruned), /events\[0\]\.kind: Invalid option/)
})

// i. The changelog
test('the changelog’s story check catches the multiverse films’ own story words', () => {
  const log = (...lines: string[]) => JSON.stringify({ releases: [{ version: '0.11.5', date: '2026-12-23', title: 'T', sections: { Data: lines } }] })
  const people = ['Peter Parker', 'Wanda Maximoff', 'Doctor Strange', 'America Chavez']
  const films = ['Doctor Strange in the Multiverse of Madness', 'Spider-Man: No Way Home']
  const stories = (line: string) => checkStories(log(line), people, films).join('\n')
  for (const [line, what] of [
    ['Everyone forgets who he is.', /a memory taken/],
    ['The world forgot Peter Parker.', /a memory taken/],
    ['An incursion destroys their world.', /an incursion/],
    ['She dreamwalks into another body.', /a possession/],
    ['Wanda possesses her counterpart.', /a possession/],
    ['The villains are sent home at the end.', /a sending home/],
    ['They are sent back to their own universes.', /a sending home/],
    ['A branch is pruned.', /a pruning/],
    ['Peter Parker crosses the multiverse.', /names “peter parker” beside/],
    ['America Chavez opens a portal.', /names “america chavez” beside/],
  ] as const) assert.match(stories(line), what, line)
  for (const line of [
    'Doctor Strange in the Multiverse of Madness is placed in full, with every scene’s date.',
    'Spider-Man: No Way Home is placed in full.',
    'Characters visiting from worlds not placed yet have their home world’s variant.',
    'A new lane for the multiverse’s other worlds.',
  ]) assert.equal(stories(line), '', line)
})
