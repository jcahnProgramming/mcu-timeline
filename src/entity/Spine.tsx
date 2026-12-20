// The same timeline on a phone: years down the page. Marks get a column for each version, and bands stand upright.
import { rem } from '../size.ts'
import { useEffect, useRef, type KeyboardEvent } from 'react'
import { EmblemMark } from '../compendium/EmblemMark.tsx'
import { Fold } from '../components/Fold.tsx'
import { laneColour } from '../timeline/LaneCode.tsx'
import { countLabel } from '../timeline/years.ts'
import { describe } from './describe.ts'
import type { Title } from './EntityPlot.tsx'
import { Shape, SpanFace, TagMark } from './marks.tsx'
import { isDated, LINK_NAMES, whenText, type Item, type Link, type Row } from './model.ts'

/** More than this and nobody could read the words under the shapes. */
export const MOST_COLUMNS = 3

type Open = { openKey: string | null; onOpen: (key: string | null) => void }

export function Spine({ rows, links, release, openKey, onOpen }: { rows: Row[]; links: Link[]; release: Title[] | null } & Open) {
  const root = useRef<HTMLDivElement>(null)
  const marks = rows.filter(({ kind }) => kind === 'marks')
  const bands = rows.filter(({ kind }) => kind === 'band')
  // Closing the sheet goes back to what it was about.
  const before = useRef(openKey)
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  useEffect(() => {
    const was = before.current
    before.current = openKey
    if (was && !openKey && (document.activeElement === document.body || document.activeElement?.closest('.ent-details'))) buttons.current.get(was)?.focus()
  }, [openKey])
  const hold = (key: string) => (element: HTMLButtonElement | null) => {
    if (element) buttons.current.set(key, element)
    else buttons.current.delete(key)
  }
  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1, ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (!step || event.altKey || event.ctrlKey || event.metaKey) return
    const all = [...root.current!.querySelectorAll<HTMLButtonElement>('.ent-spot')]
    const i = all.indexOf(event.target as HTMLButtonElement)
    if (i < 0) return
    event.preventDefault()
    all[i + step]?.focus()
  }
  return (
    <div ref={root} className="ent-down" onKeyDown={onKeyDown}>
      {marks.length > 0 && <Columns rows={marks} links={links} release={release} openKey={openKey} onOpen={onOpen} hold={hold} />}
      {bands.map((row, i) =>
        i === 0 ? (
          <section key={row.key} className="panel ent-upright">
            <h3><EmblemMark of={row.entry} size={40} /><span>{row.name}<span className="ent-about">{row.about}</span></span></h3>
            <Upright row={row} openKey={openKey} onOpen={onOpen} hold={hold} />
          </section>
        ) : (
          <Fold
            key={row.key} as="h3" className="ent-upright-fold" name={<><EmblemMark of={row.entry} size={32} /> {row.name}</>}
            summary={countLabel(new Set(row.items.flatMap(({ segment }) => (segment ? [segment.id] : []))).size, 'part')}
          >
            <Upright row={row} openKey={openKey} onOpen={onOpen} hold={hold} />
          </Fold>
        ))}
    </div>
  )
}

type Held = Open & { hold: (key: string) => (element: HTMLButtonElement | null) => void }

