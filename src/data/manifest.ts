// Contract between scripts/build-db.ts and the browser loader.

/** Bump whenever scripts/lib/schema.sql changes a table or column. */
export const SCHEMA_VERSION = 2

export type Manifest = {
  schemaVersion: number
  /** Database filename, relative to the manifest. Contains the content hash. */
  file: string
  bytes: number
  /** The day data/ last changed, from git: YYYY-MM-DD. Null when the build couldn't tell. Never the day of the build. */
  dataChanged: string | null
}
