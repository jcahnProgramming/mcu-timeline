// A shared link, opened: someone else's list, to look at. Nothing here is saved until "Make this my list" is pressed.
import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { choiceNames, EVERYTHING, matching, readFilters, sameFilters } from '../checklist/filters.ts'
import { countOf, outline, type Row } from '../checklist/outline.ts'
import { NO_PROGRESS, readWatched } from '../checklist/progress.ts'
import { savedFilters, savedProgress, useSaved } from '../checklist/store.ts'
import { DatabaseResult, LinkProblem, NotEnteredYet } from '../components/States.tsx'
import { useToast } from '../components/Toast.tsx'
import { loadCatalog, type Catalog } from '../data/queries.ts'
import { useCore } from '../data/useDatabase.ts'
import { checkShare, openShare, ShareError, type CheckedShare, type OpenedShare } from '../share/link.ts'
import { takeProgress, type Take } from '../share/take.ts'
import { countLabel } from '../timeline/years.ts'
import { usePageTitle } from '../usePageTitle.ts'
import '../share/share.css'
import './checklist.css'

/** The answer, or the reason there is none. Anything but a ShareError is a bug and is thrown on. */
function attempt<T>(read: () => T): T | ShareError {
  try {
    return read()
  } catch (error) {
    if (error instanceof ShareError) return error
    throw error
  }
}

export function SharedPage() {
  usePageTitle('Shared list')
  const { hash } = useLocation()
  const packed = useMemo(() => attempt(() => checkShare(hash)), [hash])
  const state = useCore(loadCatalog)
  if (packed instanceof ShareError) return <LinkProblem error={packed} />
  return (
    <DatabaseResult state={state}>
      {(catalog) =>
        catalog.watchables.length === 0 ? (
          <NotEnteredYet as="h1">The link is fine, but this copy of the site has nothing in it to watch.</NotEnteredYet>
        ) : (
          // Another link in the same tab starts again, with nothing chosen.
          <Opened key={hash} packed={packed} catalog={catalog} />
        )
      }
    </DatabaseResult>
  )
}

function Opened({ packed, catalog }: { packed: CheckedShare; catalog: Catalog }) {
  const shared = useMemo(() => attempt(() => openShare(packed, catalog)), [packed, catalog])
  return shared instanceof ShareError ? <LinkProblem error={shared} /> : <SharedList shared={shared} catalog={catalog} />
}

