// Downloads the data in pieces, each once per page load, and keeps each in memory for as long as the page is open:
// - core, first: every page needs it.
// - the Compendium index, when something first needs it.
// - one file per title, entry or filming place, when a page needs that one.
// Each piece has its own state, so a slow or failed one says so where it is shown and leaves the rest of the page alone.
import { claimReload, recover } from '../newVersion.ts'
import {
  entryFile, placeFile, readCore, readEntry, readIndex, readPlace, readTitle, titleFile,
  type Core, type CoreFile, type EntryDetails, type EntryFile, type IndexFile, type PlaceDetails, type PlaceFile, type TitleDetails, type TitleFile,
} from './files.ts'
import { SCHEMA_VERSION, type Manifest } from './manifest.ts'
import { fileOwner, type Compendium } from './queries.ts'

const DATA_URL = `${import.meta.env.BASE_URL}data/`

/** A failed load, with the request that failed when there was one. */
export class LoadError extends Error {
  readonly request: string | null
  /** The file wasn't there, or isn't for this version of the app. A deploy can do both. */
  readonly outdated: boolean
  constructor(message: string, request: string | null = null, { cause, outdated = false }: { cause?: unknown; outdated?: boolean } = {}) {
    super(message, { cause })
    this.request = request
    this.outdated = outdated
  }
}

/** Bytes of core, as read. The host packs it on the way and the browser counts it unpacked, so the two agree. */
export type Progress = { received: number; total: number }

/** What each piece is, once it is here. */
export type Pieces = {
  core: Core
  index: Compendium
  title: TitleDetails
  entry: EntryDetails
  place: PlaceDetails
}
export type PieceKind = keyof Pieces
/** 'core', 'index', or a kind and an id: 'title:film-iron-man-2008'. */
export type Key = 'core' | 'index' | `${'title' | 'entry' | 'place'}:${string}`
type DataOf<K extends Key> = K extends 'core' ? Core : K extends 'index' ? Compendium : K extends `title:${string}` ? TitleDetails
  : K extends `entry:${string}` ? EntryDetails : PlaceDetails

export type PieceState<T> =
  | { status: 'loading'; progress: Progress | null }
  | { status: 'failed'; error: LoadError }
  | { status: 'ready'; data: T }

export type ManifestState =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ready'; manifest: Manifest }

async function download(url: string, what: string, init?: RequestInit): Promise<Response> {
  const request = `GET ${url}`
  let response: Response
  try {
    response = await fetch(url, init)
  } catch (cause) {
    throw new LoadError(`Could not reach the ${what}. Check your connection.`, request, { cause })
  }
  if (!response.ok) throw new LoadError(`The ${what} could not be downloaded (HTTP ${response.status}).`, request, { outdated: response.status === 404 })
  return response
}

/**
 * What index.html asked for before this script arrived: the manifest, and the core file it names. Each is taken once, and
 * only an answer that came back whole is used: anything else, and every retry, asks the server here.
 */
type Early = {
  manifest: Promise<Response> | null
  core: Promise<{ file: string; response: Promise<Response> } | null> | null
}
const early: Early | null = typeof window === 'undefined' ? null : ((window as { __earlyData?: Early }).__earlyData ?? null)

function takeEarly<K extends keyof Early>(key: K): Early[K] {
  if (!early) return null
  const taken = early[key]
  early[key] = null
  return taken
}

/** The early answer for `file`, if it arrived and is fine. */
async function earlyCore(file: string): Promise<Response | null> {
  const asked = await takeEarly('core')?.catch(() => null)
  if (asked?.file !== file) return null
  const response = await asked.response.catch(() => null)
  return response?.ok ? response : null
}

async function fetchManifest(): Promise<Manifest> {
  const url = `${DATA_URL}manifest.json`
  const asked = await takeEarly('manifest')?.catch(() => null)
  // Always revalidated, so a new deploy's data is picked up straight away. The early one was too.
  const response = asked?.ok ? asked : await download(url, 'data manifest', { cache: 'no-cache' })
  let manifest: Manifest
  try {
    manifest = (await response.json()) as Manifest
  } catch (cause) {
    throw new LoadError('The data manifest is not valid JSON.', `GET ${url}`, { cause })
  }
  if (manifest.schemaVersion !== SCHEMA_VERSION) {
    throw new LoadError('The data is from a different version of this app. Reload the page.', `GET ${url}`, { outdated: true })
  }
  return manifest
}

/** How long to wait before asking again for a file that isn't there. A deploy takes a few seconds to reach every server. */
const WAITS = [0, 1000, 3000]

