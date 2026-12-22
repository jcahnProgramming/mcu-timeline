// Two choices about what is shown. Saved like the list and the ticks: versioned, and never thrown away unread.
import { createSaved, UnreadableError, type SavedStorage } from './saved.ts'

export type Preferences = {
  /** Hides story details of anything not ticked as watched. */
  shield: boolean
  /** Leaves watched entries out of the checklist's rows. Its counts don't change. */
  hideWatched: boolean
}

export const PREFERENCES_VERSION = 1
export const DEFAULT_PREFERENCES: Preferences = { shield: false, hideWatched: false }

export function parsePreferences({ shield, hideWatched }: Record<string, unknown>): Preferences {
  if (typeof shield !== 'boolean' || typeof hideWatched !== 'boolean') {
    throw new UnreadableError('a setting in it is neither on nor off')
  }
  return { shield, hideWatched }
}

export const createPreferences = (storage: () => SavedStorage) =>
  createSaved({
    key: 'mcu-timeline:preferences', version: PREFERENCES_VERSION, empty: DEFAULT_PREFERENCES, parse: parsePreferences, storage, setting: true,
  })
