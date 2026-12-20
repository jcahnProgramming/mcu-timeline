// Every part of a title an entry is in, on a small timeline and in a table.
import type { ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { ShownAppearance } from '../compendium/appearances.ts'
import { EmblemMark } from '../compendium/EmblemMark.tsx'
import { Linked } from '../compendium/Term.tsx'
import { Meanings } from '../components/Meanings.tsx'
import { NoAppearances } from '../components/States.tsx'
import { formatSegmentDate } from '../data/formatDate.ts'
import { hidesSegment, watchableName, type ShownEntry } from '../shield/shield.ts'
import { Reveal, RevealArea } from '../shield/Reveal.tsx'
import { useShield } from '../shield/ShieldProvider.tsx'
import { LaneCode } from '../timeline/LaneCode.tsx'
import { laneStyle } from '../timeline/lanes.ts'
import { countLabel } from '../timeline/years.ts'
import { MiniTimeline } from './MiniTimeline.tsx'

export function EntryAppearances({ entry, appearances }: { entry: ShownEntry; appearances: ShownAppearance[] }) {
  const [params, setParams] = useSearchParams()
  const choices = entry.variants.filter(({ hidden }) => !hidden)
  const only = choices.find(({ id }) => id === `${entry.id}/${params.get('v')}`) ?? null
  const shown = only === null ? appearances : appearances.filter(({ kinds }) => kinds.has(only.id))
  const isMention = ({ kind, kinds }: ShownAppearance) => (only ? kinds.get(only.id) : kind) === 'mentioned'
  const present = shown.filter((one) => !isMention(one))
  const mentions = shown.filter(isMention)
  const choose = (variant: ShownEntry | null) =>
    setParams({ tab: 'appearances', ...(variant && { v: variant.id.slice(entry.id.length + 1) }) }, { replace: true })
  return (
    <section className="detail-section" aria-labelledby="appearances">
      <h2 id="appearances" className="disp section-title">On the timeline</h2>
      {choices.length > 0 && (
        <div className="variant-filter" role="group" aria-label="Show one variant">
          <button type="button" aria-pressed={only === null} onClick={() => choose(null)}>All</button>
          {choices.map((variant) => (
            <button key={variant.id} type="button" aria-pressed={only === variant} onClick={() => choose(variant)}>
              <EmblemMark of={variant} size={28} /> {variant.name}
            </button>
          ))}
        </div>
      )}
      {choices.length < entry.variants.length && (
        <p className="muted">Parts with a variant you haven’t met yet are in the list, without saying which variant.</p>
      )}
      <p className="sr" role="status">{only && `${only.name}: ${countLabel(present.length, 'part')}`}</p>
      {present.length === 0 ? (
        <NoAppearances name={(only ?? entry).name} mentions={mentions.length} />
      ) : (
        <>
          <MiniTimeline segments={present.map(({ segment }) => segment)} />
          <Table rows={present} withVariants={entry.variants.length > 0} label="Appears in" />
        </>
      )}
      {mentions.length > 0 && (
        <>
          <h3>Mentioned in</h3>
          <p className="muted">These parts talk about {(only ?? entry).name}, or show what came of it.</p>
          <Table rows={mentions} withVariants={entry.variants.length > 0} label="Mentioned in" />
        </>
      )}
      {shown.length > 0 && (
        <Meanings terms={['segment', ...(entry.variants.length > 0 ? (['variant'] as const) : []), 'lane', 'universe', 'official', 'fan-placed', 'approximate', 'outside-time', 'undated']} />
      )}
    </section>
  )
}

function Table({ rows, withVariants, label }: { rows: ShownAppearance[]; withVariants: boolean; label: string }) {
  const columns = ['Part', 'Set in', 'Title', ...(withVariants ? ['Variant'] : []), 'Lane', 'Placement']
  return (
    <table className="detail-table appearance-table panel" role="table" aria-label={label}>
      <thead role="rowgroup">
        <tr role="row">
          {columns.map((column) => <th key={column} role="columnheader" scope="col">{column}</th>)}
        </tr>
      </thead>
      <tbody role="rowgroup">
        {rows.map((row) => <Row key={row.segment.id} row={row} withVariants={withVariants} />)}
      </tbody>
    </table>
  )
}

const Cell = ({ label, children }: { label: string; children: ReactNode }) => (
  <td role="cell"><span className="cell-label" aria-hidden="true">{label}</span>{children}</td>
)

function Row({ row: { segment, variants, kind }, withVariants }: { row: ShownAppearance; withVariants: boolean }) {
  const { shield } = useShield()
  const approximate = segment.date.kind === 'dated' && segment.date.approximate
  return (
    <tr role="row">
      <th role="rowheader" scope="row">
        <RevealArea>
          <Linked text={segment.linkedName} />
          {kind === 'setting' && <span className="cell-sub">Set here</span>}
          {hidesSegment(shield, segment) && <Reveal id={segment.id} what="Story" of={segment.name} />}
        </RevealArea>
      </th>
      <Cell label="Set in"><span className="mono">{approximate && '≈ '}{formatSegmentDate(segment.date)}</span></Cell>
      <Cell label="Title"><Link to={`/title/${segment.watchableId}`}>{watchableName(segment)}</Link></Cell>
      {withVariants && (
        <Cell label="Variant">
          {variants.map((variant) => (
            <span key={variant.id} className="row-variant">
              {variant.hidden ? <span className="muted">Hidden</span> : <><EmblemMark of={variant} size={28} /> {variant.name}</>}
            </span>
          ))}
        </Cell>
      )}
      <Cell label="Lane"><LaneCode lane={laneStyle({ id: segment.universeId, name: segment.universeName })} /> {segment.universeName}</Cell>
      <Cell label="Placement">
        <span className={`placement placement-${segment.placement}`}>{segment.placement === 'official' ? 'Official' : 'Fan-placed'}</span>
      </Cell>
    </tr>
  )
}
