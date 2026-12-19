// The five themes, and where the choice is kept. The colours live in tokens.css, one .t-* class per theme.
export const THEMES = [
  { id: 'newsprint', name: 'Newsprint', description: 'Off-white paper, black ink. Default light.' },
  { id: 'midnight', name: 'Midnight Ink', description: 'Deep navy paper, pale ink. Default dark.' },
  { id: 'golden', name: 'Golden Age', description: 'Aged paper, four-colour primaries.' },
  { id: 'silver', name: 'Silver Age', description: 'Cool paper, bold pop colour.' },
  { id: 'neon', name: 'Neon Variant', description: 'Dark with electric accents.' },
] as const

export type ThemeId = (typeof THEMES)[number]['id']
export type ThemeChoice = ThemeId | 'system'

// The inline script in index.html repeats this key, the ids and the system rule, because it has to run before
// any module loads. tests/theme.test.ts fails if the two disagree.
export const STORAGE_KEY = 'mcu-timeline:theme'
export const DARK_QUERY = '(prefers-color-scheme: dark)'

export const themeClass = (id: ThemeId) => `mt t-${id}`

export const resolveTheme = (choice: ThemeChoice, systemIsDark: boolean): ThemeId =>
  choice !== 'system' ? choice : systemIsDark ? 'midnight' : 'newsprint'

/** Anything missing, unreadable or unrecognised means "match system". */
export function readChoice(): ThemeChoice {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return THEMES.find((theme) => theme.id === saved)?.id ?? 'system'
  } catch {
    return 'system'
  }
}

/** False when the browser refused, so the choice lasts only until the page closes. */
export function saveChoice(choice: ThemeChoice): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, choice)
    return true
  } catch {
    return false
  }
}
