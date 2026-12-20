// One Compendium entry: a character, item, group, concept or place in the story, or a variant with a page of its own.
import { useState } from 'react'
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router'
import type { Database } from 'sql.js'
import { appearancesOf, type ShownAppearance } from '../compendium/appearances.ts'
import { EmblemMark } from '../compendium/EmblemMark.tsx'
import { SECTIONS, sectionOf, typeName, TypeIcon } from '../compendium/kinds.tsx'
import { hrefOf, lanesOf } from '../compendium/links.ts'
import { Picture } from '../compendium/Picture.tsx'
import { closest } from '../compendium/search.ts'
import { Chunks, Story } from '../compendium/Story.tsx'
import { Variants } from '../compendium/Variants.tsx'
import { Meanings } from '../components/Meanings.tsx'
import { Modal } from '../components/Modal.tsx'
import { Source } from '../components/Source.tsx'
import { NoSuchEntry } from '../components/States.tsx'
import { formatSegmentDate } from '../data/formatDate.ts'
import { findEntry, listSegments, loadCompendium, type Compendium, type Entry, type Found } from '../data/queries.ts'
import { useDatabase } from '../data/useDatabase.ts'
import { hiddenIn, hidesSegment, shieldEntry, watchableName, type ShownEntry } from '../shield/shield.ts'
import { Reveal, RevealArea } from '../shield/Reveal.tsx'
import { useShield } from '../shield/ShieldProvider.tsx'
import { LaneCode } from '../timeline/LaneCode.tsx'
import { laneStyle } from '../timeline/lanes.ts'
import { countLabel } from '../timeline/years.ts'
import { Closest } from './CompendiumPage.tsx'
import { DetailPage } from './DetailPage.tsx'
import { EntryAppearances } from './EntryAppearances.tsx'
import '../compendium/compendium.css'
import './detail.css'

const load = (db: Database, { id }: Found) => {
  const compendium = loadCompendium(db)
  return { entry: compendium.byId.get(id)!, compendium, segments: listSegments(db) }
}
type Loaded = ReturnType<typeof load>

const isGlossary = ({ type }: Pick<Entry, 'type'>) => type === 'concept' || type === 'place'

export function EntryPage() {
  // A splat, because a variant's id contains a slash: character-deadpool/dogpool.
  const { '*': id = '' } = useParams()
  const { shield } = useShield()
  return (
    <DetailPage
      id={id} find={findEntry} load={load} what="Compendium entry"
      name={({ entry, compendium }) => shieldEntry(entry, shield, compendium.watchableNames).name}
      notFound={<NotFound id={id} />}
    >
      {(loaded) => <EntryView key={loaded.entry.id} {...loaded} />}
    </DetailPage>
  )
}

function NotFound({ id }: { id: string }) {
  const { shield } = useShield()
  const state = useDatabase(loadCompendium)
  const entries = state.status === 'ready' ? state.data.entries.map((entry) => shieldEntry(entry, shield, state.data.watchableNames)) : []
  const wanted = id.replace(/^(character|item|group|concept|story-place)-/, '')
  return <NoSuchEntry id={id}><Closest entries={closest(entries, wanted)} /></NoSuchEntry>
}

