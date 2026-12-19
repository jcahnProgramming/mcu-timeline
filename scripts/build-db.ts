// Validates data/*.yaml and writes public/data/mcu.<hash>.db plus manifest.json.
// Usage: node scripts/build-db.ts [dataDir] [outDir]
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { SCHEMA_VERSION, type Manifest } from '../src/data/manifest.ts'
import { DataError, loadDataset } from './lib/validate.ts'
import { createDatabase } from './lib/write-db.ts'

const root = join(import.meta.dirname, '..')
const dataDir = resolve(process.argv[2] ?? join(root, 'data'))
const outDir = resolve(process.argv[3] ?? join(root, 'public', 'data'))

try {
  const data = loadDataset(dataDir)
  const bytes = await createDatabase(data)
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16)
  const manifest: Manifest = { schemaVersion: SCHEMA_VERSION, file: `mcu.${hash}.db`, bytes: bytes.length }

  mkdirSync(outDir, { recursive: true })
  for (const name of readdirSync(outDir)) {
    if (/^mcu\.[0-9a-f]+\.db$/.test(name) && name !== manifest.file) rmSync(join(outDir, name))
  }
  writeFileSync(join(outDir, manifest.file), bytes)
  writeFileSync(join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
  console.log(`build-db: ${data.titles.length} titles → ${manifest.file} (${(bytes.length / 1024).toFixed(1)} KB)`)
} catch (error) {
  if (!(error instanceof DataError)) throw error
  console.error(`build-db: ${error.problems.length} problem(s) in ${dataDir}\n`)
  for (const problem of error.problems) console.error(`  ✗ ${problem}`)
  process.exit(1)
}
