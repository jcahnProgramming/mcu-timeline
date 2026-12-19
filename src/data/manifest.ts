// Contract between scripts/build-db.ts and the browser loader.

/** Bump whenever scripts/lib/schema.sql changes a table or column. */
export const SCHEMA_VERSION = 2

export type Manifest = {
  schemaVersion: number
  /** Database filename, relative to the manifest. Contains the content hash. */
  file: string
  bytes: number
}