function EntryView({ entry, compendium, segments }: Loaded) {
  const { shield } = useShield()
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const names = compendium.watchableNames
  // Only a promoted variant has a page. The others are a card on their entry's.
  if (entry.parentId !== null && !entry.promoted) return <Navigate replace to={hrefOf({ ...entry, hidden: false })} />

  const shown = shieldEntry(entry, shield, names)
  const parent = entry.parentId === null ? null : compendium.byId.get(entry.parentId)!
  if (shown.hidden) return <HiddenVariant entry={shown} parent={parent!} unlocks={names.get(entry.introducedBy!)} />

  const all = appearancesOf(shown, segments, shield)
  const present = all.filter(({ kind }) => kind !== 'mentioned')
  const hasVariantsTab = entry.type === 'character' && entry.variants.length > 0
  const tabs = [
    { id: 'overview', name: 'Overview', count: null },
    ...(hasVariantsTab ? [{ id: 'variants', name: 'Variants', count: entry.variants.length }] : []),
    { id: 'appearances', name: 'Appearances', count: present.length },
  ]
  const tab = tabs.find(({ id }) => id === params.get('tab'))?.id ?? 'overview'
  const section = sectionOf(entry.type)
  const lanes = lanesOf(shown)
  const facts = [
    shown.aliases.length > 0 && `Also called ${shown.aliases.join(', ')}`,
    shown.playedBy && `Played by ${shown.playedBy}`,
  ].filter(Boolean)

  return (
    <div className="page compendium">
      <nav aria-label="Breadcrumb" className="crumbs">
        <Link to="/compendium">Compendium</Link> <span aria-hidden="true">/</span>{' '}
        <Link to={`/compendium?type=${section}`}>{SECTIONS[section].name}</Link> <span aria-hidden="true">/</span>{' '}
        {parent && <><Link to={`/compendium/${parent.id}`}>{parent.name}</Link> <span aria-hidden="true">/</span>{' '}</>}
        <span>{shown.name}</span>
      </nav>

      <header className="panel-reg entry-head">
        {shown.image ? (
          <Picture image={shown.image} className="entry-picture" />
        ) : (
          <div className="entry-emblem ht"><EmblemMark of={shown} size={160} /></div>
        )}
        <RevealArea className="entry-intro">
          <p className="comp-type cap"><TypeIcon of={shown} size={18} /> {typeName(shown)}</p>
          <div className="entry-name">
            {shown.image && <EmblemMark of={shown} size={56} />}
            <h1 className="disp">{shown.name}</h1>
          </div>
          {isGlossary(entry) && <span className="caption">What it means</span>}
          {shown.description === null ? (
            <Reveal
              id={`${entry.id}#description`} what="Description" of={shown.name} unlocks={names.get(entry.descriptionRevealedBy!)}
            />
          ) : (
            <p className={isGlossary(entry) ? 'entry-definition' : 'entry-line'}>{shown.description}</p>
          )}
          {lanes.length > 0 && (
            <ul className="badges" aria-label="Universes">
              {lanes.map((universe) => <li key={universe.id}><LaneCode lane={laneStyle(universe)} /> {universe.name}</li>)}
            </ul>
          )}
          {facts.length > 0 && <p className="muted">{facts.join(' · ')}</p>}
          {parent && <p><Link to={`/compendium/${parent.id}?tab=variants`}>← Variant of {parent.name} · all variants</Link></p>}
        </RevealArea>
      </header>

      <div className="entry-tabs">
        <nav aria-label={`Sections of ${shown.name}`}>
          {tabs.map(({ id, name, count }) => (
            <Link key={id} to={id === 'overview' ? pathname : `${pathname}?tab=${id}`} aria-current={tab === id ? 'page' : undefined}>
              {name} {count !== null && <span className="mono">{count === 0 ? 'none' : count}</span>}
            </Link>
          ))}
        </nav>
        <RevealAll entry={entry} appearances={all} name={shown.name} />
      </div>

      {tab === 'overview' && <Overview entry={shown} raw={entry} parent={parent} compendium={compendium} appearances={all} />}
      {tab === 'variants' && (
        <>
          <Variants entry={shown} raw={entry} names={names} appearances={all} />
          <Meanings terms={['variant', 'universe', 'segment']} />
        </>
      )}
      {tab === 'appearances' && <EntryAppearances entry={shown} appearances={all} />}
    </div>
  )
}

/** A page reached by its address before the title that brings this variant in is watched. Nothing here says who it is. */
function HiddenVariant({ entry, parent, unlocks }: { entry: ShownEntry; parent: Entry; unlocks: string | undefined }) {
  return (
    <RevealArea className="page compendium">
      <section className="panel-reg entry-head">
        <div className="entry-emblem ht"><EmblemMark of={entry} size={160} /></div>
        <div className="entry-intro">
          <h1 className="disp">{entry.name}</h1>
          <p>This page is about a variant of {parent.name}. Who it is would give something away.</p>
          <Reveal id={entry.id} what="Variant" of="this page" unlocks={unlocks} />
          <p><Link to={`/compendium/${parent.id}`}>← {parent.name}</Link></p>
        </div>
      </section>
    </RevealArea>
  )
}

function RevealAll({ entry, appearances, name }: { entry: Entry; appearances: ShownAppearance[]; name: string }) {
  const { shield, reveal } = useShield()
  const [asking, setAsking] = useState(false)
  const ids = [
    ...hiddenIn(entry, shield),
    ...appearances.filter(({ segment }) => hidesSegment(shield, segment)).map(({ segment }) => segment.id),
  ]
  // The button goes with the last hidden thing, so it stays until its own dialog has closed.
  if (ids.length === 0 && !asking) return null
  return (
    <>
      <button type="button" className="bt" onClick={() => setAsking(true)}>Reveal all on this page…</button>
      {asking && (
        <Modal title="Reveal all?" onClose={() => setAsking(false)}>
          <p>
            This shows {countLabel(ids.length, 'hidden thing')} about {name}, from titles you haven’t ticked as watched. Leaving
            the page hides them again.
          </p>
          <div className="state-actions">
            <button
              type="button" className="bt bt-primary"
              onClick={() => {
                reveal(...ids)
                setAsking(false)
              }}
            >
              Reveal all
            </button>
            <button type="button" className="bt" onClick={() => setAsking(false)}>Keep hidden</button>
          </div>
        </Modal>
      )}
    </>
  )
}

