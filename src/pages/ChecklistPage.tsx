// Step 2: the saved list, to tick off.
import { useId, useState, type ReactNode } from 'react'
import { Link, Navigate } from 'react-router'
import { Conflicts } from '../checklist/Conflicts.tsx'
import { ExcludedNote } from '../checklist/ExcludedNote.tsx'
import { conflictsIn, EVERYTHING, followAliases, matching, readFilters, type Filters } from '../checklist/filters.ts'
import { countOf, formatLeft, formatMinutes, outline, type Row, type SeasonRow } from '../checklist/outline.ts'
import { savedFilters, setDraft, useSaved, useWatched, type Watching } from '../checklist/store.ts'
import { Tick } from '../checklist/Tick.tsx'
import { Source } from '../components/Source.tsx'
import { DatabaseResult, NotEnteredYet } from '../components/States.tsx'
import { formatDay } from '../data/formatDate.ts'
import { loadCatalog, type Catalog, type Watchable } from '../data/queries.ts'
import { useDatabase } from '../data/useDatabase.ts'
import { LaneCode } from '../timeline/LaneCode.tsx'
import { laneStyle } from '../timeline/lanes.ts'
import { countLabel } from '../timeline/years.ts'
import { usePageTitle } from '../usePageTitle.ts'
import './checklist.css'

const KIND_NAMES = { film: 'film', series: 'series', special: 'special', short: 'short', 'one-shot': 'One-Shot' }

