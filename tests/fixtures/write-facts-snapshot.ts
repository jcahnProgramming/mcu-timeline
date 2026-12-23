// Writes every fact a release's data holds (tests/fixtures/data-facts.ts) to tests/fixtures/facts/<version>.json, so the data
// guard (tests/data-guard.test.ts) can check that no later release loses or quietly changes any of them. Never shipped.
// node tests/fixtures/write-facts-snapshot.ts <data folder> <version>
// Run it on the release's own data, once, when it ships: git archive <release commit> data | tar -x -C <scratch folder>.
// Never edit an old snapshot.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { factsOf } from './data-facts.ts'

const [dataDir, version] = process.argv.slice(2) as [string, string]
const facts = factsOf(dataDir)
const sorted = Object.fromEntries(Object.entries(facts).sort(([a], [b]) => (a < b ? -1 : 1)))
const out = join(import.meta.dirname, 'facts')
mkdirSync(out, { recursive: true })
writeFileSync(join(out, `${version}.json`), `${JSON.stringify({ version, facts: sorted }, null, 0).replaceAll('","', '",\n"')}\n`)
console.log(`${version}: ${Object.keys(facts).length} facts`)
