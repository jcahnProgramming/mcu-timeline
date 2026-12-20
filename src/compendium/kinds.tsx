// What the Compendium's kinds of entry are called, and their icons.
import { square } from '../size.ts'
import type { ReactNode } from 'react'
import type { Entry, EntrySubtype, EntryType } from '../data/queries.ts'

/** The four sections. A concept and a place in the story share one. */
export const SECTIONS = {
  characters: { name: 'Characters', types: ['character'] },
  items: { name: 'Items & artifacts', types: ['item'] },
  groups: { name: 'Groups', types: ['group'] },
  concepts: { name: 'Concepts & places', types: ['concept', 'place'] },
} as const satisfies Record<string, { name: string; types: EntryType[] }>
export type Section = keyof typeof SECTIONS

export const sectionOf = (type: EntryType): Section =>
  type === 'character' ? 'characters' : type === 'item' ? 'items' : type === 'group' ? 'groups' : 'concepts'

const TYPE_NAMES: Record<EntryType, string> = {
  character: 'Character', item: 'Item', group: 'Group', concept: 'Concept', place: 'Place in the story',
}
const SUBTYPE_NAMES: Record<EntrySubtype, string> = {
  book: 'book', tool: 'tool', organisation: 'organisation', universe: 'universe', time: 'time', event: 'event',
}

/** "Group · organisation". Of a variant: "Character · variant". */
export const typeName = ({ type, subtype, parentId }: Pick<Entry, 'type' | 'subtype' | 'parentId'>) =>
  [TYPE_NAMES[type], subtype && SUBTYPE_NAMES[subtype], parentId !== null && 'variant'].filter(Boolean).join(' · ')

const PERSON = <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" /></>
const GEM = <><path d="M6 3h12l3 6-9 12L3 9z" /><path d="M3 9h18M12 21L8 9l4-6 4 6z" /></>
const PEOPLE = (
  <>
    <circle cx="12" cy="7" r="3" /><circle cx="5" cy="10" r="2.5" /><circle cx="19" cy="10" r="2.5" />
    <path d="M7 21c0-3 2.2-6 5-6s5 3 5 6M1.5 19c0-2.5 1.6-4.5 3.5-4.5M22.5 19c0-2.5-1.6-4.5-3.5-4.5" />
  </>
)
const PIN = <><path d="M12 21s7-6.3 7-12a7 7 0 0 0-14 0c0 5.7 7 12 7 12z" /><circle cx="12" cy="9" r="2.5" /></>
const CLOCK = <><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 3v4h4M12 7v5l3 2" /></>
const CIRCLES = <><circle cx="9" cy="10" r="5" /><circle cx="15" cy="10" r="5" /><circle cx="12" cy="15" r="5" /></>

const SUBTYPE_ICONS: Record<EntrySubtype, ReactNode> = {
  book: (
    <><path d="M4 5a2 2 0 0 1 2-2h5v17H6a2 2 0 0 0-2 2z" /><path d="M20 5a2 2 0 0 0-2-2h-5v17h5a2 2 0 0 1 2 2z" /></>
  ),
  tool: <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.5-.5-.5-2.5z" />,
  organisation: <path d="M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4" />,
  universe: CIRCLES,
  time: CLOCK,
  event: CLOCK,
}
const TYPE_ICONS: Record<EntryType, ReactNode> = { character: PERSON, item: GEM, group: PEOPLE, concept: CIRCLES, place: PIN }

const Icon = ({ size, children }: { size: number; children: ReactNode }) => (
  <svg
    className="type-icon" width={size} height={size} style={square(size)} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
  >
    {children}
  </svg>
)

export const TypeIcon = ({ of: { type, subtype }, size = 16 }: { of: Pick<Entry, 'type' | 'subtype'>; size?: number }) => (
  <Icon size={size}>{subtype ? SUBTYPE_ICONS[subtype] : TYPE_ICONS[type]}</Icon>
)

export const SectionIcon = ({ section }: { section: Section | null }) => (
  <Icon size={18}>
    {section === null ? CIRCLES : section === 'characters' ? PERSON : section === 'items' ? GEM : section === 'groups' ? PEOPLE : PIN}
  </Icon>
)
