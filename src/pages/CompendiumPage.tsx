// The Compendium's front page: every entry by kind, by letter and by name.
import { useEffect, useRef } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { compendiumChip, compendiumLabel, countCompendium } from '../compendium/counts.ts'
import { EmblemMark } from '../compendium/EmblemMark.tsx'
import { SECTIONS, sectionOf, SectionIcon, typeName, TypeIcon, type Section } from '../compendium/kinds.tsx'
import { hrefOf, lanesOf } from '../compendium/links.ts'
import { closest, search, type Match } from '../compendium/search.ts'
import { DatabaseResult, NotEnteredYet, NothingFound } from '../components/States.tsx'
import { loadCompendium, sortingName, type Compendium } from '../data/queries.ts'
import { useDatabase } from '../data/useDatabase.ts'
import { Reveal, RevealArea } from '../shield/Reveal.tsx'
import { hidesVariant, shieldEntry, type ShownEntry } from '../shield/shield.ts'
import { useShield } from '../shield/ShieldProvider.tsx'
import { LaneCode } from '../timeline/LaneCode.tsx'
import { laneStyle } from '../timeline/lanes.ts'
import { usePageTitle } from '../usePageTitle.ts'
import '../compendium/compendium.css'

const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']
const SECTION_IDS = Object.keys(SECTIONS) as Section[]

/** Where an entry is filed. Anything that doesn't start with a letter goes under "#". */
function letterOf({ name }: ShownEntry) {
  const first = sortingName(name).normalize('NFD')[0]!.toUpperCase()
  return LETTERS.includes(first) ? first : '#'
}

export function CompendiumPage() {
  usePageTitle('Compendium')
  const state = useDatabase(loadCompendium)
  return (
    <DatabaseResult state={state} shape="entries">
      {(compendium) =>
        compendium.entries.length === 0 ? (
          <NotEnteredYet as="h1">The database loaded, but nobody has added anything to the Compendium yet.</NotEnteredYet>
        ) : (
          <Browse compendium={compendium} />
        )
      }
    </DatabaseResult>
  )
}

