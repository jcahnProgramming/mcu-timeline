// Writes every title, season, episode, Compendium entry, variant and filming place id in a data folder to a JSON file, so a
// test can check that each one still opens in every later release. Never shipped.
// node tests/fixtures/write-id-snapshot.ts <data folder> <version>
// Writes tests/fixtures/ids/<version>.json. Run it on a release's own data (git archive <tag or branch> data), once.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'yaml'

type Rows = { id: string; seasons?: { id: string; episodes?: { id: string }[] }[]; variants?: { id: string }[] }
const [dataDir, version] = process.argv.slice(2) as [string, string]
const read = (file: string) => parse(readFileSync(file, 'utf8')) as Rows
const yamlIn = (dir: string) => readdirSync(dir).filter((file) => file.endsWith('.yaml')).map((file) => read(join(dir, file)))

const titles = yamlIn(join(dataDir, 'titles')).flatMap((title) => [
  title.id,
  ...(title.seasons ?? []).flatMap((season) => [season.id, ...(season.episodes ?? []).map(({ id }) => id)]),
])
const entries = yamlIn(join(dataDir, 'compendium')).flatMap((entry) => [entry.id, ...(entry.variants ?? []).map(({ id }) => id)])
const places = (parse(readFileSync(join(dataDir, 'places.yaml'), 'utf8')) as { id: string }[]).map(({ id }) => id)

const out = join(import.meta.dirname, 'ids')
mkdirSync(out, { recursive: true })
const sorted = (ids: string[]) => [...new Set(ids)].sort()
writeFileSync(join(out, `${version}.json`), JSON.stringify({ version, titles: sorted(titles), entries: sorted(entries), places: sorted(places) }, null, 2) + '\n')
console.log(`${version}: ${titles.length} titles, seasons and episodes, ${entries.length} entries and variants, ${places.length} places`)
