// The data guard. Every fact a shipped release's data held about a title, segment, entry, variant, place, universe, source or
// id alias is still there in this one, unchanged: no appearance, life event, custody record, membership, alias, bio part,
// `introduced_by` or other field is lost or quietly rewritten. Adding is always allowed.
//
// tests/fixtures/facts/<version>.json holds a release's facts, written once by tests/fixtures/write-facts-snapshot.ts.
// tests/fixtures/facts/allowed.yaml lists the losses and changes that are meant, each with its reason:
//   - facts: [<key>, <key prefix>*, …]          named facts that may go or change
//   - moved: { from: <id>, to: <id> }           every mention of an id moved to another, such as an entry's to its /616 variant
// Each says the release that made the change (`release: 0.11.5`), and covers only the snapshots of releases before it: the
// snapshot of that release, and every later one, already holds the change.
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { parse } from 'yaml'
import { differences, factsOf, type Facts, type Finding, type Move } from './fixtures/data-facts.ts'

const DATA = join(import.meta.dirname, '..', 'data')
const FOLDER = join(import.meta.dirname, 'fixtures', 'facts')

type Allowance = { facts?: string[]; moved?: Move; release: string; reason: string }
const allowed = parse(readFileSync(join(FOLDER, 'allowed.yaml'), 'utf8')) as Allowance[]
const snapshots = readdirSync(FOLDER).filter((file) => file.endsWith('.json'))
  .map((file) => JSON.parse(readFileSync(join(FOLDER, file), 'utf8')) as { version: string; facts: Facts })

const matches = (pattern: string, key: string) => (pattern.endsWith('*') ? key.startsWith(pattern.slice(0, -1)) : key === pattern)
/** Whether version a comes before version b, as 0.11.4 before 0.11.5. */
const before = (a: string, b: string) => {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number))
  for (let i = 0; i < Math.max(x!.length, y!.length); i++) if ((x![i] ?? 0) !== (y![i] ?? 0)) return (x![i] ?? 0) < (y![i] ?? 0)
  return false
}
/** The allowances that cover a snapshot: those made by a later release. */
const covering = (version: string) => allowed.filter(({ release }) => before(version, String(release)))
const movesFor = (version: string) => covering(version).flatMap(({ moved }) => (moved ? [moved] : []))
const patternsFor = (version: string) => covering(version).flatMap(({ facts }) => facts ?? [])
const moves = allowed.flatMap(({ moved }) => (moved ? [moved] : []))
const patterns = allowed.flatMap(({ facts }) => facts ?? [])

/** What the guard reports: every loss or change since `version` that no allowance made after it names. */
function unexplained(old: Facts, version: string, dataDir: string): Finding[] {
  const named = patternsFor(version)
  return differences(old, factsOf(dataDir, movesFor(version))).filter(({ key }) => !named.some((p) => matches(p, key)))
}

const explain = (found: Finding[]) => found.map(({ key, was }) => `  ${was}: ${key}`).join('\n')

test('there is a snapshot of 0.11.4 at least', () => {
  assert.ok(snapshots.some(({ version }) => version === '0.11.4'))
})

test('every allowance says why', () => {
  for (const allowance of allowed) {
    assert.ok(typeof allowance.reason === 'string' && allowance.reason.trim().length > 10, `no reason given: ${JSON.stringify(allowance)}`)
    assert.ok((allowance.facts === undefined) !== (allowance.moved === undefined), `name facts or a move, not both: ${allowance.reason}`)
    assert.match(String(allowance.release), /^\d+\.\d+\.\d+$/, `say which release made the change: ${allowance.reason}`)
  }
})

for (const { version, facts } of snapshots) {
  test(`nothing ${version} held is lost or changed, but what allowed.yaml lists`, () => {
    const found = unexplained(facts, version, DATA)
    assert.equal(found.length, 0, `${found.length} facts from ${version} are lost or changed. Put them back, or list each in ` +
      `tests/fixtures/facts/allowed.yaml with the reason:\n${explain(found)}`)
  })
}

test('every allowance is still needed', () => {
  const needed = new Set<string>()
  for (const { version, facts } of snapshots) {
    const named = patternsFor(version)
    for (const { key } of differences(facts, factsOf(DATA, movesFor(version)))) for (const p of named) if (matches(p, key)) needed.add(p)
  }
  assert.deepEqual(patterns.filter((p) => !needed.has(p)), [], 'these allowances match nothing that changed: take them out')
  const titles = readdirSync(join(DATA, 'titles')).map((file) => readFileSync(join(DATA, 'titles', file), 'utf8')).join('\n')
  for (const { from, to } of moves) {
    assert.ok(new RegExp(`(?<![a-z0-9/-])${to}(?![a-z0-9/-])`).test(titles), `the move from ${from} names ${to}, which no title mentions`)
  }
})

test('the guard catches a lost appearance, a changed event, a lost alias and a changed introduced_by', () => {
  const dir = mkdtempSync(join(tmpdir(), 'data-guard-'))
  try {
    cpSync(DATA, dir, { recursive: true })
    const before = factsOf(dir)
    const edit = (file: string, from: string | RegExp, to: string) => {
      const path = join(dir, file)
      const text = readFileSync(path, 'utf8')
      assert.ok(typeof from === 'string' ? text.includes(from) : from.test(text), `fixture text not found in ${file}`)
      writeFileSync(path, text.replace(from, to))
    }
    edit('titles/film-iron-man-2008.yaml', /\n\s+- \{ id: character-pepper-potts, type: [a-z]+ \}/, '')
    edit('titles/film-iron-man-2008.yaml', /(kind: becomes, text: )/, '$1Changed. ')
    edit('compendium/character-ant-man.yaml', 'Scott Lang', 'Scott Lange')
    edit('compendium/character-eros.yaml', 'introduced_by: film-eternals-2021', 'introduced_by: none')
    const found = differences(before, factsOf(dir))
    const kinds = new Set(found.map(({ key, was }) => `${key.split(' ')[0]} ${was}`))
    for (const kind of ['appears lost', 'event lost', 'alias lost', 'entry changed']) assert.ok(kinds.has(kind), `not caught: ${kind}`)
    assert.ok(found.some(({ key }) => key === 'entry character-eros introduced_by'))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a move is undone before comparing: mentions that moved to a variant are not lost', () => {
  const dir = mkdtempSync(join(tmpdir(), 'data-guard-'))
  try {
    cpSync(DATA, dir, { recursive: true })
    const before = factsOf(dir)
    const path = join(dir, 'titles', 'film-iron-man-2008.yaml')
    writeFileSync(path, readFileSync(path, 'utf8').replace(/character-pepper-potts(?![a-z0-9/-])/g, 'character-pepper-potts/test'))
    assert.ok(differences(before, factsOf(dir)).length > 0)
    assert.deepEqual(differences(before, factsOf(dir, [{ from: 'character-pepper-potts', to: 'character-pepper-potts/test' }])), [])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
