// Writes a made-up dataset for measuring speed: node tests/fixtures/write-synthetic-data.ts <empty folder> [segments]
// Then build it somewhere that is not public/data: node scripts/build-db.ts <that folder> <a copy of dist>/data
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { random, syntheticYear } from './synthetic-segments.ts'

const repo = resolve(import.meta.dirname, '..', '..')
const out = resolve(process.argv[2] ?? '')
const count = Number(process.argv[3] ?? 3000)
const SEGMENTS_PER_FILM = 10

if (!process.argv[2] || (out + sep).startsWith(repo + sep)) throw new Error('Give a folder outside the repo.')
if (existsSync(out) && readdirSync(out).length > 0) throw new Error(`${out} is not empty.`)
mkdirSync(join(out, 'titles'), { recursive: true })
for (const file of ['universes.yaml', 'sources.yaml', 'places.yaml', 'aliases.yaml']) {
  cpSync(join(repo, 'data', file), join(out, file))
}

const next = random()
const homes = ['universe-earth-616', 'universe-loki-2012-branch', 'universe-earth-10005']
for (let film = 0; film * SEGMENTS_PER_FILM < count; film++) {
  const id = `film-synthetic-${film}-2000`
  const segments = Array.from({ length: Math.min(SEGMENTS_PER_FILM, count - film * SEGMENTS_PER_FILM) }, (_, i) => {
    const home = homes[next() < 0.6 ? 0 : Math.floor(next() * homes.length)]!
    const other = homes[Math.floor(next() * homes.length)]!
    const place = next()
    const year = syntheticYear(next)
    const range = next() < 0.15 && year > 0
    const approximate = next() < 0.2
    const official = next() < 0.6
    return {
      id: `${id}/part-${i}`,
      name: `Synthetic film ${film}, part ${i} ${'and more '.repeat(Math.floor(next() * 4))}`.trim(),
      universe: place < 0.02 ? 'universe-tva' : home,
      when:
        place < 0.02 ? { outside_time: true }
        : place < 0.04 ? { undated: true }
        : {
            start: String(year),
            ...(range && { end: String(year + 1 + Math.floor(next() * 4)) }),
            precision: approximate ? 'approximate' : 'year',
          },
      placement: official ? 'official' : 'fan-placed',
      source: official
        ? { ref: 'source-in-title', via: 'source-wikipedia-mcu-timeline' }
        : { ref: 'source-popverse-mcu-timeline' },
      note: 'Made up for a speed test.',
      ...(next() < 0.05 && other !== home && { crossovers: [{ universe: other, note: 'Made up.' }] }),
    }
  })
  const title = {
    id, name: `Synthetic film ${film}`, kind: 'film', scope: 'marvel-studios', canon_set: 'canon-mcu',
    canon: { status: 'core', source: { ref: 'source-disney-plus-timeline' } }, release_date: '2000-01-01',
    where_to_stream: ['Nowhere'], segments,
  }
  // JSON is valid YAML.
  writeFileSync(join(out, 'titles', `${id}.yaml`), JSON.stringify(title, null, 2))
}
