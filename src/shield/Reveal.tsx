import type { ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { savedPreferences, useSaved } from '../checklist/store.ts'
import { isHidden } from './shield.ts'
import { useShield } from './ShieldProvider.tsx'
import './shield.css'

const ShieldIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
    <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
  </svg>
)

/**
 * Stands where something is hidden. The button goes once it is pressed, so focus moves to the nearest RevealArea, which
 * then holds what was hidden.
 */
export function Reveal({ id, what, of, unlocks }: {
  /** Several when one button opens them together. */
  id: string | string[]
  what: string
  of: string
  /** The film or episode that would open it by itself. */
  unlocks?: string | undefined
}) {
  const { reveal } = useShield()
  return (
    <button
      type="button"
      className="reveal ht-heavy"
      onClick={(event) => {
        const area = event.currentTarget.closest<HTMLElement>('[data-reveal]')
        flushSync(() => reveal(...[id].flat()))
        area?.focus({ preventScroll: true })
      }}
    >
      <ShieldIcon />
      <span className="backed">
        {what} hidden<span className="sr"> for {of}</span> · tap to reveal
        {unlocks && <small>Unlocks with {unlocks}</small>}
      </span>
    </button>
  )
}

export const RevealArea = ({ className, children }: { className?: string; children: ReactNode }) => (
  <div data-reveal tabIndex={-1} className={className}>{children}</div>
)

/** A caveat about a title. Notes are free text and often give the plot away, so the shield hides all of them alike. */
export function ShieldedNote({ id, covers, of, note }: { id: string; covers: string[]; of: string; note: string | null }) {
  const { shield } = useShield()
  if (!note) return null
  return (
    <RevealArea className="shielded-note">
      {isHidden(shield, id, covers) ? <Reveal id={id} what="Note" of={of} /> : <p className="muted">{note}</p>}
    </RevealArea>
  )
}

/** The shield itself, in the masthead and in Settings. */
export function ShieldSwitch() {
  const on = useSaved(savedPreferences).value.shield
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className="shield-switch"
      onClick={() => savedPreferences.update((now) => ({ ...now, shield: !now.shield }))}
    >
      <ShieldIcon />
      <span><span className="shield-word">Spoiler </span>shield</span>
      <span aria-hidden="true" className="shield-state">{on ? 'on' : 'off'}</span>
    </button>
  )
}
