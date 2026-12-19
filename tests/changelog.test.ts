import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkChangelog } from '../scripts/check-changelog.js'

const release = (extra: object = {}) => ({
  version: '0.1.0', date: '2026-12-19', title: 'T', sections: { New: ['x'] }, ...extra,
})
const check = (...releases: object[]) => checkChangelog(JSON.stringify({ releases }), '0.1.0').join('\n')

test('accepts a valid changelog', () => {
  assert.equal(check(release()), '')
  assert.equal(check(release(), release({ version: '0.0.10' }), release({ version: '0.0.9' })), '')
  assert.equal(check(release({ sections: { Data: ['x'] } })), '')
})

const breakages: [name: string, message: string, expected: RegExp][] = [
  ['invalid JSON', checkChangelog('{', '0.1.0').join(), /not valid JSON/],
  ['no releases array', checkChangelog('{}', '0.1.0').join(), /"releases" array/],
  ['empty releases', check(), /is empty/],
  ['a non-semver version', check(release({ version: 'v0.1' })), /not a semver/],
  ['a date in another format', check(release({ date: '19/12/2026' })), /not a real YYYY-MM-DD/],
  ['a date that does not exist', check(release({ date: '2026-02-30' })), /not a real YYYY-MM-DD/],
  ['an unknown section', check(release({ sections: { Added: ['x'] } })), /unknown section "Added"/],
  ['an empty section', check(release({ sections: { New: [] } })), /non-empty array/],
  ['ascending versions', check(release(), release({ version: '0.2.0' })), /must be lower than/],
  ['a repeated version', check(release(), release()), /must be lower than/],
  ['a different package.json version', checkChangelog(JSON.stringify({ releases: [release()] }), '0.0.9').join(), /package\.json is at 0\.0\.9/],
]

for (const [name, message, expected] of breakages) {
  test(`rejects ${name}`, () => {
    assert.match(message, expected)
  })
}