export function ChecklistPage() {
  usePageTitle('Checklist')
  const { list } = useSaved(savedFilters).value
  const state = useDatabase(loadCatalog)
  if (!list) return <Navigate to="/build" replace state={{ from: 'checklist' }} />
  return (
    <DatabaseResult state={state}>
      {(catalog) =>
        catalog.watchables.length === 0 ? (
          <NotEnteredYet as="h1">The database loaded, but there is nothing in it to watch.</NotEnteredYet>
        ) : (
          <Checklist catalog={catalog} list={list} />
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

function Streaming({ services }: { services: string[] }) {
  if (services.length === 0) return <span className="stream stream-none">Where to stream: not entered</span>
  return (
    <ul className="streams" aria-label="Where to stream">
      {services.map((service) => <li key={service} className="stream">{service}</li>)}
    </ul>
  )
}

const runtime = ({ runtimeMinutes }: Watchable) => (runtimeMinutes === null ? 'runtime unknown' : formatMinutes(runtimeMinutes))

/** Lines break between facts, never inside one. */
const unbroken = (fact: string) => fact.replaceAll(' ', '\u00a0')

/** Who says it goes here, and anything the data warns about. */
function Why({ item }: { item: Watchable }) {
  const { storyOrder, crossovers } = item
  const notes = [storyOrder?.note, item.episode ? null : item.titleNote, item.note].filter((note) => note != null)
  return (
    <details className="row-why">
      <summary>Place in the story<span className="sr"> of {item.name}</span></summary>
      {storyOrder ? (
        <p>
          <span className={`placement placement-${storyOrder.placement}`}>
            {storyOrder.placement === 'official' ? 'Official' : 'Fan-placed'}
          </span>{' '}
          <Source cite={storyOrder} />
        </p>
      ) : (
        <p>Nobody has placed this in the story yet.</p>
      )}
      {notes.map((note) => <p key={note}>{note}</p>)}
      {crossovers.map(({ universeId, universeName, note }) => (
        <p key={universeId}>Crosses with <b>{universeName}</b>: {note}</p>
      ))}
    </details>
  )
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
        label={`Mark ${item.episode ? `${item.titleName} S${item.episode.season} E${item.episode.number}, ${item.name},` : item.name} watched`}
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
          label={`Mark all of ${name} in this row watched`}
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
        </div>
        {aside}
      </div>
      {open && <ol id={listId}>{children}</ol>}
    </>
  )
}

function Season({ season, series, filters, watching }: {
  season: SeasonRow
  series: string
  filters: Filters
  watching: Watching
}) {
  return (
    <li className="row row-season">
      <Branch
        id={season.id} name={`${series} ${season.name}`} shownAs={season.name} items={season.items} watching={watching} startOpen
      >
        {season.items.map((item) => (
          <li key={item.id} className="row row-episode">
            <Leaf item={item} filters={filters} marker={`E${item.episode!.number}`} watching={watching} />
          </li>
        ))}
      </Branch>
    </li>
  )
}

function Rows({ rows, first, filters, watching }: { rows: Row[]; first: number; filters: Filters; watching: Watching }) {
  return (
    <ol className="rows panel" start={first}>
      {rows.map((row, i) =>
        row.kind === 'single' ? (
          <li key={row.item.id} className="row">
            <Leaf item={row.item} filters={filters} marker={String(first + i)} watching={watching} sameDay={row.sameDay}>
              <Streaming services={row.item.streaming} />
            </Leaf>
          </li>
        ) : (
          <li key={`${row.titleId}/${row.part}`} className="row">
            <Branch
              id={row.titleId}
              name={row.parts > 1 ? `${row.name}, part ${row.part} of ${row.parts},` : row.name}
              shownAs={row.name}
              items={row.items}
              watching={watching}
              startOpen={false}
              aside={<Streaming services={row.items[0]!.streaming} />}
              extra={
                <>
                  {row.parts > 1 && (
                    <p>Part {row.part} of {row.parts}. Other titles come in between, so this series has a row for each stretch.</p>
                  )}
                  {row.items[0]!.titleNote && <p className="muted">{row.items[0]!.titleNote}</p>}
                  {row.sameDay && <SameDay />}
                  <ExcludedNote items={row.items} filters={filters} />
                </>
              }
            >
              {row.seasons.map((season, s) => (
                <Season key={s} season={season} series={row.name} filters={filters} watching={watching} />
              ))}
            </Branch>
          </li>
        ),
      )}
    </ol>
  )
}

function Checklist({ catalog, list }: { catalog: Catalog; list: Filters }) {
  const watching = useWatched(catalog)
  const { filters, unknown } = readFilters(list, catalog)
  const items = matching(catalog.watchables, filters)
  const { placed, unplaced } = outline(items, filters.order)
  const watched = items.length - unwatched(items, watching).length
  const count = countIn(items, watching)
  const changeList = (edit: (filters: Filters) => Filters) => {
    document.getElementById('content')!.focus({ preventScroll: true })
    savedFilters.update((saved) => ({ ...saved, list: edit(followAliases(saved.list ?? EVERYTHING, catalog)) }))
  }

  return (
    <div className="page checklist">
      <div className="checklist-top">
        <div>
          <span className="caption">{filters.order === 'story' ? 'Story order' : 'Release order'}</span>
          <h1 className="disp page-title">My checklist</h1>
          {items.length > 0 && (
            <div className="checklist-progress">
              <b className="mono" role="status">{count} watched</b>
              <div
                className="progress-track" role="progressbar" aria-label="Watched"
                aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={watched} aria-valuetext={`${count} watched`}
              >
                <div className="ht" style={{ width: `${(watched / items.length) * 100}%` }} />
              </div>
              <span className="mono">{formatLeft(unwatched(items, watching))}</span>
            </div>
          )}
        </div>
        {/* The builder normally opens on the default filters. This opens it on this list. */}
        <Link to="/build" className="bt" onClick={() => setDraft(list)}>Edit filters</Link>
      </div>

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
          conflicts={conflictsIn(catalog.watchables, filters)}
          onChange={changeList}
          onClear={() => changeList(({ order }) => ({ ...EVERYTHING, order }))}
        />
      )}
      {placed.length > 0 && <Rows rows={placed} first={1} filters={filters} watching={watching} />}
      {unplaced.length > 0 && (
        <section className="checklist-unplaced">
          <h2 className="disp section-title">Not placed in the story yet</h2>
          <p>Nobody has worked out where these go, so they are listed by release date.</p>
          <Rows rows={unplaced} first={placed.length + 1} filters={filters} watching={watching} />
        </section>
      )}
    </div>
  )
}
