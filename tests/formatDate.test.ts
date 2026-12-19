import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formatSegmentDate, type DateParts, type SegmentDate } from '../src/data/formatDate.ts'

const at = (year: number, month: number | null = null, day: number | null = null): DateParts => ({ year, month, day })
const dated = (start: DateParts, end = start, extra: { approximate?: boolean; asStated?: string } = {}): SegmentDate => ({
  kind: 'dated', start, end, approximate: extra.approximate ?? false, asStated: extra.asStated ?? null,
})

const cases: [SegmentDate, string][] = [
  [dated(at(1995)), '1995'],
  [dated(at(1995), at(1995), { asStated: 'Summer 1995' }), 'Summer 1995'],
  [dated(at(1943, 6), at(1945, 3)), 'June 1943 – March 1945'],
  [dated(at(2012, 5, 4)), '4 May 2012'],
  [dated(at(-5000)), '5000 BCE'],
  [dated(at(400)), '400 CE'],
  [dated(at(2011), at(2011), { approximate: true }), 'Around 2011'],
  [dated(at(-575), at(-525), { approximate: true }), 'Sometime in 575 BCE – 525 BCE'],
  [{ kind: 'outside-time' }, 'Outside time'],
  [{ kind: 'undated' }, 'Date unknown'],
]

for (const [date, expected] of cases) {
  test(`formats ${expected}`, () => {
    assert.equal(formatSegmentDate(date), expected)
  })
}
