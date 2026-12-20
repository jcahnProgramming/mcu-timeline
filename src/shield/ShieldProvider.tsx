import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import { readWatched } from '../checklist/progress.ts'
import { savedPreferences, savedProgress, useSaved } from '../checklist/store.ts'
import { loadCatalog } from '../data/queries.ts'
import { useDatabase } from '../data/useDatabase.ts'
import type { Shield } from './shield.ts'

type ShieldContext = { shield: Shield; reveal: (id: string) => void }
const Context = createContext<ShieldContext | null>(null)

const NONE: ReadonlySet<string> = new Set()

/** `view` is the page's address. What was revealed is forgotten when it changes, or when the shield is turned off. */
export function ShieldProvider({ view, children }: { view: string; children: ReactNode }) {
  const on = useSaved(savedPreferences).value.shield
  const progress = useSaved(savedProgress).value
  const catalog = useDatabase(loadCatalog)
  const now = `${on} ${view}`
  const [{ during, revealed }, setRevealed] = useState({ during: now, revealed: NONE })
  if (during !== now) setRevealed({ during: now, revealed: NONE })

  const value = useMemo(
    (): ShieldContext => ({
      shield: {
        on,
        // Until the data is here nothing counts as watched. Nothing is drawn then either.
        watched: catalog.status === 'ready' ? readWatched(progress, catalog.data).ids : NONE,
        revealed: during === now ? revealed : NONE,
      },
      reveal: (id) => setRevealed((before) => ({ ...before, revealed: new Set([...before.revealed, id]) })),
    }),
    [on, catalog, progress, revealed, during, now],
  )
  return <Context value={value}>{children}</Context>
}

export function useShield(): ShieldContext {
  const value = useContext(Context)
  if (!value) throw new Error('useShield needs a ShieldProvider above it')
  return value
}
