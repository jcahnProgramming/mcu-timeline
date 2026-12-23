// The Compendium: what the build refuses, what its links and emblems turn into, what the shield keeps back, and pictures.
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, beforeEach, test } from 'node:test'
import sharp from 'sharp'
import { MAX_IMAGE_BYTES, MAX_IMAGE_SIDE, readyImages } from '../scripts/lib/images.ts'
import { DataError, loadDataset } from '../scripts/lib/validate.ts'
import { appearancesOf } from '../src/compendium/appearances.ts'
import { compendiumChip, compendiumLabel, countCompendium } from '../src/compendium/counts.ts'
import { defaultMonogram } from '../src/compendium/emblem.ts'
import { hrefOf } from '../src/compendium/links.ts'
import { hasStrayBrace, linkedIds, parseLinked, plainText } from '../src/compendium/markup.ts'
import { closest, search } from '../src/compendium/search.ts'
import { findEntry, listSegments, sortingName, type FullEntry } from '../src/data/queries.ts'
import { hiddenIn, shieldEntry, shieldFullEntry, shownInSegment, type Shield } from '../src/shield/shield.ts'
import { loadSplit } from './fixtures/split-data.ts'

const realData = join(import.meta.dirname, '..', 'data')
const temp = mkdtempSync(join(tmpdir(), 'mcu-compendium-'))
const dir = join(temp, 'data')

const loaded = await loadSplit(realData)
const { compendium, full } = loaded
const names = compendium.watchableNames
const segments = listSegments(loaded.core)
const everyone = [...compendium.byId.values()]
const entry = (id: string) => compendium.byId.get(id)!
const shield = (change: Partial<Shield> = {}): Shield => ({ on: true, watched: new Set(), revealed: new Set(), ...change })

beforeEach(() => {
  rmSync(dir, { recursive: true, force: true })
  cpSync(realData, dir, { recursive: true })
})
after(() => {
  rmSync(temp, { recursive: true, force: true })
})

function edit(file: string, from: string, to: string) {
  const path = join(dir, file)
  const before = readFileSync(path, 'utf8').replaceAll('\r\n', '\n')
  assert.ok(before.includes(from), `fixture text not found in ${file}: ${from}`)
  writeFileSync(path, before.replace(from, () => to))
}

function problems(): string {
  try {
    loadDataset(dir)
  } catch (error) {
    assert.ok(error instanceof DataError)
    return error.message
  }
  return ''
}

const LOKI = 'compendium/character-loki.yaml'
const AVENGER = 'titles/film-captain-america-the-first-avenger-2011.yaml'
const SCHMIDT = '- { id: character-johann-schmidt, type: lead }'
const CUBE = '- { id: item-tesseract/616, type: lead }'
const HYDRA = '- { id: group-hydra, type: supporting }'
const DIES = '- { who: character-church-keeper, kind: dies, text: Johann Schmidt has him killed once he has found the Tesseract. }'
const TAKEN = 'holder: character-johann-schmidt, how: taken, from: character-church-keeper'
const PLACED = '- { who: character-church-keeper, place: story-place-tonsberg-tower }'

