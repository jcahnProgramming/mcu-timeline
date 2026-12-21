// Validates data/*.yaml, builds the whole database to check it, and splits it into the files the app loads (scripts/lib/split.ts):
// public/data/core.<hash>.json, index.<hash>.json, t/, e/ and p/ for titles, entries and places, plus manifest.json.
// Usage: node scripts/build-db.ts [dataDir] [outDir]
import { gzipSync } from 'node:zlib'
import initSqlJs from 'sql.js'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { readyImages } from './lib/images.ts'
import { lastChanged } from './lib/last-changed.ts'
import { DataError, loadDataset } from './lib/validate.ts'
import { splitDatabase, writeSplit } from './lib/split.ts'
import { createDatabase } from './lib/write-db.ts'

const root = join(import.meta.dirname, '..')
const dataDir = resolve(process.argv[2] ?? join(root, 'data'))
const outDir = resolve(process.argv[3] ?? join(root, 'public', 'data'))

const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`

if (process.argv[1] && import.meta.filename === resolve(process.argv[1])) try {
  const started = performance.now()
  const data = loadDataset(dataDir)
  const images = await readyImages(dataDir, data)
  const SQL = await initSqlJs()
  const db = new SQL.Database(await createDatabase(data, images))
  const split = splitDatabase(db)
  db.close()
  const changed = lastChanged(dataDir)
  const manifest = writeSplit(outDir, split, changed.day)

  // Rewritten whole, so a picture that was replaced or taken out is never published again.
  const imagesDir = join(outDir, 'images')
  rmSync(imagesDir, { recursive: true, force: true })
  if (images.size > 0) mkdirSync(imagesDir)
  for (const image of images.values()) writeFileSync(join(imagesDir, image.file), image.bytes)

  const packed = (json: string) => gzipSync(json, { level: 6 }).length
  const details = [...split.files].filter(([path]) => path.includes('/'))
  const largest = details.reduce((most, [path, json]) => (json.length > most[1].length ? [path, json] : most), ['', ''])
  console.log(`build-db: ${data.titles.length} titles, ${data.entries.length} Compendium entries, in ${Math.round(performance.now() - started)} ms`)
  console.log(`build-db:   last updated: ${changed.day ?? 'not recorded'} (${changed.how})`)
  for (const { file } of [manifest.core, manifest.index]) {
    const json = split.files.get(file)!
    console.log(`build-db:   ${file}: ${kb(json.length)}, ${kb(packed(json))} packed`)
  }
  console.log(`build-db:   ${details.length} detail files: ${kb(details.reduce((sum, [, json]) => sum + json.length, 0))}, the largest ${largest[0]} at ${kb(largest[1].length)}`)
  for (const [id, { width, height, bytes }] of images) {
    console.log(`build-db: picture of ${id} → WebP, ${width} × ${height}, ${kb(bytes.length)}`)
  }
} catch (error) {
  if (!(error instanceof DataError)) throw error
  console.error(`build-db: ${error.problems.length} problem(s) in ${dataDir}\n`)
  for (const problem of error.problems) console.error(`  ✗ ${problem}`)
  process.exit(1)
}
