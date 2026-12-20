import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { ModalToasts } from './Toast.tsx'
import './modal.css'

/**
 * Render it only while it is open. The native dialog makes the rest of the page inert, closes on Esc and
 * returns focus to whatever had it before.
 */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  // A layout effect, so closing happens while the dialog is still in the page. Focus can't return after that.
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => {
      dialog.close()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      className="modal panel-reg"
      aria-labelledby={titleId}
      // StrictMode closes and reopens the dialog on mount, and that close event arrives once it is open again.
      onClose={() => {
        if (!ref.current?.open) onClose()
      }}
    >
      <div className="modal-head ht">
        <h2 id={titleId} className="disp backed">{title}</h2>
        <button type="button" className="modal-close" aria-label="Close" onClick={onClose}>✕</button>
      </div>
      <div className="modal-body">{children}</div>
      <ModalToasts />
    </dialog>
  )
}
