import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { checkChangelog, checkSpoilers, checkStories, entryNames, hiddenNames, publicNames, readCompendium, readTitles, titleNames } from '../scripts/check-changelog.js'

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

// The shield doesn't cover the changelog, so it never tells a story: what the data and features are, never what happens.
const people = [
  { id: 'character-thanos', name: 'Thanos', variants: [{ id: 'character-thanos/616', name: 'Thanos of the Sacred Timeline', introduced_by: 'none' }] },
  { id: 'character-maria-hill', name: 'Maria Hill' },
  { id: 'character-steve-rogers', name: 'Steve Rogers', aliases: ['Captain America'] },
  { id: 'character-iron-man', name: 'Iron Man' },
]
const films = [{ name: 'Avengers: Endgame' }, { name: 'Iron Man 3' }, { name: 'Captain America: The First Avenger' }]
const stories = (...lines: string[]) => checkStories(log(...lines), entryNames(people), titleNames(films))

test('the story check fails on a line that says what happens', () => {
  const fails: [line: string, expected: RegExp][] = [
    ['Everyone who vanished is back by the end of Endgame.', /a vanishing/],
    ['Who died, came back or changed, for all eight titles.', /a death/],
    ['Who died, came back or changed, for all eight titles.', /a return/],
    ['They return in the battle.', /a return/],
    ['Everyone lost in the Blip.', /the Blip/],
    ['After the snap, half are gone.', /the Blip/],
    ['Endgame’s time heist is in full.', /time travel/],
    ['The trips to 2012 and 2013.', /time travel/],
    ['She travels to Vormir.', /time travel/],
    ['Each has a version that comes from 2014.', /a version from another year/],
    ['The 2014 variants are in.', /a version from another year/],
    ['Where he spends his last years is marked disputed.', /how a story ends/],
    ['The film’s ending is placed.', /how a story ends/],
    ['Thanos from 2014 is in.', /names “thanos” beside another year/],
    ['The day Captain America wakes up.', /names “captain america” beside a waking/],
    ['Thanos is marked “Returned”.', /names “thanos” beside a return/],
    ['Steve Rogers becomes someone else.', /names “steve rogers” beside a change/],
  ]
  for (const [line, expected] of fails) assert.match(stories(line).join('\n'), expected, line)
})

test('the story check passes a line that describes the data or a feature', () => {
  for (const line of [
    'Avengers: Endgame is placed in full, with every scene’s date and each Infinity Stone’s timeline through it.',
    'Someone visiting from another year now has a row of their own on their Compendium timeline.',
    'An item’s timeline can now mark a handover “Returned”, and one thing can be held inside another.',
    'Gaps are drawn as “Vanished” only when a source says so.',
    'Eight Compendium entries gain variants, each hidden until you watch the film that shows it.',
    'Two parts from Iron Man 3 are fan-placed, from 2013 on.', // a title holding a name is the film, not the man
    'Thanos of the Sacred Timeline has a story now.',
    'From 5000 BCE to this year.',
    'Settings can bring it back.',
  ]) assert.deepEqual(stories(line), [], line)
})

test('the real changelog tells no story, and its old 0.11.2 wording did', () => {
  const root = join(import.meta.dirname, '..')
  const compendium = readCompendium(join(root, 'data', 'compendium'))
  const titleFiles = readTitles(join(root, 'data', 'titles'))
  const check = (text: string) => checkStories(text, entryNames(compendium), titleNames(titleFiles))
  assert.deepEqual(check(readFileSync(join(root, 'CHANGELOG.json'), 'utf8')), [])
  const old = check(log(
    'Everyone who vanished at the end of Infinity War is back by the end of Endgame, but for Maria Hill.',
    'Where Steve Rogers spends his last years is marked disputed.',
    'Thanos, Gamora, Nebula and the Black Order each have two versions now: one from the main timeline, and one that comes from 2014.',
  )).join('\n')
  for (const expected of [/maria hill/, /steve rogers/, /a version from another year/]) assert.match(old, expected)
})
