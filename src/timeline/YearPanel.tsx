// Everything set in one year, or everything with no year. The caller decides where it sits and whether it is pinned.
import { useCallback, useId, useRef, useState, type KeyboardEvent, type Ref } from 'react'
import { Link } from 'react-router'
import { WatchedTick } from '../checklist/WatchedTick.tsx'
import type { Core } from '../data/files.ts'
import { InSegment } from '../compendium/InSegment.tsx'
import { Linked } from '../compendium/Term.tsx'
import { SameTime } from '../components/SameTime.tsx'
import { FilmingDetails } from '../components/Filming.tsx'
import { Meanings } from '../components/Meanings.tsx'
import { Source } from '../components/Source.tsx'
import { NothingHere } from '../components/States.tsx'
import { formatPrecision, formatSegmentDate, formatYear } from '../data/formatDate.ts'
import { KIND_NAMES } from '../data/names.ts'
import { filmingOf, loadCatalog, type Segment } from '../data/queries.ts'
import { both, useCore, useTitleDetails } from '../data/useDatabase.ts'
import { RecapList } from '../recaps/RecapList.tsx'
import { recapsFor } from '../recaps/recaps.ts'
import { hidesSegment, noteOf } from '../shield/shield.ts'
import { Reveal, RevealArea } from '../shield/Reveal.tsx'
import { useShield } from '../shield/ShieldProvider.tsx'
import { LaneCode } from './LaneCode.tsx'
import { laneStyle, shortName } from './lanes.ts'
import { countLabel, type Relation, type Selection, type YearContents } from './years.ts'
import './year-panel.css'
import { placementLook, placementName } from '../components/terms.ts'

const selectionName = (selection: Selection) =>
  typeof selection === 'number'
    ? formatYear(selection)
    : selection === 'undated' ? 'Date unknown' : selection === 'sliding' ? 'Sliding timescale' : 'Outside time'

function parentName({ titleName, titleKind, episode }: Segment): string {
  if (!episode) return `${titleName} · ${KIND_NAMES[titleKind]}`
  return `${titleName} · S${episode.season} E${episode.number} “${episode.name}”`
}

function Details({ segment, hidden, id }: { segment: Segment; hidden: boolean; id: string }) {
  const recaps = useCore(
    useCallback(
      (core: Core) => {
        const { recaps, watchables } = loadCatalog(core)
        const item = watchables.find(({ id }) => id === segment.watchableId)!
        return { recaps: recapsFor(recaps, item), watchables }
      },
      [segment.watchableId],
    ),
  )
  const state = both(recaps, useTitleDetails(segment.titleId)!)
  const { shield } = useShield()
  // The note is in the title's file too. While it loads, or if it fails, "Filmed at" below says so.
  const note = state.status === 'ready' ? noteOf(state.data[1], segment, shield) : null
  return (
    <dl id={id} className="yp-details">
      <dt className="cap">Source</dt>
      <dd>
        <Source cite={segment} />
        {note && <p><Linked text={note} /></p>}
      </dd>
      {segment.crossovers.length > 0 && (
        <>
          <dt className="cap">Crosses with</dt>
          <dd>
            {segment.crossovers.map(({ universeId, universeName, note }) => (
              <p key={universeId}>
                <b>{universeName}</b>{note && `: ${note}`}
              </p>
            ))}
          </dd>
        </>
      )}
      {/* Where it was filmed is in its title's file, which may still be on its way. */}
      {state.status === 'loading' && (
        <>
          <dt className="cap">Filmed at</dt>
          <dd className="muted">Loading…</dd>
        </>
      )}
      {state.status === 'failed' && (
        <>
          <dt className="cap">Filmed at</dt>
          <dd>{state.error.message} <button type="button" className="text-button" onClick={state.retry}>Try again</button></dd>
        </>
      )}
      {state.status === 'ready' && (
        <>
          <dt className="cap">Filmed at</dt>
          <dd><FilmingDetails filming={filmingOf(state.data[1].filming, segment.id)} hidden={hidden} /></dd>
          <dt className="cap">Recap</dt>
          <dd><RecapList recaps={state.data[0].recaps} watchables={state.data[0].watchables} /></dd>
        </>
      )}
    </dl>
  )
}

function Row({ segment, relation, startOpen }: { segment: Segment; relation: Relation; startOpen: boolean }) {
  const [open, setOpen] = useState(startOpen)
  const { shield } = useShield()
  // A hidden segment came here with its name already taken out. See TimelinePage.
  const hidden = hidesSegment(shield, segment)
  const detailsId = useId()
  const precision = formatPrecision(segment.date)
  const approximate = segment.date.kind === 'dated' && segment.date.approximate
  return (
    <li className="yp-row">
      <div className="yp-summary">
        {/* Ticks the whole film or episode, so every part of it, here and in other years, is ticked with it. */}
        <WatchedTick id={segment.watchableId} name={segment.episode ? parentName(segment) : segment.titleName} />
        <RevealArea className="yp-what">
          <p className="yp-name"><Linked text={segment.linkedName} /></p>
          <Link to={`/title/${segment.watchableId}`} className="yp-link">{parentName(segment)}</Link>
          <p className={approximate ? 'yp-date yp-approximate' : 'yp-date'}>
            <span className="mono">{approximate && '≈ '}{formatSegmentDate(segment.date)}</span>
            {precision && ` · ${precision}`}
          </p>
          {segment.sameTimeAs !== null && <p className="yp-date"><SameTime segment={segment} /></p>}
          {relation !== 'here' && segment.date.kind === 'dated' && (
            <p className={`yp-relation yp-${relation}`}>
              {relation === 'continuing' ? `Continuing since ${formatYear(segment.date.start.year)}` : 'Possibly this year'}
            </p>
          )}
          <InSegment segment={segment} />
          {hidden && <Reveal id={segment.id} what="Story" of={segment.name} />}
        </RevealArea>
        <span className={`placement placement-${placementLook(segment.placement)}`}>
          {placementName(segment.placement)}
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
      {open && <Details id={detailsId} segment={segment} hidden={hidden} />}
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
  /** How many more this has in universes that aren't shown, and the way to show them. */
  elsewhere?: { count: number; onShow: () => void } | undefined
  nearest: number | null
  /** Null where there is no year in that direction, or no years at all. */
  previous: number | null
  next: number | null
  onGo: (year: number) => void
  onClose: () => void
}

export function YearPanel({
  ref, selection, contents: { groups, total, summary }, pinned, inModal = false, titleCount, elsewhere, nearest, previous, next, onGo, onClose,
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
              None of the {countLabel(titleCount, 'title')} entered so far has a part set in {name}
              {elsewhere && elsewhere.count > 0 && ' in the universes you are showing'}.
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
            <p className="yp-about">{universe.description}</p>
            <ul>
              {items.map(({ segment, relation }) => (
                <Row key={segment.id} segment={segment} relation={relation} startOpen={total === 1} />
              ))}
            </ul>
          </section>
        ))}
        {elsewhere && elsewhere.count > 0 && (
          <p className="yp-elsewhere">
            {elsewhere.count} more in universes or canon sets you aren’t showing.{' '}
            <button type="button" className="text-button" onClick={elsewhere.onShow}>Show them</button>
          </p>
        )}
        {total > 0 && (
          <Meanings
            terms={[
              'segment', 'universe', ...(isYear ? (['approximate'] as const) : [selection]), 'official', 'fan-placed', 'disputed', 'crossover', 'unchecked',
            ]}
          />
        )}
      </div>
    </section>
  )
}
