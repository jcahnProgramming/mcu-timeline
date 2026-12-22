// The timelines in the Compendium: what they show, what they refuse to guess, where things go, and what the shield keeps back.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { listSegments, loadCatalog, type Entry } from '../src/data/queries.ts'
import { fitScale, plainScale, stretchOf, wholeScale, type Stretch } from '../src/entity/axis.ts'
import { describe } from '../src/entity/describe.ts'
import { layoutBand, layoutMarks, marksOn, TARGET } from '../src/entity/layout.ts'
import { buildTimeline, busyStretches, isDated, type Item, type World } from '../src/entity/model.ts'
import { TAG_WORDS } from '../src/entity/words.ts'
import { hidesSegment, type Shield } from '../src/shield/shield.ts'
import { BUSY, BUSY_CHARACTER, BUSY_ITEM, writeBusyData } from './fixtures/busy-entries.ts'
import { loadSplit } from './fixtures/split-data.ts'
import { loadLives as wholeLives } from './fixtures/whole-db.ts'

const temp = mkdtempSync(join(tmpdir(), 'mcu-busy-'))
after(() => {
  rmSync(temp, { recursive: true, force: true })
})

/**
 * The data as the app reads it, and, to check against, everything that happens across all of it: an entry's timeline is
 * drawn from its own file alone.
 */
const read = async (dir: string) => {
  const loaded = await loadSplit(dir)
  const { watchables, universes } = loadCatalog(loaded.core)
  return { loaded, compendium: loaded.compendium, lives: wholeLives(loaded.db), segments: listSegments(loaded.core), watchables, universes }
}
type Data = Awaited<ReturnType<typeof read>>
const OFF: Shield = { on: false, watched: new Set(), revealed: new Set() }
const ON: Shield = { ...OFF, on: true }
const real = await read(join(import.meta.dirname, '..', 'data'))
const timeline = (id: string, shield = OFF, data: Data = real) => {
  const { lives, cast } = data.loaded.entry(id)
  const world: World = { compendium: data.compendium, lives, cast, segments: data.segments, watchables: data.watchables, universes: data.universes, shield }
  return buildTimeline(data.loaded.full(id), world)
}
const rowsOf = (model: ReturnType<typeof timeline>) => [...model.rows, ...model.extras.flatMap(({ rows }) => rows)]
const measure = (text: string) => text.length * 7

test('who had the Tesseract is drawn with every gap left unknown', () => {
  const [row] = timeline('item-tesseract').rows
  assert.deepEqual(row!.items.map(({ span, label }) => [span, label]), [
    ['unknown', 'Unknown'], ['held', 'The church keeper'], ['held', 'Johann Schmidt'], ['held', 'Johann Schmidt'], ['nobody', 'Nobody'],
    ['held', 'Howard Stark'], ['unknown', 'Unknown'], ['held', 'S.H.I.E.L.D.'], ['held', 'Iron Man (from 2012)'], ['held', 'Put back'],
    ['unknown', 'Unknown'], ['held', 'Dr. Wendy Lawson'], ['nobody', 'Nobody'], ['nobody', 'Nobody'],
    ['held', 'Captain Marvel'], ['held', 'Goose'], ['held', 'Nick Fury'], ['held', 'Nick Fury'],
    ['held', 'Nick Fury'], ['held', 'Loki'], ['held', 'Erik Selvig'], ['held', 'Erik Selvig'], ['held', 'Thor'], ['held', 'The Asgardians'], ['unknown', 'Unknown'],
    ['held', 'Loki'], ['held', 'Thanos'], ['nobody', 'Destroyed'], ['nobody', 'Gone'],
  ])
})

test('things that share a year are side by side, in order, and none is drawn over another', () => {
  for (const { id } of real.compendium.entries) {
    for (const row of rowsOf(timeline(id)).filter(({ kind }) => kind === 'band')) {
      const parts = row.items.filter(({ part, when }) => part !== null && isDated(when))
      parts.forEach((item, i) => {
        const before = parts[i - 1]
        if (!before || before.part!.from !== item.part!.from || before.part!.to !== item.part!.to) return
        assert.ok((before.when as Stretch).to <= (item.when as Stretch).from + 1e-9, `${id}, ${row.key}: ${before.label}, ${item.label}`)
      })
    }
  }
})