/**
 * Tries again for a file that wasn't there. If the data has moved on, the file is gone for good and the page loads again at
 * once. If not, the file may not have reached this server yet, and the browser may have kept that answer, so the next time
 * it asks past its cache.
 */
async function persist<T>(get: (cache: RequestCache) => Promise<T>): Promise<T> {
  for (const wait of WAITS) {
    try {
      return await get(wait === 0 ? 'default' : 'reload')
    } catch (error) {
      if (!(error instanceof LoadError && error.outdated)) throw error
      const moved = wait === 0 ? await dataMoved() : null
      if (moved !== null) throw new Moved(moved)
      await new Promise((done) => setTimeout(done, wait))
    }
  }
  return get('reload')
}

/** A data file, read as it arrives so that `report` can count it. */
async function fetchJson<T>(
  path: string, what: string, cache: RequestCache, report?: (received: number) => void, asked: Response | null = null,
): Promise<T> {
  const url = DATA_URL + path
  const response = asked ?? await download(url, what, { cache })
  let text: string
  try {
    if (!report) text = await response.text()
    else {
      const chunks: Uint8Array<ArrayBuffer>[] = []
      let received = 0
      report(received)
      for (const reader = response.body!.getReader(); ; ) {
        const { done, value } = await reader.read()
        if (done) break
        chunks.push(value)
        received += value.length
        report(received)
      }
      text = await new Blob(chunks).text()
    }
  } catch (cause) {
    throw new LoadError(`The connection dropped while the ${what} was downloading.`, `GET ${url}`, { cause })
  }
  try {
    return JSON.parse(text) as T
  } catch (cause) {
    throw new LoadError(`The ${what} is not valid JSON.`, `GET ${url}`, { cause })
  }
}

// ---- One shared copy of each, for useSyncExternalStore. Components read these; only this file changes them. ----

let manifestState: ManifestState = { status: 'loading' }
const LOADING: PieceState<never> = { status: 'loading', progress: null }
const states = new Map<Key, PieceState<unknown>>()
const listeners = new Set<() => void>()

export const getManifestState = () => manifestState
export const getPieceState = <K extends Key>(key: K) => (states.get(key) ?? LOADING) as PieceState<DataOf<K>>

export function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const notify = () => {
  for (const listener of listeners) listener()
}

function setManifest(next: ManifestState) {
  manifestState = next
  notify()
}

let manifest: Promise<Manifest> | null = null

/** A failed load is forgotten, so the next call tries again. */
export function loadManifest(): Promise<Manifest> {
  manifest ??= fetchManifest().then(
    (loaded) => {
      setManifest({ status: 'ready', manifest: loaded })
      return loaded
    },
    (error: unknown) => {
      manifest = null
      setManifest({ status: 'failed' })
      throw error
    },
  )
  return manifest
}

/** The manifest core was read from. Every other piece is read by the names in it, so they all come from one build. */
let coreManifest: Manifest | null = null

const fetchers: { [K in PieceKind]: (id: string, report: (progress: Progress) => void) => Promise<Pieces[K]> } = {
  core: (_, report) =>
    persist(async (cache) => {
      // Asked for again as well, in case the first one was from before a deploy.
      if (cache === 'reload') manifest = null
      const loaded = await loadManifest()
      const asked = cache === 'default' ? await earlyCore(loaded.core.file) : null
      const file = await fetchJson<CoreFile>(
        loaded.core.file, 'timeline data', cache, (received) => report({ received, total: loaded.core.bytes }), asked,
      )
      coreManifest = loaded
      return readCore(file)
    }),
  index: async () => {
    // Both at once: someone who opens the Compendium first needs both.
    const [core, first] = await Promise.all([
      load('core'),
      persist(async (cache) => {
        const { index } = await loadManifest()
        return { name: index.file, file: await fetchJson<IndexFile>(index.file, 'Compendium', cache) }
      }),
    ])
    // A deploy in between: read the index that goes with this core.
    const wanted = coreManifest!.index.file
    const file = first.name === wanted ? first.file : await persist((cache) => fetchJson<IndexFile>(wanted, 'Compendium', cache))
    return readIndex(file, core)
  },
  title: async (id) => {
    const core = await load('core')
    const row = core.titles.get(id)
    if (!row) throw new LoadError(`There is no title with the id ${id}.`)
    return readTitle(await persist((cache) => fetchJson<TitleFile>(titleFile(id, row.h), 'title’s details', cache)), core)
  },
  entry: async (id) => {
    const [core, compendium] = await Promise.all([load('core'), load('index')])
    const entry = compendium.byId.get(id)
    const hash = compendium.files.get(id)
    if (!entry || !hash) throw new LoadError(`There is no Compendium entry with the id ${id}.`)
    return readEntry(await persist((cache) => fetchJson<EntryFile>(entryFile(id, hash), 'Compendium entry', cache)), entry, core)
  },
  place: async (id) => {
    const core = await load('core')
    const row = core.places.get(id)
    if (!row) throw new LoadError(`There is no filming place with the id ${id}.`)
    return readPlace(await persist((cache) => fetchJson<PlaceFile>(placeFile(id, row.h), 'place’s details', cache)), id, core)
  },
}
/** A file named by the data this page read is gone for good, because newer data has replaced it. */
class Moved extends LoadError {
  readonly version: string
  constructor(version: string) {
    super('Newer data has replaced this', null, { outdated: true })
    this.version = version
  }
}

