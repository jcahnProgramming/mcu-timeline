// Downloads the generated database and opens it in WASM SQLite, once per page load.
import initSqlJs, { type Database } from 'sql.js'
// The bundler picks sql.js's browser build, which needs the matching browser .wasm file.
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url'
import { SCHEMA_VERSION, type Manifest } from './manifest.ts'

const DATA_URL = `${import.meta.env.BASE_URL}data/`
const SQLITE_HEADER = 'SQLite format 3\0'

async function download(url: string, what: string, init?: RequestInit): Promise<Response> {
  let response: Response
  try {
    response = await fetch(url, init)
  } catch (cause) {
    throw new Error(`Could not reach the ${what}. Check your connection.`, { cause })
  }
  if (!response.ok) throw new Error(`The ${what} could not be downloaded (HTTP ${response.status}).`)
  return response
}

async function fetchManifest(): Promise<Manifest> {
  // Always revalidate, so a new deploy's database is picked up straight away.
  const response = await download(`${DATA_URL}manifest.json`, 'database manifest', { cache: 'no-cache' })
  let manifest: Manifest
  try {
    manifest = (await response.json()) as Manifest
  } catch (cause) {
    throw new Error('The database manifest is not valid JSON.', { cause })
  }
  if (manifest.schemaVersion !== SCHEMA_VERSION) {
    throw new Error('The database is from a different version of this app. Reload the page.')
  }
  return manifest
}

async function fetchDatabase(): Promise<Uint8Array> {
  const { file } = await fetchManifest()
  const response = await download(DATA_URL + file, 'database file')
  const bytes = new Uint8Array(await response.arrayBuffer())
  const header = new TextDecoder().decode(bytes.subarray(0, SQLITE_HEADER.length))
  if (header !== SQLITE_HEADER) throw new Error('The downloaded file is not a SQLite database.')
  return bytes
}

async function open(): Promise<Database> {
  const [SQL, bytes] = await Promise.all([
    initSqlJs({ locateFile: () => wasmUrl }).catch((cause: unknown) => {
      throw new Error('The SQLite engine could not start in this browser.', { cause })
    }),
    fetchDatabase(),
  ])
  return new SQL.Database(bytes)
}

let database: Promise<Database> | null = null

/** Resolves to the one shared database. A failed load is forgotten, so the next call tries again. */
export function loadDatabase(): Promise<Database> {
  database ??= open().catch((error: unknown) => {
    database = null
    throw error
  })
  return database
}
