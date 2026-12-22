import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { checkChangelog, checkSpoilers, hiddenNames, publicNames, readCompendium, readTitles } from '../scripts/check-changelog.js'

const release = (extra: object = {}) => ({
  version: '0.1.0', date: '2026-12-19', title: 'T', sections: { New: ['x'] }, ...extra,
})
const check = (...releases: object[]) => checkChangelog(JSON.stringify({ releases }), '0.1.0').join('\n')

test('accepts a valid changelog', () => {
  assert.equal(check(release()), '')
  assert.equal(check(release(), release({ version: '0.0.10' }), release({ version: '0.0.9' })), '')
  assert.equal(check(release({ sections: { Data: ['x'] } })), '')
})

const breakages: [name: string, message: string, expected: RegExp][] = [
  ['invalid JSON', checkChangelog('{', '0.1.0').join(), /not valid JSON/],
  ['no releases array', checkChangelog('{}', '0.1.0').join(), /"releases" array/],
  ['empty releases', check(), /is empty/],
  ['a non-semver version', check(release({ version: 'v0.1' })), /not a semver/],
  ['a date in another format', check(release({ date: '19/12/2026' })), /not a real YYYY-MM-DD/],
  ['a date that does not exist', check(release({ date: '2026-02-30' })), /not a real YYYY-MM-DD/],
  ['an unknown section', check(release({ sections: { Added: ['x'] } })), /unknown section "Added"/],
  ['an empty section', check(release({ sections: { New: [] } })), /non-empty array/],
  ['ascending versions', check(release(), release({ version: '0.2.0' })), /must be lower than/],
  ['a repeated version', check(release(), release()), /must be lower than/],
  ['a different package.json version', checkChangelog(JSON.stringify({ releases: [release()] }), '0.0.9').join(), /package\.json is at 0\.0\.9/],
]

for (const [name, message, expected] of breakages) {
  test(`rejects ${name}`, () => {
    assert.match(message, expected)
  })
}

// The changelog is read by everyone, with nothing ticked: it may name nothing the spoiler shield hides.
const OLD_0_6_0 =
  'Characters and items that exist in more than one universe show their variants side by side: the Loki most films follow and the one who got away in 2012, or the Tesseract in both timelines. Dogpool has a page of its own.'
const entries = [
  {
    id: 'character-deadpool', name: 'Deadpool', aliases: ['Wade Wilson'],
    variants: [
      { id: 'character-deadpool/10005', name: 'Deadpool of the Fox X-Men universe', introduced_by: 'none' },
      { id: 'character-deadpool/dogpool', name: 'Dogpool', aliases: ['Mary Puppins'], introduced_by: 'film-deadpool-and-wolverine-2024' },
      { id: 'character-deadpool/plain', name: 'Deadpool', introduced_by: 'film-deadpool-and-wolverine-2024' },
    ],
  },
  { id: 'character-johann-schmidt', name: 'Johann Schmidt', aliases: [{ name: 'Red Skull', revealed_by: 'film-captain-america-the-first-avenger-2011' }] },
]
const log = (...lines: string[]) => JSON.stringify({ releases: [release({ sections: { New: lines } })] })

test('hidden names are hidden variants’ names and aliases, and spoiler aliases, unless shown elsewhere', () => {
  const hidden = hiddenNames(entries)
  assert.deepEqual([...hidden.keys()].sort(), ['dogpool', 'mary puppins', 'red skull'])
})

test('the changelog check fails on a hidden name, whatever its case or quotes, and only on whole words', () => {
  const hidden = hiddenNames(entries)
  assert.match(checkSpoilers(log(OLD_0_6_0), hidden).join(), /names “Dogpool”/)
  assert.match(checkSpoilers(log('Meet “MARY PUPPINS”.'), hidden).join(), /Mary Puppins/)
  assert.match(checkSpoilers(log('The Red Skull’s page.'), hidden).join(), /Red Skull/)
  assert.equal(checkSpoilers(log('Deadpool and Wade Wilson. Dogpoolish is not a name.'), hidden).length, 0)
})

