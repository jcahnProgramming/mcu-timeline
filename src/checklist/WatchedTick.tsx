import { VERBS } from '../data/kinds.ts'
import { loadCatalog, type Catalog } from '../data/queries.ts'
import { useCore } from '../data/useDatabase.ts'
import { useWatched } from './store.ts'
import { Tick } from './Tick.tsx'

/** The watched checkbox of one film or episode, for places that only know its id. */
export function WatchedTick({ id, name }: { id: string; name: string }) {
  const state = useCore(loadCatalog)
  // Whoever shows this got the id from the open database, so there is no loading state to show.
  return state.status === 'ready' ? <Ready catalog={state.data} id={id} name={name} /> : null
}

function Ready({ catalog, id, name }: { catalog: Catalog; id: string; name: string }) {
  const { ids, mark } = useWatched(catalog)
  const item = catalog.watchables.find((one) => one.id === id)
  return <Tick label={`Mark ${name} ${item ? VERBS[item.verb].done : 'watched'}`} state={ids.has(id) ? 'all' : 'none'} onChange={(on) => mark([id], on)} />
}
