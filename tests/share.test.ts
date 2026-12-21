// Share links: what goes in comes out, links already sent keep working, and a bad one never gets as far as anyone's data.
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { test } from 'node:test'
import { EVERYTHING, type Filters } from '../src/checklist/filters.ts'
import { loadCatalog, type Catalog } from '../src/data/queries.ts'
import { BitReader, BitWriter } from '../src/share/bits.ts'
import { hashId } from '../src/share/ids.ts'
import { checkShare, encodeShare, openShare, ShareError, shareUrl, type Shared } from '../src/share/link.ts'
import { takeProgress } from '../src/share/take.ts'
import { syntheticWatchables, watchedShare } from './fixtures/synthetic-watchables.ts'
import { loadSplit } from './fixtures/split-data.ts'

const { core: db } = await loadSplit(join(import.meta.dirname, '..', 'data'))
const catalog = loadCatalog(db)
const all = catalog.watchables.map(({ id }) => id)

const open = (code: string, against: Catalog = catalog) => openShare(checkShare(`#${code}`), against)
const roundTrip = (shared: Shared, against?: Catalog) => open(encodeShare(shared), against)
const kindOf = (code: string) => {
  try {
    open(code)
  } catch (error) {
    assert.ok(error instanceof ShareError, String(error))
    return error.kind
  }
  return 'fine'
}

const PICKY: Filters = {
  order: 'release',
  types: { film: 'in', short: 'out' },
  scopes: { 'marvel-studios': 'in' },
  universes: { 'universe-the-void': 'out', 'universe-from-the-future': 'in' },
  sets: {},
  skippedSeasons: ['series-daredevil/s01'],
}
/** Today's data, all watched, in story order. Never edit this line: it stands for every link already sent. */
const SENT = '1.36EXxL2zQ2htg3xT9ZHtZ0UdCpM68XpojMDhwA.1qzc2ya'

test('a link sent by 0.5.0 still opens', () => {
  const { filters, progress, unresolved } = open(SENT)
  assert.deepEqual(filters, EVERYTHING)
  assert.deepEqual(progress!.watched.toSorted(), [
    'film-captain-america-the-first-avenger-2011', 'film-captain-marvel-2019', 'film-deadpool-and-wolverine-2024',
    'film-eternals-2021', 'film-spider-man-homecoming-2017', 'series-daredevil/s01/e01', 'series-loki/s01/e01',
  ])
  assert.deepEqual(unresolved, { watched: 0, seasons: 0 })
  assert.equal(encodeShare({ filters: EVERYTHING, progress }), SENT)
})

test('filters and progress come back as they went in, together or alone', () => {
  const both = roundTrip({ filters: PICKY, progress: { watched: all } })
  assert.deepEqual(both.filters, PICKY)
  assert.deepEqual(both.progress!.watched.toSorted(), all.toSorted())
  assert.deepEqual(roundTrip({ filters: PICKY, progress: null }).progress, null)
  const alone = roundTrip({ filters: null, progress: { watched: ['series-loki/s01/e01'] } })
  assert.deepEqual([alone.filters, alone.progress], [null, { watched: ['series-loki/s01/e01'] }])
  assert.deepEqual(roundTrip({ filters: EVERYTHING, progress: { watched: [] } }).progress, { watched: [] })
})

test('a link means the same after the data grows and is reordered', () => {
  const watched = ['film-eternals-2021', 'series-loki/s01/e01']
  const code = encodeShare({ filters: null, progress: { watched } })
  const grown = { ...catalog, watchables: [...syntheticWatchables(catalog.watchables[0]!), ...catalog.watchables.toReversed()] }
  assert.deepEqual(open(code, grown).progress!.watched.toSorted(), watched)
})

test('numbering with holes, specials numbered 0 and odd ids all survive', () => {
  const watched = [
    'series-loki/s00/e00', 'series-loki/s01/e02', 'series-loki/s01/e05', 'series-loki/s02/e01', 'series-loki/s02/e02', 'series-loki/s12/e120',
  ]
  assert.deepEqual(roundTrip({ filters: null, progress: { watched } }).progress!.watched.toSorted(), watched.toSorted())
})

