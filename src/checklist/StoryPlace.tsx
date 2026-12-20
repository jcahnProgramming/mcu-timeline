import { Source } from '../components/Source.tsx'
import { fullName } from '../data/names.ts'
import type { Watchable } from '../data/queries.ts'
import { isHidden } from '../shield/shield.ts'
import { Reveal, RevealArea } from '../shield/Reveal.tsx'
import { useShield } from '../shield/ShieldProvider.tsx'
import './story-place.css'

/** Who says a film or episode goes where it does in the story, and anything the data warns about. */
export function StoryPlace({ item }: { item: Watchable }) {
  const { shield } = useShield()
  const { storyOrder, crossovers } = item
  const notes = [storyOrder?.note, item.episode ? null : item.titleNote, item.note].filter((note) => note != null)
  const hidden = (notes.length > 0 || crossovers.length > 0) && isHidden(shield, item.id, [item.id])
  return (
    <RevealArea className="story-place">
      {storyOrder ? (
        <p>
          <span className={`placement placement-${storyOrder.placement}`}>
            {storyOrder.placement === 'official' ? 'Official' : 'Fan-placed'}
          </span>{' '}
          <Source cite={hidden ? { ...storyOrder, locator: null } : storyOrder} />
        </p>
      ) : (
        <p>Nobody has placed this in the story yet.</p>
      )}
      {!hidden && notes.map((note) => <p key={note}>{note}</p>)}
      {crossovers.map(({ universeId, universeName, note }) => (
        <p key={universeId}>Crosses with <b>{universeName}</b>{!hidden && `: ${note}`}</p>
      ))}
      {hidden && <Reveal id={item.id} what="Notes" of={fullName(item)} />}
    </RevealArea>
  )
}
