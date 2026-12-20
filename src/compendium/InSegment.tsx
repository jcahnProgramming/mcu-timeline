import { loadCompendium, type Segment } from '../data/queries.ts'
import { useDatabase } from '../data/useDatabase.ts'
import { shownInSegment } from '../shield/shield.ts'
import { useShield } from '../shield/ShieldProvider.tsx'
import { Term } from './Term.tsx'

/** Who and what is in a segment, each a link. Nothing at all while the segment is hidden or nobody has been entered. */
export function InSegment({ segment, className = '' }: { segment: Segment; className?: string }) {
  const state = useDatabase(loadCompendium)
  const { shield } = useShield()
  if (state.status !== 'ready') return null
  const compendium = state.data
  const all = shownInSegment(segment, compendium, shield)
  const lists = [
    { label: 'In it', items: all.filter(({ kind }) => kind === 'appears') },
    { label: 'Mentioned', items: all.filter(({ kind }) => kind === 'mentioned') },
  ].filter(({ items }) => items.length > 0)
  return lists.map(({ label, items }) => (
    <p key={label} className={`in-segment ${className}`}>
      <b>{label}:</b>{' '}
      {items.map(({ id, name }, i) => (
        <span key={id}>{i > 0 && ', '}<Term entry={compendium.byId.get(id)!} compendium={compendium}>{name}</Term></span>
      ))}
    </p>
  ))
}