test('what this data doesn’t have is counted, and a retired id still resolves', () => {
  const opened = roundTrip({
    filters: { ...EVERYTHING, skippedSeasons: ['series-gone/s01'] },
    progress: { watched: ['film-gone-2000', 'series-gone/s01/e01', 'series-gone/s01/e03', 'film-old-id', 'film-eternals-2021'] },
  }, { ...catalog, aliases: new Map([['film-old-id', 'film-captain-marvel-2019']]) })
  assert.deepEqual(opened.progress!.watched.toSorted(), ['film-eternals-2021', 'film-old-id'])
  assert.deepEqual(opened.unresolved, { watched: 3, seasons: 1 })
})

test('a link cut short anywhere, or changed anywhere, is broken', () => {
  for (let length = 1; length < SENT.length; length++) assert.equal(kindOf(SENT.slice(0, length)), 'broken', `cut to ${length}`)
  for (let i = 2; i < SENT.length; i++) {
    const other = SENT[i] === 'a' ? 'b' : 'a'
    assert.equal(kindOf(SENT.slice(0, i) + other + SENT.slice(i + 1)), 'broken', `changed at ${i}`)
  }
  assert.equal(kindOf(`${SENT}.`), 'broken')
  assert.equal(kindOf('%E0%A4%A'), 'broken')
})

test('a list that chooses canon sets is written as version 2, and comes back the same', () => {
  const sets: Filters = { ...PICKY, sets: { 'canon-spider-verse': 'in', 'canon-mcu-tie-ins': 'out' } }
  const code = encodeShare({ filters: sets, progress: null })
  assert.match(code, /^2\./)
  assert.deepEqual(open(code).filters, sets)
  assert.match(encodeShare({ filters: PICKY, progress: null }), /^1\./)
})

test('a newer format says so, and no contents is not the same as damaged contents', () => {
  assert.equal(kindOf(SENT.replace(/^1/, '3')), 'future')
  assert.equal(kindOf('17.anything-at-all'), 'future')
  assert.equal(kindOf(''), 'empty')
})

test('a made-up link can’t ask for millions of episodes', () => {
  const out = new BitWriter()
  out.count(1)
  out.fixed(0, 5)
  out.bit(0)
  out.bit(1)
  out.count(0)
  out.count(0)
  out.bit(0)
  out.count(4_000_000_000)
  const from = new BitReader(out.finish())
  return import('../src/share/ids.ts').then(({ readIds }) => assert.throws(() => readIds(from, [])))
})

test('links stay short enough for one message at full catalogue size', () => {
  const watchables = syntheticWatchables(catalog.watchables[0]!)
  const big = { ...catalog, watchables }
  assert.equal(watchables.length, 3000)
  const hashes = new Set(watchables.map(({ titleId }) => hashId(titleId)))
  assert.equal(hashes.size, new Set(watchables.map(({ titleId }) => titleId)).size)
  for (const how of ['in order', 'scattered'] as const) {
    for (const share of [0.1, 0.5, 1]) {
      const watched = watchedShare(watchables, share, how)
      const shared = { filters: EVERYTHING, progress: { watched } }
      const { length } = shareUrl(shared, 'https://mcu-timeline.vercel.app')
      console.log(`${how}, ${share * 100}% of 3,000 watched: ${length} characters`)
      // Discord's limit for a message, the tightest of the common messengers'.
      assert.ok(length < 2000, `${length}`)
      assert.deepEqual(roundTrip(shared, big).progress!.watched.toSorted(), watched.toSorted())
    }
  }
})

test('keep, merge and replace do what they say', () => {
  const mine = { watched: ['film-eternals-2021', 'film-nobody-knows'] }
  const theirs = { watched: ['film-captain-marvel-2019', 'film-eternals-2021'] }
  assert.equal(takeProgress(mine, theirs, 'keep', catalog), mine)
  assert.deepEqual(takeProgress(mine, theirs, 'merge', catalog).watched.toSorted(), [
    'film-captain-marvel-2019', 'film-eternals-2021', 'film-nobody-knows',
  ])
  assert.deepEqual(takeProgress(mine, theirs, 'replace', catalog).watched.toSorted(), theirs.watched)
})