/**
 * The newer data's version, if the data has moved on since core was read. A deploy that changed only the data leaves the
 * app's own files as they were, so recover() can't tell.
 */
async function dataMoved(): Promise<string | null> {
  if (coreManifest === null) return null
  try {
    const now = await fetchManifest()
    return now.version === coreManifest.version ? null : now.version
  } catch {
    // A manifest for another version of the app: recover() sees that the app moved on too.
    return null
  }
}

/** The load in progress for each piece. A load left over from a failed one no longer matches, so it can't report. */
const loads = new Map<Key, Promise<unknown>>()
/** How many components show each piece. A piece fetched ahead that fails only says so if one does. */
const shown = new Map<Key, number>()

function kindOf(key: Key): [PieceKind, string] {
  const at = key.indexOf(':')
  return at < 0 ? [key as PieceKind, ''] : [key.slice(0, at) as PieceKind, key.slice(at + 1)]
}

/** The piece, from memory or the network. A piece that failed is tried again. */
export function load<K extends Key>(key: K): Promise<DataOf<K>> {
  const running = loads.get(key)
  if (running) return running as Promise<DataOf<K>>
  const [kind, id] = kindOf(key)
  let attempt: Promise<unknown>
  const set = (next: PieceState<unknown>) => {
    if (loads.get(key) !== attempt) return
    states.set(key, next)
    notify()
  }
  if (states.get(key)?.status === 'failed') {
    states.set(key, LOADING)
    notify()
  }
  attempt = (fetchers[kind] as (id: string, report: (progress: Progress) => void) => Promise<unknown>)(id, (progress) => {
    set({ status: 'loading', progress })
  })
    .catch(async (error: unknown) => {
      // A file this page's data or app named is gone. Loading the page again gets the new one, but only for something on
      // screen: a file fetched ahead, such as on a hover, fails quietly and is fetched again when it is shown.
      if (error instanceof LoadError && error.outdated && (shown.get(key) ?? 0) > 0) {
        const going = error instanceof Moved ? claimReload(sessionStorage, `data ${error.version}`) : await recover([])
        if (going) {
          if (error instanceof Moved) location.reload()
          return new Promise<never>(() => {})
        }
      }
      throw error
    })
    .then(
      (data) => {
        if (key === 'core') performance.mark('mcu:core-ready')
        set({ status: 'ready', data })
        return data
      },
      (error: unknown) => {
        console.error(error)
        const failed = error instanceof LoadError ? error : new LoadError(String(error))
        if (loads.get(key) === attempt) {
          loads.delete(key)
          if ((shown.get(key) ?? 0) > 0) {
            states.set(key, { status: 'failed', error: failed })
          } else states.delete(key)
          notify()
        }
        throw failed
      },
    )
  loads.set(key, attempt)
  return attempt as Promise<DataOf<K>>
}

/** For a component that shows the piece: starts it unless it is here, on its way, or failed. After a failure, only retry starts another. */
export function show(key: Key): () => void {
  shown.set(key, (shown.get(key) ?? 0) + 1)
  if (getPieceState(key).status !== 'failed') load(key).catch(() => {})
  return () => {
    shown.set(key, shown.get(key)! - 1)
  }
}

/** Fetches a piece before anyone asks for it, such as an entry when the pointer is on its name. A failure stays quiet. */
export function preload(key: Key) {
  if (getPieceState(key).status !== 'failed') load(key).catch(() => {})
}

/** Warms the file an entry or variant is in, if the index is here to say which file that is. */
export function preloadEntry(compendium: Compendium, id: string) {
  preload(`entry:${fileOwner(compendium, id)}`)
}

export function retry(key: Key) {
  if (getPieceState(key).status === 'loading') return
  // Core again means the manifest again: the server may hold newer data by now. Anything read from the old one goes too.
  if (key === 'core') {
    manifest = null
    for (const [other, state] of states) if (other !== 'core' && state.status === 'failed') states.delete(other)
  }
  load(key).catch(() => {})
}
