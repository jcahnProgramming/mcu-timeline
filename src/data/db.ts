// Downloads the generated database and opens it in WASM SQLite, once per page load.
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js'
// The bundler picks sql.js's browser build, which needs the matching browser .wasm file.
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url'
import { recover } from '../newVersion.ts'
import { SCHEMA_VERSION, type Manifest } from './manifest.ts'

const DATA_URL = `${import.meta.env.BASE_URL}data/`
const SQLITE_HEADER = 'SQLite format 3\0'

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

/**
 * Bytes of the SQLite engine and the database together. The database is counted as it travels. The engine is counted
 * unpacked, because the host packs it and the browser doesn't say how small. Its size is fixed at build time.
 */
export type Progress = { received: number; total: number }

export type DatabaseState =
  | { status: 'loading'; progress: Progress | null }
  | { status: 'failed'; error: LoadError }
  | { status: 'ready'; db: Database }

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

async function fetchManifest(): Promise<Manifest> {
  const url = `${DATA_URL}manifest.json`
  // Always revalidate, so a new deploy's database is picked up straight away.
  const response = await download(url, 'database manifest', { cache: 'no-cache' })
  let manifest: Manifest
  try {
    manifest = (await response.json()) as Manifest
  } catch (cause) {
    throw new LoadError('The database manifest is not valid JSON.', `GET ${url}`, { cause })
  }
  if (manifest.schemaVersion !== SCHEMA_VERSION) {
    throw new LoadError('The database is from a different version of this app. Reload the page.', `GET ${url}`, { outdated: true })
  }
  return manifest
}

/** How long to wait before asking again for a file that isn't there. A deploy takes a few seconds to reach every server. */
const WAITS = [0, 1000, 3000]

/**
 * Tries again for a file that wasn't there. The browser may have kept that answer, so the next time it asks past its cache.
 */
async function persist<T>(get: (cache: RequestCache) => Promise<T>): Promise<T> {
  for (const wait of WAITS) {
    try {
      return await get(wait === 0 ? 'default' : 'reload')
    } catch (error) {
      if (!(error instanceof LoadError && error.outdated)) throw error
      await new Promise((done) => setTimeout(done, wait))
    }
  }
  return get('reload')
}

async function downloadBytes(url: string, what: string, cache: RequestCache, report: (received: number) => void): Promise<Uint8Array<ArrayBuffer>> {
  const response = await download(url, what, { cache })
  const chunks: Uint8Array<ArrayBuffer>[] = []
  let received = 0
  report(received)
  try {
    for (const reader = response.body!.getReader(); ; ) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(value)
      received += value.length
      report(received)
    }
  } catch (cause) {
    throw new LoadError(`The connection dropped while the ${what} was downloading.`, `GET ${url}`, { cause })
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer())
}

/** The build packs the database, because the host only packs kinds of file it knows. A server may unpack it on the way. */
async function unpack(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
}

async function fetchDatabase({ file }: Manifest, cache: RequestCache, report: (received: number) => void): Promise<Uint8Array> {
  const url = DATA_URL + file
  const bytes = await unpack(await downloadBytes(url, 'database file', cache, report))
  const header = new TextDecoder().decode(bytes.subarray(0, SQLITE_HEADER.length))
  if (header !== SQLITE_HEADER) throw new LoadError('The downloaded file is not a SQLite database.', `GET ${url}`)
  return bytes
}

async function startEngine(report: (received: number) => void): Promise<SqlJsStatic> {
  // Downloaded here, not by sql.js: it remembers a failed start for good, so a retry could never work.
  const { buffer: wasmBinary } = await persist((cache) => downloadBytes(wasmUrl, 'SQLite engine', cache, report))
  try {
    return await initSqlJs({ wasmBinary })
  } catch (cause) {
    throw new LoadError('The SQLite engine could not start in this browser.', null, { cause })
  }
}

async function open(report: (progress: Progress) => void): Promise<Database> {
  // Both download at once and share one bar. There is no total to show until the manifest gives the database's size.
  const received = { engine: 0, database: 0 }
  let total: number | null = null
  const count = (part: keyof typeof received) => (bytes: number) => {
    received[part] = bytes
    if (total !== null) report({ received: received.engine + received.database, total })
  }
  const [SQL, bytes] = await Promise.all([
    startEngine(count('engine')),
    persist(async (cache) => {
      // Asked for again as well, in case the first one was from before a deploy.
      if (cache === 'reload') manifest = null
      const loaded = await loadManifest()
      total = __ENGINE_BYTES__ + loaded.bytes
      return fetchDatabase(loaded, cache, count('database'))
    }),
  ])
  return new SQL.Database(bytes)
}

// One shared copy of each, for useSyncExternalStore. Components read these; only this file changes them.
let manifestState: ManifestState = { status: 'loading' }
let databaseState: DatabaseState = { status: 'loading', progress: null }
const listeners = new Set<() => void>()

export const getManifestState = () => manifestState
export const getDatabaseState = () => databaseState

export function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function setManifest(next: ManifestState) {
  manifestState = next
  for (const listener of listeners) listener()
}

function setDatabase(next: DatabaseState) {
  databaseState = next
  for (const listener of listeners) listener()
}

let manifest: Promise<Manifest> | null = null
/** The load in progress. A download left over from a failed one no longer matches it, so it can't report. */
let opening: symbol | null = null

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

/** Starts the load if it isn't running or done. After a failure, only retryDatabase starts another. */
export function startDatabase() {
  if (opening || databaseState.status !== 'loading') return
  const attempt = (opening = Symbol())
  open((progress) => {
    if (opening === attempt) setDatabase({ status: 'loading', progress })
  }).catch(async (error: unknown) => {
    // If this page is the old version, it is loading again now, so say nothing more.
    if (error instanceof LoadError && error.outdated && (await recover([]))) return new Promise<never>(() => {})
    throw error
  }).then(
    (db) => {
      opening = null
      performance.mark('mcu:database-ready')
      setDatabase({ status: 'ready', db })
    },
    (error: unknown) => {
      console.error(error)
      opening = null
      setDatabase({ status: 'failed', error: error instanceof LoadError ? error : new LoadError(String(error)) })
    },
  )
}

export function retryDatabase() {
  if (databaseState.status === 'loading') return
  // The server may hold a newer database by now, so ask again.
  manifest = null
  setDatabase({ status: 'loading', progress: null })
  startDatabase()
}
