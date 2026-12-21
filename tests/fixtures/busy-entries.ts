// The real data plus two made-up entries with far more going on than any real one has yet: a lead character in 36 parts across
// three variants, and an item that changes hands 18 times. For testing and measuring the Compendium's timelines. Never shipped.
// node tests/fixtures/busy-entries.ts <empty folder>, then node scripts/build-db.ts <that folder> <a copy of dist>/data
import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

export const BUSY_CHARACTER = 'character-busy'
export const BUSY_ITEM = 'item-busy'
export const BUSY = { parts: 36, handovers: 18 }

const repo = resolve(import.meta.dirname, '..', '..')
const source = { ref: 'source-mcu-wiki', locator: 'Made up' }
const TYPES = ['lead', 'lead', 'supporting', 'guest', 'cameo', 'voice', 'flashback', 'mentioned']
const EVENTS = ['dies', 'returns', 'blip', 'unblip', 'missing']
const HOWS = ['taken', 'given', 'traded', 'found']
const HOMES = ['universe-earth-616', 'universe-loki-2012-branch', 'universe-earth-10005']

export function writeBusyData(out: string) {
  cpSync(join(repo, 'data'), out, { recursive: true })
  // JSON is valid YAML.
  const write = (folder: string, one: { id: string }) => writeFileSync(join(out, folder, `${one.id}.yaml`), JSON.stringify(one, null, 2))
  const description = 'Made up for a speed test.'
  write('compendium', {
    id: BUSY_CHARACTER, type: 'character', name: 'Busy person', description, source,
    variants: HOMES.map((universe, i) => ({
      id: `${BUSY_CHARACTER}/v${i}`, universe, introduced_by: 'none', name: `Busy person ${i}`, description, source, emblem: { monogram: `B${i}` },
    })),
  } as { id: string })
  write('compendium', { id: BUSY_ITEM, type: 'item', name: 'Busy thing', description, source, emblem: { monogram: 'BTH' } } as { id: string })
  // Entries with variants can't be named in a segment themselves, so they are left out.
  const holders = readdirSync(join(repo, 'data', 'compendium'))
    .filter((file) => /^character-a.*\.yaml$/.test(file) && !/^variants:/m.test(readFileSync(join(repo, 'data', 'compendium', file), 'utf8')))
    .map((file) => file.slice(0, -5))
  for (let film = 0; film * 3 < BUSY.parts; film++) {
    const id = `film-busy-${film}-2000`
    write('titles', {
      id, name: `Busy film ${film}`, kind: 'film', scope: 'marvel-studios', canon_set: 'canon-mcu',
      canon: { status: 'core', source: { ref: 'source-disney-plus-timeline' } }, release_date: `20${film + 10}-01-01`, where_to_stream: ['Nowhere'],
      segments: [0, 1, 2].map((i) => {
        const n = film * 3 + i
        const who = `${BUSY_CHARACTER}/v${n % 3}`
        const holder = n % 2 === 0 ? holders[n / 2]! : null
        return {
          id: `${id}/part-${i}`, name: `Made-up part ${n}`, universe: HOMES[n % 3], placement: 'fan-placed', note: 'Made up.', source,
          when: n % 12 === 11 ? { undated: true } : { start: n < 6 ? 1940 + n : 1990 + n, precision: 'year' },
          facts_source: source,
          appears: [{ id: who, type: TYPES[n % TYPES.length] }, ...(holder ? [{ id: BUSY_ITEM, type: 'lead' }, { id: holder, type: 'guest' }] : [])],
          ...(n % 4 === 0 && { events: [{ who, kind: EVENTS[(n / 4) % EVENTS.length], text: 'Made up.' }] }),
          ...(holder && { custody: [{ item: BUSY_ITEM, holder, how: HOWS[(n / 2) % HOWS.length], text: 'Made up.' }] }),
        }
      }),
    } as { id: string })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = resolve(process.argv[2] ?? '')
  if (!process.argv[2] || (out + sep).startsWith(repo + sep)) throw new Error('Give a folder outside the repo.')
  if (existsSync(out) && readdirSync(out).length > 0) throw new Error(`${out} is not empty.`)
  writeBusyData(out)
}
