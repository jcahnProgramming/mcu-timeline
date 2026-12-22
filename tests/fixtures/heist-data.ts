// A copy of the real data with test-only uses of every field the time heist needs: Steve and the sceptre of 2015 visiting the
// Battle of New York, a thing put back, the Tesseract inside its machine, an event told later, a date taken from another scene,
// a disputed placement, a vanishing, a variant two titles introduce, and an entry a title introduces. Written outside the repo.
import assert from 'node:assert/strict'
import { cpSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** A copy of `from` in `dir`, with `edits` made: [file, from, to]. Each must be found. */
export function copyData(from: string, dir: string, edits: [file: string, from: string, to: string][] = []): string {
  cpSync(from, dir, { recursive: true })
  for (const [file, before, after] of edits) {
    const path = join(dir, file)
    const text = readFileSync(path, 'utf8').replaceAll('\r\n', '\n')
    assert.ok(text.includes(before), `fixture text not found in ${file}: ${before}`)
    writeFileSync(path, text.replace(before, () => after))
  }
  return dir
}
const write = (dir: string, file: string, text: string) => writeFileSync(join(dir, file), text)

export const AVENGERS = 'titles/film-the-avengers-2012.yaml'
export const ULTRON = 'titles/film-avengers-age-of-ultron-2015.yaml'
export const LOKI = 'compendium/character-loki.yaml'
/** Loki's 2012 variant's introducers in the real data, which the fixture changes. */
export const LOKI_INTRODUCED = 'introduced_by: [film-avengers-endgame-2019, series-loki/s01/e01]'
export const SERIES = 'titles/series-loki.yaml'
export const RAID = 'film-avengers-age-of-ultron-2015/raid'
export const NEW_YORK = 'film-the-avengers-2012/new-york'
export const MASTER = 'film-the-avengers-2012/master'

// In New York: Steve and the sceptre of 2015 are there too, and he puts it back. The Tesseract is set in its machine.
export const NY_APPEARS = '      - { id: character-loki/616, type: lead }\n      - { id: group-avengers, type: lead }\n'
export const NY_VISITORS = `${NY_APPEARS}      - { id: character-captain-america, type: guest, travelled_from: ${RAID} }
      - { id: item-lokis-sceptre, type: guest, travelled_from: ${RAID} }
`
export const NY_CUSTODY = '      - { item: item-tesseract/616, holder: character-erik-selvig, how: kept, text: It powers his machine on the roof of Stark Tower., source: { ref: source-mcu-wiki, locator: Tesseract } }\n'
export const NY_VISIT_CUSTODY = `${NY_CUSTODY}      - { item: item-tesseract/616, holder: item-tesseract-accelerator, how: given, from: character-erik-selvig, text: Test only. It is set in the machine. }
      - { item: item-lokis-sceptre, holder: character-captain-america, how: held, travelled_from: { item: ${RAID}, holder: ${RAID} }, text: Test only. He brings it. }
      - { item: item-lokis-sceptre, holder: nobody, how: returned, from: character-captain-america, travelled_from: { item: ${RAID}, from: ${RAID} }, text: Test only. He puts it back. }
`
// Hawkeye vanishes after New York and is back for the raid. Strucker's change is told in 2015 and happened in 2012.
export const RAID_EVENTS = '      - { who: character-doctor-list, kind: dies, text: He is shot as he runs from the castle., source: { ref: source-mcu-wiki, locator: List } }\n'
export const MASTER_WHEN = '  - id: film-the-avengers-2012/master\n    name: \'{The Other|character-the-other} tells his master that he has failed (mid-credits)\'\n    universe: universe-earth-616\n    when: { start: 2012, precision: year, as_stated: Spring 2012 }\n'
export const GAUNTLET = "    when: { start: 2015, precision: year }\n    placement: fan-placed\n    source: { ref: source-mcu-wiki, locator: Infinity Gauntlet }"
export const SECRET = `id: concept-test-secret
type: concept
name: The Test Secret
aliases: [The Hidden Test]
description: A test-only entry that a later film introduces.
introduced_by: film-avengers-age-of-ultron-2015
source: { ref: source-mcu-wiki, locator: Test }
`
export const RAID_APPEARS = '      - { id: item-ultron-sentries, type: guest }\n'

/** The heist fixture, written into `dir`. */
export const writeHeistData = (from: string, dir: string): string => {
  copyData(from, dir, [
    [AVENGERS, NY_APPEARS, NY_VISITORS],
    [AVENGERS, NY_CUSTODY, NY_VISIT_CUSTODY],
    [AVENGERS, MASTER_WHEN, MASTER_WHEN.replace('when: { start: 2012, precision: year, as_stated: Spring 2012 }', `when: { same_time_as: ${NEW_YORK} }`)],
    [ULTRON, RAID_EVENTS, `${RAID_EVENTS}      - { who: character-hawkeye, kind: unblip, text: Test only. He is back. }
      - { who: character-baron-strucker, kind: becomes, at: ${NEW_YORK}, text: Test only. Told later. }
`],
    [ULTRON, RAID_APPEARS, `${RAID_APPEARS}      - { id: concept-test-secret, type: mentioned }\n`],
    [ULTRON, GAUNTLET, GAUNTLET.replace('fan-placed', 'disputed')],
    [LOKI, LOKI_INTRODUCED, 'introduced_by: [series-loki/s01/e01, film-the-avengers-2012]'],
  ])
  // Hawkeye's vanishing, in the part where he is last with the team before the raid: Loki's escape, in 2012.
  const series = join(dir, SERIES)
  const loki = readFileSync(series, 'utf8').replaceAll('\r\n', '\n')
  const escape = loki.indexOf('id: series-loki/s01/e01/tesseract-escape')
  const events = loki.indexOf('            events:\n', escape) + '            events:\n'.length
  assert.ok(events > escape)
  write(dir, SERIES, `${loki.slice(0, events)}              - { who: character-hawkeye, kind: blip, text: Test only. He vanishes. }\n${loki.slice(events)}`)
  write(dir, 'compendium/concept-test-secret.yaml', SECRET)
  return dir
}

