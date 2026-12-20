// A film, series, season or episode: every part of it, where each was filmed, who says so, and how to catch up.
import { Link, useParams } from 'react-router'
import type { Database } from 'sql.js'
import { formatMinutes, formatRuntime, runtimeOf } from '../checklist/outline.ts'
import { useWatched, type Watching } from '../checklist/store.ts'
import { StoryPlace } from '../checklist/StoryPlace.tsx'
import { MixedCheckbox, Tick } from '../checklist/Tick.tsx'
import { InSegment } from '../compendium/InSegment.tsx'
import { Linked } from '../compendium/Term.tsx'
import { FilmingDetails } from '../components/Filming.tsx'
import { Meanings } from '../components/Meanings.tsx'
import { Source } from '../components/Source.tsx'
import { NotEnteredYet } from '../components/States.tsx'
import { formatDay, formatPrecision, formatSegmentDate, formatYears } from '../data/formatDate.ts'
import { fullName, KIND_NAMES, SCOPE_NAMES } from '../data/names.ts'
import {
  filmingForSegment, findTitle, listSegments, loadCatalog, type Citation, type Filming, type Found, type Segment, type Watchable,
} from '../data/queries.ts'
import { RecapList } from '../recaps/RecapList.tsx'
import { recapsForAll } from '../recaps/recaps.ts'
import { hidesSegment, shieldSegments, watchableName } from '../shield/shield.ts'
import { Reveal, RevealArea, ShieldedNote } from '../shield/Reveal.tsx'
import { useShield } from '../shield/ShieldProvider.tsx'
import { LaneCode } from '../timeline/LaneCode.tsx'
import { laneStyle } from '../timeline/lanes.ts'
import { countLabel, spanOf } from '../timeline/years.ts'
import { MiniTimeline } from './MiniTimeline.tsx'
import { DetailPage } from './DetailPage.tsx'
import './detail.css'

function load(db: Database, { id }: Found) {
  const catalog = loadCatalog(db)
  const items = catalog.watchables
    .filter((item) => [item.id, item.titleId, item.episode?.seasonId].includes(id))
    .sort((a, b) => (a.episode?.season ?? 0) - (b.episode?.season ?? 0) || (a.episode?.number ?? 0) - (b.episode?.number ?? 0))
  const order = new Map(items.map((item, i) => [item.id, i]))
  const segments = listSegments(db, items[0]!.titleId)
    .filter(({ watchableId }) => order.has(watchableId))
    .sort((a, b) => order.get(a.watchableId)! - order.get(b.watchableId)! || a.part - b.part)
  const filming = new Map(segments.map((segment) => [segment.id, filmingForSegment(db, segment.id)!]))
  return { id, catalog, items, segments, filming }
}
type Loaded = ReturnType<typeof load>

export function TitlePage() {
  // A splat, because season and episode ids contain slashes: series-loki/s01/e01.
  const { '*': id = '' } = useParams()
  return (
    <DetailPage id={id} find={findTitle} load={load} what="title">
      {(loaded) => <TitleView key={loaded.id} {...loaded} />}
    </DetailPage>
  )
}

/** "Set 5000 BCE–2024", from the parts that have a year. */
function setIn(segments: Segment[]): string | null {
  const spans = segments.map(spanOf).filter((span) => span !== null)
  if (spans.length === 0) return null
  return `Set ${formatYears(Math.min(...spans.map(({ start }) => start.year)), Math.max(...spans.map(({ end }) => end.year)))}`
}

