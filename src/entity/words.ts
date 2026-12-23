// What every mark and tag on a Compendium timeline is called and means. The only place these are written. They are here and not
// in components/terms.ts because the home page loads that file before it can draw anything.
import type { AppearanceType, EventKind, HandoverKind } from '../data/queries.ts'

type Words = { name: string; meaning: string }

export const SHAPE_WORDS: Record<AppearanceType, string> = {
  lead: 'One of the people or things this part is about.',
  supporting: 'In the main cast, or something the plot needs.',
  guest: 'A named role, smaller than the main cast.',
  cameo: 'A brief or surprise turn.',
  voice: 'Heard, but not seen.',
  flashback: 'Only seen looking back to an earlier time.',
  unknown: 'In it, but no source we read says how large a part.',
  setting: 'The whole part is set here.',
  mentioned: 'Talked about, or seen in a photo or old footage. Not there.',
}

/** `first`, `hidden`, `visit` and `through` are worked out by the app. Everything else is in the data. */
export type TagKind = EventKind | Exclude<HandoverKind, 'held' | 'kept'> | 'first' | 'hidden' | 'visit' | 'through'

export const EVENT_WORDS = {
  first: { name: '1st', meaning: 'The earliest part entered so far that they are in.' },
  dies: { name: 'Dies', meaning: 'They die in this part.' },
  returns: { name: 'Back', meaning: 'They come back after dying or going away.' },
  missing: { name: 'Missing', meaning: 'They vanish, and nobody knows where they are.' },
  blip: { name: 'Blip', meaning: 'They vanish with half of all living things.' },
  unblip: { name: 'Unblip', meaning: 'They come back with everyone who vanished.' },
  crosses: { name: 'Crosses', meaning: 'They go to another universe.' },
  becomes: { name: 'Becomes', meaning: 'They take on a new name or role.' },
  formed: { name: 'Formed', meaning: 'The group starts here.' },
  disbanded: { name: 'Split up', meaning: 'The group stops working together.' },
  reformed: { name: 'Reunited', meaning: 'The group gets back together.' },
  built: { name: 'Built', meaning: 'The place is made.' },
  visit: { name: 'Visit', meaning: 'Here from another year: they set off from the time this row says, and this part is not in their own time.' },
  through: { name: 'Through', meaning: 'Acting through another’s body: they aren’t there in person.' },
} as const satisfies Partial<Record<TagKind, Words>>

export const HANDOVER_WORDS = {
  found: { name: 'Found', meaning: 'Someone comes across it.' },
  given: { name: 'Given', meaning: 'Someone hands it over willingly.' },
  taken: { name: 'Taken', meaning: 'Someone takes or steals it.' },
  traded: { name: 'Traded', meaning: 'It is bought, sold or swapped.' },
  created: { name: 'Created', meaning: 'It is made in the story.' },
  copied: { name: 'Copied', meaning: 'There is now a second one.' },
  split: { name: 'Split', meaning: 'It breaks, or comes apart.' },
  destroyed: { name: 'Destroyed', meaning: 'It is gone for good, as far as anyone has entered.' },
  restored: { name: 'Restored', meaning: 'It is mended, or brought back.' },
  lost: { name: 'Lost', meaning: 'Nobody has it any more.' },
  returned: { name: 'Returned', meaning: 'It is put back where it was taken from.' },
  unknown: { name: 'Unknown', meaning: 'It has changed hands, and nothing says how.' },
} as const satisfies Partial<Record<TagKind, Words>>

export const TAG_WORDS: Record<TagKind, Words> = {
  ...EVENT_WORDS, ...HANDOVER_WORDS,
  hidden: { name: '?', meaning: 'Something happens here, in a title you haven’t ticked as watched.' },
}

/** The mark of something a later part tells of. */
export const TOLD_WORDS = { name: 'Told later', meaning: 'A later part says this happened to them then. They are not seen at this moment.' } as const

export const SPAN_WORDS = {
  held: { name: 'Who had it', meaning: 'Filled in the colour of the universe, with the holder’s emblem. For a group it is its members, and for a place whoever is there.' },
  unknown: { name: 'Unknown', meaning: 'Hatched. No title entered so far says, so we don’t guess.' },
  nobody: { name: 'Nobody', meaning: 'Dashed. It was lost, destroyed or left behind. For a group, it had split up or someone had left.' },
  hidden: { name: 'Hidden', meaning: 'The spoiler shield is hiding it. Its place and length stay.' },
  vanished: { name: 'Vanished', meaning: 'Dotted, with lines across. A part shows them vanish and a later one shows them back, so in between they were gone, not somewhere unknown.' },
} as const satisfies Record<string, Words>
export type SpanLook = keyof typeof SPAN_WORDS

export const LINE_WORDS: [name: string, meaning: string][] = [
  ['Dotted line between rows', 'Two versions meet in one part, or one splits off from the other.'],
  ['Thin line through a shape', 'The part covers a stretch of time. Dashed: it happened at some point in that stretch.'],
  ['Outlined years at the edge', 'There is more outside the years you are looking at.'],
  ['No year', 'Set outside time, or in a year no source we read gives.'],
  ['Handovers side by side', 'Several in one part are spread evenly over it. Their order is known. The exact day isn’t.'],
]
