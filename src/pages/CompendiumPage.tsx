// The Compendium's front page: every entry by kind, by letter and by name.
import { square } from '../size.ts'
import { memo, useCallback, useEffect, useMemo, useRef, useState, type Ref } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { compendiumChip, compendiumLabel, countCompendium } from '../compendium/counts.ts'
import { EmblemMark } from '../compendium/EmblemMark.tsx'
import { SECTIONS, sectionOf, SectionIcon, typeName, TypeIcon, type Section } from '../compendium/kinds.tsx'
import { hrefOf, lanesOf } from '../compendium/links.ts'
import { closest, search, type Match } from '../compendium/search.ts'
import { DatabaseResult, NotEnteredYet, NothingFound } from '../components/States.tsx'
import { preloadEntry } from '../data/db.ts'
import { sortingName, type Compendium } from '../data/queries.ts'
import { both, useCompendium, useCore } from '../data/useDatabase.ts'
import { CanonBadges, canonNamesOf, placesOf, type CanonNames } from '../compendium/canon.tsx'
import { savedTimeline, useSaved } from '../checklist/store.ts'
import { designationText } from '../data/names.ts'
import { setsInView } from '../timeline/view.ts'
import { Reveal, RevealArea } from '../shield/Reveal.tsx'
import { hidesVariant, introducedName, listable, shieldEntry, type ShownEntry } from '../shield/shield.ts'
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
  const state = both(useCore(canonNamesOf), useCompendium())
  return (
    <DatabaseResult state={state} shape="entries" what="the Compendium">
      {([names, compendium]) =>
        compendium.entries.length === 0 ? (
          <NotEnteredYet as="h1">The database loaded, but nobody has added anything to the Compendium yet.</NotEnteredYet>
        ) : (
          <Browse compendium={compendium} names={names} />
        )
      }
    </DatabaseResult>
  )
}

/** The canon filter's own values, beside a canon set's id. */
const IN_VIEW = ''
const EVERY_SET = 'all'

