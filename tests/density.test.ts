// No year of any timeline view hides more than a few parts behind a "+N" at first: every era of the calm view and every scale
// of the Everything view, at every width, with the universes shown at first and with every one. 0.11.3 hid 172 in the calm
// view's 2008 → now, and up to 109 on the log scale. Print the table with node tests/fixtures/hidden-parts.ts.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Segment } from '../src/data/queries.ts'
import { gatherByTitle, OPEN_ROWS, openRows, shareRows, stackOf, STACK } from '../src/timeline/calm.ts'
import { shortTitle } from '../src/timeline/layout.ts'
import { AXES, everything, loadData, table, touchPlot } from './fixtures/hidden-parts.ts'

/** The most parts any one year may hide behind a "+N" at first. */
const MOST_HIDDEN = 3

const data = await loadData()

test(`no view hides more than ${MOST_HIDDEN} parts of any year at first, at any of the widths asked about`, () => {
  for (const { view, width, choice, worst, worstAt } of table(data)) {
    assert.ok(worst <= MOST_HIDDEN, `${view} at ${width}px with ${choice} universes hides ${worst} in ${worstAt}`)
  }
})

test(`nor at any width between, from 560 to 2,000 px of plot, on every scale`, () => {
  for (const [name, axis] of Object.entries(AXES)) {
    for (const segments of [data.firstView, data.segments]) {
      for (let width = 560; width <= 2000; width += 4) {
        const { worst, worstAt } = everything(segments, data.universes, axis, width, true)
        assert.ok(worst <= MOST_HIDDEN, `${name} at ${width}px hides ${worst} in ${worstAt}`)
      }
      const { worst } = everything(segments, data.universes, axis, touchPlot(axis), false)
      assert.ok(worst <= MOST_HIDDEN, `${name} on a touch screen hides ${worst}`)
    }
  }
})

const part = (id: string, titleId: string): Segment => ({ id, titleId } as Segment)
const parts = (title: string, count: number) => Array.from({ length: count }, (_, i) => part(`${title}/${i}`, title))

test('the calm view gathers a title’s parts only when there is no room for each, the biggest first', () => {
  const few = [...parts('a', 3), ...parts('b', 2)]
  assert.deepEqual(gatherByTitle(few, 8).shown.map((item) => item.length), [1, 1, 1, 1, 1])
  // Nine parts in eight places: only the biggest title is gathered, where its first part was.
  const nine = [part('b/0', 'b'), ...parts('a', 4), ...parts('c', 4)]
  const { shown, hidden } = gatherByTitle(nine, 8)
  assert.equal(hidden, 0)
  assert.deepEqual(shown.map((item) => item.map(({ id }) => id).join('+')), ['b/0', 'a/0+a/1+a/2+a/3', 'c/0', 'c/1', 'c/2', 'c/3'])
})

test('what still has no room is counted, and every part is either shown or counted', () => {
  const many = Array.from({ length: 12 }, (_, i) => part(`t${i}`, `t${i}`))
  const { shown, hidden } = gatherByTitle(many, 8)
  assert.equal(shown.length, 8)
  assert.equal(hidden, 4)
  for (const room of [0, 1, 3, 8, 20]) {
    const mixed = [...parts('a', 5), ...many.slice(0, 5), ...parts('b', 3)]
    const result = gatherByTitle(mixed, room)
    assert.equal(result.shown.flat().length + result.hidden, mixed.length, `room ${room}`)
  }
})

test('beside other lanes a full year may grow to the height it has alone, never further', () => {
  const six = Array.from({ length: 6 }, (_, i) => part(`t${i}`, `t${i}`))
  assert.equal(stackOf(six, false).shown.length, 6)
  assert.equal(stackOf(six.slice(0, STACK.together), false).shown.length, STACK.together)
  const ten = Array.from({ length: 10 }, (_, i) => part(`t${i}`, `t${i}`))
  assert.deepEqual([stackOf(ten, false).hidden, stackOf(ten, true).hidden], [2, 2])
})

test('the open year’s rows go to the lanes that have something, each before any gets a second', () => {
  assert.deepEqual(shareRows([parts('a', 3), [], parts('b', 2)], 8), [3, 0, 2])
  // Seven lanes, one of them full: it gets what the empty ones don't need.
  assert.deepEqual(shareRows([parts('a', 38), [], [], [], [], [part('x', 'x')], []], 8), [7, 0, 0, 0, 0, 1, 0])
  // More titles than rows: one each first.
  const lots = (n: number) => Array.from({ length: n }, (_, i) => part(`${n}-${i}`, `${n}-${i}`))
  assert.deepEqual(shareRows([lots(6), lots(6), lots(1)], 4), [2, 1, 1])
  // Each lane after the first brings a row of its own to the open year.
  assert.equal(openRows([parts('a', 3)]), OPEN_ROWS)
  assert.equal(openRows([parts('a', 3), [], parts('b', 2), parts('c', 1)]), OPEN_ROWS + 2)
})

test('a group’s title is cut short to what comes after its colon, or else its first word', () => {
  assert.equal(shortTitle('Captain America: Civil War'), 'Civil War')
  assert.equal(shortTitle('Guardians of the Galaxy Vol. 2'), 'Guardians…')
  assert.equal(shortTitle('The Incredible Hulk'), 'The Incredible…')
  assert.equal(shortTitle('Iron Man 3'), null)
})