function Browse({ compendium }: { compendium: Compendium }) {
  const { shield } = useShield()
  const [params, setParams] = useSearchParams()
  const list = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  // The masthead's search button leads here, to this field. Its key makes a second press count too.
  const { state, key } = useLocation()
  const toSearch = (state as { search?: boolean } | null)?.search === true
  useEffect(() => {
    if (toSearch) field.current!.focus()
  }, [toSearch, key])
  const query = params.get('q') ?? ''
  const asked = params.get('type') as Section | null
  const section = asked && SECTION_IDS.includes(asked) ? asked : null

  const set = (changes: { q?: string; type?: Section | null }) => {
    const next = { q: query, type: section, ...changes }
    const address = new URLSearchParams()
    if (next.type) address.set('type', next.type)
    if (next.q) address.set('q', next.q)
    setParams(address, { replace: true })
  }

  const promoted = compendium.entries.flatMap(({ variants }) => variants.filter((variant) => variant.promoted))
  const hidden = promoted.filter((variant) => hidesVariant(shield, variant))
  const listed = [...compendium.entries, ...promoted.filter((variant) => !hidden.includes(variant))]
    .map((entry) => shieldEntry(entry, shield, compendium.watchableNames))
    .sort((a, b) => sortingName(a.name).localeCompare(sortingName(b.name), 'en'))
  const found = search(listed, query)
  const shown = section ? found.filter(({ entry }) => sectionOf(entry.type) === section) : found
  // A hidden variant can't be searched, but that there is one is no secret. So it counts until someone searches.
  const counted = query.trim() === '' ? [...found.map(({ entry }) => entry), ...hidden] : found.map(({ entry }) => entry)
  const letters = Map.groupBy(shown, ({ entry }) => letterOf(entry))
  const hiddenHere = hidden.filter(({ type }) => section === null || sectionOf(type) === section)

  const goTo = (letter: string) => {
    const heading = list.current!.querySelector<HTMLElement>(`[data-letter="${letter}"]`)!
    heading.scrollIntoView({ block: 'start' })
    heading.focus({ preventScroll: true })
  }

  return (
    <div className="page compendium">
      <header>
        <span className="caption">Encyclopedia · {compendiumLabel(countCompendium(compendium.byId.values()))}</span>
        <h1 className="disp page-title">Compendium</h1>
        <p>The people, things, groups and ideas of these stories, in plain words, and where each turns up on the timeline.</p>
      </header>

      <label className="comp-search">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
          <circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" />
        </svg>
        <span className="sr">Search the Compendium</span>
        <input ref={field} type="search" value={query} placeholder="Search names" onChange={(event) => set({ q: event.target.value })} />
      </label>
      <p className="sr" role="status">{query && `Found: ${compendiumLabel(countCompendium(shown.map(({ entry }) => entry)))}`}</p>

      <div className="comp-types" role="group" aria-label="Kind of entry">
        {[null, ...SECTION_IDS].map((one) => {
          const count = countCompendium(one === null ? counted : counted.filter(({ type }) => sectionOf(type) === one))
          return (
            <button key={one} type="button" aria-pressed={section === one} onClick={() => set({ type: one })}>
              <SectionIcon section={one} />
              {one === null ? 'All' : SECTIONS[one].name}
              <span className="mono">{compendiumChip(count)}</span>
            </button>
          )
        })}
      </div>

      <div className="comp-letters" role="group" aria-label="Go to a letter">
        {[...LETTERS, ...(letters.has('#') ? ['#'] : [])].map((letter) => (
          <button key={letter} type="button" disabled={!letters.has(letter)} onClick={() => goTo(letter)}>{letter}</button>
        ))}
      </div>

      {shown.length === 0 && query === '' ? (
        <NotEnteredYet>Nobody has added any {section && SECTIONS[section].name.toLowerCase()} to the Compendium yet.</NotEnteredYet>
      ) : shown.length === 0 ? (
        <NothingFound
          query={query} section={section && SECTIONS[section].name} elsewhere={found.length > 0 ? compendiumLabel(countCompendium(found.map(({ entry }) => entry))) : null}
          onAllSections={() => set({ type: null })} onClear={() => set({ q: '' })}
        >
          {found.length === 0 && <Closest entries={closest(listed, query)} />}
        </NothingFound>
      ) : (
        <div ref={list} className="comp-list">
          {[...letters].map(([letter, matches]) => (
            <section key={letter}>
              <h2 data-letter={letter} tabIndex={-1} className="disp">{letter}</h2>
              <ul>{matches.map((match) => <Card key={match.entry.id} match={match} />)}</ul>
            </section>
          ))}
        </div>
      )}

      {hiddenHere.length > 0 && (
        <RevealArea className="comp-hidden">
          <p>
            {hiddenHere.length === 1 ? 'One variant with a page of its own isn’t' : `${hiddenHere.length} variants with pages of their own aren’t`}{' '}
            listed or searched here, because who {hiddenHere.length === 1 ? 'it is' : 'they are'} would give something away.
          </p>
          {hiddenHere.map((variant) => (
            <Reveal
              key={variant.id} id={variant.id} what="Variant" of="the Compendium"
              unlocks={compendium.watchableNames.get(variant.introducedBy!)}
            />
          ))}
        </RevealArea>
      )}
    </div>
  )
}

/** "Did you mean …" */
export const Closest = ({ entries }: { entries: ShownEntry[] }) =>
  entries.length === 0 ? null : (
    <p className="comp-closest">
      Did you mean{' '}
      {entries.map((entry, i) => (
        <span key={entry.id}>{i > 0 && (i === entries.length - 1 ? ' or ' : ', ')}<Link to={hrefOf(entry)}>{entry.name}</Link></span>
      ))}
      ?
    </p>
  )

function Card({ match: { entry, alias } }: { match: Match }) {
  return (
    <li>
      <Link to={hrefOf(entry)} className="comp-card panel">
        <EmblemMark of={entry} size={72} />
        <span className="comp-card-text">
          <b>{entry.name}</b>
          <span className="comp-type"><TypeIcon of={entry} /> {typeName(entry)}</span>
          {alias && <span>Also called {alias}</span>}
          <span>{entry.description ?? <i>What this is would give something away.</i>}</span>
          <span className="comp-lanes">{lanesOf(entry).map((universe) => <LaneCode key={universe.id} lane={laneStyle(universe)} />)}</span>
        </span>
      </Link>
    </li>
  )
}
