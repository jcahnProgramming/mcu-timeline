// When the start card shows. Pure, so the rules can be tested. The card itself is components/StartCard.tsx.
import { createSaved, UnreadableError, type SavedStorage } from './saved.ts'

/** `again` was asked for in Settings. */
export type FirstVisit = { card: 'new' | 'done' | 'again' }

const CARDS: FirstVisit['card'][] = ['new', 'done', 'again']

export function parseFirstVisit({ card }: Record<string, unknown>): FirstVisit {
  const known = CARDS.find((one) => one === card)
  if (!known) throw new UnreadableError('it doesn’t say whether the start card has been seen')
  return { card: known }
}

export const createFirstVisit = (storage: () => SavedStorage) =>
  createSaved({ key: 'mcu-timeline:first-visit', version: 1, empty: { card: 'new' } as FirstVisit, parse: parseFirstVisit, storage, setting: true })

/** Whether the page was opened at the plain home address. A shared link or a link to anything else says where to go already. */
export const isPlainHome = ({ pathname, search, hash }: Pick<Location, 'pathname' | 'search' | 'hash'>) =>
  pathname === '/' && search === '' && hash === ''

export function showsStartCard({ card, unreadable, openedAtHome, hasHistory }: FirstVisit & {
  unreadable: boolean
  /** What `isPlainHome` said when this page was opened, not where it has gone since. */
  openedAtHome: boolean
  /** There were a list or ticks here already, so this isn't anyone's first visit. */
  hasHistory: boolean
}): boolean {
  if (card === 'again') return true
  return card === 'new' && !unreadable && openedAtHome && !hasHistory
}
