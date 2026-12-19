// Everything set in one year, or everything with no year. The caller decides where it sits and whether it is pinned.
import { useCallback, useId, useRef, useState, type KeyboardEvent, type Ref } from 'react'
import { Link } from 'react-router'
import type { Database } from 'sql.js'
import { WatchedTick } from '../checklist/WatchedTick.tsx'
import { Source } from '../components/Source.tsx'
import { NothingHere } from '../components/States.tsx'
import { formatPrecision, formatSegmentDate, formatYear } from '../data/formatDate.ts'
import { filmingForSegment, recapsForWatchable, type Filming, type Recap, type Segment } from '../data/queries.ts'
import { useDatabase } from '../data/useDatabase.ts'
import { LaneCode } from './LaneCode.tsx'
import { laneStyle, shortName } from './lanes.ts'
import { countLabel, type Relation, type Selection, type YearContents } from './years.ts'
import './year-panel.css'

const KIND_NAMES = { film: 'film', series: 'series', special: 'special', short: 'short', 'one-shot': 'One-Shot' }

const selectionName = (selection: Selection) =>
  typeof selection === 'number' ? formatYear(selection) : selection === 'undated' ? 'Date unknown' : 'Outside time'

function parentName({ titleName, titleKind, episode }: Segment): string {
  if (!episode) return `${titleName} · ${KIND_NAMES[titleKind]}`
  return `${titleName} · S${episode.season} E${episode.number} “${episode.name}”`
}

function FilmingDetails({ filming }: { filming: Filming }) {
  if (filming.status === 'not-researched') return <p className="film-todo">○ Not researched yet</p>
  if (filming.status === 'unknown') {
    return (
      <p>
        <span className="film-unknown">◇ Unknown.</span> {filming.note}
      </p>
    )
  }
  return (
    <>
      <p className="film-known">● Known</p>
      <ul className="yp-places">
        {filming.locations.map(({ place, depicts, note, ...cite }) => (
          <li key={place.id}>
            <Link to={`/place/${place.id}`}><b>{place.name}</b></Link>, {place.country}{' '}
            {depicts ? (
              <>
                <span role="img" aria-label="stood in for">→</span> {depicts}
              </>
            ) : (
              '(as itself)'
            )}
            <small>
              {note && <>{note} </>}
              <Source cite={cite} />
            </small>
          </li>
        ))}
      </ul>
    </>
  )
}

function RecapDetails({ recaps }: { recaps: Recap[] }) {
  if (recaps.length === 0) return <p className="yp-none">No recap added yet</p>
  return (
    <ul className="yp-places">
      {recaps.map(({ id, url, kind, label }) => (
        <li key={id}>
          <a href={url}>{label}</a> <span className={`recap-kind recap-${kind}`}>{kind} recap</span>
        </li>
      ))}
    </ul>
  )
}

function Details({ segment, id }: { segment: Segment; id: string }) {
  const state = useDatabase(
    useCallback(
      (db: Database) => ({
        filming: filmingForSegment(db, segment.id)!,
        recaps: recapsForWatchable(db, segment.watchableId),
      }),
      [segment],
    ),
  )
  return (
    <dl id={id} className="yp-details">
      <dt className="cap">Source</dt>
      <dd>
        <Source cite={segment} />
        {segment.note && <p>{segment.note}</p>}
      </dd>
      {segment.crossovers.length > 0 && (
        <>
          <dt className="cap">Crosses with</dt>
          <dd>
            {segment.crossovers.map(({ universeId, universeName, note }) => (
              <p key={universeId}>
                <b>{universeName}</b>: {note}
              </p>
            ))}
          </dd>
        </>
      )}
      {/* The panel only opens once the database is ready, so there is no loading state to show here. */}
      {state.status === 'failed' && (
        <>
          <dt className="cap">Filmed at</dt>
          <dd>{state.error.message}</dd>
        </>
      )}
      {state.status === 'ready' && (
        <>
          <dt className="cap">Filmed at</dt>
          <dd><FilmingDetails filming={state.data.filming} /></dd>
          <dt className="cap">Recap</dt>
          <dd><RecapDetails recaps={state.data.recaps} /></dd>
        </>
      )}
    </dl>
  )
}

function Row({ segment, relation, startOpen }: { segment: Segment; relation: Relation; startOpen: boolean }) {
  const [open, setOpen] = useState(startOpen)
  const detailsId = useId()
  const precision = formatPrecision(segment.date)
  const approximate = segment.date.kind === 'dated' && segment.date.approximate
  return (
    <li className="yp-row">
      <div className="yp-summary">
        {/* Ticks the whole film or episode, so every part of it, here and in other years, is ticked with it. */}
        <WatchedTick id={segment.watchableId} name={segment.episode ? parentName(segment) : segment.titleName} />
        <div className="yp-what">
          <Link to={`/title/${segment.watchableId}`} className="yp-link">
            <b>{segment.name}</b>
            <span>{parentName(segment)}</span>
          </Link>
          <p className={approximate ? 'yp-date yp-approximate' : 'yp-date'}>
            <span className="mono">{approximate && '≈ '}{formatSegmentDate(segment.date)}</span>
            {precision && ` · ${precision}`}
          </p>
          {relation !== 'here' && segment.date.kind === 'dated' && (
            <p className={`yp-relation yp-${relation}`}>
              {relation === 'continuing' ? `Continuing since ${formatYear(segment.date.start.year)}` : 'Possibly this year'}
            </p>
          )}
        </div>
        <span className={`placement placement-${segment.placement}`}>
          {segment.placement === 'official' ? 'Official' : 'Fan-placed'}
        </span>
        <button
          type="button"
          className="yp-button"
          aria-expanded={open}
          aria-controls={open ? detailsId : undefined}
          aria-label={`Details for ${segment.name}`}
          onClick={() => setOpen(!open)}
        >
          <span aria-hidden="true">{open ? '▴' : '▾'}</span>
        </button>
      </div>
      {open && <Details id={detailsId} segment={segment} />}
    </li>
  )
}

