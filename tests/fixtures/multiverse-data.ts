// A copy of the real data with test-only uses of the shapes that Phase 4's multiverse films need, as
// docs/proposals/phase-4-multiverse.md recommends: a visitor from a world whose canon set isn't placed yet, sent home again; a
// counterpart in another world and one in a branch; someone else's name used as an alias; one book with a copy in each of two
// worlds, both destroyed in a third; a spell that everyone forgets; and a death that isn't shown. Written outside the repo.
// Everything that isn't real data says "Test only". No real title, date or number is claimed by it.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { copyData } from './heist-data.ts'

const read = (dir: string, file: string) => readFileSync(join(dir, file), 'utf8').replaceAll('\r\n', '\n')
const write = (dir: string, file: string, text: string) => writeFileSync(join(dir, file), text)
const append = (dir: string, file: string, text: string) => write(dir, file, `${read(dir, file).trimEnd()}\n${text}`)

export const FILM = 'film-test-multiverse-2099'
export const HOME_FILM = 'film-test-home-world-2004'
export const ARRIVAL = `${FILM}/arrival`
export const IN_838 = `${FILM}/in-838`
export const SENT_HOME = `${FILM}/sent-home`
export const WHAT_IF = `${FILM}/what-if`
export const BETWEEN = `${FILM}/between`
export const HOME_LIFE = `${HOME_FILM}/home-life`

export const HOME = 'universe-test-home'
export const WORLD_838 = 'universe-test-838'
export const WHAT_IF_WORLD = 'universe-test-what-if'

export const VISITOR = 'character-spider-man/test-visitor'
export const PEGGY = 'character-peggy-carter'
export const MARIA = 'character-maria-rambeau'
export const BOOK = 'item-test-darkhold'
export const SPELL = 'concept-test-forgetting'
/** A place in no world, set in the outside-time setting that holds such places (decisions 8, 9 and 11). */
export const NOWHERE = 'story-place-test-between-worlds'
export const BEYOND = 'universe-beyond-the-worlds'
export const PETER = 'character-spider-man/616'

const UNIVERSES = `
# ---- Test only: the multiverse fixture ----
- id: ${HOME}
  name: Test visitors’ world
  kind: universe
  canon_set: canon-sony-live-action
  designation:
    name: Earth-TEST
    status: fan
    source: { ref: source-wikipedia-mcu-multiverse }
    note: Test only. A made-up number, fan-assigned.
  lane_order: 90
  description: Test only. A world from a canon set nobody has placed yet.

- id: ${WORLD_838}
  name: Test counterpart world
  kind: universe
  canon_set: canon-mcu
  designation: null
  lane_order: 40
  description: Test only. A world with its own versions of people from the main one.

- id: ${WHAT_IF_WORLD}
  name: Test What If world
  kind: branch
  parent: universe-earth-616
  canon_set: canon-mcu
  default: false
  designation: null
  lane_order: 50
  description: Test only. A world that split off from the main one, waiting to be asked for.
`

const VISITOR_VARIANT = `  - id: ${VISITOR}
    universe: ${HOME}
    introduced_by: ${FILM}
    name: Test visiting Spider-Man
    description: Test only. A Spider-Man from a world nobody has placed yet.
    emblem: { monogram: TV }
    source: { ref: source-wikipedia-mcu-multiverse }
`

const PEGGY_VARIANTS = `variants:
  - id: ${PEGGY}/616
    universe: universe-earth-616
    introduced_by: none
    name: Peggy Carter of the Sacred Timeline
    description: Test only. The Peggy Carter most of the films follow.
    source: { ref: source-mcu-wiki, locator: Peggy Carter }
  - id: ${PEGGY}/test-838
    universe: ${WORLD_838}
    introduced_by: ${FILM}
    name: Test counterpart Peggy
    aliases: [Captain Carter]
    description: Test only. Another world's own Peggy Carter, who took the serum.
    source: { ref: source-wikipedia-mcu-multiverse }
  - id: ${PEGGY}/test-what-if
    universe: ${WHAT_IF_WORLD}
    introduced_by: ${FILM}
    name: Test What If Peggy
    description: Test only. A Peggy Carter whose world split off from the main one.
    source: { ref: source-wikipedia-mcu-multiverse }
    comes_from:
      variant: ${PEGGY}/616
      segment: ${WHAT_IF}
      kind: branch
      source: { ref: source-wikipedia-mcu-multiverse }
`

