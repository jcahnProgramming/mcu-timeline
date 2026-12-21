// Step 1: choose what goes in the list. Nothing is saved until it is built.
import { useId, useRef, useState, type ReactNode, type Ref } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import {
  choiceNames, choiceOf, conflictsIn, EVERYTHING, filterGroups, followAliases, hasOption, matching, matchingChips, nextChoice,
  readFilters, sameFilters, withChoice, withSeasons, type Filters, type Group, type GroupId, type Order,
} from '../checklist/filters.ts'
import { Fold } from '../components/Fold.tsx'
import { Meanings } from '../components/Meanings.tsx'
import { Conflicts } from '../checklist/Conflicts.tsx'
import { ExcludedNote } from '../checklist/ExcludedNote.tsx'
import { formatRuntime, inOrder, totalsOf, type Totals } from '../checklist/outline.ts'
import { savedFilters, setDraft, useSelection, useWatched } from '../checklist/store.ts'
import { MixedCheckbox } from '../checklist/Tick.tsx'
import { DatabaseResult, NotEnteredYet } from '../components/States.tsx'
import { loadCatalog, type Catalog, type Watchable } from '../data/queries.ts'
import { useCore } from '../data/useDatabase.ts'
import { ShieldedNote } from '../shield/Reveal.tsx'
import { LaneCode } from '../timeline/LaneCode.tsx'
import { laneStyle } from '../timeline/lanes.ts'
import { countLabel } from '../timeline/years.ts'
import { usePageTitle } from '../usePageTitle.ts'
import { useScreen } from '../useScreen.ts'
import './builder.css'

const CHOICE_NAMES = { in: 'included', out: 'excluded', any: 'any' } as const
const CHOICE_MARKS = { in: '✓', out: '✕', any: '+' } as const
const FIRST_UP = 5

export function BuilderPage() {
  usePageTitle('Build a list')
  return (
    <DatabaseResult state={useCore(loadCatalog)}>
      {(catalog) =>
        catalog.watchables.length === 0 ? (
          <NotEnteredYet as="h1">The database loaded, but there is nothing in it to build a list from.</NotEnteredYet>
        ) : (
          <Builder catalog={catalog} />
        )
      }
    </DatabaseResult>
  )
}

const titleCount = (items: Watchable[]) => new Set(items.map(({ titleId }) => titleId)).size

/** "Films excluded" said aloud needs the result too, because the totals are elsewhere on the page. */
const totalsLabel = ({ titles, episodes, runtime }: Totals) =>
  `${countLabel(titles, 'title')}, ${countLabel(episodes, 'episode')}, ${formatRuntime(runtime)}`

/** A heading over its options. On a phone the heading opens and closes them. */
function Section({ name, hint, summary, startOpen, children }: {
  name: string
  hint?: string
  /** What is chosen inside, for when it is closed. */
  summary: string
  startOpen: boolean
  children: ReactNode
}) {
  const id = useId()
  const phone = useScreen() === 'phone'
  const [open, setOpen] = useState(startOpen)
  return (
    <section className="panel builder-section" aria-labelledby={`${id}-name`}>
      {phone ? (
        <h2>
          <button type="button" className="builder-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
            <span id={`${id}-name`} className="disp">{name}</span>
            <span className="muted">{summary}</span>
            <span aria-hidden="true">{open ? '▾' : '▸'}</span>
          </button>
        </h2>
      ) : (
        <div className="builder-head ht">
          <h2 id={`${id}-name`} className="disp backed">{name}</h2>
          {hint && <span className="backed muted">{hint}</span>}
        </div>
      )}
      <div id={id} hidden={phone && !open}>
        {phone && hint && <p className="builder-hint muted">{hint[0]!.toUpperCase() + hint.slice(1)}.</p>}
        {children}
      </div>
    </section>
  )
}

