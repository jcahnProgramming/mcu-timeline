// Step 2: the saved list, to tick off.
import { createContext, useContext, useId, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Link, Navigate, useNavigate } from 'react-router'
import { Fold } from '../components/Fold.tsx'
import { Meanings } from '../components/Meanings.tsx'
import { Conflicts } from '../checklist/Conflicts.tsx'
import { ExcludedNote } from '../checklist/ExcludedNote.tsx'
import { conflictsIn, EVERYTHING, followAliases, matching, readFilters, type Filters } from '../checklist/filters.ts'
import { countOf, formatLeft, formatMinutes, outline, type Row, type SeasonRow } from '../checklist/outline.ts'
import { savedFilters, savedPreferences, setDraft, useSaved, useWatched, type Watching } from '../checklist/store.ts'
import { StoryPlace } from '../checklist/StoryPlace.tsx'
import { Tick } from '../checklist/Tick.tsx'
import { Menu } from '../components/Menu.tsx'
import { DatabaseResult, NotEnteredYet } from '../components/States.tsx'
import { formatDay } from '../data/formatDate.ts'
import { doneWord, VERBS } from '../data/kinds.ts'
import { fullName, KIND_NAMES } from '../data/names.ts'
import { loadCatalog, type Catalog, type Watchable } from '../data/queries.ts'
import { useCore } from '../data/useDatabase.ts'
import { RecapList } from '../recaps/RecapList.tsx'
import { recapsForAll, recapsOf } from '../recaps/recaps.ts'
import { ShareModal } from '../share/ShareModal.tsx'
import { ShieldedNote } from '../shield/Reveal.tsx'
import { LaneCode } from '../timeline/LaneCode.tsx'
import { laneStyle } from '../timeline/lanes.ts'
import { countLabel } from '../timeline/years.ts'
import { usePageTitle } from '../usePageTitle.ts'
import './checklist.css'

export function ChecklistPage() {
  usePageTitle('Checklist')
  const { list } = useSaved(savedFilters).value
  const state = useCore(loadCatalog)
  if (!list) return <Navigate to="/build" replace state={{ from: 'checklist' }} />
  return (
    <DatabaseResult state={state}>
      {(catalog) =>
        catalog.watchables.length === 0 ? (
          <NotEnteredYet as="h1">The database loaded, but there is nothing in it to watch.</NotEnteredYet>
        ) : (
          <CatalogContext value={catalog}><Checklist catalog={catalog} list={list} /></CatalogContext>
        )
      }
    </DatabaseResult>
  )
}

const stateOf = (items: Watchable[], { ids }: Watching) => {
  const watched = items.filter(({ id }) => ids.has(id)).length
  return watched === 0 ? 'none' : watched === items.length ? 'all' : 'some'
}
const countIn = (items: Watchable[], { ids }: Watching, between?: string) =>
  countOf(items.filter(({ id }) => ids.has(id)).length, items.length, between)
const unwatched = (items: Watchable[], { ids }: Watching) => items.filter(({ id }) => !ids.has(id))

function Lanes({ items }: { items: Watchable[] }) {
  const lanes = new Map(items.flatMap(({ universes }) => universes).map((universe) => [laneStyle(universe).code, laneStyle(universe)]))
  return (
    <span className="row-lanes" role="group" aria-label="Universes">
      {[...lanes.values()].map((lane) => <LaneCode key={lane.code} lane={lane} />)}
    </span>
  )
}

/** Where to stream it. Something read or played isn't streamed, so it says nothing. */
function Streaming({ item: { streaming: services, verb } }: { item: Watchable }) {
  if (verb !== 'watch') return null
  if (services.length === 0) return <span className="stream stream-none">Where to stream: not entered</span>
  return (
    <ul className="streams" aria-label="Where to stream">
      {services.map((service) => <li key={service} className="stream">{service}</li>)}
    </ul>
  )
}

/** Its length as far as anyone has said: minutes for something watched, pages for something read. Never estimated. */
const runtime = ({ runtimeMinutes, verb, pages }: Watchable) =>
  verb === 'read'
    ? pages === null ? 'pages unknown' : `${pages} ${pages === 1 ? 'page' : 'pages'}`
    : verb === 'play' ? 'game' : runtimeMinutes === null ? 'runtime unknown' : formatMinutes(runtimeMinutes)
