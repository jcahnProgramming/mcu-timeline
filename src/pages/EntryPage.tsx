// One Compendium entry: a character, item, group, concept or place in the story, or a variant with a page of its own.
import { useEffect, useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router'
import type { Core } from '../data/files.ts'
import { appearancesOf, isThere, type ShownAppearance } from '../compendium/appearances.ts'
import { EmblemMark } from '../compendium/EmblemMark.tsx'
import { SECTIONS, sectionOf, typeName, TypeIcon } from '../compendium/kinds.tsx'
import { hrefOf, lanesOf } from '../compendium/links.ts'
import { designationText } from '../data/names.ts'
import { CanonBadges, canonNamesOf, placesOf, type CanonNames } from '../compendium/canon.tsx'
import { Picture } from '../compendium/Picture.tsx'
import { closest } from '../compendium/search.ts'
import { Story } from '../compendium/Story.tsx'
import { Variants } from '../compendium/Variants.tsx'
import { late, whenIdle } from '../components/Chunk.tsx'
import { Fold } from '../components/Fold.tsx'
import { Meanings } from '../components/Meanings.tsx'
import { Modal } from '../components/Modal.tsx'
import { PageTabs, useTab } from '../components/PageTabs.tsx'
import { Source } from '../components/Source.tsx'
import { NoSuchEntry, NothingToPlace } from '../components/States.tsx'
import { formatSegmentDate } from '../data/formatDate.ts'
import type { EntryDetails } from '../data/files.ts'
import { findEntry, listSegments, type Compendium, type Entry, type Found, type FullEntry, type Segment } from '../data/queries.ts'
import { both, itself, useCompendium, useCore, useEntryDetails } from '../data/useDatabase.ts'
import { DatabaseResult } from '../components/States.tsx'
import {
  hiddenIn, hidesEntry, hidesSegment, introducedName, listable, shieldEntry, shieldFullEntry, watchableName, type ShownEntry, type ShownFullEntry,
} from '../shield/shield.ts'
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

type Source = [Core, Compendium]
const find = ([core, compendium]: Source, id: string) => findEntry(core, compendium, id)
const load = ([core, compendium]: Source, { id }: Found) => ({
  entry: compendium.byId.get(id)!, compendium, segments: listSegments(core), canon: canonNamesOf(core),
})
type Loaded = ReturnType<typeof load>

const { Late: EntityTimeline, fetchEarly: fetchTimeline } = late(async () => (await import('../entity/EntityTimeline.tsx')).EntityTimeline)

const isGlossary = ({ type }: Pick<Entry, 'type'>) => type === 'concept' || type === 'place'

export function EntryPage() {
  useEffect(() => {
    return whenIdle(fetchTimeline)
  }, [])
  // A splat, because a variant's id contains a slash: character-deadpool/dogpool.
  const { '*': id = '' } = useParams()
  const { shield } = useShield()
  return (
    <DetailPage
      id={id} source={both(useCore(itself), useCompendium())} find={find} load={load} what="Compendium entry"
      name={({ entry, compendium }) => {
        // A variant of an entry whose name is a secret would give that away in the tab's title too.
        const owner = entry.parentId === null ? entry : compendium.byId.get(entry.parentId)!
        return shieldEntry(hidesEntry(shield, owner) ? owner : entry, shield, compendium.watchableNames).name
      }}
      notFound={<NotFound id={id} />}
    >
      {(loaded) => <EntryView key={loaded.entry.id} {...loaded} />}
    </DetailPage>
  )
}

function NotFound({ id }: { id: string }) {
  const { shield } = useShield()
  const state = useCompendium()
  const entries = state.status === 'ready' ? listable(state.data.entries, shield).map((entry) => shieldEntry(entry, shield, state.data.watchableNames)) : []
  const wanted = id.replace(/^(character|item|group|concept|story-place)-/, '')
  return <NoSuchEntry id={id}><Closest entries={closest(entries, wanted)} /></NoSuchEntry>
}

function EntryView({ entry, compendium, segments, canon }: Loaded) {
  const { shield } = useShield()
  const names = compendium.watchableNames
  // Only a promoted variant has a page. The others are a card on their entry's.
  if (entry.parentId !== null && !entry.promoted) return <Navigate replace to={hrefOf({ ...entry, hidden: false })} />

  const shown = shieldEntry(entry, shield, names)
  const parent = entry.parentId === null ? null : compendium.byId.get(entry.parentId)!
  const secret = parent === null ? entry : hidesEntry(shield, parent) ? parent : null
  if (secret && hidesEntry(shield, secret)) {
    return <HiddenEntry entry={shieldEntry(secret, shield, names)} unlocks={introducedName(names, secret.introducedBy)} />
  }
  if (shown.hidden) return <HiddenVariant entry={shown} parent={parent!} unlocks={introducedName(names, entry.introducedBy)} />

  return <ShownEntryView key={entry.id} entry={entry} shown={shown} parent={parent} compendium={compendium} segments={segments} canon={canon} />
}

function ShownEntryView({ entry, shown, parent, compendium, segments, canon }: {
  entry: Entry
  shown: ShownEntry
  parent: Entry | null
  compendium: Compendium
  segments: Segment[]
  canon: CanonNames
}) {
  const names = compendium.watchableNames
  const section = sectionOf(entry.type)
  // The rest is in the entry's own file. Until it is here, the top of the page is.
  const details = useEntryDetails(compendium, entry.id)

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
          <div className="entry-emblem ht"><EmblemMark of={shown} size={104} /></div>
        )}
        <RevealArea className="entry-intro">
          <p className="comp-type cap"><TypeIcon of={shown} size={18} /> {typeName(shown)}</p>
          <CanonBadges places={placesOf(shown, canon)} names={canon} most={4} />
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
          {parent && <p><Link to={`/compendium/${parent.id}?tab=variants`}>← Variant of {parent.name} · all variants</Link></p>}
        </RevealArea>
      </header>

      <DatabaseResult state={details} as="h2" shape="entries" what="the rest of this entry">
        {(loaded) => <EntryBody details={loaded} id={entry.id} parent={parent} compendium={compendium} segments={segments} canon={canon} />}
      </DatabaseResult>
    </div>
  )
}

