// A film, series, season or episode: every part of it, where each was filmed, who says so, and how to catch up.
import { Fragment } from 'react'
import { Link, useParams } from 'react-router'
import type { Core } from '../data/files.ts'
import { formatMinutes, formatRuntime, inOrder, runtimeOf } from '../checklist/outline.ts'
import { useWatched, type Watching } from '../checklist/store.ts'
import { StoryPlace } from '../checklist/StoryPlace.tsx'
import { Tick } from '../checklist/Tick.tsx'
import { byPart, isThere } from '../compendium/appearances.ts'
import { Cast, InSegment } from '../compendium/InSegment.tsx'
import { Linked } from '../compendium/Term.tsx'
import { SameTime } from '../components/SameTime.tsx'
import { FilmingDetails } from '../components/Filming.tsx'
import { Meanings } from '../components/Meanings.tsx'
import { PageTabs, useTab, type Tab } from '../components/PageTabs.tsx'
import { Source } from '../components/Source.tsx'
import { DatabaseResult, NotEnteredYet } from '../components/States.tsx'
import { formatDay, formatMonth, formatPrecision, formatSegmentDate, formatYears } from '../data/formatDate.ts'
import { fullName, KIND_NAMES, SCOPE_NAMES } from '../data/names.ts'
import { CANON_STATUSES, VERBS } from '../data/kinds.ts'
import {
  filmingOf, findTitle, listSegments, loadCatalog, titleFacts, type TitleFacts, type Citation, type Filming, type Found, type Segment, type Watchable,
} from '../data/queries.ts'
import { RecapList } from '../recaps/RecapList.tsx'
import { recapsForAll } from '../recaps/recaps.ts'
import { both, itself, useCompendium, useCore, useTitleDetails } from '../data/useDatabase.ts'
import { hidesSegment, noteOf, shieldSegments, shownInSegment, watchableName } from '../shield/shield.ts'
import { Reveal, RevealArea, ShieldedNote } from '../shield/Reveal.tsx'
import { useShield } from '../shield/ShieldProvider.tsx'
import { LaneCode } from '../timeline/LaneCode.tsx'
import { laneStyle } from '../timeline/lanes.ts'
import { countLabel, spanOf } from '../timeline/years.ts'
import { MiniTimeline } from './MiniTimeline.tsx'
import { DetailPage } from './DetailPage.tsx'
import './detail.css'
import { placementLook, placementName } from '../components/terms.ts'

function load(db: Core, { id }: Found) {
  const catalog = loadCatalog(db)
  // A comic run is ticked by its issues, so it has none of its own: its page lists them.
  const asRun = titleFacts(db, id)
  if (asRun?.run) return { shape: 'run' as const, id, catalog, facts: asRun }
  const items = catalog.watchables
    .filter((item) => [item.id, item.titleId, item.episode?.seasonId].includes(id))
    .sort((a, b) => (a.episode?.season ?? 0) - (b.episode?.season ?? 0) || (a.episode?.number ?? 0) - (b.episode?.number ?? 0))
  const order = new Map(items.map((item, i) => [item.id, i]))
  const segments = listSegments(db, items[0]!.titleId)
    .filter(({ watchableId }) => order.has(watchableId))
    .sort((a, b) => order.get(a.watchableId)! - order.get(b.watchableId)! || a.part - b.part)
  const story = inOrder(catalog.watchables.filter(({ storyOrder }) => storyOrder), 'story')
  return { shape: 'title' as const, id, catalog, items, segments, story, facts: titleFacts(db, items[0]!.titleId)! }
}
type Loaded = Extract<ReturnType<typeof load>, { shape: 'title' }>

export function TitlePage() {
  // A splat, because season and episode ids contain slashes: series-loki/s01/e01.
  const { '*': id = '' } = useParams()
  return (
    <DetailPage id={id} source={useCore(itself)} find={findTitle} load={load} what="title">
      {(loaded) => (loaded.shape === 'run' ? <RunView key={loaded.id} {...loaded} /> : <TitleView key={loaded.id} {...loaded} />)}
    </DetailPage>
  )
}