function Chips({ group, filters, catalog, onChange }: {
  group: Group
  filters: Filters
  catalog: Catalog
  onChange: (group: GroupId, option: string, name: string) => void
}) {
  const choices = group.options.map(({ id }) => choiceOf(filters, group.id, id))
  const count = (choice: string) => choices.filter((one) => one === choice).length
  const summary = [count('in') > 0 && `${count('in')} in`, count('out') > 0 && `${count('out')} out`].filter(Boolean).join(' · ')
  return (
    <Section name={group.name} hint={group.hint} summary={summary || 'any'} startOpen={group.id !== 'universes'}>
      <div className="chips">
        {group.options.map(({ id, name }, i) => {
          const titles = titleCount(catalog.watchables.filter((item) => hasOption(item, group.id, id)))
          const choice = choices[i]!
          // A canon set left alone keeps its default: the MCU in, the others out, apart from what Marvel counts as MCU.
          const set = group.id === 'sets' ? catalog.canonSets.find((one) => one.id === id) : undefined
          const byDefault = set && choice === 'any' ? (set.on ? 'in to start with' : 'not added') : null
          return (
            <button
              key={id}
              type="button"
              className={`chip chip-${choice}`}
              // aria-pressed only knows pressed or not, so the name carries which of the three it is.
              aria-pressed={choice === 'in'}
              aria-label={`${name}, ${titles === 0 ? 'none entered yet' : countLabel(titles, 'title')}: ${byDefault ?? CHOICE_NAMES[choice]}`}
              onClick={() => onChange(group.id, id, name)}
            >
              <span aria-hidden="true">{CHOICE_MARKS[choice]}</span>
              <span className="chip-name">{name}{byDefault && <span className="chip-default"> · {byDefault}</span>}</span>
              <span className={titles === 0 ? 'chip-none' : 'mono'}>{titles === 0 ? 'none yet' : titles}</span>
            </button>
          )
        })}
      </div>
      {group.id === 'universes' && <Meanings terms={['universe']} universes={catalog.universes} />}
    </Section>
  )
}

type Show = { id: string; name: string; note: string | null; items: Watchable[]; seasons: { id: string; name: string; items: Watchable[] }[] }

