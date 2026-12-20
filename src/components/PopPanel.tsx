// A button that opens a small panel of controls under it, or at the bottom of a phone. The page stays usable: it isn't a modal.
import { useEffect, useId, useRef, type ReactNode } from 'react'
import './pop-panel.css'

/** Focus goes to the first control inside, and back to the button. Esc, ✕ and a press outside close it. */
export function PopPanel({ name, button, className = '', open, onOpen, children }: {
  name: string
  /** What the button shows. */
  button: ReactNode
  className?: string
  open: boolean
  onOpen: (open: boolean) => void
  children: ReactNode
}) {
  const root = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const id = useId()
  const close = () => {
    opener.current!.focus()
    onOpen(false)
  }

  const onOpenRef = useRef(onOpen)
  useEffect(() => {
    onOpenRef.current = onOpen
  })
  useEffect(() => {
    if (!open) return
    body.current!.querySelector<HTMLElement>('button:not(:disabled), input, summary')?.focus({ preventScroll: true })
    const onPress = (event: PointerEvent) => {
      if (!root.current!.contains(event.target as Node)) onOpenRef.current(false)
    }
    document.addEventListener('pointerdown', onPress)
    return () => {
      document.removeEventListener('pointerdown', onPress)
    }
  }, [open])

  return (
    <div
      ref={root}
      className={`pop ${className}`}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return
        // Only this closes, and not the year panel under it.
        event.stopPropagation()
        close()
      }}
      onBlur={(event) => {
        if (event.relatedTarget && !root.current!.contains(event.relatedTarget)) onOpen(false)
      }}
    >
      <button
        ref={opener} type="button" className="tool" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? id : undefined}
        onClick={() => onOpen(!open)}
      >
        {button}
      </button>
      {open && (
        <div id={id} role="dialog" aria-label={name} className="pop-panel panel-reg">
          <div className="pop-head ht">
            <b className="cap backed" aria-hidden="true">{name}</b>
            <button type="button" className="pop-close" aria-label={`Close ${name.toLowerCase()}`} onClick={close}>✕</button>
          </div>
          <div ref={body} className="pop-body">{children}</div>
        </div>
      )}
    </div>
  )
}