/** "Set 5000 BCE–2024", from the parts that have a year. */
function setIn(segments: Segment[]): string | null {
  const spans = segments.map(spanOf).filter((span) => span !== null)
  if (spans.length === 0) return null
  return `Set ${formatYears(Math.min(...spans.map(({ start }) => start.year)), Math.max(...spans.map(({ end }) => end.year)))}`
}

function TitleView({ id, catalog, items, segments, story, facts: about }: Loaded) {
  const { shield } = useShield()
  const watching = useWatched(catalog)
  const first = items[0]!
  // Where its parts were filmed is in the title's own file. Everything else here is drawn without it.
  const details = useTitleDetails(first.titleId)!
  const filming = details.status === 'ready' ? new Map(segments.map(({ id }) => [id, filmingOf(details.data.filming, id)])) : null
  const { titleId, titleName, kind, scope, episode, streaming, titleNote } = first
  const level = id === titleId ? 'title' : id === episode!.seasonId ? 'season' : 'episode'
  const single = level === 'episode' || !episode
  const name = level === 'title' ? titleName : level === 'season' ? episode!.seasonName : first.name
  const shown = shieldSegments(segments, shield)
  const ids = items.map((item) => item.id)
  const watched = ids.filter((one) => watching.ids.has(one)).length
  const lanes = [...new Map(items.flatMap(({ universes }) => universes).map((universe) => [universe.id, universe])).values()]
  const recaps = recapsForAll(catalog.recaps, items)
  const place = single ? story.findIndex((item) => item.id === first.id) : -1
  const sources = filming && sourcesUsed(items, segments, filming)
  const places = filming && new Set([...filming.values()].flatMap((where) => (where.status === 'known' ? where.locations.map((one) => one.place.id) : [])))
  const tabs: Tab[] = [
    { id: 'overview', name: 'Overview', count: null },
    ...(single ? [] : [{ id: 'episodes', name: 'Episodes', count: items.length }]),
    { id: 'segments', name: 'Segments', count: segments.length },
    { id: 'recaps', name: 'Recaps', count: recaps.length },
    { id: 'filming', name: 'Filming places', count: places?.size ?? null },
    { id: 'sources', name: 'Sources', count: sources?.length ?? null },
  ]
  const tab = useTab(tabs)
  const all = watched === ids.length
  const verb = VERBS[first.verb]
  const length =
    first.verb === 'read'
      ? single && first.pages !== null ? countLabel(first.pages, 'page') : single ? 'Pages unknown' : formatRuntime(runtimeOf(items))
      : first.verb === 'play' ? null
        : single ? (first.runtimeMinutes === null ? 'Runtime unknown' : formatMinutes(first.runtimeMinutes)) : formatRuntime(runtimeOf(items))
  const facts = [
    place >= 0 && `#${place + 1} of ${story.length} in story order so far`,
    single ? `${first.verb === 'read' ? 'Published' : 'Released'} ${formatDay(first.releaseDate)}` : `${countLabel(items.length, 'episode')} entered`,
    about.issue?.coverDate && `Cover date ${formatMonth(about.issue.coverDate)}`,
    length,
    setIn(segments),
  ].filter(Boolean)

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
            <li className="canon-badge">{about.canonSet.name}</li>
          </ul>
          {level !== 'title' && (
            <p className="title-of">{titleName}{level === 'episode' && `, season ${episode!.season} episode ${episode!.number}`}</p>
          )}
          {about.issue && <IssueOf issue={about.issue} />}
          <h1 className="disp">{name}</h1>
          <p className="mono title-facts">{facts.join(' · ')}</p>
          <CanonLine facts={about} />
        </div>
        <div className="title-side">
          <button
            type="button" className={all ? 'bt title-watched' : 'bt bt-primary title-watched'}
            aria-pressed={all || (watched > 0 && 'mixed')}
            aria-label={single ? `Mark ${fullName(first)} ${verb.done}` : `Mark all of ${level === 'season' ? `${titleName} ${name}` : name} ${verb.done}`}
            onClick={() => watching.mark(ids, !all)}
          >
            <span aria-hidden="true">✓ {all ? (single ? verb.Done : `All ${verb.done}`) : single ? `Mark ${verb.done}` : `Mark all ${verb.done}`}</span>
          </button>
          {!single && <p className="title-count mono muted">{watched === 0 ? 'None' : watched} of {ids.length} {verb.done}</p>}
          {first.verb === 'watch' && (
            <p className="title-stream">
              <span className="cap">Stream</span>{' '}
              {streaming.length === 0 ? <span className="stream stream-none">Not entered</span> : streaming.map((service) => <span key={service} className="stream">{service}</span>)}
            </p>
          )}
        </div>
      </header>

      <PageTabs of={name} tabs={tabs} tab={tab}>
        {tab === 'overview' && (
          <div className="title-overview">
            <section className="panel detail-card" aria-labelledby="where">
              <h2 id="where" className="disp section-title">Where it sits</h2>
              {segments.length === 0 ? (
                <p>Nobody has entered when any part of {name} is set.</p>
              ) : (
                <>
                  <MiniTimeline segments={shown} />
                  <ul className="sr">
                    {shown.map((segment) => <li key={segment.id}>{segment.name}: {formatSegmentDate(segment.date)}, {segment.universeName}</li>)}
                  </ul>
                </>
              )}
              {single ? <div><h3 className="cap">Place in the story</h3><StoryPlace item={first} /></div> : <ShieldedNote id={titleId} covers={ids} of={titleName} note={titleNote} />}
              {place >= 0 && <Neighbours before={story[place - 1]} next={story[place + 1]} />}
            </section>
            <InThisStory id={id} titleId={titleId} name={name} segments={segments} recaps={recaps.length} />
            {level === 'title' && <Credits credits={about.credits} />}
          </div>
        )}
        {tab === 'episodes' && <Episodes items={items} level={level} watching={watching} />}
        {tab === 'segments' && (
          <section className="detail-section" aria-labelledby="parts">
            <h2 id="parts" className="disp section-title">Parts on the timeline</h2>
            {segments.length === 0 ? (
              <NotEnteredYet as="h3">Nobody has entered when any part of {name} is set.</NotEnteredYet>
            ) : (
              <table className="detail-table parts-table panel" role="table">
                <thead role="rowgroup">
                  <tr role="row">
                    <th role="columnheader" scope="col">Part</th>
                    <th role="columnheader" scope="col">Date</th>
                    <th role="columnheader" scope="col">Placement</th>
                    <th role="columnheader" scope="col">Source</th>
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  {shown.map((segment) => (
                    <Part key={segment.id} segment={segment} hidden={hidesSegment(shield, segment)} ofMany={!single}
                      note={details.status === 'ready' ? noteOf(details.data, segment, shield) : details} />
                  ))}
                </tbody>
              </table>
            )}
          </section>
        )}
        {tab === 'recaps' && (
          <section className="detail-section title-narrow" aria-labelledby="recaps">
            <h2 id="recaps" className="disp section-title">Recaps</h2>
            {recaps.length === 0 ? (
              <NotEnteredYet as="h3">Nobody has added a recap of {name}.</NotEnteredYet>
            ) : (
              <div className="panel detail-card"><RecapList roomy recaps={recaps} watchables={catalog.watchables} /></div>
            )}
          </section>
        )}
        {tab === 'filming' && (
          <section className="detail-section title-narrow" aria-labelledby="filming">
            <h2 id="filming" className="disp section-title">Where it was filmed</h2>
            {segments.length === 0 ? (
              <NotEnteredYet as="h3">Filming places belong to a part of the story, and nobody has entered one for {name}.</NotEnteredYet>
            ) : (
              <DatabaseResult state={details} as="h3" what="where it was filmed">
                {() => (
                  <ul className="panel detail-rows">
                    {shown.map((segment) => (
                      <li key={segment.id}>
                        <RevealArea>
                          <h3><Linked text={segment.linkedName} /></h3>
                          {!single && <p className="cell-sub">{watchableName(segment)}</p>}
                          <FilmingDetails filming={filming!.get(segment.id)!} hidden={hidesSegment(shield, segment)} />
                          {hidesSegment(shield, segment) && <Reveal id={segment.id} what="Story" of={segment.name} />}
                        </RevealArea>
                      </li>
                    ))}
                  </ul>
                )}
              </DatabaseResult>
            )}
          </section>
        )}
        {tab === 'sources' && <DatabaseResult state={details} as="h2" what="its sources">{() => <Sources used={sources!} />}</DatabaseResult>}
      </PageTabs>
      {segments.length > 0 && (
        <Meanings
          terms={['segment', 'universe', 'official', 'fan-placed', 'disputed', 'approximate', 'crossover', 'outside-time', 'undated', 'unchecked']}
          universes={catalog.universes.filter(({ id }) => lanes.some((lane) => lane.id === id))}
        />
      )}
    </div>
  )
}