test('a hidden variant’s actor is hidden too, unless they play someone shown', () => {
  const cast = [
    { id: 'character-proxima-midnight', name: 'Proxima Midnight', played_by: 'Carrie Coon', variants: [
      { id: 'character-proxima-midnight/616', name: 'Proxima Midnight of the Sacred Timeline', played_by: 'Carrie Coon', introduced_by: 'none' },
      { id: 'character-proxima-midnight/2014', name: 'Proxima Midnight from 2014', played_by: 'Monique Ganderton', introduced_by: 'film-avengers-endgame-2019' },
    ] },
  ]
  const hidden = hiddenNames(cast)
  assert.match(checkSpoilers(log('The Compendium named Monique Ganderton.'), hidden, publicNames(cast)).join(), /Monique Ganderton/)
  assert.equal(checkSpoilers(log('Carrie Coon plays her.'), hidden, publicNames(cast)).length, 0)
})

// A hidden alias can be part of a public name: a film's title, or another entry's name.
const bucky = [
  { id: 'character-bucky-barnes', name: 'Bucky Barnes', aliases: [{ name: 'The Winter Soldier', revealed_by: 'film-captain-america-the-winter-soldier-2014' }] },
  { id: 'item-winter-soldiers-arm', name: 'The Winter Soldier’s arm' },
  ...entries,
]
const titles = [
  { id: 'film-captain-america-the-winter-soldier-2014', name: 'Captain America: The Winter Soldier' },
  { id: 'series-loki', name: 'Loki', seasons: [{ episodes: [{ name: 'Glorious Purpose' }] }] },
  { id: 'film-red-skull', name: 'Red Skull' },
]

test('a hidden name that is exactly a title’s name is shown, so it isn’t hidden', () => {
  const hidden = hiddenNames(bucky, titles)
  assert.deepEqual([...hidden.keys()].sort(), ['dogpool', 'mary puppins', 'the winter soldier'])
  assert.ok(publicNames(bucky, titles).includes('Glorious Purpose'))
})

test('the changelog may use a public title or entry name whole, even when it holds a hidden name', () => {
  const hidden = hiddenNames(bucky, titles)
  const shown = publicNames(bucky, titles)
  const check = (...lines: string[]) => checkSpoilers(log(...lines), hidden, shown)
  assert.deepEqual(check('Captain America: The Winter Soldier is complete.'), [])
  assert.deepEqual(check('“captain america: the winter soldier” and The Winter Soldier’s arm have pages.'), [])
  assert.deepEqual(check('Captain America: The Winter Soldier, then Captain America: The Winter Soldier again.'), [])
})

test('a hidden name used by itself still fails, next to a public name or without one', () => {
  const hidden = hiddenNames(bucky, titles)
  const shown = publicNames(bucky, titles)
  const check = (...lines: string[]) => checkSpoilers(log(...lines), hidden, shown).join()
  assert.match(check('Bucky is the Winter Soldier.'), /names “The Winter Soldier”/)
  assert.match(check('In Captain America: The Winter Soldier, the Winter Soldier is Bucky.'), /The Winter Soldier/)
  assert.match(check('The Winter Soldier: a film.'), /The Winter Soldier/)
  assert.match(check('Captain America: The Winter Soldier introduces Dogpool.'), /Dogpool/)
  // Without the public names, the title is caught too, as before.
  assert.match(checkSpoilers(log('Captain America: The Winter Soldier'), hidden).join(), /The Winter Soldier/)
})

test('the real changelog names nothing the shield hides, and its old 0.6.0 wording did', () => {
  const root = join(import.meta.dirname, '..')
  const compendium = readCompendium(join(root, 'data', 'compendium'))
  const titleFiles = readTitles(join(root, 'data', 'titles'))
  const hidden = hiddenNames(compendium, titleFiles)
  const changelog = readFileSync(join(root, 'CHANGELOG.json'), 'utf8')
  assert.deepEqual(checkSpoilers(changelog, hidden, publicNames(compendium, titleFiles)), [])
  assert.match(checkSpoilers(log(OLD_0_6_0), hidden).join(), /Dogpool/)
  // The Winter Soldier is hidden in the real data, and the film's name may still be written.
  assert.ok(hidden.has('the winter soldier'))
  assert.deepEqual(checkSpoilers(log('Captain America: The Winter Soldier'), hidden, publicNames(compendium, titleFiles)), [])
})