/** "watched", "read" or "played". */
const done = ({ verb }: Watchable) => VERBS[verb].done

/** Lines break between facts, never inside one. */
const unbroken = (fact: string) => fact.replaceAll(' ', '\u00a0')

/** Who says it goes here, and anything the data warns about. */
const Why = ({ item }: { item: Watchable }) => (
  <details className="row-why">
    <summary>Place in the story<span className="sr"> of {item.name}</span></summary>
    <StoryPlace item={item} />
  </details>
)

const CatalogContext = createContext<Catalog | null>(null)

/** Recaps of this title, season or episode alone. With none, it says when there is one on another row of the series. */
function RowRecaps({ id, items }: { id: string; items: Watchable[] }) {
  const { recaps, watchables } = useContext(CatalogContext)!
  if (recapsOf(recaps, id).length === 0 && recapsForAll(recaps, items).length > 0) {
    const inside = recapsForAll(recaps, items).some(({ ownerId }) => ownerId.startsWith(`${id}/`))
    return <p className="recap-none">{inside ? 'Recap inside, with the episodes' : 'Recap above, with the whole season or series'}</p>
  }
  return <div className="row-recaps"><RecapList recaps={recapsOf(recaps, id)} watchables={watchables} /></div>
}

const SameDay = () => <span className="row-same-day">Same day as the one above</span>

function Leaf({ item, filters, marker, watching, sameDay, children }: {
  item: Watchable
  filters: Filters
  marker: string
  watching: Watching
  sameDay?: boolean
  children?: ReactNode
}) {
  return (
    <div className="row-main">
      <Tick
        label={`Mark ${item.episode ? `${item.titleName} S${item.episode.season} E${item.episode.number}, ${item.name},` : item.name} ${done(item)}`}
        state={watching.ids.has(item.id) ? 'all' : 'none'}
        onChange={(on) => watching.mark([item.id], on)}
      />
      <span className="row-marker mono">{marker}</span>
      <div className="row-what">
        <div className="row-name">
          <Link to={`/title/${item.id}`}>{item.name}</Link>
          <Lanes items={[item]} />
        </div>
        <p className="row-meta mono">
          {!item.episode && `${KIND_NAMES[item.kind]} · `}{unbroken(runtime(item))} ·{' '}
          {unbroken(`released ${formatDay(item.releaseDate)}`)}
        </p>
        {sameDay && <SameDay />}
        <ExcludedNote items={[item]} filters={filters} />
        <Why item={item} />
        <RowRecaps id={item.id} items={[item]} />
      </div>
      {children}
    </div>
  )
}

/** A heading row with a checkbox for everything in it: a series, or one of its seasons. */
function Branch({ id, name, shownAs, items, watching, startOpen, extra, aside, children }: {
  id: string
  /** For the buttons, where "Season 1" alone would not say of what. */
  name: string
  shownAs: string
  items: Watchable[]
  watching: Watching
  startOpen: boolean
  extra?: ReactNode
  aside?: ReactNode
  children: ReactNode
}) {
  const [open, setOpen] = useState(startOpen)
  const listId = useId()
  return (
    <>
      <div className="row-main">
        <Tick
          label={`Mark all of ${name} in this row ${doneWord(items.map(({ kind }) => kind))}`}
          state={stateOf(items, watching)}
          onChange={(on) => watching.mark(items.map((item) => item.id), on)}
        />
        <button
          type="button" className="square-button" aria-expanded={open} aria-controls={open ? listId : undefined}
          aria-label={`Episodes of ${name}`} onClick={() => setOpen(!open)}
        >
          <span aria-hidden="true">{open ? '▾' : '▸'}</span>
        </button>
        <div className="row-what">
          <div className="row-name">
            <Link to={`/title/${id}`}>{shownAs}</Link>
            <Lanes items={items} />
          </div>
          <p className="row-meta mono">
            {countIn(items, watching)} {items.length === 1 ? 'episode' : 'episodes'} · {formatLeft(unwatched(items, watching))}
          </p>
          {extra}
          <RowRecaps id={id} items={items} />
        </div>
        {aside}
      </div>
      {open && <ol id={listId}>{children}</ol>}
    </>
  )
}