/** "The Amazing Spider-Man, vol. 1, #15", leading to the run's page. */
function IssueOf({ issue }: { issue: NonNullable<TitleFacts['issue']> }) {
  return (
    <p className="title-of">
      <Link to={`/title/${issue.run.id}`}>{issue.run.name}</Link>, vol. {issue.run.volume}, #{issue.number}
    </p>
  )
}

/** Where it stands as canon, and who says so. Shown for every title, so a tie-in never passes as the main story unremarked. */
function CanonLine({ facts: { canon, canonSet } }: { facts: TitleFacts }) {
  return (
    <div className="title-canon">
      <p>
        <span className="canon-badge">{CANON_STATUSES[canon.status]}</span>{' '}
        <span className="muted">· {canon.status === 'core' ? canonSet.name : `listed under ${canonSet.name}`}</span>
      </p>
      {canon.note && <p className="title-canon-note">{canon.note}</p>}
      <p className="cell-sub">Source: <Source cite={canon} /></p>
    </div>
  )
}

/** Credits as text, in the order they are billed. Nothing when none are entered. */
function Credits({ credits }: { credits: TitleFacts['credits'] }) {
  if (credits.length === 0) return null
  const roles = Map.groupBy(credits, ({ role }) => role)
  return (
    <section className="panel detail-card" aria-labelledby="credits">
      <h2 id="credits" className="disp section-title">Credits</h2>
      <dl className="entry-facts">
        {[...roles].map(([role, people]) => <Fragment key={role}><dt>{role}</dt><dd>{people.map(({ name }) => name).join(', ')}</dd></Fragment>)}
      </dl>
    </section>
  )
}

