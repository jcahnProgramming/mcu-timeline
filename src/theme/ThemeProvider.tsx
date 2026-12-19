import { createContext, useContext, useLayoutEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { DARK_QUERY, readChoice, resolveTheme, saveChoice, themeClass, type ThemeChoice, type ThemeId } from './theme.ts'

type ThemeState = {
  choice: ThemeChoice
  /** The theme on screen now, whether it was picked or matched to the system. */
  active: ThemeId
  /** False when the browser refused to store the last choice. */
  saved: boolean
  choose: (choice: ThemeChoice) => void
}

const ThemeContext = createContext<ThemeState | null>(null)

const systemDark = matchMedia(DARK_QUERY)
const subscribeToSystem = (onChange: () => void) => {
  systemDark.addEventListener('change', onChange)
  return () => systemDark.removeEventListener('change', onChange)
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState(readChoice)
  const [saved, setSaved] = useState(true)
  const systemIsDark = useSyncExternalStore(subscribeToSystem, () => systemDark.matches)
  const active = resolveTheme(choice, systemIsDark)

  useLayoutEffect(() => {
    document.documentElement.className = themeClass(active)
  }, [active])

  const choose = (next: ThemeChoice) => {
    setChoice(next)
    setSaved(saveChoice(next))
  }

  return <ThemeContext value={{ choice, active, saved, choose }}>{children}</ThemeContext>
}

export function useTheme(): ThemeState {
  const state = useContext(ThemeContext)
  if (!state) throw new Error('useTheme needs a ThemeProvider above it')
  return state
}
