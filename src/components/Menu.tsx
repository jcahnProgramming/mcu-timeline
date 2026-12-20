// A button that opens a short menu. Click, Enter, Space or ↓ opens it, ↑ ↓ move, Esc closes it and goes back to the button.
import {
  useEffect, useId, useRef, useState, type FocusEvent, type KeyboardEvent, type MouseEvent, type ReactNode,
} from 'react'
import { flushSync } from 'react-dom'
import './menu.css'

/** `children` are links and buttons with a menuitem role. Choosing one closes the menu, unless it is a checkbox. */
export function Menu({ name, button, current = false, className = '', children }: {
  /** What the menu is called. */
  name: string
  /** What the button shows. A ▾ is added. */
  button: ReactNode
  /** The page open now is one of the menu's. */
  current?: boolean
  className?: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const id = useId()
  const items = () => [...(root.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])]

  const show = (at: 0 | -1) => {
    flushSync(() => setOpen(true))
    items().at(at)?.focus()
  }
  const close = () => {
    opener.current!.focus()
    setOpen(false)
  }

  useEffect(() => {
    if (!open) return
    const onPress = (event: PointerEvent) => {
      if (!root.current!.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPress)
    return () => {
      document.removeEventListener('pointerdown', onPress)
    }
  }, [open])

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    if (!open) {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
      event.preventDefault()
      show(event.key === 'ArrowDown' ? 0 : -1)
      return
    }
    const all = items()
    const at = all.indexOf(document.activeElement as HTMLElement)
    const to: Record<string, number> = {
      ArrowDown: (at + 1) % all.length, ArrowUp: (at <= 0 ? all.length : at) - 1, Home: 0, End: all.length - 1,
    }
    if (event.key === 'Escape') {
      event.stopPropagation()
      close()
    } else if (event.key in to) all[to[event.key]!]!.focus()
    // Links answer to Enter by themselves, but in a menu Space has to work too.
    else if (event.key === ' ' && event.target instanceof HTMLAnchorElement) event.target.click()
    else return
    event.preventDefault()
  }
  const onBlur = (event: FocusEvent) => {
    if (event.relatedTarget && !root.current!.contains(event.relatedTarget)) setOpen(false)
  }
  const onChoose = (event: MouseEvent) => {
    const item = (event.target as Element).closest('[role^="menuitem"]')
    if (item && item.getAttribute('role') !== 'menuitemcheckbox') close()
  }

  return (
    <div ref={root} className={`menu ${className}`} onKeyDown={onKeyDown} onBlur={onBlur}>
      <button
        ref={opener}
        type="button"
        className="menu-button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-current={current ? 'page' : undefined}
        // The keyboard's click has no detail. It goes straight to the first item.
        onClick={(event) => (open ? setOpen(false) : event.detail === 0 ? show(0) : setOpen(true))}
      >
        {button} <span className="menu-arrow" aria-hidden="true">▾</span>
      </button>
      {open && (
        // Caught on the way down, so focus is back on the button before a chosen item moves it on, to a dialog for one.
        <div id={id} role="menu" aria-label={name} className="menu-list panel-reg" onClickCapture={onChoose}>{children}</div>
      )}
    </div>
  )
}