function SharedList({ shared, catalog }: { shared: OpenedShare; catalog: Catalog }) {
  const navigate = useNavigate()
  const toast = useToast()
  const myList = useSaved(savedFilters).value.list
  const mine = useSaved(savedProgress).value
  const [take, setTake] = useState<Take>('keep')

  const { filters, unknown } = readFilters(shared.filters ?? EVERYTHING, catalog)
  const items = matching(catalog.watchables, filters, catalog.canonSets)
  const theirs = shared.progress ?? NO_PROGRESS
  const { ids } = readWatched(theirs, catalog)
  const watched = items.filter(({ id }) => ids.has(id)).length
  const names = choiceNames(filters, catalog)
  const { placed, unplaced } = outline(items, filters.order)
  const lost = shared.unresolved.watched
  const lostFilters = shared.unresolved.seasons + unknown.length
  const ticksAfter = (how: Take) => takeProgress(mine, theirs, how, catalog).watched.length
  const total = (how: Take) => {
    const ticks = ticksAfter(how)
    return <span className="muted"> · {ticks === 0 ? 'nothing' : <span className="mono">{ticks}</span>} ticked</span>
  }

  const accept = () => {
    if (shared.filters) savedFilters.update((saved) => ({ ...saved, list: shared.filters }))
    // From what is saved at this moment, so a tick made in another tab isn't lost.
    if (shared.progress && take !== 'keep') savedProgress.update((now) => takeProgress(now, theirs, take, catalog))
    const stored = savedFilters.get().stored && savedProgress.get().stored
    toast(stored ? 'This is your list now' : 'This is your list until you close the page', stored ? 'ok' : 'error')
    void navigate('/checklist')
  }

  const choices: [Take, string][] =
    mine.watched.length > 0
      ? [['keep', 'Keep my ticks'], ['merge', 'Merge: ticked in either list'], ['replace', 'Replace mine with theirs']]
      : [['keep', 'Start with nothing ticked'], ['replace', 'Start with their ticks']]

  return (
    <div className="page">
      <section className="panel shared-banner ht" aria-label="Shared list">
        <span className="caption">Shared list · read-only</span>
        <h1 className="disp backed">
          {shared.filters ? `${names.length === 0 ? 'Everything' : 'A list'}, ${filters.order} order` : 'Someone’s progress'}
        </h1>
        {names.length > 0 && (
          <ul className="shared-tags" aria-label="Filters">
            {names.map((name) => <li key={name} className={/^not | left out$/.test(name) ? 'shared-out' : undefined}>{name}</li>)}
          </ul>
        )}
        {shared.progress ? (
          <div className="checklist-progress">
            <b className="mono">{countOf(watched, items.length)} watched by the sharer</b>
            <div className="progress-track" aria-hidden="true">
              <div className="ht" style={{ width: `${items.length === 0 ? 0 : (watched / items.length) * 100}%` }} />
            </div>
          </div>
        ) : (
          <p>{items.length === 0 ? 'Nothing' : items.length} to watch. The sharer left their progress out.</p>
        )}
        {lost > 0 && (
          <p>
            {countLabel(lost, 'more tick')} {lost === 1 ? 'is' : 'are'} for something this copy of the site doesn’t have, so{' '}
            {lost === 1 ? 'it' : 'they'} can’t be shown or kept. Reloading the page may bring newer data.
          </p>
        )}
        {lostFilters > 0 && (
          <p>{countLabel(lostFilters, 'filter')} in it {lostFilters === 1 ? 'is' : 'are'} for something this copy of the site doesn’t have.</p>
        )}
        {shared.progress && (
          <fieldset className="share-choices">
            <legend className="cap">
              {mine.watched.length > 0 ? `You already have ${countLabel(mine.watched.length, 'tick')} on this device` : 'If you take this list'}
            </legend>
            {choices.map(([how, name]) => (
              <label key={how}>
                <input type="radio" name="take" checked={take === how} onChange={() => setTake(how)} />
                <span><b>{name}</b>{total(how)}</span>
              </label>
            ))}
          </fieldset>
        )}
        {shared.filters && myList && !sameFilters(myList, shared.filters) && (
          <p>Making this your list replaces the filters of the one you have now.</p>
        )}
        {!shared.filters && <p>This link has no filters in it, so the list you have stays as it is.</p>}
        <div className="shared-actions">
          <button type="button" className="bt bt-cta" onClick={accept}>
            {shared.filters ? 'Make this my list' : 'Use this choice'}
          </button>
          <Link to="/" className="bt">Just look around</Link>
        </div>
        <p className="muted">Nothing is saved on this device until you press “{shared.filters ? 'Make this my list' : 'Use this choice'}”.</p>
      </section>

      {items.length === 0 && <p>Nothing entered so far fits this list’s filters.</p>}
      {items.length > 0 && (
        <ol className="panel shared-rows" aria-label="What is in it">
          {[...placed, ...unplaced].map((row) => (
            <SharedRow key={row.kind === 'single' ? row.item.id : `${row.titleId}/${row.part}`} row={row} ids={shared.progress && ids} />
          ))}
        </ol>
      )}
    </div>
  )
}

function Mark({ on }: { on: boolean }) {
  return (
    <span role="img" aria-label={on ? 'Watched by the sharer:' : 'Not watched by the sharer:'} className={on ? 'shared-mark shared-mark-on' : 'shared-mark'}>
      {on && '✓'}
    </span>
  )
}

/** Titles only. They are never spoilers, so there is nothing here for the shield to hide. `ids` is null with no progress. */
function SharedRow({ row, ids }: { row: Row; ids: Set<string> | null }) {
  if (row.kind === 'single') {
    const { id, name, releaseDate } = row.item
    return (
      <li className="shared-row">
        {ids && <Mark on={ids.has(id)} />}
        <Link to={`/title/${id}`}>{name}</Link>
        <span className="mono">{releaseDate.slice(0, 4)}</span>
      </li>
    )
  }
  const watched = row.items.filter(({ id }) => ids?.has(id)).length
  return (
    <li>
      <div className="shared-row">
        {ids && <Mark on={watched === row.items.length} />}
        <Link to={`/title/${row.titleId}`}>{row.name}</Link>
        <span className="mono">{ids ? `${countOf(watched, row.items.length)} watched` : countLabel(row.items.length, 'episode')}</span>
      </div>
      <details>
        <summary>Episodes<span className="sr"> of {row.name}</span></summary>
        <ol className="shared-rows">
          {row.items.map(({ id, name, episode }) => (
            <li key={id} className="shared-row">
              {ids && <Mark on={ids.has(id)} />}
              <span className="mono">S{episode!.season} E{episode!.number}</span>
              <Link to={`/title/${id}`}>{name}</Link>
            </li>
          ))}
        </ol>
      </details>
    </li>
  )
}