test('no item has a gap filled in that its next record doesn’t vouch for', () => {
  for (const entry of real.compendium.entries.filter(({ type }) => type === 'item')) {
    const model = timeline(entry.id)
    for (const row of rowsOf(model).filter(({ kind }) => kind === 'band')) {
      const records = real.lives.custody.filter(({ itemId }) => itemId === row.key)
      for (const item of row.items) {
        if (!item.segment || !isDated(item.when) || !item.part || item.when.to <= item.part.to + 1e-9) continue
        const i = records.findLastIndex(({ segmentId }) => segmentId === item.segment!.id)
        assert.equal(records[i + 1]?.how, 'kept', `${row.key}: ${item.segment.id}`)
      }
    }
  }
})

test('a first appearance is the earliest dated part they are really in', () => {
  const [row] = timeline('character-nick-fury').rows
  const firsts = row!.items.filter(({ tags }) => tags.some(({ kind }) => kind === 'first'))
  assert.deepEqual(firsts.map(({ segment }) => segment!.id), ['film-captain-marvel-2019/main'])
  assert.ok(!real.lives.events.some(({ kind }) => (kind as string) === 'first'), 'it is never in the data')
})

test('a version that splits off is linked to the one it came from, and other rows wait to be asked for', () => {
  const model = timeline('character-loki')
  assert.equal(model.rows.length, 1)
  assert.ok(model.links.some(({ from, to, kind }) => from === 'character-loki/616' && to === 'character-loki/2012' && kind === 'branch'))
  assert.deepEqual(model.extras.map(({ id }) => id), ['others'])
})

test('a group’s members are apart only between leaving and joining again', () => {
  const model = timeline('group-eternals')
  const ikaris = rowsOf(model).find(({ key }) => key === 'character-ikaris')!
  const labels = ikaris.items.map(({ label }) => label)
  assert.ok(labels.includes('Away') && labels.includes('Unknown'), labels.join())
})

test('every entry makes a timeline, and every tag and shape on it has words', () => {
  for (const { id } of real.compendium.byId.values()) {
    for (const row of rowsOf(timeline(id))) {
      for (const item of row.items) {
        // A title or a thing may be called Infinity; the number never may.
        assert.doesNotMatch(describe(item).replaceAll(/Infinity (War|Gauntlet|Stones?)/g, ''), /undefined|null|NaN|Infinity/, `${id}: ${describe(item)}`)
        assert.ok(item.tags.every(({ kind }) => TAG_WORDS[kind]), id)
        assert.ok(item.segment === null || item.sources.length > 0 || item.facts.some(({ who }) => who[0]?.name === 'Set here') || item.shape === 'setting', `${item.key} says who says so`)
      }
    }
  }
})

// Titles and universes are never hidden, so their names aren't secrets: "Miles Morales’s world" is on every lane.
const titleNames = [...real.watchables.map(({ titleName }) => titleName), ...real.universes.map(({ name }) => name)]

/** Every word of the data that one segment gives away. */
const noteOfSegment = ({ id, titleId }: { id: string; titleId: string }) => real.loaded.title(titleId).notes.get(id) ?? null

function secretsIn(segmentId: string, owner: Entry): string[] {
  const segment = real.segments.find(({ id }) => id === segmentId)!
  const about = new Set([owner.id, ...owner.variants.map(({ id }) => id)])
  return [
    segment.name, noteOfSegment(segment),
    ...real.lives.events.filter((one) => one.segmentId === segmentId).map(({ text }) => text),
    ...real.lives.custody.filter((one) => one.segmentId === segmentId).flatMap(({ text, orderNote }) => [text, orderNote]),
    ...real.lives.custody.filter((one) => one.segmentId === segmentId && about.has(one.itemId))
      .flatMap(({ holder }) => (holder.kind === 'entry' ? [real.compendium.byId.get(holder.id)!.name] : [])),
  ].filter((one): one is string => Boolean(one))
}

