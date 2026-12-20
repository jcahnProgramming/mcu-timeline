import { square } from '../size.ts'
import type { ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { savedPreferences, useSaved } from '../checklist/store.ts'
import { isHidden } from './shield.ts'
import { useShield } from './ShieldProvider.tsx'
import './shield.css'

const ShieldIcon = () => (
  <svg width="20" height="20" style={square(20)} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
    <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
  </svg>
)

/**
 * Stands where something is hidden. The button goes once it is pressed, so focus moves to the nearest RevealArea, which
 * then holds what was hidden. An area with a `name` can be drawn somewhere else once it is open, and focus follows it there.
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
        if (area?.isConnected) area.focus({ preventScroll: true })
        else if (area?.dataset['reveal']) document.querySelector<HTMLElement>(`[data-reveal="${CSS.escape(area.dataset['reveal'])}"]`)?.focus()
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

export const RevealArea = ({ name = '', className, children }: { name?: string; className?: string; children: ReactNode }) => (
  <div data-reveal={name} tabIndex={-1} className={className}>{children}</div>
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

const EYES = {
  open: <><path d="M3 12s4-6 9-6 9 6 9 6-4 6-9 6-9-6-9-6z" /><circle cx="12" cy="12" r="3" /></>,
  shut: (
    <>
      <path d="M3 3l18 18M10.6 6.1A10 10 0 0 1 12 6c5 0 9 6 9 6a17 17 0 0 1-3 3.5M6.2 7.6C4.2 9.2 3 12 3 12s4 6 9 6c1.3 0 2.5-.4 3.6-.9" />
      <path d="M9.9 10a3 3 0 0 0 4.1 4.1" />
    </>
  ),
}

const toggleShield = () => savedPreferences.update((now) => ({ ...now, shield: !now.shield }))

/** The shield in the masthead. A struck-out eye while it hides things, an open one while everything shows. */
export function ShieldToggle() {
  const on = useSaved(savedPreferences).value.shield
  const name = `Spoiler shield ${on ? 'on' : 'off'}`
  return (
    <button type="button" aria-pressed={on} aria-label={name} title={name} className="masthead-button" onClick={toggleShield}>
      <svg
        width="20" height="20" style={square(20)} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"
      >
        {on ? EYES.shut : EYES.open}
      </svg>
      <span className="shield-word">Shield {on ? 'on' : 'off'}</span>
    </button>
  )
}

/** The same switch, spelled out, in Settings. */
export function ShieldSwitch() {
  const on = useSaved(savedPreferences).value.shield
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className="shield-switch"
      onClick={toggleShield}
    >
      <ShieldIcon />
      <span><span className="shield-word">Spoiler </span>shield</span>
      <span aria-hidden="true" className="shield-state">{on ? 'on' : 'off'}</span>
    </button>
  )
}
