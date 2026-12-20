// A data folder built, split and read back the way the app reads it, for tests. Each file is parsed from the JSON the build
// writes, so what a test sees is what a browser gets.
import initSqlJs, { type Database } from 'sql.js'
import { splitDatabase, type Split } from '../../scripts/lib/split.ts'
import { loadDataset, type Dataset } from '../../scripts/lib/validate.ts'
import { createDatabase } from '../../scripts/lib/write-db.ts'
import {
  entryFile, placeFile, readCore, readEntry, readIndex, readPlace, readTitle, titleFile,
  type Core, type EntryDetails, type PlaceDetails, type TitleDetails,
} from '../../src/data/files.ts'
import { fileOwner, type Compendium, type FullEntry } from '../../src/data/queries.ts'

const SQL = await initSqlJs()

export type Loaded = {
  /** The whole database, as the build makes it, for the queries of tests/fixtures/whole-db.ts. */
  db: Database
  split: Split
  core: Core
  compendium: Compendium
  title: (id: string) => TitleDetails
  entry: (id: string) => EntryDetails
  place: (id: string) => PlaceDetails
  /** All of an entry or variant. */
  full: (id: string) => FullEntry
}

export async function loadSplit(from: string | Dataset, images?: Parameters<typeof createDatabase>[1]): Promise<Loaded> {
  const db = new SQL.Database(await createDatabase(typeof from === 'string' ? loadDataset(from) : from, images))
  const split = splitDatabase(db)
  const json = (path: string) => JSON.parse(split.files.get(path)!)
  const core = readCore(json(split.core))
  const compendium = readIndex(json(split.index), core)
  const entries = new Map<string, EntryDetails>()
  const entry = (id: string) => {
    const owner = fileOwner(compendium, id)
    if (!entries.has(owner)) entries.set(owner, readEntry(json(entryFile(owner, compendium.files.get(owner)!)), compendium.byId.get(owner)!, core))
    return entries.get(owner)!
  }
  return {
    db, split, core, compendium, entry,
    title: (id) => readTitle(json(titleFile(id, core.titles.get(id)!.h)), core),
    place: (id) => readPlace(json(placeFile(id, core.places.get(id)!.h)), id, core),
    full: (id) => entry(id).byId.get(id)!,
  }
}

/** Who and what is in every segment, from every title's file, as the year panel and title pages read them. */
export function castOfAll(loaded: Loaded): Map<string, { id: string; type: import('../../src/data/queries.ts').AppearanceType }[]> {
  return new Map([...loaded.core.titles.keys()].flatMap((id) => [...loaded.title(id).cast]))
}
