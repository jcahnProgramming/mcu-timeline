// The Timeline tab of a Compendium entry. Calm first: one version on one row. Other rows, the types shown and the order are
// behind buttons.
import { useMemo, useRef, useState } from 'react'
import { TYPE_NAMES } from '../compendium/appearances.ts'
import { EmblemMark } from '../compendium/EmblemMark.tsx'
import { Meanings } from '../components/Meanings.tsx'
import { PopPanel } from '../components/PopPanel.tsx'
import { CustodyUnknown, DatabaseResult, NotEnteredYet } from '../components/States.tsx'
import type { EntryDetails } from '../data/files.ts'
import { loadCatalog, type AppearanceType, type Compendium, type Entry, type FullEntry, type Segment } from '../data/queries.ts'
import { useCore } from '../data/useDatabase.ts'
import { watchableName } from '../shield/shield.ts'
import { useShield } from '../shield/ShieldProvider.tsx'
import { countLabel } from '../timeline/years.ts'
import { useScreen } from '../useScreen.ts'
import { erasWith, firstYearOf, fitScale, plainScale, wholeScale, type Scale } from './axis.ts'
import { Details } from './Details.tsx'
import { EntityPlot, type Title } from './EntityPlot.tsx'
import { KeyRow } from './Key.tsx'
import { Shape } from './marks.tsx'
import { buildTimeline, busyStretches, isDated, typesIn, type EntityTimeline as Model, type Extra, type Item, type Row } from './model.ts'
import { MOST_COLUMNS, Spine } from './Spine.tsx'
import type { SpanLook, TagKind } from './words.ts'
import './entity.css'

/** As on the home page. */
const FIRST_YEAR = -5000
const MAIN_TYPES: AppearanceType[] = ['lead', 'supporting']

export function EntityTimeline({ entry, compendium, segments, details }: {
  entry: FullEntry
  compendium: Compendium
  segments: Segment[]
  /** The entry's file, with what happens to it. */
  details: EntryDetails
}) {
  const state = useCore(loadCatalog)
  const { shield } = useShield()
  return (
    <DatabaseResult state={state} as="h3">
      {({ watchables, universes }) => {
        const model = buildTimeline(entry, { compendium, lives: details.lives, cast: details.cast, segments, watchables, universes, shield })
        const all = [...model.rows, ...model.extras.flatMap(({ rows }) => rows)]
        if (all.every(({ items }) => items.length === 0)) {
          return <NotEnteredYet as="h3">Nobody has tagged {entry.name} in any part of a title yet, so there is nothing to put on a timeline.</NotEnteredYet>
        }
        return <View entry={entry} model={model} />
      }}
    </DatabaseResult>
  )
}

