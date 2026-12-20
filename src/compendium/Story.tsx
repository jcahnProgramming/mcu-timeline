// What we have written about an entry, part by part. Each part names the film or episode that gives it away.
import { Link } from 'react-router'
import { Fold } from '../components/Fold.tsx'
import { Source } from '../components/Source.tsx'
import { NotWrittenYet } from '../components/States.tsx'
import type { Compendium } from '../data/queries.ts'
import { Reveal, RevealArea } from '../shield/Reveal.tsx'
import type { ShownFullEntry } from '../shield/shield.ts'
import { useShield } from '../shield/ShieldProvider.tsx'
import { Linked } from './Term.tsx'

const HEADINGS = { character: 'Story so far', group: 'Story so far', item: 'History', concept: 'More about it', place: 'More about it' }

/** The parts that are open, to be read in one go. The hidden ones wait together under them. */
export function Story({ entry, names }: { entry: ShownFullEntry; names: Compendium['watchableNames'] }) {
  const { shield } = useShield()
  const { name, type, bio } = entry
  if (bio.length === 0) return <NotWrittenYet name={name} />
  const hidden = bio.filter(({ text }) => text === null)
  const open = bio.length - hidden.length
  const sources = bio.filter((one, i) => bio.findIndex(({ source, locator }) => source === one.source && locator === one.locator) === i)
  return (
    <section className="detail-section" aria-labelledby="story">
      <div className="story-head">
        <h2 id="story" className="disp section-title">{HEADINGS[type]}</h2>
        {shield.on && bio.some(({ revealedBy }) => revealedBy !== null) && (
          <>
            <span className="story-strip" aria-hidden="true">
              {bio.map(({ id, text }) => <i key={id} className={text === null ? 'locked' : undefined} />)}
            </span>
            <span>
              <span className="mono">{open === 0 ? 'None' : open} of {bio.length}</span> parts open · spoiler shield on
            </span>
          </>
        )}
      </div>
      <div className="panel story">
        {open > 0 && <Chunks entry={entry} names={names} only="open" />}
        {hidden.length > 0 && (
          <Fold
            as="h3"
            name={`${hidden.length}${open > 0 ? ' more' : ''} ${hidden.length === 1 ? 'part' : 'parts'}, hidden until you watch ${hidden.length === 1 ? 'it' : 'them'}`}
          >
            <Chunks entry={entry} names={names} only="hidden" />
          </Fold>
        )}
        {hidden.length > 0 && (
          <p className="story-next">
            Next part unlocks with <Link to={`/title/${hidden[0]!.revealedBy}`}>{names.get(hidden[0]!.revealedBy!)}</Link>.
          </p>
        )}
      </div>
      <details className="story-sources">
        <summary>Where this comes from</summary>
        <p>The words are ours. The facts come from:</p>
        <ul>{sources.map((cite) => <li key={cite.id}><Source cite={cite} /></li>)}</ul>
      </details>
    </section>
  )
}

export function Chunks({ entry, names, only }: {
  entry: ShownFullEntry
  names: Compendium['watchableNames']
  /** Left out, every part is here in its place, open or not. */
  only?: 'open' | 'hidden'
}) {
  const { shield } = useShield()
  const parts = entry.bio
    .map((part, i) => ({ ...part, number: i + 1 }))
    .filter(({ text }) => only === undefined || (text === null) === (only === 'hidden'))
  return parts.map(({ id, revealedBy, text, number }, i) => {
    // Several parts in a row can come from one title. It is named once.
    const from = revealedBy !== null && parts[i - 1]?.revealedBy !== revealedBy ? names.get(revealedBy) : undefined
    return (
      <RevealArea key={id} name={id} className={text === null ? 'chunk chunk-hidden' : 'chunk'}>
        {from && (
          <p className="chunk-from">
            <Link to={`/title/${revealedBy}`}>{from}</Link>
            {shield.on && !shield.watched.has(revealedBy!) && <span className="muted">&nbsp;· not watched</span>}
          </p>
        )}
        {text === null ? (
          <Reveal id={id} what="Story" of={`part ${number} of ${entry.name}`} unlocks={names.get(revealedBy!)} />
        ) : (
          <p><Linked text={text} /></p>
        )}
      </RevealArea>
    )
  })
}
