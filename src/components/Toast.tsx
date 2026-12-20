import { createContext, useCallback, useContext, useEffect, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import './toast.css'

const VISIBLE_MS = 4000

type Tone = 'ok' | 'error'
/** Text, with a link in it at most. */
type ShowToast = (message: ReactNode, tone?: Tone) => void
/** A new id each time, so repeating a message restarts the clock and the animation. */
type ToastMessage = { id: number; message: ReactNode; tone: Tone }

type Toasts = {
  show: ShowToast
  toast: ToastMessage | null
  setHeld: (held: boolean) => void
  /** How many dialogs are open and showing the toasts themselves. */
  setModals: Dispatch<SetStateAction<number>>
}

const ToastContext = createContext<Toasts | null>(null)

/** Where toasts appear. Both live regions stay mounted, because screen readers only announce changes to them. */
function Regions({ toast, setHeld }: { toast: ToastMessage | null; setHeld: (held: boolean) => void }) {
  const region = (tone: Tone) =>
    toast?.tone === tone && (
      <div
        key={toast.id}
        className={`toast toast-${tone}`}
        onPointerEnter={() => setHeld(true)}
        onPointerLeave={() => setHeld(false)}
      >
        <span aria-hidden="true">{tone === 'ok' ? '✓' : '!'}</span>
        <span>{toast.message}</span>
      </div>
    )
  return (
    <div className="toasts">
      <div role="status">{region('ok')}</div>
      <div role="alert">{region('error')}</div>
    </div>
  )
}

/** For inside a modal dialog. The page behind one is dimmed and silent to screen readers, its toasts included. */
export function ModalToasts() {
  const { toast, setHeld, setModals } = useToasts()
  useEffect(() => {
    setModals((open) => open + 1)
    return () => {
      setModals((open) => open - 1)
    }
  }, [setModals])
  return <Regions toast={toast} setHeld={setHeld} />
}

/** Holds one toast at a time. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const [held, setHeld] = useState(false)
  const [modals, setModals] = useState(0)

  useEffect(() => {
    if (!toast || held) return
    const timer = setTimeout(() => {
      setToast(null)
    }, VISIBLE_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [toast, held])

  const show = useCallback<ShowToast>((message, tone = 'ok') => {
    setHeld(false)
    setToast((previous) => ({ id: (previous?.id ?? 0) + 1, message, tone }))
  }, [])

  return (
    <ToastContext value={{ show, toast, setHeld, setModals }}>
      {children}
      <Regions toast={modals > 0 ? null : toast} setHeld={setHeld} />
    </ToastContext>
  )
}

function useToasts(): Toasts {
  const toasts = useContext(ToastContext)
  if (!toasts) throw new Error('Toasts need a ToastProvider above them')
  return toasts
}

export const useToast = (): ShowToast => useToasts().show
