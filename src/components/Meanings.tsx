import type { Universe } from '../data/queries.ts'
import { LaneCode } from '../timeline/LaneCode.tsx'
import { laneStyle } from '../timeline/lanes.ts'
import { TERMS, type Term } from './terms.ts'
import './meanings.css'

/** The plain meaning of the words and universes a page uses, folded away next to where they appear. */
export function Meanings({ terms, universes = [] }: { terms: Term[]; universes?: Universe[] }) {
  return (
    <details className="meanings">
      <summary>What these words mean</summary>
      <dl>
        {terms.map((term) => (
          <div key={term}><dt>{TERMS[term][0]}</dt><dd>{TERMS[term][1]}</dd></div>
        ))}
        {universes.map((universe) => (
          <div key={universe.id}>
            <dt><LaneCode lane={laneStyle(universe)} /> {universe.name}</dt>
            <dd>{universe.description}</dd>
          </div>
        ))}
      </dl>
    </details>
  )
}