// Captain Marvel is someone else's name. Here it is an alias of a counterpart, never a variant of Carol Danvers.
const MARIA_VARIANTS = `variants:
  - id: ${MARIA}/616
    universe: universe-earth-616
    introduced_by: none
    name: Maria Rambeau of the Sacred Timeline
    description: Test only. The Maria Rambeau of Captain Marvel.
    source: { ref: source-mcu-wiki, locator: Maria Rambeau }
  - id: ${MARIA}/test-838
    universe: ${WORLD_838}
    introduced_by: ${FILM}
    name: Test counterpart Maria
    aliases: [Captain Marvel]
    description: Test only. Another world's own Maria Rambeau.
    source: { ref: source-wikipedia-mcu-multiverse }
`

const BOOK_ENTRY = `id: ${BOOK}
type: item
subtype: book
name: The Test Darkhold
description: Test only. A book of dark magic with a copy in more than one world.
source: { ref: source-wikipedia-mcu-multiverse }
variants:
  - id: ${BOOK}/616
    universe: universe-earth-616
    introduced_by: none
    name: The main world's test book
    description: Test only. The copy in the Sacred Timeline.
    source: { ref: source-wikipedia-mcu-multiverse }
  - id: ${BOOK}/test-838
    universe: ${WORLD_838}
    introduced_by: ${FILM}
    name: The counterpart world's test book
    description: Test only. The copy in the counterpart world.
    source: { ref: source-wikipedia-mcu-multiverse }
`

const SPELL_ENTRY = `id: ${SPELL}
type: concept
subtype: event
name: The Test Forgetting
description: Test only. A spell that makes the whole world forget one person.
introduced_by: ${FILM}
source: { ref: source-wikipedia-mcu-multiverse }
`

const PLACE_ENTRY = `id: ${NOWHERE}
type: place
name: The Test Space Between
description: Test only. A place between the worlds, belonging to none of them.
introduced_by: ${FILM}
source: { ref: source-wikipedia-mcu-multiverse }
`

const FACTS = '    facts_source: { ref: source-wikipedia-mcu-multiverse }\n'
const PLACED = (universe: string, when: string) => `    universe: ${universe}
    when: ${when}
    placement: fan-placed
    source: { ref: source-wikipedia-mcu-multiverse }
    note: Test only.
${FACTS}`

/** `visit` is the segment the visitor set off from, once their own film is in the data. */
const multiverseFilm = (visit: string | null) => {
  const from = visit === null ? '' : `, travelled_from: ${visit}`
  return `id: ${FILM}
name: "Test: Multiverse"
kind: film
scope: marvel-studios
canon_set: canon-mcu
canon: { status: core, source: { ref: source-in-title }, note: Test only. }
release_date: 2099-01-01
segments:
  - id: ${ARRIVAL}
    name: Test only. A Spider-Man arrives from another world
${PLACED('universe-earth-616', '{ start: 2024, precision: year }')}    appears:
      - { id: ${PETER}, type: lead }
      - { id: ${VISITOR}, type: supporting${from} }
      - { id: ${BOOK}/616, type: supporting }
    events:
      - { who: ${VISITOR}${from}, kind: crosses, to: universe-earth-616, text: Test only. He arrives from his own world. }
    custody:
      - { item: ${BOOK}/616, holder: ${PETER}, how: held, text: Test only. }
  - id: ${IN_838}
    name: Test only. Peter meets another world's people
${PLACED(WORLD_838, '{ start: 2024, precision: year }')}    appears:
      - { id: ${PETER}, type: lead }
      - { id: ${PEGGY}/test-838, type: supporting }
      - { id: ${MARIA}/test-838, type: supporting }
      - { id: ${BOOK}/test-838, type: supporting }
    events:
      - { who: ${PETER}, kind: crosses, to: ${WORLD_838}, text: Test only. He goes to the counterpart world. }
    custody:
      - { item: ${BOOK}/test-838, holder: ${PEGGY}/test-838, how: held, text: Test only. }
  - id: ${SENT_HOME}
    name: Test only. The visitor is sent home, and Peter forgotten
${PLACED('universe-earth-616', '{ start: 2024, precision: year }')}    appears:
      - { id: ${PETER}, type: lead }
      - { id: ${VISITOR}, type: supporting${from} }
      - { id: ${SPELL}, type: supporting }
      - { id: character-mj, type: supporting }
      - { id: ${MARIA}/test-838, type: mentioned }
      - { id: ${BOOK}/616, type: supporting }
      - { id: ${BOOK}/test-838, type: mentioned }
    events:
      - { who: ${VISITOR}${from}, kind: crosses, to: ${HOME}, text: Test only. He is sent back to his own world. }
      - { who: ${PETER}, kind: becomes, text: Test only. Everyone forgets who he is. }
      - { who: ${MARIA}/test-838, kind: dies, text: Test only. She dies before this part; it isn't shown. }
    custody:
      - { item: ${BOOK}/616, holder: nobody, how: destroyed, from: ${PETER}, text: Test only. }
      - { item: ${BOOK}/test-838, holder: nobody, how: destroyed, text: Test only. Every copy goes at once. }
  - id: ${WHAT_IF}
    name: Test only. In a branch, Peggy takes the serum
${PLACED(WHAT_IF_WORLD, '{ start: 1943, precision: year }')}    appears:
      - { id: ${PEGGY}/test-what-if, type: lead }
  - id: ${BETWEEN}
    name: Test only. Peter runs through the space between worlds
${PLACED(BEYOND, '{ outside_time: true }')}    appears:
      - { id: ${PETER}, type: lead }
      - { id: ${NOWHERE}, type: supporting }
    locations:
      - { who: ${PETER}, place: ${NOWHERE} }
`
}