function TitleView({ id, catalog, items, segments, filming }: Loaded) {
  const { shield } = useShield()
  const watching = useWatched(catalog)
  const first = items[0]!
  const { titleId, titleName, kind, scope, episode, streaming, titleNote } = first
  const level = id === titleId ? 'title' : id === episode!.seasonId ? 'season' : 'episode'
  const single = level === 'episode' || !episode
  const name = level === 'title' ? titleName : level === 'season' ? episode!.seasonName : first.name
  const shown = shieldSegments(segments, shield)
  const ids = items.map((item) => item.id)
  const watched = ids.filter((one) => watching.ids.has(one)).length
  const lanes = [...new Map(items.flatMap(({ universes }) => universes).map((universe) => [universe.id, universe])).values()]
  const recaps = recapsForAll(catalog.recaps, items)
  const facts = [
    single ? `Released ${formatDay(first.releaseDate)}` : `${countLabel(items.length, 'episode')} entered`,
    single ? (first.runtimeMinutes === null ? 'Runtime unknown' : formatMinutes(first.runtimeMinutes)) : formatRuntime(runtimeOf(items)),
    setIn(segments),
  ].filter((fact) => fact !== null)

  return (
    <div className="page">
      <nav aria-label="Breadcrumb" className="crumbs">
        <Link to="/">Timeline</Link> <span aria-hidden="true">/</span>{' '}
        {level !== 'title' && <><Link to={`/title/${titleId}`}>{titleName}</Link> <span aria-hidden="true">/</span>{' '}</>}
        {level === 'episode' && <><Link to={`/title/${episode!.seasonId}`}>{episode!.seasonName}</Link> <span aria-hidden="true">/</span>{' '}</>}
        <span>{name}</span>
      </nav>

      <header className="panel-reg detail-head title-head">
        <div>
          <ul className="badges" aria-label="Universes and type">
            {lanes.map((universe) => <li key={universe.id}><LaneCode lane={laneStyle(universe)} /> {universe.name}</li>)}
            <li>{level === 'title' ? KIND_NAMES[kind] : level}</li>
            <li>{SCOPE_NAMES[scope]}</li>
          </ul>
          {level !== 'title' && (
            <p className="title-of">{titleName}{level === 'episode' && `, season ${episode!.season} episode ${episode!.number}`}</p>
          )}
          <h1 className="disp">{name}</h1>
          <p className="mono title-facts">{facts.join(' · ')}</p>
          {!single && <ShieldedNote id={titleId} covers={ids} of={titleName} note={titleNote} />}
        </div>
        <div className="title-side">
          <label className={watched === ids.length ? 'title-watched title-watched-all' : 'title-watched'}>
            <MixedCheckbox
              label={single ? `Mark ${fullName(first)} watched` : `Mark all of ${level === 'season' ? `${titleName} ${name}` : name} watched`}
              state={watched === 0 ? 'none' : watched === ids.length ? 'all' : 'some'}
              onChange={(on) => watching.mark(ids, on)}
            />
            <span aria-hidden="true">{single ? 'Watched' : `${watched === 0 ? 'None' : watched} of ${ids.length} watched`}</span>
          </label>
          <p className="title-stream">
            <span className="cap">Stream</span>{' '}
            {streaming.length === 0 ? <span className="stream stream-none">Not entered</span> : streaming.map((service) => <span key={service} className="stream">{service}</span>)}
          </p>
        </div>
      </header>

      {!single && <Episodes items={items} level={level} watching={watching} />}

      <section className="detail-section" aria-labelledby="parts">
        <h2 id="parts" className="disp section-title">Parts on the timeline</h2>
        {segments.length === 0 ? (
          <NotEnteredYet>Nobody has entered when any part of {name} is set.</NotEnteredYet>
        ) : (
          <>
            <MiniTimeline segments={shown} />
            <table className="detail-table panel" role="table">
              <thead role="rowgroup">
                <tr role="row">
                  <th role="columnheader" scope="col">Part</th>
                  <th role="columnheader" scope="col">Date</th>
                  <th role="columnheader" scope="col">Placement</th>
                  <th role="columnheader" scope="col">Filmed at</th>
                  <th role="columnheader" scope="col">Source</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {shown.map((segment) => (
                  <Part
                    key={segment.id} segment={segment} filming={filming.get(segment.id)!}
                    hidden={hidesSegment(shield, segment)} ofMany={!single}
                  />
                ))}
              </tbody>
            </table>
            <Meanings
              terms={['segment', 'universe', 'official', 'fan-placed', 'approximate', 'crossover', 'outside-time', 'undated', 'unchecked']}
              universes={catalog.universes.filter(({ id }) => lanes.some((lane) => lane.id === id))}
            />
          </>
        )}
      </section>

      <div className="detail-columns">
        <section className="detail-section" aria-labelledby="recaps">
          <h2 id="recaps" className="disp section-title">Recaps</h2>
          {recaps.length === 0 ? (
            <NotEnteredYet as="h3">Nobody has added a recap of {name}.</NotEnteredYet>
          ) : (
            <div className="panel detail-card"><RecapList roomy recaps={recaps} watchables={catalog.watchables} /></div>
          )}
        </section>
        <div className="detail-side">
          {single && (
            <section className="detail-section" aria-labelledby="story">
              <h2 id="story" className="disp section-title">Place in the story</h2>
              <div className="panel detail-card"><StoryPlace item={first} /></div>
            </section>
          )}
          <Sources items={items} segments={segments} filming={filming} />
        </div>
      </div>
    </div>
  )
}

