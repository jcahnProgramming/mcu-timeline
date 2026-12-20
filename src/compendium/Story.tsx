// What we have written about an entry, part by part. Each part names the film or episode that gives it away.
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Source } from '../components/Source.tsx'
import { NotWrittenYet } from '../components/States.tsx'
import type { Compendium } from '../data/queries.ts'
import { Reveal, RevealArea } from '../shield/Reveal.tsx'
import type { ShownEntry } from '../shield/shield.ts'
import { useShield } from '../shield/ShieldProvider.tsx'
import { Linked } from './Term.tsx'

const HEADINGS = { character: 'Story so far', group: 'Story so far', item: 'History', concept: 'More about it', place: 'More about it' }

export function Story({ entry: { name, type, bio }, children }: { entry: ShownEntry; children: ReactNode }) {
  const { shield } = useShield()
  if (bio.length === 0) return <NotWrittenYet name={name} />
  const open = bio.filter(({ text }) => text !== null).length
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
      <div className="panel story">{children}</div>
      <details className="story-sources">
        <summary>Where this comes from</summary>
        <p>The words are ours. The facts come from:</p>
        <ul>{sources.map((cite) => <li key={cite.id}><Source cite={cite} /></li>)}</ul>
      </details>
    </section>
  )
}

export function Chunks({ entry, names }: { entry: ShownEntry; names: Compendium['watchableNames'] }) {
  const { shield } = useShield()
  return entry.bio.map(({ id, revealedBy, text }, i) => {
    // Several parts in a row can come from one title. It is named once.
    const from = revealedBy !== null && entry.bio[i - 1]?.revealedBy !== revealedBy ? names.get(revealedBy) : undefined
    return (
      <RevealArea key={id} className={text === null ? 'chunk chunk-hidden' : 'chunk'}>
        {from && (
          <p className="chunk-from">
            <Link to={`/title/${revealedBy}`}>{from}</Link>
            {shield.on && !shield.watched.has(revealedBy!) && <span className="muted">&nbsp;· not watched</span>}
          </p>
        )}
        {text === null ? (
          <Reveal id={id} what="Story" of={`part ${i + 1} of ${entry.name}`} unlocks={names.get(revealedBy!)} />
        ) : (
          <p><Linked text={text} /></p>
        )}
      </RevealArea>
    )
  })
}