function Overview({ entry, raw, parent, compendium, appearances }: {
  entry: ShownEntry
  raw: Entry
  parent: Entry | null
  compendium: Compendium
  appearances: ShownAppearance[]
}) {
  const { shield } = useShield()
  const names = compendium.watchableNames
  const present = appearances.filter(({ kind }) => kind !== 'mentioned')
  const earliest = present.find(({ segment }) => segment.date.kind === 'dated')?.segment
  const related = entry.related.map((id) => shieldEntry(compendium.byId.get(id)!, shield, names))
  return (
    <>
      <div className="entry-columns">
        <Story entry={entry}><Chunks entry={entry} names={names} /></Story>
        <div className="entry-side">
          {parent && (
            <section className="panel detail-card" aria-labelledby="variant-of">
              <h2 id="variant-of" className="cap">Variant of</h2>
              <RelatedList entries={[shieldEntry(parent, shield, names)]} />
            </section>
          )}
          <section className="panel detail-card" aria-labelledby="facts">
            <h2 id="facts" className="cap">Quick facts</h2>
            <dl className="entry-facts">
              <dt>Earliest on the timeline</dt>
              <dd>
                {earliest ? (
                  <><span className="mono">{formatSegmentDate(earliest.date)}</span>, {watchableName(earliest)}</>
                ) : (
                  'No dated part entered'
                )}
              </dd>
              {entry.variants.length > 0 && <><dt>Variants</dt><dd className="mono">{entry.variants.length}</dd></>}
              <dt>Appears in</dt>
              <dd className="mono">{countLabel(present.length, 'part')}</dd>
              <dt>Source</dt>
              <dd><Source cite={entry} /></dd>
            </dl>
          </section>
          <SeeThem entry={entry} />
          {related.length > 0 && !isGlossary(entry) && (
            <section className="panel detail-card" aria-labelledby="related">
              <h2 id="related" className="cap">Related</h2>
              <RelatedList entries={related} />
            </section>
          )}
        </div>
      </div>
      {entry.type !== 'character' && entry.variants.length > 0 && (
        <section className="detail-section" aria-labelledby="versions">
          <h2 id="versions" className="disp section-title">Versions of it</h2>
          <Variants entry={entry} raw={raw} names={names} appearances={appearances} />
        </section>
      )}
      {related.length > 0 && isGlossary(entry) && (
        <section className="detail-section" aria-labelledby="related">
          <h2 id="related" className="disp section-title">Related terms</h2>
          <ul className="related-cards">
            {related.map((one) => (
              <li key={one.id}>
                <Link to={hrefOf(one)} className="comp-card panel">
                  <EmblemMark of={one} size={56} />
                  <span className="comp-card-text"><b>{one.name}</b>{one.description && <span>{one.description}</span>}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

const RelatedList = ({ entries }: { entries: ShownEntry[] }) => (
  <ul className="related-list">
    {entries.map((entry) => (
      <li key={entry.id}><Link to={hrefOf(entry)}><EmblemMark of={entry} size={32} /> {entry.name}</Link></li>
    ))}
  </ul>
)

const SITES = { marvel: 'Marvel.com', wikipedia: 'Wikipedia', 'disney-plus': 'Disney+', other: 'Other site' } as const

/** Plain links. Nothing about the other page is fetched, so nothing from it can be shown. */
function SeeThem({ entry }: { entry: ShownEntry }) {
  return (
    <section className="panel detail-card" aria-labelledby="see">
      <h2 id="see" className="cap">{entry.type === 'character' ? 'See them' : 'See it'}</h2>
      {entry.links.length === 0 ? (
        <p className="muted">No links entered yet.</p>
      ) : (
        <>
          <ul className="see-them">
            {entry.links.map(({ kind, label, url }) => (
              <li key={url}>
                <a href={url} rel="noreferrer"><span><b>{SITES[kind]}</b> {label}</span> <span aria-hidden="true">↗</span></a>
              </li>
            ))}
          </ul>
          <p className="muted">These open other sites. Nothing from them is shown here, and they don’t hide spoilers.</p>
        </>
      )}
    </section>
  )
}