function Episodes({ items, level, watching }: { items: Watchable[]; level: 'title' | 'season' | 'episode'; watching: Watching }) {
  const seasons = [...Map.groupBy(items, ({ episode }) => episode!.seasonId).values()]
  return (
    <section className="detail-section" aria-labelledby="episodes">
      <h2 id="episodes" className="disp section-title">{level === 'title' ? 'Seasons and episodes' : 'Episodes'}</h2>
      {seasons.map((inSeason) => {
        const { episode, titleName } = inSeason[0]!
        const watched = inSeason.filter(({ id }) => watching.ids.has(id)).length
        return (
          <div key={episode!.seasonId} className="panel title-season">
            {level === 'title' && (
              <div className="title-episode title-season-head">
                <Tick
                  label={`Mark all of ${titleName} ${episode!.seasonName} watched`}
                  state={watched === 0 ? 'none' : watched === inSeason.length ? 'all' : 'some'}
                  onChange={(on) => watching.mark(inSeason.map(({ id }) => id), on)}
                />
                <h3><Link to={`/title/${episode!.seasonId}`}>{episode!.seasonName}</Link></h3>
                <span className="mono muted">{watched === 0 ? 'None' : watched} of {inSeason.length} watched</span>
              </div>
            )}
            <ol>
              {inSeason.map((item) => (
                <li key={item.id} className="title-episode">
                  <Tick
                    label={`Mark ${fullName(item)} watched`} state={watching.ids.has(item.id) ? 'all' : 'none'}
                    onChange={(on) => watching.mark([item.id], on)}
                  />
                  <span className="mono muted">E{item.episode!.number}</span>
                  <div>
                    <Link to={`/title/${item.id}`}>{item.name}</Link>
                    <span className="mono muted">{item.runtimeMinutes === null ? 'runtime unknown' : formatMinutes(item.runtimeMinutes)}</span>
                    <details>
                      <summary>Place in the story<span className="sr"> of {item.name}</span></summary>
                      <StoryPlace item={item} />
                    </details>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        )
      })}
    </section>
  )
}

/** `segment` has been through the shield already, so a hidden one has its stand-in name and no notes. */
function Part({ segment, filming, hidden, ofMany }: { segment: Segment; filming: Filming; hidden: boolean; ofMany: boolean }) {
  const precision = formatPrecision(segment.date)
  const approximate = segment.date.kind === 'dated' && segment.date.approximate
  return (
    <tr role="row">
      <th role="rowheader" scope="row">
        <RevealArea>
          <Linked text={segment.linkedName} />
          {ofMany && <span className="cell-sub"><Link to={`/title/${segment.watchableId}`}>{watchableName(segment)}</Link></span>}
          <span className="cell-sub">
            <LaneCode lane={laneStyle({ id: segment.universeId, name: segment.universeName })} /> {segment.universeName}
          </span>
          <InSegment segment={segment} className="cell-sub" />
          {hidden && <Reveal id={segment.id} what="Story" of={segment.name} />}
        </RevealArea>
      </th>
      <td role="cell">
        <span className="cell-label" aria-hidden="true">Date</span>
        <span className="mono">{approximate && '≈ '}{formatSegmentDate(segment.date)}</span>
        {precision && <span className="cell-sub">{precision}</span>}
      </td>
      <td role="cell">
        <span className="cell-label" aria-hidden="true">Placement</span>
        <span className={`placement placement-${segment.placement}`}>{segment.placement === 'official' ? 'Official' : 'Fan-placed'}</span>
        {segment.note && <span className="cell-sub"><Linked text={segment.note} /></span>}
        {segment.crossovers.map(({ universeId, universeName, note }) => (
          <span key={universeId} className="cell-sub">Crosses with <b>{universeName}</b>{note && `: ${note}`}</span>
        ))}
      </td>
      <td role="cell">
        <span className="cell-label" aria-hidden="true">Filmed at</span>
        <FilmingDetails filming={filming} hidden={hidden} />
      </td>
      <td role="cell">
        <span className="cell-label" aria-hidden="true">Source</span>
        <Source cite={segment} />
      </td>
    </tr>
  )
}

/** Each source once, with what it is used for. No locators: the table has them, and they can name a scene. */
function Sources({ items, segments, filming }: Pick<Loaded, 'items' | 'segments' | 'filming'>) {
  const used = new Map<string, { cite: Citation; dates: number; places: number; story: number }>()
  const add = (cite: Citation, what: 'dates' | 'places' | 'story') => {
    const key = [cite.source, cite.via, cite.verification, cite.verifiedBy, cite.verifiedOn].join('|')
    const entry = used.get(key) ?? { cite: { ...cite, locator: null }, dates: 0, places: 0, story: 0 }
    entry[what]++
    used.set(key, entry)
  }
  for (const { storyOrder } of items) if (storyOrder) add(storyOrder, 'story')
  for (const segment of segments) {
    add(segment, 'dates')
    const where = filming.get(segment.id)!
    if (where.status === 'known') for (const location of where.locations) add(location, 'places')
  }
  return (
    <section className="detail-section" aria-labelledby="sources">
      <h2 id="sources" className="disp section-title">Sources</h2>
      {used.size === 0 ? (
        <p>None yet, because no dates, places or story order have been entered.</p>
      ) : (
        <ul className="panel detail-sources">
          {[...used].map(([key, { cite, dates, places, story }]) => (
            <li key={key}>
              <Source cite={cite} />
              <span className="cell-sub">
                For {[
                  story > 0 && 'the place in the story',
                  dates > 0 && `the ${dates === 1 ? 'date' : 'dates'} of ${countLabel(dates, 'part')}`,
                  places > 0 && countLabel(places, 'filming place'),
                ].filter(Boolean).join(', ')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