function View({ entry, model }: { entry: Entry; model: Model }) {
  const screen = useScreen()
  const phone = screen === 'phone'
  const frame = useRef<HTMLDivElement>(null)
  const [extras, setExtras] = useState<ReadonlySet<Extra['id']>>(new Set())
  const [dropped, setDropped] = useState<ReadonlySet<string>>(new Set())
  const [hiddenTypes, setHiddenTypes] = useState<ReadonlySet<AppearanceType>>(new Set())
  const [scaleId, setScaleId] = useState<string | null>(null)
  const [byRelease, setByRelease] = useState(false)
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [typesOpen, setTypesOpen] = useState(false)
  const [rowsOpen, setRowsOpen] = useState(false)

  const everyRow = [...model.rows, ...model.extras.flatMap(({ rows }) => rows)]
  const others = model.extras.find(({ id }) => id === 'others')
  const chosen = [
    ...model.rows,
    ...model.extras.filter(({ id }) => extras.has(id)).flatMap(({ rows }) => rows.filter(({ key }) => !dropped.has(key))),
  ]
  const ofMarks = model.rows[0]!.kind === 'marks'
  const shownRows = chosen.map((row) =>
    row.kind === 'marks' && hiddenTypes.size > 0 ? { ...row, items: row.items.filter(({ shape }) => shape === null || shape === 'told' || !hiddenTypes.has(shape)) } : row)
  const rows = phone ? [...shownRows.filter(({ kind }) => kind === 'marks').slice(0, MOST_COLUMNS), ...shownRows.filter(({ kind }) => kind === 'band')] : shownRows
  const types = typesIn(chosen)

  const datedIn = (all: Row[]) => all.flatMap(({ items }) => items.flatMap(({ part }) => (part ? [part] : [])))
  // The ends of the whole axis don't move when one more row is shown.
  const dated = datedIn(everyRow)
  const present = new Date().getFullYear()
  const start = firstYearOf(dated, FIRST_YEAR)
  const end = Math.max(present + 1, ...dated.map(({ to }) => Math.ceil(to)))
  const eras = erasWith(datedIn(chosen), start, end)
  const choices: { id: string; name: string; count: number | null; scale: () => Scale | null }[] = [
    ...(ofMarks ? [] : [{ id: 'fit', name: 'Fit to its story', count: null, scale: () => fitScale(busyStretches(chosen)) }]),
    { id: 'whole', name: ofMarks && entry.type === 'character' ? 'Whole life' : 'Whole axis', count: ofMarks ? datedIn(chosen).length : null, scale: () => wholeScale(start, end) },
    ...(datedIn(chosen).length > 1 ? eras.map((era) => ({ id: era.shortName, name: era.shortName, count: ofMarks ? era.count : null, scale: () => plainScale(era.from, era.to, era.name) })) : []),
  ]
  const picked = choices.find(({ id }) => id === scaleId) ?? choices[0]!
  const anyDated = rows.some(({ items }) => items.some(({ when }) => isDated(when)))
  const scale = useMemo(() => (anyDated ? picked.scale() : null), [model, picked.id, anyDated, extras, dropped])

  const titles = useMemo(() => releaseOrder(everyRow), [model])
  const release = byRelease && titles.length > 1 && ofMarks ? titles : null

  const order = rows.map((row) => row.items)
  const at = order.findIndex((items) => items.some(({ key }) => key === openKey))
  const open = at < 0 ? null : { row: rows[at]!, item: order[at]!.find(({ key }) => key === openKey)! }
  const step = (direction: -1 | 1) => {
    const items = order[at]!
    const next = items[items.indexOf(open!.item) + direction]
    if (next) setOpenKey(next.key)
  }
  const pick = (id: string) => {
    setScaleId(id)
    setOpenKey(null)
  }
  const toggle = (id: Extra['id']) => {
    const next = new Set(extras)
    if (!next.delete(id)) next.add(id)
    setExtras(next)
    setDropped(new Set())
    setOpenKey(null)
  }

  const used = rows.flatMap(({ items }) => items)
  const tags = [...new Set(used.flatMap((item) => item.tags.map(({ kind }) => kind)))] as TagKind[]
  const spans = [...new Set(used.flatMap(({ span }) => (span ? [span] : [])))] as SpanLook[]

  return (
    <section className={`ent ent-${screen}`} aria-labelledby="timeline">
      <h2 id="timeline" className="sr">Timeline of {model.rows[0]!.entry.hidden ? 'a variant' : entry.name}</h2>
      {model.custodyUnknown && <CustodyUnknown name={entry.name} />}
      <div className="ent-tools">
        {release || choices.length < 2 || phone && !ofMarks ? null : (
          <div className="ent-seg" role="group" aria-label="Years shown">
            {!phone && choices.map(({ id, name, count }) => (
              <button key={id} type="button" aria-pressed={picked.id === id} onClick={() => pick(id)}>
                {name} {count !== null && <span className="mono">{count}</span>}
              </button>
            ))}
          </div>
        )}
        <div className="ent-tools-end">
          {phone && others && others.rows[0]?.kind === 'marks' ? (
            <PopPanel name="Variants" open={rowsOpen} onOpen={setRowsOpen} button={<>{rows.filter(({ kind }) => kind === 'marks').length} of {others.rows.length + 1} variants <span aria-hidden="true">▾</span></>}>
              <VariantChecks main={model.rows[0]!} rows={others.rows} shown={new Set(rows.map(({ key }) => key))} onChange={(keys) => {
                setExtras(new Set([...extras, 'others']))
                setDropped(new Set(others.rows.map(({ key }) => key).filter((key) => !keys.has(key))))
                setOpenKey(null)
              }} />
            </PopPanel>
          ) : null}
          {model.extras.filter(({ id }) => !(phone && id === 'others' && others!.rows[0]?.kind === 'marks')).map(({ id, label, rows: inside }) => (
            <button key={id} type="button" className="tool" aria-expanded={extras.has(id)} onClick={() => toggle(id)}>
              {extras.has(id) ? <>Hide {label}</> : <>+ Show {label}{inside.length > 1 || id === 'others' ? <> <span className="mono">{inside.length}</span></> : null}</>}
            </button>
          ))}
          {types.length > 1 && (
            <PopPanel
              name="Show parts played" open={typesOpen} onOpen={setTypesOpen}
              button={<>Types: {hiddenTypes.size === 0 ? 'All' : `${types.filter(({ type }) => !hiddenTypes.has(type)).length} of ${types.length}`} <span aria-hidden="true">▾</span></>}
            >
              <div className="ent-types">
                {types.map(({ type, count }) => (
                  <label key={type}>
                    <input
                      type="checkbox" checked={!hiddenTypes.has(type)}
                      onChange={() => {
                        const next = new Set(hiddenTypes)
                        if (!next.delete(type)) next.add(type)
                        setHiddenTypes(next)
                        setOpenKey(null)
                      }}
                    />
                    <Shape type={type} /> <span>{TYPE_NAMES[type]}</span> <span className="mono">{count}</span>
                  </label>
                ))}
                <div className="ent-types-foot">
                  <button type="button" className="bt" onClick={() => setHiddenTypes(new Set(types.map(({ type }) => type).filter((type) => !MAIN_TYPES.includes(type))))}>Main parts only</button>
                  <button type="button" className="bt" onClick={() => setHiddenTypes(new Set())}>Show all</button>
                </div>
              </div>
            </PopPanel>
          )}
          {ofMarks && titles.length > 1 && (
            <div className="ent-seg" role="group" aria-label="Order">
              <button type="button" aria-pressed={!release} onClick={() => setByRelease(false)}>In-universe</button>
              <button type="button" aria-pressed={release !== null} onClick={() => { setByRelease(true); setOpenKey(null) }}>Release</button>
            </div>
          )}
        </div>
      </div>
      {!phone && others && others.rows[0]?.kind === 'marks' && extras.has('others') && (
        <ul className="ent-chips-row" aria-label="Variants shown">
          {others.rows.filter(({ key, entry: of }) => !dropped.has(key) && !of.hidden).map(({ key, name, entry: of }) => (
            <li key={key}>
              <button
                type="button" className="tool" aria-label={`Hide ${name}`}
                onClick={(event) => {
                  const next = (event.currentTarget.closest('li')!.nextElementSibling ?? event.currentTarget.closest('li')!.previousElementSibling)?.querySelector('button')
                  setDropped(new Set([...dropped, key]))
                  next?.focus()
                }}
              >
                <EmblemMark of={of} size={26} /> {name} <span aria-hidden="true">✕</span>
              </button>
            </li>
          ))}
          {others.rows.some(({ entry: of }) => of.hidden) && <li className="ent-foot">{countLabel(others.rows.filter(({ entry: of }) => of.hidden).length, 'variant')} from titles you haven’t ticked yet</li>}
        </ul>
      )}
      <p className="sr" role="status">{countLabel(rows.length, 'row')}</p>
      {used.length === 0 ? (
        <p className="ent-foot">None of the parts played that are left on are here. Turn more on under Types.</p>
      ) : phone ? (
        <>
          <Spine rows={rows} links={model.links} release={release} openKey={open ? openKey : null} onOpen={setOpenKey} />
          {open && <Details item={open.item} row={open.row} sheet anchor={() => null} frame={frame} onStep={step} onClose={() => setOpenKey(null)} />}
        </>
      ) : (
        <EntityPlot
          rows={rows} links={model.links} heading={model.heading} scale={release ? null : scale} release={release} narrow={screen === 'tablet'}
          openKey={open ? openKey : null} onOpen={setOpenKey} frame={frame}
          onFit={(key) => {
            setScaleId(ofMarks ? scaleId : 'fit')
            setOpenKey(key)
          }}
        >
          {open && (
            <Details
              item={open.item} row={open.row} sheet={screen === 'tablet'} frame={frame} onStep={step} onClose={() => setOpenKey(null)}
              anchor={() => frame.current!.querySelector('[data-open]')}
            />
          )}
        </EntityPlot>
      )}
      <KeyRow shapes={typesIn(rows).map(({ type }) => type)} tags={tags} spans={spans} of={entry.type} hidden={used.some(({ hidden, span }) => hidden && span === null)} told={used.some(({ shape }) => shape === 'told')} />
      <Foot entry={entry} model={model} shown={extras} />
      <Meanings terms={['segment', 'variant', 'universe', 'lane', 'approximate', 'outside-time', 'undated', 'unchecked']} />
    </section>
  )
}