test('nothing hidden is left in a timeline: no name, event, holder, handover or place', () => {
  // Nothing watched, and then each title on its own, so that hidden and shown parts sit side by side.
  const shields = [ON, ...real.watchables.map(({ id }) => ({ ...ON, watched: new Set([id]) }))]
  for (const shield of shields) {
    for (const entry of real.compendium.entries) {
      const model = timeline(entry.id, shield)
      const rows = rowsOf(model)
      const said = JSON.stringify(rows.map((row) => ({ ...row, key: '', entry: { ...row.entry, id: '', variants: [], appearances: [] }, items: row.items.map((item) => ({
        ...item, key: '', reveals: [], who: item.who && { name: item.who.name }, segment: item.segment && { ...item.segment, id: '' },
        facts: item.facts.map(({ label, who }) => ({ label, who: who.map(({ name }) => name) })),
      })) })))
      const shown = real.segments.filter((segment) => !hidesSegment(shield, segment))
      const open = new Set(shown.flatMap(({ id }) => secretsIn(id, entry)))
      // Someone can be named in the words of a part that is shown, and hold the thing in a part that isn't.
      const openWords = shown.map((segment) => `${segment.name} ${noteOfSegment(segment) ?? ''}`).join(' ')
      const segmentIds = new Set(rows.flatMap(({ items }) => items.flatMap(({ segment }) => (segment ? [segment.id] : []))))
      for (const id of segmentIds) {
        if (!hidesSegment(shield, real.segments.find((segment) => segment.id === id)!)) continue
        // A name that is on the page anyway, such as the entry's own or a title's, isn't a secret.
        for (const secret of secretsIn(id, entry)) {
          if (open.has(secret) || openWords.includes(secret) || rows.some(({ name, entry: { description } }) => name.includes(secret) || description?.includes(secret)) || titleNames.some((name) => name.includes(secret))) continue
          const at = said.indexOf(JSON.stringify(secret).slice(1, -1))
          assert.ok(at < 0, `${entry.id}, ${id}: ${secret} in …${said.slice(Math.max(0, at - 300), at + 80)}`)
        }
      }
      for (const { items } of rows) {
        for (const item of items.filter(({ hidden }) => hidden)) {
          assert.deepEqual([item.shape, item.who, item.facts, item.text, item.sources], [null, null, [], [], []], item.key)
          assert.ok(item.tags.every(({ kind, text }) => kind === 'hidden' && text === null), item.key)
          assert.ok(item.span === null || item.span === 'hidden', item.key)
        }
      }
      for (const variant of entry.variants.filter(({ introducedBy }) => introducedBy.length > 0 && !introducedBy.some((one) => shield.watched.has(one)))) {
        assert.ok(!said.includes(variant.name), `${entry.id}: ${variant.name}`)
      }
    }
  }
})

test('someone only seen in hidden parts is counted, and never named', () => {
  const model = timeline('group-eternals', ON)
  assert.equal(model.rows.length, 1)
  assert.equal(model.unnamed, 10)
  assert.equal(timeline('group-eternals', { ...ON, watched: new Set(['film-eternals-2021']) }).unnamed, 0)
})

test('the shield keeps the shape: as many things, in the same places', () => {
  for (const id of ['item-tesseract', 'character-loki', 'character-deadpool']) {
    const [open, hidden] = [timeline(id), timeline(id, ON)]
    assert.deepEqual(hidden.rows.map(({ items }) => items.filter(({ segment }) => segment).length), open.rows.map(({ items }) => items.filter(({ segment }) => segment).length), id)
  }
})

test('dates are stretches: a year lasts until the next, a month until the next', () => {
  const day = (year: number, month: number | null = null) => ({ year, month, day: null })
  const dated = (start: ReturnType<typeof day>, end = start) => stretchOf({ kind: 'dated', start, end, approximate: false, asStated: null })
  assert.deepEqual(dated(day(1995)), { from: 1995, to: 1996 })
  assert.deepEqual(dated(day(1943, 7), day(1945, 1)), { from: 1943.5, to: 1945 + 1 / 12 })
  assert.equal(stretchOf({ kind: 'undated' }), null)
})

test('an axis that fits the story gives room to what happens, and never runs backwards', () => {
  for (const { id } of real.compendium.entries) {
    const scale = fitScale(busyStretches(timeline(id).rows))
    if (!scale) continue
    let last = -1
    for (let year = scale.axis.start; year <= scale.axis.end; year += Math.max(0.25, (scale.axis.end - scale.axis.start) / 500)) {
      const x = scale.axis.at(year)
      assert.ok(x >= last && x >= 0 && x <= 1, `${id}: ${year}`)
      last = x
    }
  }
  const { axis } = fitScale([{ from: 1942, to: 1943, count: 2 }, { from: 1995, to: 1996, count: 4 }])!
  assert.ok(axis.at(1996) - axis.at(1995) > axis.at(1995) - axis.at(1943), 'one busy year is wider than fifty quiet ones')
})

