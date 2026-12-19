import { useLayoutEffect, useRef } from 'react'
import './tick.css'

type Props = {
  label: string
  /** `some` shows the mixed state. Pressing it turns the rest on. */
  state: 'all' | 'some' | 'none'
  onChange: (on: boolean) => void
}

export function MixedCheckbox({ label, state, onChange }: Props) {
  const box = useRef<HTMLInputElement>(null)
  // Only a property, with no attribute, and the browser clears it on every press. So it is set after every render.
  useLayoutEffect(() => {
    box.current!.indeterminate = state === 'some'
  })
  return (
    <input ref={box} type="checkbox" aria-label={label} checked={state === 'all'} onChange={() => onChange(state !== 'all')} />
  )
}

/** A watched checkbox: one film or episode, or a whole series or season. */
export const Tick = (props: Props) => (
  <label className="watched-box">
    <MixedCheckbox {...props} />
  </label>
)
