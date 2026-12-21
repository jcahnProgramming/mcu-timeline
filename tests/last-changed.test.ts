import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { after, test } from 'node:test'
import { lastChanged } from '../scripts/lib/last-changed.ts'

const scratch = mkdtempSync(join(tmpdir(), 'mcu-last-changed-'))
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 5 }))

const git = (dir: string, args: string[], day = '2026-01-01') =>
  execFileSync('git', ['-C', dir, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    env: {
      ...process.env, GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.invalid', GIT_COMMITTER_NAME: 'Test',
      GIT_COMMITTER_EMAIL: 'test@example.invalid', GIT_AUTHOR_DATE: `${day}T12:00:00Z`, GIT_COMMITTER_DATE: `${day}T12:00:00Z`,
    },
  })

/** A repository whose data last changed on 2026-11-05, followed by `later` commits that don't touch it, as 0.9.1 had 11. */
function repository(later: number) {
  const dir = mkdtempSync(join(scratch, 'origin-'))
  git(dir, ['init', '--quiet', '--initial-branch=main'])
  mkdirSync(join(dir, 'data'))
  writeFileSync(join(dir, 'data', 'universes.yaml'), '[]\n')
  git(dir, ['add', '.'])
  git(dir, ['commit', '--quiet', '-m', 'Data'], '2026-11-05')
  for (let i = 0; i < later; i++) {
    writeFileSync(join(dir, `app-${i}.txt`), `${i}\n`)
    git(dir, ['add', '.'])
    git(dir, ['commit', '--quiet', '-m', `App ${i}`], '2026-12-01')
  }
  return dir
}

/** The way Vercel clones: 10 commits deep. A file:// address, because git ignores --depth for a plain local path. */
function shallowClone(from: string, depth = 10) {
  const dir = join(mkdtempSync(join(scratch, 'clone-')), 'repo')
  execFileSync('git', ['clone', '--quiet', `--depth=${depth}`, pathToFileURL(from).href, dir], { stdio: 'ignore' })
  return dir
}

test('in a full history, the day is that of the last commit to touch data/', () => {
  const origin = repository(11)
  assert.deepEqual(lastChanged(join(origin, 'data')), { day: '2026-11-05', how: 'from git' })
})

test('a shallow clone that still reaches the last data commit reads it as it is', () => {
  const clone = shallowClone(repository(5))
  assert.equal(lastChanged(join(clone, 'data'), { fetch: false }).day, '2026-11-05')
})

test('what happened from 0.9.0 on: the last data commit is past the clone, so asking git alone gives nothing', () => {
  // 0.9.0 was the tenth commit after the last data commit, and 0.9.1 the eleventh.
  for (const later of [10, 11]) {
    const clone = shallowClone(repository(later))
    const found = lastChanged(join(clone, 'data'), { fetch: false })
    assert.equal(found.day, null, `${later} commits later`)
    assert.match(found.how, /too shallow/)
  }
})

test('the fix: fetching more of the history finds the real day, never the day the clone starts', () => {
  for (const later of [10, 11, 80]) {
    const clone = shallowClone(repository(later))
    const found = lastChanged(join(clone, 'data'))
    assert.equal(found.day, '2026-11-05', `${later} commits later`)
    assert.match(found.how, /after fetching/)
  }
})

test('with nowhere to fetch from, it says it can’t tell instead of guessing', () => {
  const clone = shallowClone(repository(11))
  git(clone, ['remote', 'remove', 'origin'])
  const found = lastChanged(join(clone, 'data'))
  assert.equal(found.day, null)
  assert.match(found.how, /shallow|history/)
})

test('changes not committed yet have no day', () => {
  const origin = repository(1)
  writeFileSync(join(origin, 'data', 'universes.yaml'), '[] # edited\n')
  assert.equal(lastChanged(join(origin, 'data')).day, null)
})
