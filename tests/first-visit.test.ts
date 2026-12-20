// When the start card shows, and when it keeps out of the way.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isPlainHome, parseFirstVisit, showsStartCard } from '../src/firstVisit.ts'

const first = { card: 'new', unreadable: false, openedAtHome: true, hasHistory: false } as const

test('the start card shows on a first visit to the plain home address, and nowhere else', () => {
  assert.equal(showsStartCard(first), true)
  assert.equal(showsStartCard({ ...first, openedAtHome: false }), false)
  assert.equal(isPlainHome({ pathname: '/', search: '', hash: '' }), true)
  for (const [pathname, search, hash] of [['/l', '', '#1.abc'], ['/title/film-iron-man-2008', '', ''], ['/', '?q=x', ''], ['/', '', '#1.abc']]) {
    assert.equal(isPlainHome({ pathname: pathname!, search: search!, hash: hash! }), false)
  }
})

test('it stays away once answered, and from anyone who has a list or ticks', () => {
  assert.equal(showsStartCard({ ...first, card: 'done' }), false)
  assert.equal(showsStartCard({ ...first, hasHistory: true }), false)
  assert.equal(showsStartCard({ ...first, unreadable: true }), false)
})

test('Settings brings it back whatever came before', () => {
  assert.equal(showsStartCard({ card: 'again', unreadable: true, openedAtHome: false, hasHistory: true }), true)
  assert.throws(() => parseFirstVisit({ card: 'maybe' }), /start card/)
})