function VariantChecks({ main, rows, shown, onChange }: { main: Row; rows: Row[]; shown: ReadonlySet<string>; onChange: (keys: Set<string>) => void }) {
  const chosen = new Set(rows.map(({ key }) => key).filter((key) => shown.has(key)))
  const full = chosen.size >= MOST_COLUMNS - 1
  return (
    <div className="ent-types">
      <p className="muted">{main.name}, and up to {MOST_COLUMNS - 1} more at a time.</p>
      {rows.map(({ key, name, entry }) => (
        <label key={key}>
          <input
            type="checkbox" checked={chosen.has(key)} disabled={full && !chosen.has(key)}
            onChange={() => {
              const next = new Set(chosen)
              if (!next.delete(key)) next.add(key)
              onChange(next)
            }}
          />
          <EmblemMark of={entry} size={28} /> <span>{name}</span>
        </label>
      ))}
    </div>
  )
}

function Foot({ entry, model, shown }: { entry: Entry; model: Model; shown: ReadonlySet<string> }) {
  const others = model.extras.find(({ id }) => id === 'others')
  const lines = [
    others && !shown.has('others') && `Showing the main version only. ${countLabel(others.rows.length, 'other')} can be added.`,
    model.rows[0]!.kind === 'band' && entry.type === 'item' && 'The band is who had it, and each tag is how it changed hands. Where no title entered so far says, it is left unknown.',
    model.rows[0]!.kind === 'band' && entry.type !== 'item' && 'Each band covers the parts we know of. The years between are unknown, unless a part says nothing changed, or that they had vanished.',
    model.noCustody && 'Nobody has entered who had it yet.',
    model.unnamed > 0 && `${model.unnamed} more can’t be named until you tick the titles they are in.`,
  ].filter(Boolean)
  return lines.length > 0 && <p className="ent-foot">{lines.join(' ')}</p>
}

/** Every title the entry is in, once, in the order they came out. */
function releaseOrder(rows: Row[]): Title[] {
  const titles = new Map<string, Title>()
  for (const { segment, premiere } of rows.flatMap(({ items }) => items) as Item[]) {
    if (segment) titles.set(segment.watchableId, { id: segment.watchableId, name: watchableName(segment), released: premiere })
  }
  return [...titles.values()].sort((a, b) => a.released.localeCompare(b.released))
}
