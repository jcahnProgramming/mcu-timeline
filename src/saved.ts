// A small document kept in localStorage: versioned, shared between open tabs, and never thrown away unread.
// Anything that can't be read is copied aside and reported. Progress can't be rebuilt, so nothing here deletes it.

export type SavedStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>

/** A copy of something that couldn't be read, word for word. */
export type SetAside = {
  key: string
  raw: string
  /** Why it couldn't be read, or 'it can be read now'. */
  reason: string
  /** True when this version reads it after all: a copy of work, such as ticks, kept because it may hold what the stored one doesn't. */
  readable: boolean
  /** The day it was set aside, YYYY-MM-DD. Null for a copy made before 0.11.3, which didn't record it. */
  at: string | null
  /** What it held, in a few words, when that can still be made out. */
  about: string | null
}

export type SavedState<T> = {
  value: T
  /** False when the browser refused the last change, so it lasts only until the page closes. */
  stored: boolean
  /** Why what was stored couldn't be read, when this page found it. Null when all is well. */
  problem: string | null
  setAside: SetAside[]
}

/** Thrown by a document's `parse` to say what is wrong with it. */
export class UnreadableError extends Error {}

type Options<T extends object> = {
  key: string
  version: number
  empty: T
  /** Checks every field. Throws UnreadableError if any is wrong. */
  parse: (document: Record<string, unknown>) => T
  /**
   * Converts a document stored by an older version into the shape of the next one, by the version it was stored in. Each
   * runs in turn, oldest first, and `parse` checks the result. What was stored stays as it is until the next change.
   */
  upgrade?: Record<number, (document: Record<string, unknown>) => Record<string, unknown>>
  /** A function, because merely touching localStorage throws when the browser has it turned off. */
  storage: () => SavedStorage
  /**
   * A setting, not work: what is stored is always the latest choice. A copy of it that reads fine is an earlier choice, so it
   * goes once the stored one can be read. Ticks and lists aren't settings: a copy that reads fine is kept, because it may hold
   * something the stored one doesn't.
   */
  setting?: boolean
  /** Says in a few words what a document held, for a copy set aside. It may be given anything, so check every field. */
  describe?: (document: Record<string, unknown>) => string | null
  /** Today, YYYY-MM-DD. For tests. */
  today?: () => string
}

/** Runs a stored document through each conversion from its version up to `version`. Null when there is no way up. */
export function upgradeDocument(
  document: Record<string, unknown>, version: number, upgrade: Options<object>['upgrade'] = {},
): Record<string, unknown> | null {
  let at = document.version
  let now = document
  while (typeof at === 'number' && Number.isInteger(at) && at < version) {
    const step = upgrade[at]
    if (!step) return null
    now = { ...step(now), version: at + 1 }
    at += 1
  }
  return at === version ? now : null
}

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export type SavedDocument<T> = {
  get: () => SavedState<T>
  subscribe: (listener: () => void) => () => void
  update: (change: (value: T) => T) => void
  /** Reads the storage again. Call it when another tab has written to it. */
  reload: () => void
  /** Whether a storage event for this key concerns this document. */
  owns: (key: string | null) => boolean
  deleteSetAside: (copy: SetAside) => void
}

const isoToday = () => new Date().toISOString().slice(0, 10)