/** Only what is in the data. A series' own note says what hasn't been entered. */
const showsIn = ({ watchables }: Catalog): Show[] =>
  [...Map.groupBy(watchables.filter(({ episode }) => episode), ({ titleId }) => titleId)]
    .map(([id, items]) => ({
      id,
      name: items[0]!.titleName,
      note: items[0]!.titleNote,
      items,
      seasons: [...Map.groupBy(items, ({ episode }) => episode!.seasonId)]
        .map(([seasonId, inSeason]) => ({ id: seasonId, name: inSeason[0]!.episode!.seasonName, items: inSeason }))
        .sort((a, b) => a.items[0]!.episode!.season - b.items[0]!.episode!.season),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'))

function ShowRow({ show, filters, leftOut, onSeasons }: {
  show: Show
  filters: Filters
  /** The chips above already leave out every episode, so its checkbox alone would mislead. */
  leftOut: boolean
  onSeasons: (seasonIds: string[], included: boolean, name: string) => void
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const included = show.seasons.filter((season) => !filters.skippedSeasons.includes(season.id))
  const state = included.length === show.seasons.length ? 'all' : included.length > 0 ? 'some' : 'none'
  const lanes = [...new Map(show.items.flatMap(({ universes }) => universes.map((u) => [laneStyle(u).code, laneStyle(u)] as const))).values()]
  return (
    <li className="show">
      <div className="show-summary">
        <button
          type="button" className="square-button" aria-expanded={open} aria-controls={open ? id : undefined}
          aria-label={`Seasons of ${show.name}`} onClick={() => setOpen(!open)}
        >
          <span aria-hidden="true">{open ? '▾' : '▸'}</span>
        </button>
        <div className="show-name">
          <b>{show.name}</b>
          {lanes.map((lane) => <LaneCode key={lane.code} lane={lane} />)}
          <span className="mono muted">
            {countLabel(show.seasons.length, 'season')} · {countLabel(show.items.length, 'episode')} entered
          </span>
          <ShieldedNote id={show.id} covers={show.items.map((item) => item.id)} of={show.name} note={show.note} />
          {leftOut && <p className="show-left-out">Left out by the filters above, whatever is ticked here.</p>}
        </div>
        <label className="check">
          <MixedCheckbox
            state={state}
            label={`Include ${show.name}`}
            onChange={(on) => onSeasons(show.seasons.map((season) => season.id), on, show.name)}
          />
          Include
        </label>
      </div>
      {open && (
        <div id={id} className="show-seasons" role="group" aria-label={`Seasons of ${show.name}`}>
          {show.seasons.map((season) => (
            <label key={season.id} className="check season-check">
              <input
                type="checkbox"
                checked={included.includes(season)}
                onChange={(event) => onSeasons([season.id], event.target.checked, `${show.name} ${season.name}`)}
              />
              {season.name} <span className="mono muted">{countLabel(season.items.length, 'episode')} entered</span>
            </label>
          ))}
        </div>
      )}
    </li>
  )
}

const ORDERS: { id: Order; name: string; about: string }[] = [
  {
    id: 'story',
    name: 'Story order',
    about: 'Follows each title’s place in the story, not its dates. A title that jumps around in time appears once.',
  },
  { id: 'release', name: 'Release order', about: 'By release date. Anything released on the same day follows story order.' },
]

/** Places to start from. Each is an ordinary set of filters, and fine-tuning goes on from there. */
const PRESETS: { id: string; name: string; about: string; filters: Filters }[] = [
  {
    id: 'studios', name: 'Marvel Studios', about: 'The main films, and the shows made for Disney+.',
    filters: { ...EVERYTHING, scopes: { 'marvel-studios': 'in' } },
  },
  { id: 'everything', name: 'Everything', about: 'Every universe and every kind of title.', filters: EVERYTHING },
  { id: 'films', name: 'Films only', about: 'No series, specials or shorts.', filters: { ...EVERYTHING, types: { film: 'in' } } },
  {
    id: 'main', name: 'The Sacred Timeline', about: 'Anything with a part set in the main universe.',
    filters: { ...EVERYTHING, universes: { 'universe-earth-616': 'in' } },
  },
]

/** A choice of one, drawn as a card. The radio button covers the card, so all of it can be pressed. */
function Card({ group, checked, name, about, extra, onChoose }: {
  group: string
  checked: boolean
  name: string
  about: string
  extra?: ReactNode
  onChoose: () => void
}) {
  return (
    <label className="pick">
      <input type="radio" name={group} checked={checked} onChange={onChoose} />
      <span className="pick-card">
        <b className="disp">{name}</b>
        <span>{about}</span>
        {extra}
      </span>
    </label>
  )
}

/** Stays at the bottom of the screen: what the list holds now, and the one thing to do next. */
function TotalsBar({ ref, totals, ticks, onBuild, onExplain }: {
  ref: Ref<HTMLElement>
  totals: Totals
  /** How many of them are watched already. */
  ticks: number
  onBuild: () => void
  onExplain: () => void
}) {
  const { titles, episodes, runtime } = totals
  return (
    <section ref={ref} className="panel-reg totals" aria-label="Totals" tabIndex={-1}>
      <p>
        <b className="mono">
          <span>{countLabel(titles, 'title')}</span> · <span>{countLabel(episodes, 'episode')}</span> · <span>{formatRuntime(runtime)}</span>
        </b>
        {ticks > 0 && <span className="muted">{ticks === 1 ? 'Your watched tick carries' : `Your ${ticks} watched ticks carry`} over.</span>}
      </p>
      {titles === 0 ? (
        <button type="button" className="bt" onClick={onExplain}>Nothing matches. See why</button>
      ) : (
        <button type="button" className="bt bt-primary" onClick={onBuild}>Build my checklist <span aria-hidden="true">→</span></button>
      )}
    </section>
  )
}

function Builder({ catalog }: { catalog: Catalog }) {
  const navigate = useNavigate()
  const sentHere = (useLocation().state as { from?: string } | null)?.from === 'checklist'
  const { selection, from } = useSelection()
  const { filters, unknown } = readFilters(selection, catalog)
  const totalsCard = useRef<HTMLElement>(null)
  const explanation = useRef<HTMLDivElement>(null)
  const [announcement, setAnnouncement] = useState('')

  const items = matching(catalog.watchables, filters, catalog.canonSets)
  const totals = totalsOf(items)
  const ordered = inOrder(items, filters.order)
  const { ids: watchedIds } = useWatched(catalog)
  const unplaced = items.filter(({ storyOrder }) => !storyOrder).length
  const isPreset = (preset: Filters) => sameFilters(filters, { ...preset, order: filters.order })
  const changes = choiceNames(selection, catalog)
  const letThrough = new Set(matchingChips(catalog.watchables, filters, catalog.canonSets).map(({ titleId }) => titleId))
  const shows = showsIn(catalog)
  const showsIncluded = shows.filter(({ id }) => items.some(({ titleId }) => titleId === id)).length

  /** Changes what is saved, ids this data doesn't know included, so building the list again doesn't drop them. */
  const change = (edit: (filters: Filters) => Filters, what: string) => {
    const next = edit(followAliases(selection, catalog))
    setDraft(next)
    setAnnouncement(`${what}. ${totalsLabel(totalsOf(matching(catalog.watchables, readFilters(next, catalog).filters, catalog.canonSets)))}.`)
  }
  const build = () => {
    savedFilters.update((saved) => ({ ...saved, list: selection }))
    void navigate('/checklist')
  }

  const noMatches = items.length === 0 && (
    <div ref={explanation} tabIndex={-1} className="builder-conflicts">
      <Conflicts
        catalog={catalog}
        conflicts={conflictsIn(catalog.watchables, filters, catalog.canonSets)}
        onChange={(edit, what) => {
          // The button pressed may be gone afterwards, and focus with it.
          totalsCard.current!.focus({ preventScroll: true })
          change(edit, what)
        }}
        onClear={() => {
          totalsCard.current!.focus({ preventScroll: true })
          change(({ order }) => ({ ...EVERYTHING, order }), 'All filters cleared')
        }}
      />
    </div>
  )

  return (
    <div className="page builder">
      <div>
        <h1 className="disp page-title">What do you want to watch?</h1>
        <p className="muted">
          Pick a starting point. You can change anything later, and nothing is saved until you build the list.
          {from === 'default' && <> You’re starting from your <Link to="/settings">default filters</Link>.</>}
          {from === 'list' && ' You’re starting from the list you built before.'}
        </p>
        {sentHere && (
          <p className="builder-sent" role="status">
            <b>You don’t have a checklist yet.</b> Choose what to include here, or leave it all in, then press “Build my checklist”.
          </p>
        )}
        {unknown.length > 0 && (
          <p className="muted">
            {countLabel(unknown.length, 'saved filter')} {unknown.length === 1 ? 'is' : 'are'} for something this data
            doesn’t have, so {unknown.length === 1 ? 'it has' : 'they have'} no effect here.
          </p>
        )}
      </div>
      <p className="sr" role="status">{announcement}</p>

      <fieldset className="picks">
        <legend className="cap">1 · Start from</legend>
        {PRESETS.map((preset) => {
          const { titles, runtime } = totalsOf(matching(catalog.watchables, preset.filters, catalog.canonSets))
          return (
            <Card
              key={preset.id} group="start" name={preset.name} about={preset.about} checked={isPreset(preset.filters)}
              extra={<span className="mono">{countLabel(titles, 'title')} · {formatRuntime(runtime)}</span>}
              onChoose={() => change(({ order }) => ({ ...preset.filters, order }), preset.name)}
            />
          )
        })}
      </fieldset>
      {!PRESETS.some((preset) => isPreset(preset.filters)) && (
        <p className="builder-mix"><b>Your own mix:</b> {changes.join(', ')}. Picking a card above starts over from it.</p>
      )}

      <fieldset className="picks picks-order">
        <legend className="cap">2 · Order</legend>
        {ORDERS.map(({ id, name, about }) => (
          <Card
            key={id} group="order" name={name} about={about} checked={filters.order === id}
            extra={id === 'story' && unplaced > 0 && (
              <b>{unplaced} {unplaced === 1 ? 'hasn’t been placed in the story yet and goes' : 'haven’t been placed in the story yet and go'} at the end.</b>
            )}
            onChoose={() => change((now) => ({ ...now, order: id }), name)}
          />
        ))}
      </fieldset>

      {noMatches}

      <Fold
        name="Fine-tune types, universes, shows and seasons" className="builder-tune"
        summary={changes.length === 0 ? 'optional · nothing changed' : `optional · ${changes.join(', ')}`}
      >
        <p className="muted">Include or exclude anything. With nothing included in a group, all of it counts.</p>
        {filterGroups(catalog).map((group) => (
          <Chips
            key={group.id}
            group={group}
            filters={filters}
            catalog={catalog}
            onChange={(groupId, option, name) => {
              const choice = nextChoice(choiceOf(filters, groupId, option))
              change((now) => withChoice(now, groupId, option, choice), `${name}: ${CHOICE_NAMES[choice]}`)
            }}
          />
        ))}
        <Section name="Shows & seasons" summary={`${showsIncluded === 0 ? 'None' : showsIncluded} of ${shows.length}`} startOpen={false}>
          {shows.length === 0 ? (
            <p className="show">No series has been entered yet.</p>
          ) : (
            <ul className="shows">
              {shows.map((show) => (
                <ShowRow
                  key={show.id}
                  show={show}
                  filters={filters}
                  leftOut={!letThrough.has(show.id)}
                  onSeasons={(ids, included, name) => {
                    change((now) => withSeasons(now, ids, included), `${name}: ${included ? 'included' : 'left out'}`)
                  }}
                />
              ))}
            </ul>
          )}
        </Section>
      </Fold>

      {items.length > 0 && (
        <Fold name="What comes first" summary={`The first ${Math.min(FIRST_UP, ordered.length)} in this order`} className="first-up">
          <ol>
            {ordered.slice(0, FIRST_UP).map((item) => (
              <li key={item.id}>
                <span className="mono muted">{item.releaseDate.slice(0, 4)}</span>
                <div>
                  <b>{item.episode ? `${item.titleName} S${item.episode.season} E${item.episode.number}` : item.name}</b>
                  <ExcludedNote items={[item]} filters={filters} />
                </div>
              </li>
            ))}
          </ol>
          <p className="muted">The years are release years.</p>
        </Fold>
      )}

      <TotalsBar
        ref={totalsCard}
        totals={totals}
        ticks={items.filter(({ id }) => watchedIds.has(id)).length}
        onBuild={build}
        onExplain={() => {
          explanation.current!.focus({ preventScroll: true })
          explanation.current!.scrollIntoView({ block: 'start' })
        }}
      />
    </div>
  )
}