type Props = {
  ref?: Ref<HTMLElement>
  selection: Selection
  contents: YearContents
  pinned: boolean
  /** Inside a native modal dialog, which already has the role and the Esc key. */
  inModal?: boolean
  /** How many titles have been entered, so an empty year can say what it is based on. */
  titleCount: number
  nearest: number | null
  /** Null where there is no year in that direction, or no years at all. */
  previous: number | null
  next: number | null
  onGo: (year: number) => void
  onClose: () => void
}

export function YearPanel({
  ref, selection, contents: { groups, total, summary }, pinned, inModal = false, titleCount, nearest, previous, next, onGo, onClose,
}: Props) {
  const name = selectionName(selection)
  const isYear = typeof selection === 'number'
  const body = useRef<HTMLDivElement>(null)

  const jump = (id: string) => {
    const heading = body.current!.querySelector<HTMLElement>(`[data-group="${id}"]`)!
    body.current!.scrollTop = heading.parentElement!.offsetTop
    heading.focus({ preventScroll: true })
  }

  /** Another year replaces the rows, so focus can't stay on one of them. */
  const goTo = (year: number) => {
    const { current } = body
    if (current!.contains(document.activeElement)) current!.closest<HTMLElement>('.year-panel')!.focus()
    onGo(year)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!pinned || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const year = event.key === 'ArrowLeft' ? previous : event.key === 'ArrowRight' ? next : null
    if (year === null) return
    event.preventDefault()
    goTo(year)
  }

  return (
    <section
      ref={ref}
      className="year-panel"
      role={pinned && !inModal ? 'dialog' : undefined}
      aria-label={`${name}, ${summary}`}
      tabIndex={-1}
      onKeyDown={onKeyDown}
    >
      <header className="yp-head ht">
        <h2 className="disp backed">{name}</h2>
        <p className="yp-count mono" role={pinned ? 'status' : undefined}>
          <span className="backed">
            {pinned && <span className="sr">{name}: </span>}
            {/* Breaks between counts, never inside one. */}
            {summary.replace(/ (?=[a-z])/g, '\u00a0')}
            {groups.length > 1 && ` · ${countLabel(groups.length, 'universe')}`}
          </span>
        </p>
        {pinned ? (
          <>
            {isYear && (
              <>
                <button
                  type="button" className="yp-button" aria-label="Previous year"
                  disabled={previous === null} onClick={() => onGo(previous!)}
                >
                  ←
                </button>
                <button
                  type="button" className="yp-button" aria-label="Next year"
                  disabled={next === null} onClick={() => onGo(next!)}
                >
                  →
                </button>
              </>
            )}
            <button type="button" className="yp-button yp-close" aria-label="Close" onClick={onClose}>✕</button>
          </>
        ) : (
          <span className="backed yp-hint">Click to pin</span>
        )}
      </header>

      {groups.length > 1 && (
        <div className="yp-jump" role="group" aria-label="Jump to a universe">
          <span className="cap">Jump</span>
          {groups.map(({ universe, items }) => (
            <button key={universe.id} type="button" onClick={() => jump(universe.id)} aria-label={`${universe.name}, ${items.length}`}>
              <LaneCode lane={laneStyle(universe)} />
              {universe.kind === 'outside-time' && shortName(universe)} {items.length}
            </button>
          ))}
        </div>
      )}

      <div ref={body} className="yp-body" key={selection}>
        {groups.length === 0 && isYear && (
          <NothingHere title="Quiet year">
            <p>
              None of the {countLabel(titleCount, 'title')} entered so far has a part set in {name}.
            </p>
            {nearest !== null && (
              <button type="button" className="bt" onClick={() => goTo(nearest)}>
                Nearest: {formatYear(nearest)}
              </button>
            )}
          </NothingHere>
        )}
        {groups.map(({ universe, items }) => (
          <section key={universe.id} className="yp-group">
            <h3 data-group={universe.id} tabIndex={-1}>
              <LaneCode lane={laneStyle(universe)} />
              <span className="cap">{universe.name}</span>
              <span className="mono">{items.length}</span>
            </h3>
            <ul>
              {items.map(({ segment, relation }) => (
                <Row key={segment.id} segment={segment} relation={relation} startOpen={total === 1} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </section>
  )
}