function EntryBody({ details, id, parent, compendium, segments, canon }: {
  canon: CanonNames
  details: EntryDetails
  id: string
  parent: Entry | null
  compendium: Compendium
  segments: Segment[]
}) {
  const { shield } = useShield()
  const names = compendium.watchableNames
  const entry = details.byId.get(id)!
  const shown = shieldFullEntry(entry, shield, names)
  const all = appearancesOf(shown, segments, shield)
  const present = all.filter(({ type }) => isThere(type))
  const hasVariantsTab = entry.type === 'character' && entry.variants.length > 0
  // A concept nothing is set in has no place in time. Anyone else who is in nothing yet is an open task, and the tab says so.
  const hasTimeline = entry.type !== 'concept' || all.length > 0
  const [params] = useSearchParams()
  const tabs = [
    { id: 'overview', name: 'Overview', count: null },
    ...(hasTimeline ? [{ id: 'timeline', name: 'Timeline', count: null }] : []),
    ...(hasVariantsTab ? [{ id: 'variants', name: 'Variants', count: entry.variants.length }] : []),
    { id: 'appearances', name: 'Appearances', count: present.length },
  ]
  const tab = useTab(tabs)

  return (
    <PageTabs of={shown.name} tabs={tabs} tab={tab} actions={<RevealAll entry={entry} appearances={all} name={shown.name} />}>
      {!hasTimeline && params.get('tab') === 'timeline' && <NothingToPlace name={shown.name} to={`/compendium/${entry.id}`} />}
      {tab === 'timeline' && <EntityTimeline key={entry.id} entry={entry} compendium={compendium} segments={segments} details={details} />}
      {tab === 'overview' && (hasTimeline || params.get('tab') !== 'timeline') && <Overview entry={shown} raw={entry} parent={parent} compendium={compendium} appearances={all} canon={canon} />}
      {tab === 'variants' && (
        <>
          <Variants entry={shown} raw={entry} names={names} appearances={all} canon={canon} />
          <Meanings terms={['variant', 'universe', 'canon-set', 'designation', 'segment']} />
        </>
      )}
      {tab === 'appearances' && <EntryAppearances entry={shown} appearances={all} />}
    </PageTabs>
  )
}

