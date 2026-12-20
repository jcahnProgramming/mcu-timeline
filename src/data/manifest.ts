// Contract between scripts/build-db.ts and the browser loader.

/** Bump whenever scripts/lib/schema.sql changes a table or column, or the manifest or the file it names changes. */
export const SCHEMA_VERSION = 6

export type Manifest = {
  schemaVersion: number
  /** Database filename, relative to the manifest. Contains the content hash. */
  file: string
  /** As it travels, packed with gzip. */
  bytes: number
  /** The day data/ last changed, from git: YYYY-MM-DD. Null when the build couldn't tell. Never the day of the build. */
  dataChanged: string | null
}
