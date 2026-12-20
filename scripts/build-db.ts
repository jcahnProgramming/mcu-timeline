// Validates data/*.yaml and writes public/data/mcu.<hash>.db.gz plus manifest.json.
// Usage: node scripts/build-db.ts [dataDir] [outDir]
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { SCHEMA_VERSION, type Manifest } from '../src/data/manifest.ts'
import { readyImages } from './lib/images.ts'
import { DataError, loadDataset } from './lib/validate.ts'
import { createDatabase } from './lib/write-db.ts'

const root = join(import.meta.dirname, '..')
const dataDir = resolve(process.argv[2] ?? join(root, 'data'))
const outDir = resolve(process.argv[3] ?? join(root, 'public', 'data'))

/**
 * The day of the last commit that touched the data. Null with no git history, with changes not committed yet, and when
 * a shallow clone (Vercel makes one) ends at that commit: its real date may be older than the history goes.
 */
function lastChanged(dir: string): string | null {
  const git = (...args: string[]) =>
    execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  try {
    if (git('status', '--porcelain', '--', '.') !== '') return null
    const [commit, day] = git('log', '-1', '--format=%H %cs', '--', '.').split(' ')
    if (!commit || !day) return null
    const shallow = resolve(dir, git('rev-parse', '--git-path', 'shallow'))
    if (existsSync(shallow) && readFileSync(shallow, 'utf8').includes(commit)) return null
    return day
  } catch {
    return null
  }
}

try {
  const data = loadDataset(dataDir)
  const images = await readyImages(dataDir, data)
  const bytes = await createDatabase(data, images)
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16)
  const packed = gzipSync(bytes, { level: 9 })
  const manifest: Manifest = {
    schemaVersion: SCHEMA_VERSION,
    file: `mcu.${hash}.db.gz`,
    bytes: packed.length,
    dataChanged: lastChanged(dataDir),
  }

  mkdirSync(outDir, { recursive: true })
  for (const name of readdirSync(outDir)) {
    if (/^mcu\.[0-9a-f]+\.db(\.gz)?$/.test(name) && name !== manifest.file) rmSync(join(outDir, name))
  }
  // Rewritten whole, so a picture that was replaced or taken out is never published again.
  const imagesDir = join(outDir, 'images')
  rmSync(imagesDir, { recursive: true, force: true })
  if (images.size > 0) mkdirSync(imagesDir)
  for (const image of images.values()) writeFileSync(join(imagesDir, image.file), image.bytes)
  writeFileSync(join(outDir, manifest.file), packed)
  writeFileSync(join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
  console.log(`build-db: ${data.titles.length} titles, ${data.entries.length} Compendium entries → ${manifest.file} (${(bytes.length / 1024).toFixed(1)} KB, ${(packed.length / 1024).toFixed(1)} KB packed)`)
  for (const [id, { width, height, bytes }] of images) {
    console.log(`build-db: picture of ${id} → WebP, ${width} × ${height}, ${(bytes.length / 1024).toFixed(1)} KB`)
  }
} catch (error) {
  if (!(error instanceof DataError)) throw error
  console.error(`build-db: ${error.problems.length} problem(s) in ${dataDir}\n`)
  for (const problem of error.problems) console.error(`  ✗ ${problem}`)
  process.exit(1)
}
