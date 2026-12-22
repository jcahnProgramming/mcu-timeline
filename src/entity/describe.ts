// A mark or span in words, for anyone who can't see it. It has been through the shield already.
import { TYPE_NAMES } from '../compendium/appearances.ts'
import { formatSegmentDate } from '../data/formatDate.ts'
import { watchableName } from '../shield/shield.ts'
import { whenText, type Item } from './model.ts'
import { SPAN_WORDS, TAG_WORDS, TOLD_WORDS } from './words.ts'

export function describe(item: Item): string {
  const { segment, hidden, shape, span, label, tags } = item
  const when = segment ? formatSegmentDate(segment.date) : whenText(item.when)
  const what = hidden ? 'Hidden' : shape === 'told' ? TOLD_WORDS.name : shape ? TYPE_NAMES[shape] : span === 'held' || segment ? label : SPAN_WORDS[span!].name
  const happens = tags.filter(({ kind }) => kind !== 'hidden').map(({ kind }) => (kind === 'first' ? 'first seen' : TAG_WORDS[kind].name.toLowerCase()))
  return [segment && watchableName(segment), when, what, ...happens].filter(Boolean).join(', ')
}