function Season({ season, series, filters, watching, hiding }: {
  season: SeasonRow
  series: string
  filters: Filters
  watching: Watching
  hiding: boolean
}) {
  if (hiding && stateOf(season.items, watching) === 'all') return null
  return (
    <li className="row row-season">
      <Branch
        id={season.id} name={`${series} ${season.name}`} shownAs={season.name} items={season.items} watching={watching} startOpen
      >
        {(hiding ? unwatched(season.items, watching) : season.items).map((item) => (
          <li key={item.id} className="row row-episode">
            <Leaf item={item} filters={filters} marker={`E${item.episode!.number}`} watching={watching} />
          </li>
        ))}
      </Branch>
    </li>
  )
}

const itemsOf = (row: Row) => (row.kind === 'single' ? [row.item] : row.items)

/** With `hiding`, rows with nothing left to watch go. The others keep the numbers they have in the whole list. */
function Rows({ rows, first, filters, watching, hiding }: {
  rows: Row[]
  first: number
  filters: Filters
  watching: Watching
  hiding: boolean
}) {
  const { watchables } = useContext(CatalogContext)!
  const allOf = (titleId: string) => watchables.filter((item) => item.titleId === titleId).map(({ id }) => id)
  const left = rows.filter((row) => !hiding || unwatched(itemsOf(row), watching).length > 0)
  if (left.length === 0) return <p className="checklist-note">Everything here is ticked, and hidden.</p>
  return (
    <ol className="rows panel">
      {rows.map((row, i) =>
        !left.includes(row) ? null : row.kind === 'single' ? (
          <li key={row.item.id} className="row" value={first + i}>
            <Leaf item={row.item} filters={filters} marker={String(first + i)} watching={watching} sameDay={row.sameDay}>
              <Streaming item={row.item} />
            </Leaf>
          </li>
        ) : (
          <li key={`${row.titleId}/${row.part}`} className="row" value={first + i}>
            <Branch
              id={row.titleId}
              name={row.parts > 1 ? `${row.name}, part ${row.part} of ${row.parts},` : row.name}
              shownAs={row.name}
              items={row.items}
              watching={watching}
              startOpen={false}
              aside={<Streaming item={row.items[0]!} />}
              extra={
                <>
                  {row.parts > 1 && (
                    <p>Part {row.part} of {row.parts}. Other titles come in between, so this series has a row for each stretch.</p>
                  )}
                  <ShieldedNote
                    id={row.titleId} covers={allOf(row.titleId)} of={row.name} note={row.items[0]!.titleNote}
                  />
                  {row.sameDay && <SameDay />}
                  <ExcludedNote items={row.items} filters={filters} />
                </>
              }
            >
              {row.seasons.map((season, s) => (
                <Season key={s} season={season} series={row.name} filters={filters} watching={watching} hiding={hiding} />
              ))}
            </Branch>
          </li>
        ),
      )}
    </ol>
  )
}

/** One film or episode as a single line. What else there is to say about it opens under it. */
function CompactRow({ place: { item, number }, filters, watching }: { place: Place; filters: Filters; watching: Watching }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <li className="row">
      <div className="row-main row-compact">
        <Tick
          label={`Mark ${fullName(item)} ${done(item)}`}
          state={watching.ids.has(item.id) ? 'all' : 'none'}
          onChange={(on) => watching.mark([item.id], on)}
        />
        <span className="row-marker mono">{number}</span>
        <div className="row-what">
          <div className="row-name"><Link to={`/title/${item.id}`}>{fullName(item)}</Link></div>
          <p className="row-meta mono">{item.releaseDate.slice(0, 4)} · {unbroken(runtime(item))}</p>
        </div>
        <button
          type="button" className="square-button" aria-expanded={open} aria-controls={open ? id : undefined}
          aria-label={`Details for ${fullName(item)}`} onClick={() => setOpen(!open)}
        >
          <span aria-hidden="true">{open ? '▾' : '▸'}</span>
        </button>
      </div>
      {open && (
        <div id={id} className="row-more">
          <div className="row-facts"><Lanes items={[item]} /><Streaming item={item} /></div>
          <ExcludedNote items={[item]} filters={filters} />
          <StoryPlace item={item} />
          <RowRecaps id={item.id} items={[item]} />
        </div>
      )}
    </li>
  )
}