const HOME_WORLD_FILM = `id: ${HOME_FILM}
name: "Test: Home World"
kind: film
scope: sony-ssu
canon_set: canon-sony-live-action
canon: { status: core, source: { ref: source-in-title }, note: Test only. }
release_date: 2004-01-01
segments:
  - id: ${HOME_LIFE}
    name: Test only. The visitor at home, before he sets off
${PLACED(HOME, '{ start: 2004, precision: year }')}    appears:
      - { id: ${VISITOR}, type: lead }
`

/** Every mention of an entry in the title files, as one of its variants: what the build asks for when an entry gains variants. */
function toVariant(dir: string, id: string, variant: string) {
  const mention = new RegExp(`${id}(?![a-z0-9/-])`, 'g')
  for (const file of readdirSync(join(dir, 'titles'))) {
    const text = read(dir, `titles/${file}`)
    if (mention.test(text)) write(dir, `titles/${file}`, text.replace(mention, variant))
  }
}

/**
 * The multiverse fixture, written into `dir`. With `homeFilm`, the visitor's own film is in the data too, as it will be when its
 * canon set is placed, and his visit says where he set off from. Nothing else changes.
 */
export function writeMultiverseData(from: string, dir: string, { homeFilm = false } = {}): string {
  copyData(from, dir)
  append(dir, 'universes.yaml', UNIVERSES)
  const spiderMan = read(dir, 'compendium/character-spider-man.yaml')
  assert.ok(spiderMan.trimEnd().endsWith('source: { ref: source-wikipedia-no-way-home, locator: Cast }'), 'Spider-Man’s variants are no longer last in his file')
  append(dir, 'compendium/character-spider-man.yaml', VISITOR_VARIANT)
  append(dir, `compendium/${PEGGY}.yaml`, PEGGY_VARIANTS)
  append(dir, `compendium/${MARIA}.yaml`, MARIA_VARIANTS)
  toVariant(dir, PEGGY, `${PEGGY}/616`)
  toVariant(dir, MARIA, `${MARIA}/616`)
  write(dir, `compendium/${BOOK}.yaml`, BOOK_ENTRY)
  write(dir, `compendium/${SPELL}.yaml`, SPELL_ENTRY)
  write(dir, `compendium/${NOWHERE}.yaml`, PLACE_ENTRY)
  write(dir, `titles/${FILM}.yaml`, multiverseFilm(homeFilm ? HOME_LIFE : null))
  if (homeFilm) write(dir, `titles/${HOME_FILM}.yaml`, HOME_WORLD_FILM)
  return dir
}
