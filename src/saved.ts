// A small document kept in localStorage: versioned, shared between open tabs, and never thrown away unread.
// Anything that can't be read is copied aside and reported. Progress can't be rebuilt, so nothing here deletes it.

export type SavedStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>

/** A copy of something that couldn't be read, word for word. */
export type SetAside = { key: string; raw: string; reason: string }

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

export function createSaved<T extends object>({ key, version, empty, parse, storage, upgrade }: Options<T>): SavedDocument<T> {
  const asidePrefix = `${key}:set-aside:`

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

  const listSetAside = (): SetAside[] => {
    const store = storage()
    const keys = Array.from({ length: store.length }, (_, i) => store.key(i)!).filter((name) => name.startsWith(asidePrefix))
    return keys.sort().map((name) => {
      const raw = store.getItem(name)!
      return { key: name, raw, reason: reasonFor(raw) ?? 'it can be read again' }
    })
  }

  /** The original stays where it is until the next change replaces it, so another tab on a newer version keeps its own. */
  const copyAside = (raw: string) => {
    const copies = listSetAside()
    if (copies.some((copy) => copy.raw === raw)) return
    const last = Math.max(0, ...copies.map((copy) => Number(copy.key.slice(asidePrefix.length)) || 0))
    storage().setItem(`${asidePrefix}${last + 1}`, raw)
  }

  /** `safeToReplace` is false when the only copy of something unreadable is the one in the way. */
  const read = (): { state: SavedState<T>; safeToReplace: boolean } => {
    let raw: string | null
    try {
      raw = storage().getItem(key)
    } catch {
      return { state: { value: empty, stored: false, problem: null, setAside: [] }, safeToReplace: false }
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
    return { state: { value, stored: true, problem, setAside: listSetAside() }, safeToReplace }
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
    owns: (name) => name === null || name === key || name.startsWith(asidePrefix),
    deleteSetAside: (copy) => {
      try {
        // Still in place if nothing has changed since it was copied. It would only be set aside again.
        if (storage().getItem(key) === copy.raw) storage().removeItem(key)
        storage().removeItem(copy.key)
      } catch {
        // The list below still shows it.
      }
      set(read().state)
    },
  }
}