/** A film or episode in the list, with the number its row has in the whole list. */
type Place = { item: Watchable; number: number }
const placesOf = (rows: Row[]): Place[] => rows.flatMap((row, i) => itemsOf(row).map((item) => ({ item, number: i + 1 })))

/** The one thing to do here. The button stays put when the next one takes over, so pressing it again works. */
function UpNext({ place, watching }: { place: Place | undefined; watching: Watching }) {
  if (!place) {
    return (
      <section className="up-next panel-reg" aria-labelledby="up-next">
        <div>
          <h2 id="up-next" className="caption">All watched</h2>
          <p className="disp up-next-name">That’s the whole list</p>
          <p>Everything on it is ticked. Build another, or look through what you’ve seen below.</p>
        </div>
        <div className="up-next-actions"><Link to="/build" className="bt bt-primary">Build another list</Link></div>
      </section>
    )
  }
  const { item, number } = place
  return (
    <section className="up-next panel-reg" aria-labelledby="up-next">
      <div>
        <h2 id="up-next" className="caption">Up next · #{number}</h2>
        <p className="disp up-next-name">{fullName(item)}</p>
        <p className="row-meta mono">{KIND_NAMES[item.kind]} · {item.releaseDate.slice(0, 4)} · {unbroken(runtime(item))}</p>
        <div className="row-facts"><Lanes items={[item]} /><Streaming item={item} /></div>
      </div>
      <div className="up-next-actions">
        <button
          type="button" className="bt bt-primary" aria-label={`Mark ${fullName(item)} ${done(item)}`}
          onClick={() => watching.mark([item.id], true)}
        >
          <span aria-hidden="true">✓</span> Mark {done(item)}
        </button>
        <Link to={`/title/${item.id}`} className="bt">Details &amp; recap</Link>
      </div>
    </section>
  )
}

const AFTER_THAT = 5

const boxes = () => [...document.querySelectorAll<HTMLElement>('.rows .watched-box input')]