function Columns({ rows, links, release, openKey, onOpen, hold }: { rows: Row[]; links: Link[]; release: Title[] | null } & Held) {
  type Cell = { item: Item; column: number }
  const cells = rows.flatMap((row, column) => row.items.map((item): Cell => ({ item, column })))
  const dated = cells.filter(({ item }) => isDated(item.when))
  const without = cells.filter(({ item }) => !isDated(item.when))
  const order = (item: Item) => (isDated(item.when) ? item.when.from : 0)
  const groups = release
    ? release.map(({ id, name, released }) => ({ key: id, name, year: released.slice(0, 4), cells: cells.filter(({ item }) => item.segment!.watchableId === id) }))
    : [...Map.groupBy(dated.toSorted((a, b) => order(a.item) - order(b.item)), ({ item }) => item.segment!.id)]
        .map(([key, inside]) => ({ key, name: null, year: whenText(inside[0]!.item.when), cells: inside }))
  const columns = { gridTemplateColumns: `${rem(96)} repeat(${rows.length}, minmax(0, 1fr))` }
  const spot = ({ item, column }: Cell) => (
    <button
      key={item.key} ref={hold(item.key)} type="button" className="ent-spot" aria-haspopup="dialog" aria-expanded={openKey === item.key}
      aria-label={`${rows.length > 1 ? `${rows[column]!.name}: ` : ''}${describe(item)}`}
      data-open={openKey === item.key || undefined} style={laneColour(item.lane.token)}
      onClick={() => onOpen(openKey === item.key ? null : item.key)}
    >
      <Shape type={item.shape} />
      <span>{item.label}</span>
    </button>
  )
  return (
    <section className="panel ent-spine" aria-label="Years, from the earliest">
      {rows.length > 1 && (
        <div className="ent-spine-head" style={columns}>
          <span />
          {rows.map((row) => <span key={row.key}><EmblemMark of={row.entry} size={36} /><b>{row.name}</b></span>)}
        </div>
      )}
      <ol>
        {groups.filter((group) => group.cells.length > 0).map(({ key, name, year, cells: inside }) => {
          const tags = [...new Set(inside.flatMap(({ item }) => item.tags.map(({ kind }) => kind)))]
          const met = release ? [] : links.filter((link) => isDated(link.when) && isDated(inside[0]!.item.when) && link.when.from === inside[0]!.item.when.from && !link.hidden)
          return (
            <li key={key} style={columns}>
              <div className="ent-spine-year">
                <span className="mono">{year}</span>
                {name && <span className="sr">{name}</span>}
                {tags.map((kind) => <TagMark key={kind} kind={kind} />)}
              </div>
              {rows.map((row, column) => <div key={row.key}>{inside.filter((cell) => cell.column === column).map(spot)}</div>)}
              {met.length > 0 && <span className="ent-spine-met">{[...new Set(met.map(({ kind }) => LINK_NAMES[kind]))].join(' · ')}</span>}
            </li>
          )
        })}
      </ol>
      {!release && without.length > 0 && (
        <div className="ent-spine-none">
          <p><b className="cap">No year</b> <span className="muted">outside time · unknown</span></p>
          <div style={columns}>
            <span />
            {rows.map((row, column) => (
              <div key={row.key}>
                {without.filter((cell) => cell.column === column).map((cell) => (
                  <div key={cell.item.key}>{spot(cell)}{cell.item.tags.map(({ kind }, i) => <TagMark key={i} kind={kind} />)}</div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}

const Upright = ({ row, openKey, onOpen, hold }: { row: Row } & Held) => (
  <ol className="ent-stack">
    {row.items.map((item) => (
      <li key={item.key} className={`ent-stack-row${isDated(item.when) ? '' : ' ent-stack-none'}`}>
        {/* The whole part's years. Where in them one of several handovers comes isn't known, so it isn't said. */}
        <span className="mono">{whenText(item.part ?? item.when)}</span>
        <span className="ent-stack-tags">{item.tags.map(({ kind }, i) => <TagMark key={i} kind={kind} />)}</span>
        <button
          ref={hold(item.key)} type="button" className={`ent-spot ent-span ent-span-${item.span}`} style={laneColour(item.lane.token)}
          aria-label={describe(item)} aria-haspopup="dialog" aria-expanded={openKey === item.key} data-open={openKey === item.key || undefined}
          onClick={() => onOpen(openKey === item.key ? null : item.key)}
        >
          <SpanFace look={item.span!} label={item.label} who={item.who} width={200} />
        </button>
      </li>
    ))}
  </ol>
)
