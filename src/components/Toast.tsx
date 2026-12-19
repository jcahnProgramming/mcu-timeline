import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import './toast.css'

const VISIBLE_MS = 4000

type Tone = 'ok' | 'error'
type ShowToast = (message: string, tone?: Tone) => void
/** A new id each time, so repeating a message restarts the clock and the animation. */
type ToastMessage = { id: number; message: string; tone: Tone }

const ToastContext = createContext<ShowToast | null>(null)

/** Holds one toast at a time. Both live regions stay mounted, because screen readers only announce changes to them. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const [held, setHeld] = useState(false)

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

  const region = (tone: Tone) =>
    toast?.tone === tone && (
      <div
        key={toast.id}
        className={`toast toast-${tone}`}
        onPointerEnter={() => setHeld(true)}
        onPointerLeave={() => setHeld(false)}
      >
        <span aria-hidden="true">{tone === 'ok' ? '✓' : '!'}</span>
        {toast.message}
      </div>
    )

  return (
    <ToastContext value={show}>
      {children}
      <div className="toasts">
        <div role="status">{region('ok')}</div>
        <div role="alert">{region('error')}</div>
      </div>
    </ToastContext>
  )
}

export function useToast(): ShowToast {
  const show = useContext(ToastContext)
  if (!show) throw new Error('useToast needs a ToastProvider above it')
  return show
}