export function createSaved<T extends object>({
  key, version, empty, parse, storage, upgrade, setting = false, describe, today = isoToday,
}: Options<T>): SavedDocument<T> {
  const asidePrefix = `${key}:set-aside:`
  /** The day each copy was set aside, beside it, so the copy itself stays word for word. */
  const atPrefix = `${key}:set-aside-at:`
  const atKey = (copy: string) => `${atPrefix}${copy.slice(asidePrefix.length)}`

  const decode = (raw: string): T => {
    let document: unknown
    try {
      document = JSON.parse(raw)
    } catch {
      throw new UnreadableError('what was stored isn’t valid JSON')
    }
    if (!isRecord(document)) throw new UnreadableError('what was stored isn’t a saved document')
    // An older version is converted, step by step, and then checked like any other.
    const upgraded = upgradeDocument(document, version, upgrade)
    if (upgraded) return parse(upgraded)
    if (document.version !== version) {
      throw new UnreadableError(
        typeof document.version === 'number' && document.version > version
          ? `what was stored comes from a newer version of the app (format ${document.version}, and this one reads ${version})`
          : document.version === undefined
            ? 'what was stored has no format number'
            : `what was stored is in format ${JSON.stringify(document.version)}, and this app reads ${version}`,
      )
    }
    return parse(document)
  }

  const reasonFor = (raw: string): string | null => {
    try {
      decode(raw)
      return null
    } catch (error) {
      return error instanceof UnreadableError ? error.message : String(error)
    }
  }

  /**
   * A document saved by a newer version of the app. It isn't broken: the tab on that version reads it. So it is never set
   * aside, and never written over: this tab leaves it alone until it is reloaded.
   */
  const newerFormat = (raw: string): number | null => {
    try {
      const document: unknown = JSON.parse(raw)
      return isRecord(document) && typeof document.version === 'number' && document.version > version ? document.version : null
    } catch {
      return null
    }
  }

  /** What a document holds, written the same way whatever order its fields were stored in. Null when it can't be read. */
  const valueOf = (raw: string): string | null => {
    try {
      return JSON.stringify(decode(raw))
    } catch {
      return null
    }
  }

  const aboutOf = (raw: string): string | null => {
    if (!describe) return null
    try {
      const document: unknown = JSON.parse(raw)
      if (!isRecord(document)) return null
      return describe(upgradeDocument(document, version, upgrade) ?? document)
    } catch {
      return null
    }
  }

  /** The copies' keys, oldest first. */
  const copyKeys = (): string[] => {
    const store = storage()
    return Array.from({ length: store.length }, (_, i) => store.key(i)!)
      .filter((name) => name.startsWith(asidePrefix))
      .sort((a, b) => (Number(a.slice(asidePrefix.length)) || 0) - (Number(b.slice(asidePrefix.length)) || 0))
  }

  /**
   * The copies, with any that are no longer needed let go: one this version reads after all, when it holds what the stored
   * document or an earlier copy does, or when this is a setting and the stored one can be read. Nothing else is ever removed.
   * `current` is what the stored document holds, from `valueOf`, or null when it can't be read or isn't there.
   */
  const listSetAside = (current: string | null): SetAside[] => {
    const store = storage()
    const seen = new Set(current === null ? [] : [current])
    const kept: SetAside[] = []
    for (const name of copyKeys()) {
      const raw = store.getItem(name)!
      const reason = reasonFor(raw)
      if (reason === null) {
        const value = valueOf(raw)!
        if ((setting && current !== null) || seen.has(value)) {
          try {
            store.removeItem(name)
            store.removeItem(atKey(name))
            continue
          } catch {
            // Still listed, and let go next time.
          }
        }
        seen.add(value)
      }
      let at: string | null = null
      try {
        at = store.getItem(atKey(name))
      } catch {
        // Not recorded.
      }
      kept.push({ key: name, raw, reason: reason ?? 'it can be read now', readable: reason === null, at, about: aboutOf(raw) })
    }
    return kept
  }

  /** The original stays where it is until the next change replaces it. */
  const copyAside = (raw: string) => {
    const store = storage()
    const names = copyKeys()
    if (names.some((name) => store.getItem(name) === raw)) return
    const last = Math.max(0, ...names.map((name) => Number(name.slice(asidePrefix.length)) || 0))
    store.setItem(`${asidePrefix}${last + 1}`, raw)
    try {
      store.setItem(`${atPrefix}${last + 1}`, today())
    } catch {
      // The copy is what matters.
    }
  }

  /** `safeToReplace` is false when the only copy of something unreadable is the one in the way. */
  const read = (): { state: SavedState<T>; safeToReplace: boolean } => {
    let raw: string | null
    try {
      raw = storage().getItem(key)
    } catch {
      return { state: { value: empty, stored: false, problem: null, setAside: [] }, safeToReplace: false }
    }
    const newer = raw === null ? null : newerFormat(raw)
    if (newer !== null) {
      const problem = `it was saved by a newer version of the site (format ${newer}, and this one reads ${version}). Reload the page to use it`
      return { state: { value: empty, stored: true, problem, setAside: listSetAside(null) }, safeToReplace: false }
    }
    const problem = raw === null ? null : reasonFor(raw)
    let safeToReplace = true
    if (problem !== null) {
      try {
        copyAside(raw!)
      } catch {
        safeToReplace = false
      }
    }
    const value = raw === null || problem !== null ? empty : decode(raw)
    return { state: { value, stored: true, problem, setAside: listSetAside(raw === null || problem !== null ? null : JSON.stringify(value)) }, safeToReplace }
  }

  let state = read().state
  const listeners = new Set<() => void>()
  const set = (next: SavedState<T>) => {
    state = next
    for (const listener of listeners) listener()
  }

  return {
    get: () => state,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    update: (change) => {
      // Starts from what is stored now, so a change another tab made a moment ago isn't lost.
      const latest = read()
      // Unless the last change never reached the storage: then this page has the only copy.
      const value = change(state.stored ? latest.state.value : state.value)
      let stored = false
      if (latest.safeToReplace) {
        try {
          storage().setItem(key, JSON.stringify({ version, ...value }))
          stored = true
        } catch {
          // Full, or turned off.
        }
      }
      set({ ...latest.state, value, stored, problem: latest.state.problem ?? state.problem })
    },
    reload: () => {
      const { state: latest } = read()
      set({ ...latest, problem: latest.problem ?? state.problem })
    },
    owns: (name) => name === null || name === key || name.startsWith(asidePrefix) || name.startsWith(atPrefix),
    deleteSetAside: (copy) => {
      try {
        // Still in place if nothing has changed since it was copied. It would only be set aside again.
        if (storage().getItem(key) === copy.raw) storage().removeItem(key)
        storage().removeItem(copy.key)
        storage().removeItem(atKey(copy.key))
      } catch {
        // The list below still shows it.
      }
      set(read().state)
    },
  }
}