const breakages: [name: string, file: string, from: string, to: string, expected: RegExp][] = [
  ['an appearance of nobody', AVENGER, HYDRA, HYDRA.replace('group-hydra', 'group-nope'), /segments\[0\]\.appears\[2\][^:]*: "group-nope" is not in the Compendium/],
  ['an appearance that doesn’t say which variant', AVENGER, CUBE, CUBE.replace('/616', ''), /"item-tesseract" has variants; name one of them: item-tesseract\/616, item-tesseract\/2012/],
  ['the same appearance twice', AVENGER, HYDRA, SCHMIDT, /appears\[2\][^:]*: .* is listed twice/],
  ['a linked thing that isn’t listed', AVENGER, `      ${HYDRA}\n`, '', /"group-hydra" is linked in the name or note; list it here/],
  ['a link to nothing', AVENGER, '{the Tesseract|item-tesseract/616}', '{the Tesseract|item-cube}', /links to "item-cube", which is not in the Compendium/],
  ['a broken link', AVENGER, '{the Tesseract|item-tesseract/616}', '{the Tesseract}', /segments\[0\]\.name: has a \{ or \} that isn't part of a link/],
  ['a link in plain text', LOKI, 'description: "The Norse', 'description: "{The|group-tva} Norse', /description: has a \{link\|like-this\}/],
  ['an unknown reveal', LOKI, 'revealed_by: series-loki/s01/e01', 'revealed_by: film-not-entered-2011', /bio\[1\]\.revealed_by: "film-not-entered-2011" is not a film or episode here/],
  ['a reveal left out', LOKI, '  - revealed_by: none\n    text', '  - text', /bio\[0\]\.revealed_by/],
  ['an http link', LOKI, 'url: https://www.marvel.com/characters/loki\n', 'url: http://www.marvel.com/characters/loki\n', /links\[0\]\.url/],
  ['a link of the wrong kind', LOKI, 'kind: wikipedia', 'kind: marvel', /links\[2\]\.url: is not on the site that "kind" names/],
  ['a variant of something else', LOKI, 'id: character-loki/616', 'id: character-thor/616', /"character-thor\/616" must look like "character-loki\/some-name"/],
  ['two variants that look alike', LOKI, 'emblem: { monogram: L12 }', 'emblem: { monogram: LK, pattern: grid }', /looks too much like "character-loki\/616"/],
  ['an id that doesn’t match its type', LOKI, 'type: character', 'type: item', /id: must start with "item-"/],
  ['an unknown related entry', LOKI, 'related: [item-tesseract', 'related: [item-nope', /related\[0\]: "item-nope" is not in the Compendium/],
  ['a description that is too long', LOKI, 'description: "The Norse', `description: "${'The Norse '.repeat(15)}`, /description: must be 140 characters or fewer/],
  ['an unknown source', LOKI, 'source: { ref: source-wikipedia-mcu-loki }', 'source: { ref: source-nope }', /source\.ref: unknown source/],
  ['a part nobody plays', AVENGER, HYDRA, HYDRA.replace('supporting', 'villain'), /segments\[0\]\.appears\[2\]\.type/],
  ['an appearance without its part', AVENGER, HYDRA, '- { id: group-hydra }', /segments\[0\]\.appears\[2\]\.type/],
  ['facts without a source', AVENGER, '    facts_source: { ref: source-mcu-wiki, locator: "Captain America: The First Avenger" }\n', '', /source/],
  ['an event for someone who isn’t there', AVENGER, DIES, DIES.replace('church-keeper', 'loki/2012'), /events\[1\]\.who: "character-loki\/2012" is not in this segment/],
  ['an event for nobody', AVENGER, DIES, DIES.replace('church-keeper', 'nope'), /events\[1\]\.who: "character-nope" is not in the Compendium/],
  ['an event that can’t happen to them', AVENGER, DIES, DIES.replace('kind: dies', 'kind: disbanded'), /events\[1\]\.kind/],
  ['crossing over to nowhere', AVENGER, DIES, DIES.replace('kind: dies', 'kind: crosses'), /events\[1\]\.to/],
  ['a holder who isn’t there', AVENGER, TAKEN, TAKEN.replace('character-johann-schmidt', 'character-nick-fury'), /custody\[1\]\.holder: "character-nick-fury" is not in this segment/],
  ['a place as a holder', AVENGER, TAKEN, TAKEN.replace('character-johann-schmidt', 'story-place-tonsberg-tower'), /only a character, a group, or an item it is set in can hold something/],
  ['taking it from someone who didn’t have it', AVENGER, TAKEN, TAKEN.replace('from: character-church-keeper', 'from: group-hydra'), /custody\[1\]\.from: contradicts the record before/],
  ['keeping what someone else has', AVENGER, TAKEN, 'holder: character-johann-schmidt, how: kept', /can't have "kept" it/],
  ['losing it and still having it', AVENGER, TAKEN, TAKEN.replace('how: taken', 'how: lost'), /custody\[1\]\.holder/],
  ['custody of someone', AVENGER, 'item: item-tesseract/616, holder: character-johann-schmidt', 'item: character-church-keeper, holder: character-johann-schmidt', /custody\[1\]\.item: "character-church-keeper" is not an item/],
  ['being somewhere that isn’t a place', AVENGER, PLACED, PLACED.replace('story-place-tonsberg-tower', 'group-hydra'), /locations\[1\]\.place: "group-hydra" is not a place/],
]
for (const [name, file, from, to, expected] of breakages) {
  test(`rejects ${name}`, () => {
    edit(file, from, to)
    const message = problems()
    assert.match(message, expected)
    assert.ok(message.includes(file), 'names the file')
  })
}

test('custody that two titles could both come first in has to say which, or say that nobody knows', () => {
  const MARVEL = 'titles/film-captain-marvel-2019.yaml'
  edit(MARVEL, 'when: { start: 1989, precision: year }', 'when: { start: 1944, precision: year }')
  assert.match(problems(), /"item-tesseract\/616" also changes hands in .*, and the dates don't say which came first; add "after: /)
})

test('who had the Tesseract is in the order it happened, and what no film shows stays unknown', () => {
  const held = loaded.entry('item-tesseract').lives.custody.filter(({ itemId }) => itemId === 'item-tesseract/616')
  assert.deepEqual(held.map(({ holder, how }) => [holder.kind === 'entry' ? holder.id : holder.kind, how]), [
    ['character-church-keeper', 'held'], ['character-johann-schmidt', 'taken'], ['character-johann-schmidt', 'kept'],
    ['nobody', 'lost'], ['character-howard-stark', 'found'],
    ['group-shield', 'unknown'], ['character-iron-man', 'taken'], ['group-shield', 'returned'], ['character-wendy-lawson', 'held'], ['nobody', 'lost'], ['nobody', 'kept'],
    ['character-captain-marvel', 'found'], ['character-goose', 'taken'], ['character-nick-fury', 'given'],
    ['character-nick-fury', 'kept'], ['character-nick-fury', 'kept'], ['character-loki/616', 'taken'], ['character-erik-selvig', 'given'],
    ['character-erik-selvig', 'kept'], ['character-thor', 'given'], ['group-asgardians', 'given'],
    ['character-loki/616', 'taken'], ['character-thanos/616', 'given'], ['nobody', 'destroyed'],
  ])
  // Between Howard Stark and Wendy Lawson nobody says who had it, and the record doesn't pretend to know.
  assert.equal(held[5]!.from, null)
})

test('links are read as their words, and everything around them stays', () => {
  const source = 'A {Nazi officer|character-johann-schmidt} steals {the Tesseract|item-tesseract/616}.'
  assert.deepEqual(parseLinked(source), [
    'A ', { text: 'Nazi officer', id: 'character-johann-schmidt' }, ' steals ', { text: 'the Tesseract', id: 'item-tesseract/616' }, '.',
  ])
  assert.equal(plainText(source), 'A Nazi officer steals the Tesseract.')
  assert.deepEqual(linkedIds(source), ['character-johann-schmidt', 'item-tesseract/616'])
  assert.ok(!hasStrayBrace(source) && hasStrayBrace('{a|b') && hasStrayBrace('{a}'))
})

test('the two thefts name the same thing, in two versions', () => {
  const stolen = ['film-captain-america-the-first-avenger-2011/tonsberg', 'series-loki/s01/e01/tesseract-escape']
    .map((id) => segments.find((segment) => segment.id === id)!)
  for (const { name } of stolen) assert.match(name, /the Tesseract/)
  assert.deepEqual(stolen.map(({ linkedName }) => linkedIds(linkedName).at(-1)), ['item-tesseract/616', 'item-tesseract/2012'])
})

test('every entry has an emblem of its own', () => {
  const seen = new Map<string, string>()
  for (const { id, type, emblem, parentId } of everyone) {
    assert.match(emblem.monogram, /^[A-Z0-9]{1,3}$/, id)
    const look = [type, emblem.monogram, emblem.pattern, emblem.lane].join(' ')
    const twin = seen.get(look)
    // An entry may look like its own first variant: they are the same thing.
    assert.ok(twin === undefined || twin === parentId, `${id} looks just like ${twin}`)
    seen.set(look, id)
  }
})

test('a name is enough for a monogram', () => {
  assert.equal(defaultMonogram('Nick Fury'), 'NF')
  assert.equal(defaultMonogram('The Avengers'), 'AV')
  assert.equal(defaultMonogram('S.H.I.E.L.D.'), 'SH')
  assert.equal(defaultMonogram('Tønsberg'), 'TN')
})

test('search finds other names, punctuation and typing slips', () => {
  const all = compendium.entries.map((one) => shieldEntry(one, shield({ on: false }), names))
  assert.deepEqual(search(all, 'shield').map(({ entry: { id } }) => id), [
    'group-shield', 'item-captain-americas-shield', 'story-place-shield-crater-camp', 'item-sifs-sword-and-shield', 'item-uso-shield',
  ])
  assert.deepEqual(search(all, 'red skull').map(({ entry: { id }, alias }) => [id, alias]), [['character-johann-schmidt', 'Red Skull']])
  assert.equal(search(all, '').length, all.length)
  assert.equal(search(all, '?!').length, 0)
  assert.equal(closest(all, 'teseract')[0]!.id, 'item-tesseract')
  assert.deepEqual(closest(all, 'zzzzzz'), [])
  assert.equal(sortingName('The Avengers'), 'Avengers')
})

test('a variant with its own page is counted, but never as an entry', () => {
  // What the filter's "All" holds. It used to say 50 for this, where the heading said 49.
  const listed = [...compendium.entries, ...compendium.entries.flatMap(({ variants }) => variants.filter(({ promoted }) => promoted))]
  const count = countCompendium(listed)
  assert.deepEqual(count, countCompendium(everyone), 'the list and the whole Compendium')
  const { length } = compendium.entries
  // Loki's from 2012, and Gamora's from 2014.
  assert.deepEqual(count, { entries: length, variantPages: 2 })
  assert.equal(compendiumLabel(count), `${length} entries · 2 variant pages`)
  assert.equal(compendiumChip(count), `${length} · 2 variant pages`)
  // Search results, with the shield's copies.
  const found = search(listed.map((one) => shieldEntry(one, shield({ on: false }), names)), 'dogpool').map((match) => match.entry)
  assert.equal(compendiumLabel(countCompendium(found)), '1 variant page')
  assert.equal(compendiumChip(countCompendium([])), 'none')
  assert.equal(compendiumLabel(countCompendium([])), 'No entries')
})

test('only counts.ts counts the Compendium', () => {
  for (const page of ['CompendiumPage.tsx', 'SettingsPage.tsx']) {
    const code = readFileSync(join(import.meta.dirname, '..', 'src', 'pages', page), 'utf8')
    assert.doesNotMatch(code.replaceAll('compendium.entries.length === 0', ''), /\b(?:compendium\.entries|found|shown|listed|counted)(?:\.filter\(.*\))?\.length(?! (?:===|>) 0)/, page)
  }
})

test('entries and variants are found by id', () => {
  assert.deepEqual(findEntry(loaded.core, compendium, 'character-loki'), { id: 'character-loki', name: 'Loki', context: null })
  assert.equal((findEntry(loaded.core, compendium, 'character-deadpool/dogpool') as { name: string }).name, 'Dogpool')
  assert.equal(findEntry(loaded.core, compendium, 'character-nope'), 'not-found')
})

/** Everything about an entry that a title gives away, with the variants that are secrets themselves. */
function secretsOf(one: FullEntry): string[] {
  const own = [
    one.descriptionRevealedBy && one.description,
    ...one.aliases.filter(({ revealedBy }) => revealedBy).map(({ name }) => name),
    ...one.bio.filter(({ revealedBy }) => revealedBy).map(({ text }) => text),
  ]
  const whole = one.variants.filter(({ introducedBy }) => introducedBy.length > 0)
    .flatMap((variant) => [variant.name, variant.description, variant.playedBy, ...variant.links.map(({ url }) => url)])
  return [...own, ...whole, ...one.variants.flatMap(secretsOf)].filter((secret): secret is string => Boolean(secret))
}

test('nothing a title gives away is left in an entry until it is watched', () => {
  for (const one of compendium.entries.map(({ id }) => full(id))) {
    // The card and the page: what the index gives, and all of it once the entry's file is here.
    const card = JSON.stringify(shieldEntry(one, shield(), names))
    const shown = shieldFullEntry(one, shield(), names)
    // Someone who plays a variant that may be shown isn't a secret.
    const open = new Set(shown.variants.filter(({ hidden }) => !hidden).map(({ playedBy }) => playedBy))
    const text = JSON.stringify(shown)
    for (const secret of secretsOf(one)) {
      if (open.has(secret)) continue
      assert.ok(!text.includes(JSON.stringify(secret).slice(1, -1)), `${one.id}: ${secret}`)
      assert.ok(!card.includes(JSON.stringify(secret).slice(1, -1)), `${one.id}'s card: ${secret}`)
    }
  }
})

test('a variant from an unwatched title says only which title it is from', () => {
  const dogpool = shieldFullEntry(full('character-deadpool/dogpool'), shield(), names)
  assert.equal(dogpool.name, 'A variant from Deadpool & Wolverine')
  assert.ok(dogpool.hidden)
  assert.deepEqual([dogpool.universe, dogpool.playedBy, dogpool.description, dogpool.image, dogpool.links, dogpool.bio], [null, null, null, null, [], []])
  assert.ok(!hrefOf(dogpool).includes('dogpool'))
  // Two hidden variants can't be told apart by their emblems.
  assert.deepEqual(dogpool.emblem, shieldEntry(entry('character-loki/2012'), shield(), names).emblem)
  assert.equal(hrefOf(shieldEntry(entry('character-deadpool/dogpool'), shield({ on: false }), names)), '/compendium/character-deadpool/dogpool')
  assert.equal(hrefOf({ ...dogpool, id: 'character-loki/2012', parentId: 'character-loki', promoted: false, hidden: false }), '/compendium/character-loki?tab=variants&v=2012')
})

test('watching the title, or revealing everything, opens the whole entry', () => {
  const loki = full('character-loki')
  const whole = shieldFullEntry(loki, shield({ on: false }), names)
  const watched = shieldFullEntry(loki, shield({ watched: new Set(['series-loki/s01/e01']) }), names)
  const revealed = shieldFullEntry(loki, shield({ revealed: new Set(hiddenIn(loki, shield())) }), names)
  for (const shown of [watched, revealed]) {
    assert.ok(shown.bio.every(({ text }) => text !== null))
    assert.deepEqual(shown.variants.map(({ name }) => name), whole.variants.map(({ name }) => name))
  }
  assert.deepEqual(hiddenIn(loki, shield({ on: false })), [])
})

test('who is in a segment is hidden with it, and a hidden variant goes by its entry’s name', () => {
  const home = segments.find(({ id }) => id === 'film-deadpool-and-wolverine-2024/wades-world')!
  const { cast } = loaded.title(home.titleId)
  assert.deepEqual(shownInSegment(home, cast, compendium, shield()), [])
  const shown = shownInSegment(home, cast, compendium, shield({ on: false })).map(({ name }) => name)
  for (const name of ['Deadpool', 'Wolverine', 'Dogpool', 'Nicepool']) assert.ok(shown.includes(name), name)
  // The segment revealed on its own, with the variants in it still hidden.
  const partly = shownInSegment(home, cast, compendium, shield({ revealed: new Set([home.id]) }))
  assert.ok(partly.some(({ name }) => name === 'Deadpool'))
  assert.ok(partly.every(({ id, name }) => !/pool\/(dog|nice)/.test(id) && !/Dogpool|Nicepool/.test(name)))
  assert.equal(new Set(partly.map(({ id }) => id)).size, partly.length)
})

test('an entry’s appearances are in timeline order, one row a segment, and being set in a universe counts', () => {
  const rows = (id: string) => appearancesOf(shieldFullEntry(full(id), shield({ on: false }), names), segments, shield({ on: false }))
  assert.deepEqual(rows('item-tesseract').map(({ segment }) => segment.id), [
    'film-captain-america-the-first-avenger-2011/tonsberg', 'film-captain-america-the-first-avenger-2011/wartime',
    'film-avengers-endgame-2019/1970-camp-lehigh', 'film-captain-marvel-2019/lawson-crash', 'film-captain-marvel-2019/main', 'film-thor-2011/tesseract',
    'film-the-avengers-2012/pegasus', 'film-the-avengers-2012/recruits', 'film-the-avengers-2012/helicarrier',
    'film-the-avengers-2012/new-york', 'film-the-avengers-2012/farewell',
    'film-avengers-endgame-2019/2012-tesseract', 'series-loki/s01/e01/tesseract-escape', 'film-thor-the-dark-world-2013/aftermath',
    'film-guardians-of-the-galaxy-2014/knowhere', 'film-avengers-age-of-ultron-2015/farm',
    'film-thor-ragnarok-2017/ragnarok', 'film-avengers-infinity-war-2018/statesman', 'series-loki/s01/e01/tva',
  ])
  const tva = rows('group-tva')
  assert.equal(tva.find(({ segment }) => segment.id === 'series-loki/s01/e01/tva')!.type, 'setting')
  const deadpool = rows('character-deadpool').filter(({ segment }) => segment.id === 'film-deadpool-and-wolverine-2024/wades-world')
  assert.equal(deadpool.length, 1)
  assert.equal(deadpool[0]!.variants.length, 20)
  const hidden = appearancesOf(shieldFullEntry(full('item-tesseract'), shield(), names), segments, shield())
  assert.equal(hidden.length, 19)
  assert.ok(hidden.every(({ segment }) => /part \d+ of \d+/.test(segment.name)))
})

// Pictures. None ship, so these use one drawn here: plain stripes.
const FILE = 'character-loki.png'
const FIELDS = `image:
  file: ${FILE}
  credit: The test suite
  source: https://example.com/stripes
  alt: Plain stripes
`
async function addPicture(fields = FIELDS, file = FILE, width = 1600, height = 1200) {
  const stripes = Buffer.alloc(width * height * 3, 0).map((_, i) => (Math.floor(i / 3 / 40) % 2 ? 230 : 40))
  const path = join(dir, 'images', 'compendium', file)
  mkdirSync(dirname(path), { recursive: true })
  await sharp(stripes, { raw: { width, height, channels: 3 } }).withMetadata({ exif: { IFD0: { Artist: 'SECRET' } } }).png().toFile(path)
  if (fields) writeFileSync(join(dir, LOKI), `${readFileSync(join(dir, LOKI), 'utf8')}${fields}`)
  return path
}

test('no picture ships', () => {
  assert.ok(everyone.every(({ image }) => image === null))
})

test('a picture becomes a small WebP with nothing left of its metadata, and reaches the app with its credit', async () => {
  await addPicture()
  const data = loadDataset(dir)
  const ready = await readyImages(dir, data)
  const { file, width, height, bytes } = ready.get('character-loki')!
  assert.match(file, /^character-loki\.[0-9a-f]{16}\.webp$/)
  assert.deepEqual([width, height], [MAX_IMAGE_SIDE, 600])
  const made = await sharp(bytes).metadata()
  assert.equal(made.format, 'webp')
  assert.equal(made.exif, undefined)
  assert.ok(!Buffer.from(bytes).includes('SECRET'))
  const loki = (await loadSplit(data, ready)).compendium.byId.get('character-loki')!
  assert.deepEqual(loki.image, {
    file, width, height, alt: 'Plain stripes', credit: 'The test suite', sourceUrl: 'https://example.com/stripes', licence: null,
  })
})

test('a small picture is never made larger', async () => {
  await addPicture(FIELDS, FILE, 300, 200)
  const { width, height } = (await readyImages(dir, loadDataset(dir))).get('character-loki')!
  assert.deepEqual([width, height], [300, 200])
})

for (const field of ['credit', 'source', 'alt'] as const) {
  test(`a picture without ${field} fails, by file and field`, async () => {
    await addPicture(FIELDS.replace(new RegExp(`  ${field}: .*\n`), ''))
    assert.match(problems(), new RegExp(`character-loki\\.yaml → image\\.${field}: is required`))
  })
}

test('a picture that is missing, misnamed, unused, on another site or too large fails', async () => {
  const path = await addPicture()
  rmSync(path)
  assert.match(problems(), /image\.file: "character-loki\.png" is not in data\/images\/compendium\//)
  writeFileSync(path, Buffer.alloc(MAX_IMAGE_BYTES + 1))
  assert.match(problems(), /image\.file: "character-loki\.png" is 5\.0 MB; the limit is 5 MB/)
  edit(LOKI, `file: ${FILE}`, 'file: https://example.com/loki.png')
  assert.match(problems(), /image\.file: must be a .* file in data\/images\/compendium\/, never a web address/)
  edit(LOKI, 'file: https://example.com/loki.png', 'file: thor.png')
  assert.match(problems(), /must be named after its entry: "character-loki\.jpg"/)
  edit(LOKI, 'file: thor.png', `file: ${FILE}`)
  edit(LOKI, FIELDS, '')
  assert.match(problems(), /images\/compendium\/character-loki\.png.*no entry uses this picture/)
})

test('a file that isn’t a picture fails', async () => {
  writeFileSync(await addPicture(), 'not a picture')
  await assert.rejects(readyImages(dir, loadDataset(dir)), /image\.file: "character-loki\.png" can't be read as a picture/)
})

test('a variant’s picture sits in its entry’s folder', async () => {
  await addPicture('', 'character-loki/2012.png')
  edit(LOKI, '    emblem: { monogram: L12 }\n', `    emblem: { monogram: L12 }\n${FIELDS.replace(FILE, 'character-loki/2012.png').replace(/^(?=.)/gm, '    ')}`)
  assert.equal(problems(), '')
  assert.match((await readyImages(dir, loadDataset(dir))).get('character-loki/2012')!.file, /^character-loki\.2012\.[0-9a-f]{16}\.webp$/)
})

test('a picture is hidden with the variant, or with the line that says what its entry is', () => {
  const picture = { file: 'x.webp', width: 1, height: 1, alt: 'A twist', credit: 'Someone', sourceUrl: 'https://example.com', licence: null }
  for (const id of ['character-loki/2012', 'concept-the-emergence']) {
    const one = { ...entry(id), image: picture }
    assert.equal(shieldEntry(one, shield(), names).image, null, id)
    assert.equal(shieldEntry(one, shield({ on: false }), names).image, picture, id)
  }
})

test('an entry may have one variant only when it says which world that version is from', async () => {
  const { entrySchema } = await import('../scripts/lib/schema.ts')
  const variant = { id: 'character-test/home', name: 'Test', description: 'Test only.', introduced_by: 'none', source: { ref: 'source-in-title' } }
  const entry = { id: 'character-test', type: 'character', name: 'Test', description: 'Test only.', source: { ref: 'source-in-title' } }
  assert.ok(entrySchema.safeParse({ ...entry, variants: [{ ...variant, universe: 'universe-test-home' }] }).success)
  const lone = entrySchema.safeParse({ ...entry, variants: [variant] })
  assert.ok(!lone.success && /one with its/.test(lone.error.message))
})
