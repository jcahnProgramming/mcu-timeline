import { useRef, useState } from 'react'
import type { AppearanceType, Compendium, Segment } from '../data/queries.ts'
import { both, useCompendium, useTitleDetails } from '../data/useDatabase.ts'
import { hidesSegment, shownInSegment } from '../shield/shield.ts'
import { useShield } from '../shield/ShieldProvider.tsx'
import { byPart, isThere } from './appearances.ts'
import { Term } from './Term.tsx'

type Item = { id: string; name: string; type: AppearanceType }

/**
 * Who and what is in a segment, each a link. Nothing at all while the segment is hidden or nobody has been entered. While its
 * title's file and the index are on their way it says so, and if either fails it says that, in one line.
 */
export function InSegment({ segment, className = '' }: { segment: Segment; className?: string }) {
  const state = both(useCompendium(), useTitleDetails(segment.titleId)!)
  const { shield } = useShield()
  // Nobody is listed for a hidden segment, so there is nothing to wait for.
  if (hidesSegment(shield, segment)) return null
  if (state.status === 'loading') return <p className={`in-segment muted ${className}`}>Finding who is in it…</p>
  if (state.status === 'failed') {
    return (
      <p className={`in-segment ${className}`}>
        Couldn’t load who is in it. <button type="button" className="text-button" onClick={state.retry}>Try again</button>
      </p>
    )
  }
  const [compendium, { cast }] = state.data
  const all = shownInSegment(segment, cast, compendium, shield).sort(byPart)
  const lists = [
    { label: 'In it', items: all.filter(({ type }) => isThere(type)), most: 8 },
    { label: 'Mentioned', items: all.filter(({ type }) => !isThere(type)), most: 4 },
  ].filter(({ items }) => items.length > 0)
  return lists.map(({ label, items, most }) => (
    <Cast key={label} label={label} items={items} compendium={compendium} most={most} className={className} />
  ))
}

/** A list of entries that shows the largest parts first, and the rest when asked. */
export function Cast({ label, items, compendium, most, className = '' }: {
  label?: string
  items: Item[]
  compendium: Compendium
  most: number
  className?: string
}) {
  const [whole, setWhole] = useState(false)
  const root = useRef<HTMLParagraphElement>(null)
  // One more name takes no more room than the button.
  const shown = whole || items.length <= most + 1 ? items : items.slice(0, most)
  return (
    <p ref={root} tabIndex={-1} className={`in-segment ${className}`}>
      {label && <><b>{label}:</b>{' '}</>}
      {shown.map(({ id, name }, i) => (
        <span key={id}>{i > 0 && ', '}<Term entry={compendium.byId.get(id)!} compendium={compendium}>{name}</Term></span>
      ))}
      {shown.length < items.length && (
        <>
          {' '}
          <button
            type="button" className="text-button"
            onClick={() => {
              setWhole(true)
              // The button goes, so the keyboard stays with the list.
              root.current!.focus({ preventScroll: true })
            }}
          >
            and {items.length - shown.length} more
          </button>
        </>
      )}
    </p>
  )
}