/**
 * A page reached by its address before any title that brings this entry in is watched. Nothing here says what it is called or
 * what it is: only the title to watch, and a way to reveal it.
 */
function HiddenEntry({ entry, unlocks }: { entry: ShownEntry; unlocks: string }) {
  return (
    <RevealArea className="page compendium">
      <section className="panel-reg entry-head">
        <div className="entry-emblem ht"><EmblemMark of={entry} size={160} /></div>
        <div className="entry-intro">
          <h1 className="disp">{entry.name}</h1>
          <p>This page is about something in {unlocks}. Even its name would give something away.</p>
          <Reveal id={entry.id} what="Entry" of="this page" unlocks={unlocks} />
          <p><Link to="/compendium">← Compendium</Link></p>
        </div>
      </section>
    </RevealArea>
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

function RevealAll({ entry, appearances, name }: { entry: FullEntry; appearances: ShownAppearance[]; name: string }) {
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

function Overview({ entry, raw, parent, compendium, appearances, canon }: {
  canon: CanonNames
  entry: ShownFullEntry
  raw: FullEntry
  parent: Entry | null
  compendium: Compendium
  appearances: ShownAppearance[]
}) {
  const { shield } = useShield()
  const names = compendium.watchableNames
  const present = appearances.filter(({ type }) => isThere(type))
  const earliest = present.find(({ segment }) => segment.date.kind === 'dated')?.segment
  const related = listable(entry.related.map((id) => compendium.byId.get(id)!), shield).map((one) => shieldEntry(one, shield, names))
  const lanes = lanesOf(entry)
  return (
    <>
      <div className="entry-read">
        <Story entry={entry} names={names} />
        <div className="entry-folds">
          <Fold name="Quick facts">
            <dl className="entry-facts">
              {entry.aliases.length > 0 && <><dt>Also called</dt><dd>{entry.aliases.join(', ')}</dd></>}
              {entry.playedBy && <><dt>Played by</dt><dd>{entry.playedBy}</dd></>}
              {lanes.length > 0 && (
                <>
                  <dt>{lanes.length === 1 ? 'Universe' : 'Universes'}</dt>
                  <dd>
                    <ul className="badges">
                      {lanes.map((universe) => {
                        const number = designationText(canon.universeById.get(universe.id) ?? { designation: null })
                        return <li key={universe.id}><LaneCode lane={laneStyle(universe)} /> {universe.name}{number && <span className="mono"> · {number}</span>}</li>
                      })}
                    </ul>
                  </dd>
                </>
              )}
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
          </Fold>
          <SeeThem entry={entry} />
          {parent && <Fold name="Variant of" summary={parent.name}><RelatedList entries={[shieldEntry(parent, shield, names)]} /></Fold>}
          {related.length > 0 && !isGlossary(entry) && (
            <Fold name="Related" summary={countLabel(related.length, 'entry', 'entries')}><RelatedList entries={related} /></Fold>
          )}
        </div>
      </div>
      {entry.type !== 'character' && entry.variants.length > 0 && (
        <section className="detail-section" aria-labelledby="versions">
          <h2 id="versions" className="disp section-title">Versions of it</h2>
          <Variants entry={entry} raw={raw} names={names} appearances={appearances} canon={canon} />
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
function SeeThem({ entry }: { entry: ShownFullEntry }) {
  return (
    <Fold
      name={entry.type === 'character' ? 'See them elsewhere' : 'See it elsewhere'}
      summary={entry.links.length === 0 ? 'No links yet' : countLabel(entry.links.length, 'link')}
    >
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
    </Fold>
  )
}
