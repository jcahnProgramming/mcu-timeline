import { Link } from 'react-router'
import type { Filming } from '../data/queries.ts'
import { shieldFilming } from '../shield/shield.ts'
import { Source } from './Source.tsx'
import './filming.css'

/** Where a segment was filmed. With `hidden`, the real places stay and everything about the scene goes. */
export function FilmingDetails({ filming, hidden }: { filming: Filming; hidden: boolean }) {
  const shown = shieldFilming(filming, hidden)
  if (shown.status === 'not-researched') return <p className="film-todo">○ Not researched yet</p>
  if (shown.status === 'unknown') {
    return <p><span className="film-unknown">◇ Unknown.</span> {hidden ? 'What was found is hidden.' : shown.note}</p>
  }
  return (
    <>
      <p className="film-known">● Known</p>
      <ul className="yp-places">
        {shown.locations.map(({ place, depicts, note, ...cite }) => (
          <li key={place.id}>
            <Link to={`/place/${place.id}`}><b>{place.name}</b></Link>, {place.country}{' '}
            {hidden ? (
              '(its part in the story is hidden)'
            ) : depicts ? (
              <><span role="img" aria-label="stood in for">→</span> {depicts}</>
            ) : (
              '(as itself)'
            )}
            <small>{note && <>{note} </>}<Source cite={cite} /></small>
          </li>
        ))}
      </ul>
    </>
  )
}
