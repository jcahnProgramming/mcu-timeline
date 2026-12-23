// Contract between scripts/build-db.ts and the browser loader.

/** Bump whenever a data file's shape changes (src/data/files.ts), or the manifest or the files it names do. */
export const SCHEMA_VERSION = 11

/** A file the manifest names, relative to it. The name holds a hash of what is in it. */
export type DataFile = {
  file: string
  /** As read, before the host packs it on the way. The loader's progress bar counts these. */
  bytes: number
}

export type Manifest = {
  schemaVersion: number
  /** A hash of every data file's name, and so of all the data. The footer shows its start as the data version. */
  version: string
  /** Titles, segments, universes and the rest every page needs. Loaded first. */
  core: DataFile
  /** The Compendium's names, kinds, emblems and one-line descriptions. Loaded when something first needs it. */
  index: DataFile
  /** The day data/ last changed, from git: YYYY-MM-DD. Null when the build couldn't tell. Never the day of the build. */
  dataChanged: string | null
}