function Browse({ compendium, names }: { compendium: Compendium; names: CanonNames }) {
  const { shield } = useShield()
  const view = useSaved(savedTimeline).value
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
  // Canon and universe go in the address like the kind, so a reveal on this page follows them. Ids it doesn't know mean any.
  const askedSet = params.get('canon') ?? IN_VIEW
  const canon = askedSet === EVERY_SET || names.canonSets.some(({ id }) => id === askedSet) ? askedSet : IN_VIEW
  const askedUniverse = params.get('universe')
  const universe = askedUniverse !== null && names.universeById.has(askedUniverse) ? askedUniverse : null

  const set = (changes: { q?: string; type?: Section | null; canon?: string; universe?: string | null }) => {
    const next = { q: query, type: section, canon, universe, ...changes }
    const address = new URLSearchParams()
    if (next.type) address.set('type', next.type)
    if (next.canon !== IN_VIEW) address.set('canon', next.canon)
    if (next.universe) address.set('universe', next.universe)
    if (next.q) address.set('q', next.q)
    setParams(address, { replace: true })
  }

  // The MCU to start with, and any set added on the timeline. An entry nothing places yet is always listed.
  const inView = useMemo(() => setsInView(names.canonSets, view), [names, view])
  const allows = (entry: ShownEntry) => {
    const { sets, universes } = placesOf(entry, names)
    const setOk = canon === EVERY_SET || sets.length === 0 || (canon === IN_VIEW ? sets.some((one) => inView.has(one)) : sets.includes(canon))
    return setOk && (universe === null || universes.includes(universe))
  }

  // Worked out again only when the data or the shield changes, not on every key pressed in the search field.
  // An entry whose name is a secret isn't listed, searched or counted at all until its title is watched, and nor are its variants.
  const { listed, hidden, every } = useMemo(() => {
    const entries = listable(compendium.entries, shield)
    const promoted = entries.flatMap(({ variants }) => variants.filter((variant) => variant.promoted))
    const hidden = promoted.filter((variant) => hidesVariant(shield, variant))
    const collator = new Intl.Collator('en')
    const listed = [...entries, ...promoted.filter((variant) => !hidden.includes(variant))]
      .map((entry) => shieldEntry(entry, shield, compendium.watchableNames))
      .map((entry) => ({ entry, key: sortingName(entry.name) }))
      .sort((a, b) => collator.compare(a.key, b.key))
      .map(({ entry }) => entry)
    return { listed, hidden, every: listable(compendium.byId.values(), shield, compendium) }
  }, [compendium, shield])
  const inCanon = useMemo(() => listed.filter(allows), [listed, canon, universe, inView])
  const found = useMemo(() => search(inCanon, query), [inCanon, query])
  const shown = section ? found.filter(({ entry }) => sectionOf(entry.type) === section) : found
  const hiddenInCanon = hidden.filter((variant) => allows(shieldEntry(variant, shield, compendium.watchableNames)))
  // A hidden variant can't be searched, but that there is one is no secret. So it counts until someone searches.
  const counted = query.trim() === '' ? [...found.map(({ entry }) => entry), ...hiddenInCanon] : found.map(({ entry }) => entry)
  const letters = Map.groupBy(shown, ({ entry }) => letterOf(entry))
  const hiddenHere = hiddenInCanon.filter(({ type }) => section === null || sectionOf(type) === section)
  const outside = useMemo(() => listed.filter((entry) => !inCanon.includes(entry)), [listed, inCanon])

  const goTo = (letter: string) => {
    const heading = list.current!.querySelector<HTMLElement>(`[data-letter="${letter}"]`)!
    heading.scrollIntoView({ block: 'start' })
    heading.focus({ preventScroll: true })
  }
  // A new search or kind starts the list again from its top.
  const listKey = `${section ?? ''} ${canon} ${universe ?? ''} ${query}`

  return (
    <div className="page compendium">
      <header>
        <span className="caption">Encyclopedia · {compendiumLabel(countCompendium(every))}</span>
        <h1 className="disp page-title">Compendium</h1>
        <p>The people, things, groups and ideas of these stories, in plain words, and where each turns up on the timeline.</p>
      </header>

      <label className="comp-search">
        <svg width="20" height="20" style={square(20)} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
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

      <div className="comp-canon">
        <label>
          <span className="cap">Canon</span>
          <select value={canon} onChange={(event) => set({ canon: event.target.value })}>
            <option value={IN_VIEW}>
              {names.canonSets.filter(({ id }) => inView.has(id)).map(({ name }) => name).join(' + ')}{inView.size === 1 ? ' canon' : ''}
            </option>
            <option value={EVERY_SET}>Every canon set</option>
            {names.canonSets.map(({ id, name }) => <option key={id} value={id}>{name} only</option>)}
          </select>
        </label>
        <label>
          <span className="cap">Universe</span>
          <select value={universe ?? ''} onChange={(event) => set({ universe: event.target.value || null })}>
            <option value="">Any universe</option>
            {names.canonSets.map((one) => {
              const worlds = [...names.universeById.values()].filter(({ canonSet }) => canonSet === one.id)
              return worlds.length > 0 && (
                <optgroup key={one.id} label={one.name}>
                  {worlds.map((world) => {
                    const number = designationText(world)
                    return <option key={world.id} value={world.id}>{world.name}{number && number !== world.name ? ` · ${number}` : ''}</option>
                  })}
                </optgroup>
              )
            })}
          </select>
        </label>
        {outside.length > 0 && canon !== EVERY_SET && (
          <p className="comp-canon-note">
            Not shown: {compendiumLabel(countCompendium(outside))}, in canon sets or universes not chosen here.{' '}
            <button type="button" className="text-button" onClick={() => set({ canon: EVERY_SET, universe: null })}>Show every set</button>
          </p>
        )}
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
        <List key={listKey} ref={list} letters={letters} compendium={compendium} names={names} />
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
              unlocks={introducedName(compendium.watchableNames, variant.introducedBy)}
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

/** Cards are drawn in chunks of this many: a whole number of rows at one, two or three columns. */
const CHUNK = 60
/** How many chunks are drawn straight away, which fills a large screen. */
const FIRST_CHUNKS = 1
/** How far ahead of the screen a chunk is drawn, so that scrolling never meets one that isn't. */
const AHEAD = '1500px 0px'

type Measure = { columns: number; row: number }

type Chunk = { key: string; letter: string; cards: Match[]; next: string | undefined }

/**
 * Every letter with its heading, so the A–Z strip can always go to it, and its cards in chunks. A chunk is drawn when it comes
 * near the screen, or when the keyboard reaches it, and then stays. Until then it holds its place at about its height.
 * Drawing one draws nothing else again: each chunk is its own component, and one observer watches every chunk still waiting.
 */
function List({ ref, letters, compendium, names }: { ref: Ref<HTMLDivElement>; letters: Map<string, Match[]>; compendium: Compendium; names: CanonNames }) {
  const sections = useMemo(() => {
    const all = [...letters].map(([letter, matches]) => ({
      letter,
      chunks: Array.from({ length: Math.ceil(matches.length / CHUNK) }, (_, i): Chunk => ({
        key: `${letter} ${i}`, letter, cards: matches.slice(i * CHUNK, (i + 1) * CHUNK), next: undefined,
      })),
    }))
    const order = all.flatMap(({ chunks }) => chunks)
    order.forEach((chunk, i) => {
      chunk.next = order[i + 1]?.key
    })
    return all
  }, [letters])
  const [drawn, setDrawn] = useState<ReadonlySet<string>>(() => new Set(sections.flatMap(({ chunks }) => chunks).slice(0, FIRST_CHUNKS).map(({ key }) => key)))
  const [measure, setMeasure] = useState<Measure>({ columns: 3, row: 116 })
  /** A chunk drawn by its button, whose first card takes the focus from it. */
  const [focusIn, setFocusIn] = useState<string | null>(null)
  const root = useRef<HTMLDivElement | null>(null)
  const draw = useCallback((key: string) => setDrawn((now) => (now.has(key) ? now : new Set([...now, key]))), [])
  const open = useCallback((key: string) => {
    draw(key)
    setFocusIn(key)
  }, [draw])

  useEffect(() => {
    if (focusIn === null) return
    root.current!.querySelector<HTMLElement>(`[data-drawn="${focusIn}"] a`)?.focus()
    setFocusIn(null)
  }, [focusIn, drawn])

  // One observer for every chunk still waiting. Each joins it when it is put in the page and leaves when it is drawn.
  const observer = useRef<IntersectionObserver | null>(null)
  const waiting = useRef(new Set<Element>())
  useEffect(() => {
    const one = new IntersectionObserver((seen) => {
      const near = seen.filter(({ isIntersecting }) => isIntersecting).map(({ target }) => (target as HTMLElement).dataset['chunk']!)
      if (near.length > 0) setDrawn((now) => new Set([...now, ...near]))
    }, { rootMargin: AHEAD })
    for (const element of waiting.current) one.observe(element)
    observer.current = one
    return () => {
      one.disconnect()
      observer.current = null
    }
  }, [])
  const watch = useCallback((element: HTMLElement | null) => {
    if (element === null) return
    waiting.current.add(element)
    observer.current?.observe(element)
    return () => {
      waiting.current.delete(element)
      observer.current?.unobserve(element)
    }
  }, [])

  // How big a row of cards is here, so that a chunk not drawn yet holds about the right room. Again only when the width changes.
  useEffect(() => {
    const look = () => {
      const grid = root.current?.querySelector('.comp-grid')
      const card = grid?.querySelector('li')
      if (!grid || !card) return
      const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length
      const row = card.getBoundingClientRect().height + Number.parseFloat(getComputedStyle(grid).rowGap || '0')
      setMeasure((now) => (columns === now.columns && Math.abs(row - now.row) <= 1 ? now : { columns, row }))
    }
    look()
    let width = root.current!.clientWidth
    const resized = new ResizeObserver(() => {
      if (root.current!.clientWidth === width) return
      width = root.current!.clientWidth
      look()
    })
    resized.observe(root.current!)
    return () => resized.disconnect()
  }, [])

  return (
    <div
      ref={(element) => {
        root.current = element
        if (typeof ref === 'function') ref(element)
        else if (ref) ref.current = element
      }}
      className="comp-list"
    >
      {sections.map(({ letter, chunks }) => (
        <section key={letter}>
          <h2 data-letter={letter} tabIndex={-1} className="disp">{letter}</h2>
          {chunks.map((chunk) => (
            <ChunkOf
              key={chunk.key} chunk={chunk} drawn={drawn.has(chunk.key)} measure={measure} compendium={compendium} names={names}
              draw={draw} open={open} watch={watch}
            />
          ))}
        </section>
      ))}
    </div>
  )
}

const ChunkOf = memo(function ChunkOf({ chunk: { key, letter, cards, next }, drawn, measure, compendium, names, draw, open, watch }: {
  chunk: Chunk; drawn: boolean; measure: Measure; compendium: Compendium; names: CanonNames
  draw: (key: string) => void; open: (key: string) => void; watch: (element: HTMLElement | null) => (() => void) | undefined
}) {
  return drawn ? (
    // Someone moving through by keyboard gets the next chunk before they reach it.
    <ul data-drawn={key} className="comp-grid" onFocus={() => next && draw(next)}>
      {cards.map((match) => <Card key={match.entry.id} match={match} compendium={compendium} names={names} />)}
    </ul>
  ) : (
    <div ref={watch} data-chunk={key} className="comp-wait" style={{ height: Math.ceil(cards.length / measure.columns) * measure.row }}>
      {/* Reaching it draws its cards and goes to the first. Focus scrolls it into view, which would draw them anyway, and focus would be lost with it. */}
      <button type="button" className="sr comp-more" onFocus={() => open(key)} onClick={() => open(key)}>
        Show {cards.length} more under {letter}
      </button>
    </div>
  )
})

function Card({ match: { entry, alias }, compendium, names }: { match: Match; compendium: Compendium; names: CanonNames }) {
  // Whoever points at a card, or reaches it by keyboard, may well open it.
  const warm = () => preloadEntry(compendium, entry.id)
  return (
    <li>
      <Link to={hrefOf(entry)} className="comp-card panel" onPointerEnter={warm} onFocus={warm}>
        <EmblemMark of={entry} size={72} />
        <span className="comp-card-text">
          <b>{entry.name}</b>
          <span className="comp-type"><TypeIcon of={entry} /> {typeName(entry)}</span>
          {alias && <span>Also called {alias}</span>}
          <span>{entry.description ?? <i>What this is would give something away.</i>}</span>
          <span className="comp-lanes">
            {lanesOf(entry).map((universe) => <LaneCode key={universe.id} lane={laneStyle(universe)} />)}
            <CanonBadges places={placesOf(entry, names)} names={names} />
          </span>
        </span>
      </Link>
    </li>
  )
}