function Checklist({ catalog, list }: { catalog: Catalog; list: Filters }) {
  const { mark, ...ticks } = useWatched(catalog)
  const { hideWatched: hiding, shield } = useSaved(savedPreferences).value
  const navigate = useNavigate()
  const [sharing, setSharing] = useState(false)
  const watching: Watching = {
    ...ticks,
    mark: (ids, on) => {
      const pressed = document.activeElement
      const at = boxes().findIndex((box) => box === pressed)
      flushSync(() => mark(ids, on))
      // Its row may be hidden now. Focus goes to the row that took its place, or the last one, or the heading.
      if (at >= 0 && !pressed!.isConnected) (boxes()[at] ?? boxes().at(-1) ?? document.getElementById('content')!).focus()
    },
  }
  const { filters, unknown } = readFilters(list, catalog)
  const items = matching(catalog.watchables, filters, catalog.canonSets)
  const { placed, unplaced } = outline(items, filters.order)
  const watched = items.length - unwatched(items, watching).length
  const count = countIn(items, watching)
  // "watched", or "done" once the list also holds something read or played.
  const doneIn = doneWord(items.map(({ kind }) => kind))
  const places = placesOf([...placed, ...unplaced])
  const left = places.filter(({ item }) => !watching.ids.has(item.id))
  const seen = places.filter(({ item }) => watching.ids.has(item.id))
  const compact = (some: Place[]) => (
    <ol className="rows panel">
      {some.map((place) => <CompactRow key={place.item.id} place={place} filters={filters} watching={watching} />)}
    </ol>
  )
  const changeList = (edit: (filters: Filters) => Filters) => {
    document.getElementById('content')!.focus({ preventScroll: true })
    savedFilters.update((saved) => ({ ...saved, list: edit(followAliases(saved.list ?? EVERYTHING, catalog)) }))
  }

  return (
    <div className="page checklist">
      <div className="checklist-top">
        <div>
          <h1 className="disp page-title">My checklist</h1>
          {items.length > 0 && (
            <div className="checklist-progress">
              <b className="mono" role="status">{count} {doneIn}</b>
              <div
                className="progress-track" role="progressbar" aria-label={doneIn[0]!.toUpperCase() + doneIn.slice(1)}
                aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={watched} aria-valuetext={`${count} ${doneIn}`}
              >
                <div className="ht" style={{ width: `${(watched / items.length) * 100}%` }} />
              </div>
              <span className="mono">{formatLeft(unwatched(items, watching))} · {filters.order} order</span>
            </div>
          )}
        </div>
        <Menu name="List options" button="List options" className="list-options menu-right">
          <button
            type="button" role="menuitemcheckbox" aria-checked={hiding} className="menu-check"
            onClick={() => savedPreferences.update((now) => ({ ...now, hideWatched: !now.hideWatched }))}
          >
            <span className="menu-check-box" aria-hidden="true">{hiding && '✓'}</span> Hide watched in the whole list
          </button>
          <button
            type="button" role="menuitemcheckbox" aria-checked={shield} className="menu-check"
            onClick={() => savedPreferences.update((now) => ({ ...now, shield: !now.shield }))}
          >
            <span className="menu-check-box" aria-hidden="true">{shield && '✓'}</span> Spoiler shield
          </button>
          <button
            type="button" role="menuitem"
            onClick={() => {
              // The builder normally opens on the default filters. This opens it on this list.
              setDraft(list)
              void navigate('/build')
            }}
          >
            Edit what’s in the list
          </button>
          <button type="button" role="menuitem" onClick={() => setSharing(true)}>Share list…</button>
        </Menu>
      </div>
      {sharing && <ShareModal catalog={catalog} onClose={() => setSharing(false)} />}

      {watching.unknown.length > 0 && (
        <p className="checklist-note">
          {countLabel(watching.unknown.length, 'watched tick')} {watching.unknown.length === 1 ? 'is' : 'are'} for something
          this data doesn’t have. {watching.unknown.length === 1 ? 'It is' : 'They are'} kept, but not counted above.
        </p>
      )}
      {unknown.length > 0 && (
        <p className="checklist-note">
          {countLabel(unknown.length, 'filter')} in this list {unknown.length === 1 ? 'is' : 'are'} for something this data
          doesn’t have, so {unknown.length === 1 ? 'it has' : 'they have'} no effect.
        </p>
      )}

      {items.length === 0 && (
        <Conflicts
          catalog={catalog}
          conflicts={conflictsIn(catalog.watchables, filters, catalog.canonSets)}
          onChange={changeList}
          onClear={() => changeList(({ order }) => ({ ...EVERYTHING, order }))}
        />
      )}
      {items.length > 0 && <UpNext place={left[0]} watching={watching} />}
      {left.length > 1 && (
        <section className="checklist-after" aria-labelledby="after-that">
          <h2 id="after-that" className="cap">After that</h2>
          {compact(left.slice(1, 1 + AFTER_THAT))}
        </section>
      )}
      {items.length > 0 && (
        <div className="checklist-folds">
          <Fold name="The whole list" summary={`${countLabel(placed.length + unplaced.length, 'row')}, with every series and season`}>
            {placed.length > 0 && <Rows rows={placed} first={1} filters={filters} watching={watching} hiding={hiding} />}
            {unplaced.length > 0 && (
              <section className="checklist-unplaced">
                <h3 className="disp section-title">Not placed in the story yet</h3>
                <p>Nobody has worked out where these go, so they are listed by release date.</p>
                <Rows rows={unplaced} first={placed.length + 1} filters={filters} watching={watching} hiding={hiding} />
              </section>
            )}
          </Fold>
          {seen.length > 0 && <Fold name="Watched so far" summary={String(seen.length)}>{compact(seen)}</Fold>}
          <Meanings
            terms={['universe', 'official', 'fan-placed', 'disputed', 'crossover', 'unchecked']}
            universes={catalog.universes.filter(({ id }) => items.some(({ universes }) => universes.some((one) => one.id === id)))}
          />
        </div>
      )}
    </div>
  )
}
