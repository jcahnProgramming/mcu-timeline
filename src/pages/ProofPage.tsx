// Plain proof that source files → database → browser works. 0.2.0 and later replace it.
import type { Database } from 'sql.js'
import { formatSegmentDate, formatYear } from '../data/formatDate.ts'
import {
  filmingForSegment, listSegments, listWatchables,
  type Citation, type Crossover, type Filming, type Segment, type Watchable,
} from '../data/queries.ts'
import { useDatabase } from '../data/useDatabase.ts'

const loadPage = (db: Database) => ({
  watchables: listWatchables(db),
  segments: listSegments(db).map((segment) => ({ ...segment, filming: filmingForSegment(db, segment.id)! })),
})

function displayName({ name, episode }: Watchable): string {
  return episode ? `${episode.title}, season ${episode.season} episode ${episode.number}: ${name}` : name
}

function groupHeading({ date }: Segment): string {
  return date.kind === 'dated' ? formatYear(date.start.year) : formatSegmentDate(date)
}

function verificationLabel({ verification, verifiedBy, verifiedOn }: Citation): string {
  if (verification === 'secondary') return 'Not checked first-hand'
  return ['Checked first-hand', verifiedBy && `by ${verifiedBy}`, verifiedOn && `on ${verifiedOn}`].filter(Boolean).join(' ')
}

function Source({ cite }: { cite: Citation }) {
  return (
    <>
      {cite.sourceUrl ? <a href={cite.sourceUrl}>{cite.source}</a> : cite.source}
      {cite.locator && `, ${cite.locator}`}
      {cite.via && <> (read via {cite.viaUrl ? <a href={cite.viaUrl}>{cite.via}</a> : cite.via})</>}
      {' · '}
      {verificationLabel(cite)}
    </>
  )
}

function Crossovers({ crossovers }: { crossovers: Crossover[] }) {
  return crossovers.map((c) => (
    <p key={c.universeName}>
      Crosses with {c.universeName}: {c.note}
    </p>
  ))
}

function FilmingDetails({ filming }: { filming: Filming }) {
  if (filming.status === 'not-researched') return <p>Filming locations: not researched yet</p>
  if (filming.status === 'unknown') return <p>Filming locations: unknown. {filming.note}</p>
  return (
    <>
      <p>Filmed at:</p>
      <ul>
        {filming.locations.map(({ place, depicts, note, ...cite }) => (
          <li key={place.id}>
            {[...new Set([place.name, place.city, place.region, place.country])].join(', ')}
            {depicts ? ` → ${depicts}` : ' (as itself)'}
            <br />
            Source: <Source cite={cite} />
            {note && <p>Note: {note}</p>}
          </li>
        ))}
      </ul>
    </>
  )
}

function SegmentItem({ segment, from }: { segment: Segment & { filming: Filming }; from: string }) {
  return (
    <li>
      <strong>{segment.name}</strong>
      <br />
      {from}
      <br />
      {formatSegmentDate(segment.date)} · {segment.placement === 'official' ? 'Official placement' : 'Fan-placed'}
      <br />
      Source: <Source cite={segment} />
      <Crossovers crossovers={segment.crossovers} />
      {segment.note && <p>Note: {segment.note}</p>}
      <FilmingDetails filming={segment.filming} />
    </li>
  )
}

function WatchableItem({ watchable }: { watchable: Watchable }) {
  const { storyOrder } = watchable
  return (
    <li>
      <strong>{displayName(watchable)}</strong>
      <br />
      Released {watchable.releaseDate} ·{' '}
      {watchable.runtimeMinutes === null ? 'Runtime not confirmed' : `${watchable.runtimeMinutes} minutes`} ·{' '}
      {watchable.recapCount === 0 ? 'No recaps yet' : `Recaps: ${watchable.recapCount}`}
      <br />
      {storyOrder ? (
        <>
          Story order: {storyOrder.placement === 'official' ? 'official' : 'fan-placed'}. Source:{' '}
          <Source cite={storyOrder} />
          {storyOrder.note && <p>Note: {storyOrder.note}</p>}
        </>
      ) : (
        'Not placed in story order yet'
      )}
      <Crossovers crossovers={watchable.crossovers} />
      {watchable.notes.map((note) => (
        <p key={note}>Note: {note}</p>
      ))}
    </li>
  )
}

export function ProofPage() {
  const state = useDatabase(loadPage)

  if (state.status === 'loading') return <p role="status">Loading the database…</p>
  if (state.status === 'failed') {
    return (
      <div role="alert">
        <h1>The database failed to load</h1>
        <p>{state.reason}</p>
      </div>
    )
  }

  const { watchables, segments } = state.data
  if (watchables.length === 0) return <p>No entries yet. The database loaded, but nothing has been added to it.</p>

  const names = new Map(watchables.map((w) => [w.id, displayName(w)]))
  const groups = [...Map.groupBy(segments, groupHeading)]

  return (
    <>
      <h1>Every entry so far</h1>
      <section>
        <h2>In story order</h2>
        <ol>
          {watchables.map((w) => (
            <WatchableItem key={w.id} watchable={w} />
          ))}
        </ol>
      </section>
      <section>
        <h2>By year and universe</h2>
        <p>Each part is listed under the year it starts.</p>
        {groups.map(([heading, inYear]) => (
          <section key={heading}>
            <h3>{heading}</h3>
            {[...Map.groupBy(inYear, (s) => s.universeId)].map(([universeId, inUniverse]) => (
              <section key={universeId}>
                <h4>
                  {inUniverse[0]!.universeName}
                  {inUniverse[0]!.universeDesignation && ` (${inUniverse[0]!.universeDesignation})`}
                </h4>
                <ul>
                  {inUniverse.map((s) => (
                    <SegmentItem key={s.id} segment={s} from={names.get(s.watchableId)!} />
                  ))}
                </ul>
              </section>
            ))}
          </section>
        ))}
      </section>
    </>
  )
}