const busyDir = join(temp, 'data')
writeBusyData(busyDir)
const busy = await read(busyDir)

test('the busy entries are as busy as they claim', () => {
  const person = timeline(BUSY_CHARACTER, OFF, busy)
  assert.equal(rowsOf(person).length, 3)
  assert.equal(rowsOf(person).flatMap(({ items }) => items).length, BUSY.parts)
  assert.equal(timeline(BUSY_ITEM, OFF, busy).rows[0]!.items.filter(({ segment }) => segment).length, BUSY.handovers)
})

test('marks and their words never overlap, however many there are, and every mark is a full-size target', () => {
  for (const [id, data] of [[BUSY_CHARACTER, busy], ['character-deadpool', real], ['character-captain-marvel', real], ['concept-the-sacred-timeline', real]] as const) {
    if (!data.compendium.byId.has(id)) continue
    for (const width of [560, 980, 1500]) {
      for (const scale of [wholeScale(-5000, 2027), plainScale(2008, 2027, 'now')]) {
        for (const row of rowsOf(timeline(id, OFF, data)).filter(({ kind }) => kind === 'marks')) {
          const { marks } = layoutMarks(row.items, marksOn(scale.axis, width), width, measure)
          const boxes = marks.map(({ x, y, label, labelWidth }) => ({
            y, left: label === 'left' ? x - 16 - labelWidth : x - TARGET / 2, right: label === 'right' ? x + 16 + labelWidth : x + TARGET / 2,
          }))
          boxes.forEach((a, i) => boxes.slice(0, i).forEach((b) => {
            assert.ok(Math.abs(a.y - b.y) >= TARGET || a.left >= b.right || b.left >= a.right, `${row.key} at ${width}`)
          }))
          assert.ok(boxes.every(({ left, right }) => left >= 0 && right <= width), `${row.key} stays inside`)
        }
      }
    }
  }
})

test('spans never overlap, tags on one line never touch, and on the axis that fits every handover can be pressed', () => {
  const row = timeline(BUSY_ITEM, OFF, busy).rows[0]!
  const fit = fitScale(busyStretches([row]))!
  for (const [scale, width] of [[fit, 1100], [fit, 1600], [wholeScale(-5000, 2027), 1100]] as const) {
    const { spans } = layoutBand(row.items, scale.axis, width, measure)
    spans.forEach((span, i) => i > 0 && assert.ok(span.left >= spans[i - 1]!.left + spans[i - 1]!.width - 0.01))
    const held = spans.flatMap(({ items }) => items).filter((item: Item) => item.segment && isDated(item.when))
    assert.equal(held.length, row.items.filter((item) => item.segment && isDated(item.when)).length, 'none are dropped')
    if (scale === fit) assert.ok(spans.filter(({ items }) => items[0]!.segment).every((span) => span.width >= 40), spans.map((s) => Math.round(s.width)).join())
  }
})

test('a handover never names who it came from while the record before it is hidden', () => {
  const watchableOf = new Map(real.segments.map(({ id, watchableId }) => [id, watchableId]))
  let checked = 0
  for (const item of real.compendium.entries.filter(({ type }) => type === 'item')) {
    const { lives } = real.loaded.entry(item.id)
    const titles = [...new Set(lives.custody.map(({ segmentId }) => watchableOf.get(segmentId)!))]
    for (const title of titles) {
      for (const row of timeline(item.id, { ...ON, watched: new Set([title]) }).rows.filter(({ kind }) => kind === 'band')) {
        const records = row.items.filter(({ segment }) => segment !== null)
        records.forEach((record, i) => {
          const before = records[i - 1]
          if (!before?.hidden || record.hidden) return
          const from = record.facts.find(({ label }) => label === 'From')
          if (!from) return
          checked++
          assert.deepEqual(from.who, [{ name: 'Hidden', entry: null }], `${item.id}, ${record.key}, with ${title} watched`)
        })
      }
    }
  }
  assert.ok(checked > 0)
})
