// What one mark or span is about. Not a modal: the timeline behind it can still be read and used.
import { rem, scale } from '../size.ts'
import { useEffect, useId, useLayoutEffect, useRef, type KeyboardEvent, type RefObject } from 'react'
import { Link } from 'react-router'
import { TYPE_NAMES } from '../compendium/appearances.ts'
import { EmblemMark } from '../compendium/EmblemMark.tsx'
import { hrefOf } from '../compendium/links.ts'
import { Linked } from '../compendium/Term.tsx'
import { Source } from '../components/Source.tsx'
import { formatPrecision, formatSegmentDate } from '../data/formatDate.ts'
import { KIND_NAMES } from '../data/names.ts'
import { watchableName } from '../shield/shield.ts'
import { Reveal } from '../shield/Reveal.tsx'
import { laneColour, LaneCode } from '../timeline/LaneCode.tsx'
import { Shape, TagMark } from './marks.tsx'
import { whenText, type Item, type Row, type Who } from './model.ts'
import { TAG_WORDS, TOLD_WORDS } from './words.ts'

const WIDTH = 350

export function Details({ item, row, sheet, anchor, frame, onStep, onClose }: {
  item: Item
  row: Row
  /** At the bottom of the screen, on tablets and phones. */
  sheet: boolean
  /** Finds what it is about, to sit under it. */
  anchor: () => HTMLElement | null
  frame: RefObject<HTMLDivElement | null>
  onStep: (direction: -1 | 1) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const { segment, hidden } = item

  // Focus moves in when it opens, and stays while the arrows change what it is about.
  useEffect(() => {
    ref.current!.focus({ preventScroll: true })
  }, [])

  useLayoutEffect(() => {
    const panel = ref.current!
    if (sheet) return
    const place = () => {
      const at = anchor()
      if (!at || !frame.current) return
      const [box, mark] = [frame.current.getBoundingClientRect(), at.getBoundingClientRect()]
      // Measured in px, so the design's sizes grow with the interface.
      const s = scale()
      panel.style.left = `${Math.max(0, Math.min(mark.left - box.left - 24 * s, box.width - (WIDTH + 12) * s))}px`
      panel.style.top = `${mark.bottom - box.top + 10 * s}px`
    }
    place()
    addEventListener('resize', place)
    return () => {
      removeEventListener('resize', place)
    }
  })
  useEffect(() => {
    if (!sheet) ref.current!.scrollIntoView({ block: 'nearest' })
  }, [sheet, item.key])

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key === 'Escape') onClose()
    else if (event.key === 'ArrowLeft') onStep(-1)
    else if (event.key === 'ArrowRight') onStep(1)
    else return
    event.preventDefault()
    event.stopPropagation()
  }
  const tags = item.tags.filter(({ kind }) => kind !== 'hidden')

  return (
    <div
      ref={ref} role="dialog" aria-labelledby={titleId} tabIndex={-1} data-reveal="" onKeyDown={onKeyDown}
      className={sheet ? 'ent-details ent-sheet' : 'ent-details panel-reg'} style={sheet ? undefined : { width: rem(WIDTH) }}
    >
      <div className="ent-details-head">
        <div>
          <h3 id={titleId}>{segment ? watchableName(segment) : item.label}</h3>
          <p className="muted">
            {segment ? <>{KIND_NAMES[segment.titleKind]} · <Linked text={segment.linkedName} /></> : row.name}
          </p>
        </div>
        <button type="button" className="ent-close" aria-label="Close" onClick={onClose}>✕</button>
      </div>
      <div className="ent-chips" style={laneColour(item.lane.token)}>
        <span className="ent-year mono">{segment ? formatSegmentDate(segment.date) : whenText(item.when)}</span>
        {segment && formatPrecision(segment.date) && <span className="muted">{formatPrecision(segment.date)}</span>}
        {item.shape && <span className="ent-type"><Shape type={item.shape} /> {item.shape === 'told' ? TOLD_WORDS.name : TYPE_NAMES[item.shape]}</span>}
        {segment && <span><LaneCode lane={item.lane} /> {segment.universeName}</span>}
      </div>
      {item.facts.length > 0 && (
        <dl className="ent-facts">
          {item.facts.map(({ label, who }) => (
            <div key={label}><dt className="cap">{label}</dt><dd>{who.map((one) => <Named key={one.name} who={one} />)}</dd></div>
          ))}
        </dl>
      )}
      {tags.length > 0 && (
        <ul className="ent-happens">
          {tags.map(({ kind, text }, i) => <li key={i}><TagMark kind={kind} /> <span>{text ?? TAG_WORDS[kind].meaning}</span></li>)}
        </ul>
      )}
      {item.text.map((text) => <p key={text}>{text}</p>)}
      {hidden && (
        item.reveals.length > 0
          ? <Reveal id={item.reveals} what="This part" of={segment ? watchableName(segment) : row.name} />
          : <p>Hidden, because it would say what happens in a part you haven’t ticked as watched.</p>
      )}
      {item.sources.length > 0 && (
        <details className="ent-sources">
          <summary>Where this comes from</summary>
          <ul>{uniqueSources(item).map((cite, i) => <li key={i}><Source cite={cite} /></li>)}</ul>
        </details>
      )}
      <div className="ent-details-foot">
        {sheet ? (
          <>
            {segment && <Link to={`/title/${segment.watchableId}`} className="bt">Open title →</Link>}
            <button type="button" className="bt" onClick={() => onStep(-1)}>← Previous</button>
            <button type="button" className="bt" onClick={() => onStep(1)}>Next →</button>
          </>
        ) : (
          <>
            <span className="muted" aria-hidden="true">← → next · Esc close</span>
            {segment && <Link to={`/title/${segment.watchableId}`}>Open title →</Link>}
          </>
        )}
      </div>
    </div>
  )
}

function Named({ who: { name, entry } }: { who: Who }) {
  if (!entry) return <span>{name}</span>
  return <Link to={hrefOf(entry)} className="ent-named"><EmblemMark of={entry} size={24} /> {name}</Link>
}

const uniqueSources = ({ sources }: Item) => [...new Map(sources.map((one) => [`${one.source} ${one.locator} ${one.verification}`, one])).values()]