/** A comic run: its issues in the order they came out, each with its own page. */
function RunView({ catalog, facts }: Extract<ReturnType<typeof load>, { shape: 'run' }>) {
  const watching = useWatched(catalog)
  const issues = facts.run!.issues
  return (
    <div className="page">
      <nav aria-label="Breadcrumb" className="crumbs">
        <Link to="/">Timeline</Link> <span aria-hidden="true">/</span> <span>{facts.name}</span>
      </nav>
      <header className="panel-reg detail-head title-head">
        <div>
          <ul className="badges" aria-label="Type">
            <li>{KIND_NAMES[facts.kind]}</li>
            <li className="canon-badge">{facts.canonSet.name}</li>
          </ul>
          <h1 className="disp">{facts.name}</h1>
          <p className="mono title-facts">
            {[`Volume ${facts.run!.volume}`, facts.run!.publisher, `${countLabel(issues.length, 'issue')} entered`].filter(Boolean).join(' · ')}
          </p>
          <CanonLine facts={facts} />
        </div>
      </header>
      <section className="detail-section title-narrow" aria-labelledby="issues">
        <h2 id="issues" className="disp section-title">Issues</h2>
        {issues.length === 0 ? (
          <NotEnteredYet as="h3">Nobody has entered an issue of {facts.name} yet.</NotEnteredYet>
        ) : (
          <ul className="panel detail-rows">
            {issues.map((item) => (
              <li key={item.id} className="run-issue">
                <Tick label={`Mark ${item.name} read`} state={watching.ids.has(item.id) ? 'all' : 'none'} onChange={(on) => watching.mark([item.id], on)} />
                <span>
                  <Link to={`/title/${item.id}`}>#{item.issue!.number} · {item.name}</Link>
                  <span className="cell-sub mono"> {formatDay(item.releaseDate)}{item.pages !== null && ` · ${countLabel(item.pages, 'page')}`}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <Credits credits={facts.credits} />
    </div>
  )
}

function Neighbours({ before, next }: { before: Watchable | undefined; next: Watchable | undefined }) {
  return (
    <nav className="title-neighbours" aria-label="In story order, of what has been entered">
      {before ? <Link to={`/title/${before.id}`}>← Before: {fullName(before)}</Link> : <span className="muted">First in the story so far</span>}
      {next ? <Link to={`/title/${next.id}`}>Next: {fullName(next)} →</Link> : <span className="muted">Last in the story so far</span>}
    </nav>
  )
}

/** Everyone and everything in its parts, once each. Who is in a hidden part is hidden with it. */
function InThisStory({ id, titleId, name, segments, recaps }: { id: string; titleId: string; name: string; segments: Segment[]; recaps: number }) {
  const { shield } = useShield()
  const state = both(useCompendium(), useTitleDetails(titleId)!)
  const compendium = state.status === 'ready' ? state.data[0] : null
  const there = new Map(
    state.status !== 'ready'
      ? []
      : segments
          .flatMap((segment) => shownInSegment(segment, state.data[1].cast, state.data[0], shield))
          .filter(({ type }) => isThere(type))
          // Two variants can go by one name. The Segments tab tells them apart. The larger part is the one that stays.
          .sort((a, b) => byPart(b, a))
          .map((one) => [one.name, one]),
  )
  const hidden = segments.filter((segment) => hidesSegment(shield, segment)).map((segment) => segment.id)
  return (
    <section className="panel detail-card title-in" aria-labelledby="in-it">
      <h2 id="in-it" className="disp section-title">In this story</h2>
      <RevealArea>
        {compendium !== null && there.size > 0 && (
          <Cast items={[...there.values()].sort(byPart)} compendium={compendium} most={12} />
        )}
        {state.status === 'loading' && <p className="muted">Finding who is in it…</p>}
        {state.status === 'failed' && (
          <p>Couldn’t load who is in it. <button type="button" className="text-button" onClick={state.retry}>Try again</button></p>
        )}
        {state.status === 'ready' && there.size === 0 && hidden.length === 0 && <p className="muted">Nobody has been entered yet.</p>}
        {hidden.length > 0 && <Reveal id={hidden} what={there.size > 0 ? 'More' : 'Story'} of={name} />}
      </RevealArea>
      {recaps > 0 ? <Link to={`/title/${id}?tab=recaps`} className="bt">Watch {recaps === 1 ? 'the recap' : 'a recap'}</Link> : <p className="muted">No recap added yet.</p>}
    </section>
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

/** `segment` has been through the shield already, so a hidden one has its stand-in name. Its note is in the title's file,
 * which may still be on its way: `note` is then that file's state. */
function Part({ segment, hidden, ofMany, note }: {
  segment: Segment; hidden: boolean; ofMany: boolean; note: string | null | Exclude<ReturnType<typeof useTitleDetails> & {}, { status: 'ready' }>
}) {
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
        <SameTime segment={segment} className="cell-sub" />
      </td>
      <td role="cell">
        <span className="cell-label" aria-hidden="true">Placement</span>
        <span className={`placement placement-${placementLook(segment.placement)}`}>{placementName(segment.placement)}</span>
        {typeof note === 'string' && <span className="cell-sub"><Linked text={note} /></span>}
        {note !== null && typeof note === 'object' && note.status === 'loading' && <span className="cell-sub muted">Loading the note…</span>}
        {note !== null && typeof note === 'object' && note.status === 'failed' && (
          <span className="cell-sub">
            The note didn’t load: {note.error.message} <button type="button" className="text-button" onClick={note.retry}>Try again</button>
          </span>
        )}
        {segment.crossovers.map(({ universeId, universeName, note }) => (
          <span key={universeId} className="cell-sub">Crosses with <b>{universeName}</b>{note && `: ${note}`}</span>
        ))}
      </td>
      <td role="cell">
        <span className="cell-label" aria-hidden="true">Source</span>
        <Source cite={segment} />
      </td>
    </tr>
  )
}

/** Each source once, with what it is used for. No locators: the table has them, and they can name a scene. */
function sourcesUsed(items: Watchable[], segments: Segment[], filming: ReadonlyMap<string, Filming>) {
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
  return [...used]
}

function Sources({ used }: { used: ReturnType<typeof sourcesUsed> }) {
  return (
    <section className="detail-section title-narrow" aria-labelledby="sources">
      <h2 id="sources" className="disp section-title">Sources</h2>
      {used.length === 0 ? (
        <p>None yet, because no dates, places or story order have been entered.</p>
      ) : (
        <ul className="panel detail-sources">
          {used.map(([key, { cite, dates, places, story }]) => (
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
