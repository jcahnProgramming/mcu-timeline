// Downloads the generated database and opens it in WASM SQLite, once per page load.
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js'
// The bundler picks sql.js's browser build, which needs the matching browser .wasm file.
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url'
import { SCHEMA_VERSION, type Manifest } from './manifest.ts'

const DATA_URL = `${import.meta.env.BASE_URL}data/`
const SQLITE_HEADER = 'SQLite format 3\0'

/** A failed load, with the request that failed when there was one. */
export class LoadError extends Error {
  readonly request: string | null
  constructor(message: string, request: string | null = null, cause?: unknown) {
    super(message, { cause })
    this.request = request
  }
}

/**
 * Bytes of the SQLite engine and the database together, unpacked. Less than that travels, but the browser doesn't
 * say how much. The engine's size is fixed at build time; the database's comes from the manifest.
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
    throw new LoadError(`Could not reach the ${what}. Check your connection.`, request, cause)
  }
  if (!response.ok) throw new LoadError(`The ${what} could not be downloaded (HTTP ${response.status}).`, request)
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
    throw new LoadError('The database manifest is not valid JSON.', `GET ${url}`, cause)
  }
  if (manifest.schemaVersion !== SCHEMA_VERSION) {
    throw new LoadError('The database is from a different version of this app. Reload the page.', `GET ${url}`)
  }
  return manifest
}

async function downloadBytes(url: string, what: string, report: (received: number) => void): Promise<ArrayBuffer> {
  const response = await download(url, what)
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
    throw new LoadError(`The connection dropped while the ${what} was downloading.`, `GET ${url}`, cause)
  }
  return new Blob(chunks).arrayBuffer()
}

async function fetchDatabase({ file }: Manifest, report: (received: number) => void): Promise<Uint8Array> {
  const url = DATA_URL + file
  const bytes = new Uint8Array(await downloadBytes(url, 'database file', report))
  const header = new TextDecoder().decode(bytes.subarray(0, SQLITE_HEADER.length))
  if (header !== SQLITE_HEADER) throw new LoadError('The downloaded file is not a SQLite database.', `GET ${url}`)
  return bytes
}

async function startEngine(report: (received: number) => void): Promise<SqlJsStatic> {
  // Downloaded here, not by sql.js: it remembers a failed start for good, so a retry could never work.
  const wasmBinary = await downloadBytes(wasmUrl, 'SQLite engine', report)
  try {
    return await initSqlJs({ wasmBinary })
  } catch (cause) {
    throw new LoadError('The SQLite engine could not start in this browser.', null, cause)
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
    loadManifest().then((loaded) => {
      total = __ENGINE_BYTES__ + loaded.bytes
      return fetchDatabase(loaded, count('database'))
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
