// A real filming place, and what it stood in for.
import { Link, useParams } from 'react-router'
import type { Core } from '../data/files.ts'
import { Linked } from '../compendium/Term.tsx'
import { Meanings } from '../components/Meanings.tsx'
import { Source } from '../components/Source.tsx'
import { ComingSoon, DatabaseResult } from '../components/States.tsx'
import type { PlaceDetails } from '../data/files.ts'
import { itself, useCore, usePlaceDetails } from '../data/useDatabase.ts'
import { formatSegmentDate } from '../data/formatDate.ts'
import { findPlace, listUniverses, type Found, type Place, type SegmentAtPlace, type Universe } from '../data/queries.ts'
import { hidesSegment, shieldSegment, watchableName } from '../shield/shield.ts'
import { Reveal, RevealArea } from '../shield/Reveal.tsx'
import { useShield } from '../shield/ShieldProvider.tsx'
import { LaneCode } from '../timeline/LaneCode.tsx'
import { laneStyle } from '../timeline/lanes.ts'
import { countLabel } from '../timeline/years.ts'
import { DetailPage } from './DetailPage.tsx'
import '../components/filming.css'
import './detail.css'

const PLACE_KINDS: Record<Place['kind'], string> = {
  studio: 'Studio', backlot: 'Backlot set', 'on-location': 'On location',
}

const load = (core: Core, { id }: Found) => ({ id, universes: listUniverses(core) })

/** As entered, to every digit, with the hemisphere spelled out. */
const coordinate = (value: number, [positive, negative]: [string, string]) => `${Math.abs(value)}° ${value < 0 ? negative : positive}`

export function PlacePage() {
  const { id = '' } = useParams()
  return (
    <DetailPage id={id} source={useCore(itself)} find={findPlace} load={load} what="place">
      {(loaded) => <PlaceDetailsOf key={loaded.id} {...loaded} />}
    </DetailPage>
  )
}

/** What was filmed there is in the place's own file. */
function PlaceDetailsOf({ id, universes }: ReturnType<typeof load>) {
  return (
    <DatabaseResult state={usePlaceDetails(id)} what="this place">
      {(details) => <PlaceView {...details} universes={universes} />}
    </DatabaseResult>
  )
}

function PlaceView({ place, uses, universes }: PlaceDetails & { universes: Universe[] }) {
  const { shield } = useShield()
  const { coordinatesFrom: from } = place
  // A guide's map pin is named after the scene, so it waits until every part filmed here may be shown.
  const pin = uses.some(({ segment }) => hidesSegment(shield, segment)) ? null : from.locator
  const titles = new Set(uses.map(({ segment }) => segment.titleId)).size
  const checked = uses.filter(({ filming }) => filming.verification === 'first-hand').length
  // A city that shares its place's name is not worth saying twice.
  const where = [place.city, place.region, place.country].filter((part) => part !== place.name).join(', ')
  return (
    <div className="page">
      <nav aria-label="Breadcrumb" className="crumbs"><Link to="/">Timeline</Link> <span aria-hidden="true">/</span> <span>{place.name}</span></nav>
      <div className="place-top">
        <section className="panel-reg detail-head">
          <span className="caption">Real filming location</span>
          <h1 className="disp">{place.name}</h1>
          <dl className="place-facts">
            <dt className="cap">Where</dt>
            <dd>{where}</dd>
            <dt className="cap">Kind</dt>
            <dd>{PLACE_KINDS[place.kind]}</dd>
            <dt className="cap">Coordinates</dt>
            <dd>
              <span className="mono">{coordinate(place.latitude, ['N', 'S'])}, {coordinate(place.longitude, ['E', 'W'])}</span>
              <small>From {from.url ? <a href={from.url}>{from.source}</a> : from.source}{pin && `, ${pin}`}</small>
            </dd>
            <dt className="cap">Appears in</dt>
            <dd>{uses.length === 0 ? 'Nothing entered yet' : `${countLabel(titles, 'title')} · ${countLabel(uses.length, 'part')}`}</dd>
            {uses.length > 0 && (
              <>
                <dt className="cap">Research</dt>
                <dd>{checked === 0 ? 'None' : checked} of {uses.length} checked first-hand</dd>
              </>
            )}
          </dl>
          {place.note && <p className="muted">{place.note}</p>}
        </section>
        <ComingSoon as="h2" title="Map view">Every filming place on one map, from the coordinates already here.</ComingSoon>
      </div>

      <section className="detail-section" aria-labelledby="stood-in">
        <h2 id="stood-in" className="disp section-title">What it stood in for</h2>
        {uses.length === 0 ? (
          <p>Nothing entered so far was filmed here.</p>
        ) : (
          <table className="detail-table panel" role="table">
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader" scope="col">Title and part</th>
                <th role="columnheader" scope="col">Stood in for</th>
                <th role="columnheader" scope="col">Set in</th>
                <th role="columnheader" scope="col">Lane</th>
                <th role="columnheader" scope="col">Source</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {uses.map((use) => <Use key={use.segment.id} use={use} />)}
            </tbody>
          </table>
        )}
        {uses.length > 0 && (
          <Meanings
            terms={['segment', 'lane', 'universe', 'outside-time', 'unchecked']}
            universes={universes.filter(({ id }) => uses.some(({ segment }) => segment.universeId === id))}
          />
        )}
      </section>

      <section className="detail-section" aria-labelledby="states">
        <h2 id="states" className="disp section-title">Filming-state key</h2>
        <ul className="film-key">
          <li className="panel"><b className="film-known">● Known</b> A source says this part was filmed there. Not a promise that the list is complete.</li>
          <li className="panel"><b className="film-unknown">◇ Unknown</b> Someone looked and found no reliable source. A finished answer.</li>
          <li className="panel film-key-todo"><b className="film-todo">○ Not researched yet</b> Nobody has looked. An open task.</li>
        </ul>
      </section>
    </div>
  )
}

function Use({ use: { segment: whole, filming } }: { use: SegmentAtPlace }) {
  const { shield } = useShield()
  const hidden = hidesSegment(shield, whole)
  const segment = shieldSegment(whole, shield)
  return (
    <tr role="row">
      <th role="rowheader" scope="row">
        <RevealArea>
          <Link to={`/title/${segment.watchableId}`}>{watchableName(segment)}</Link>
          <span className="cell-sub">{hidden ? `Part ${segment.part} of ${segment.parts}` : <Linked text={segment.linkedName} />}</span>
          {hidden && <Reveal id={segment.id} what="Story" of={segment.name} />}
        </RevealArea>
      </th>
      <td role="cell">
        <span className="cell-label" aria-hidden="true">Stood in for</span>
        {hidden ? <span className="muted">Hidden</span> : (filming.depicts ?? 'Itself')}
        {!hidden && filming.note && <span className="cell-sub">{filming.note}</span>}
      </td>
      <td role="cell" className="mono"><span className="cell-label" aria-hidden="true">Set in</span>{formatSegmentDate(segment.date)}</td>
      <td role="cell">
        <span className="cell-label" aria-hidden="true">Lane</span>
        <LaneCode lane={laneStyle({ id: segment.universeId, name: segment.universeName })} /> {segment.universeName}
      </td>
      <td role="cell">
        <span className="cell-label" aria-hidden="true">Source</span>
        <span className="film-known">● Known</span><br />
        <Source cite={hidden ? { ...filming, locator: null } : filming} />
      </td>
    </tr>
  )
}
