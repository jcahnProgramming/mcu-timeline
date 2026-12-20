// The timeline of one entry on a wide screen: a row for each version, person or thing, years across, and a column for what has
// no year. One Tab stop, with the arrow keys inside.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { EmblemMark } from '../compendium/EmblemMark.tsx'
import { formatYear } from '../data/formatDate.ts'
import { laneColour, LaneCode } from '../timeline/LaneCode.tsx'
import { fitWords, measureLabel, useFontsReady } from '../timeline/measureLabel.ts'
import type { Scale, Stretch } from './axis.ts'
import { beyond, layoutBand, layoutMarks, marksOn, ROOM_FOR_NAME, TARGET, type BandLayout, type MarksLayout } from './layout.ts'
import { Shape, SpanFace, TagMark } from './marks.tsx'
import { isDated, LINK_NAMES, type Item, type Link, type Row } from './model.ts'
import { describe } from './describe.ts'
import { rem, scale as sizeScale, scaled } from '../size.ts'
import { useScale } from '../useScreen.ts'

/** Must match entity.css. */
const LABELS = { wide: 230, narrow: 68 }
const NO_YEAR = { wide: 190, narrow: 140 }
const EDGE = 10
const LEAST_ROW = 88
const NO_YEAR_LINE = 52

export type Title = { id: string; name: string; released: string }

type Props = {
  rows: Row[]
  links: Link[]
  heading: string
  /** Null when nothing shown has a year. */
  scale: Scale | null
  /** Every title in the order it came out, when that is the order to show. */
  release: Title[] | null
  narrow: boolean
  openKey: string | null
  onOpen: (key: string | null) => void
  /** Several spans too narrow to tell apart were pressed. */
  onFit: (key: string) => void
  children: ReactNode
  frame: React.RefObject<HTMLDivElement | null>
}

type Stop = { item: Item; x: number }
const isLitBy = (item: Item, lit: Item | null) => {
  if (lit === null || item === lit) return true
  if (item.segment && lit.segment && item.segment.id === lit.segment.id) return true
  if (!item.part || !lit.part) return false
  return Math.floor(item.part.from) < lit.part.to && Math.floor(lit.part.from) < item.part.to
}

export function EntityPlot({ rows, links, heading, scale, release, narrow, openKey, onOpen, onFit, frame, children }: Props) {
  const s = useScale()
  const plot = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const fontsReady = useFontsReady()
  const hasPlot = scale !== null || release !== null
  useLayoutEffect(() => {
    const element = plot.current
    if (!element) return
    // The layout below is in px of the design, and scaled() turns it into px on screen.
    const measure = () => setWidth(element.clientWidth / sizeScale() - EDGE * 2)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => {
      observer.disconnect()
    }
  }, [hasPlot, s])

  const noYear = !release && rows.some((row) => row.items.some(({ when }) => !isDated(when)))
  const laid = useMemo(() => {
    let top = 0
    return rows.map((row) => {
      const layout: MarksLayout | BandLayout =
        release ? layoutMarks(row.items, inRelease(release, width), width, measureLabel)
        : !scale ? { kind: 'marks', marks: [], height: 0 }
        : row.kind === 'marks' ? layoutMarks(row.items, marksOn(scale.axis, width), width, measureLabel)
        : layoutBand(row.items, scale.axis, width, measureLabel)
      const without = release ? [] : row.items.filter(({ when }) => !isDated(when))
      const height = Math.max(LEAST_ROW, layout.height, without.reduce((sum, { tags }) => sum + NO_YEAR_LINE + (tags.length > 0 ? 24 : 0), 16))
      const placed = { row, layout, without, top, height, outside: scale && !release ? beyond(row.items, scale.axis) : { before: [], after: [] } }
      top += height
      return placed
    })
    // fontsReady is here because measureLabel answers differently once the font arrives.
  }, [rows, scale, release, width, fontsReady])

  const stops = useMemo(() => laid.map(({ layout, without }): Stop[] => [
    ...(layout.kind === 'marks' ? layout.marks.map(({ item, x }) => ({ item, x })) : layout.spans.map(({ items, left, width: size }) => ({ item: items[0]!, x: left + size / 2 }))),
    ...without.map((item, i) => ({ item, x: width + 1 + i })),
  ]), [laid, width])

  // The plot is one Tab stop: the thing last used, or the first there is.
  const [cursor, setCursor] = useState<string | null>(null)
  const all = stops.flat()
  const current = all.find(({ item }) => item.key === (openKey ?? cursor))?.item ?? all[0]?.item ?? null
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  const [hovered, setHovered] = useState<Item | null>(null)
  const [focused, setFocused] = useState(false)
  const lit = hovered ?? (focused ? current : null) ?? (openKey ? current : null)

  const move = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || !current) return
    const at = stops.findIndex((row) => row.some(({ item }) => item === current))
    const row = stops[at]!
    const i = row.findIndex(({ item }) => item === current)
    const nearest = (step: -1 | 1) => {
      for (let next = at + step; next >= 0 && next < stops.length; next += step) {
        if (stops[next]!.length > 0) return stops[next]!.toSorted((a, b) => Math.abs(a.x - row[i]!.x) - Math.abs(b.x - row[i]!.x))[0]
      }
      return undefined
    }
    const to = { ArrowLeft: () => row[i - 1], ArrowRight: () => row[i + 1], ArrowUp: () => nearest(-1), ArrowDown: () => nearest(1), Home: () => row[0], End: () => row.at(-1) }[event.key]
    if (event.key === 'Escape' && openKey) {
      onOpen(null)
      event.preventDefault()
      return
    }
    if (!to) return
    event.preventDefault()
    const stop = to()
    if (!stop) return
    setCursor(stop.item.key)
    if (openKey) onOpen(stop.item.key)
    buttons.current.get(stop.item.key)?.focus()
  }
  // Closing the panel goes back to what it was about.
  const before = useRef(openKey)
  useEffect(() => {
    const was = before.current
    before.current = openKey
    if (openKey) setCursor(openKey)
    else if (was && (document.activeElement === document.body || document.activeElement?.closest('.ent-details'))) buttons.current.get(was)?.focus()
  }, [openKey])

  const button = (item: Item, className: string, style: CSSProperties, face: ReactNode, several: Item[] = []) => (
    <button
      key={item.key}
      ref={(element) => {
        if (element) buttons.current.set(item.key, element)
        else buttons.current.delete(item.key)
      }}
      type="button"
      data-open={openKey === item.key || undefined}
      data-dim={!isLitBy(item, lit) || undefined}
      tabIndex={current === item ? 0 : -1}
      className={className}
      style={{ ...laneColour(item.lane.token), ...scaled(style) }}
      aria-label={several.length > 1 ? `${several.length} changes close together in ${describe(item)}. Opens them on the axis that fits the story.` : describe(item)}
      aria-haspopup={several.length > 1 ? undefined : 'dialog'}
      aria-expanded={several.length > 1 ? undefined : openKey === item.key}
      onPointerEnter={(event) => event.pointerType !== 'touch' && setHovered(item)}
      onPointerLeave={() => setHovered(null)}
      onClick={() => {
        setCursor(item.key)
        if (several.length > 1) onFit(item.key)
        else onOpen(openKey === item.key ? null : item.key)
      }}
    >
      {face}
    </button>
  )

  const height = laid.reduce((sum, one) => sum + one.height, 0)
  const axis = scale?.axis
  const columns: CSSProperties = {
    gridTemplateColumns: [rem(narrow ? LABELS.narrow : LABELS.wide), hasPlot && 'minmax(0, 1fr)', noYear && (hasPlot ? rem(narrow ? NO_YEAR.narrow : NO_YEAR.wide) : 'minmax(0, 1fr)')].filter(Boolean).join(' '),
  }
  const placedLinks = width > 0 && axis && !release ? links.flatMap((link, i) => {
    const [a, b] = [laid.find(({ row }) => row.key === link.from), laid.find(({ row }) => row.key === link.to)]
    if (!a || !b || !isDated(link.when) || link.when.from >= axis.end || link.when.to <= axis.start) return []
    const time = link.when as Stretch
    const x = Math.max(TARGET / 2, Math.min(width - TARGET / 2, axis.at(time.to - time.from <= 1 ? (time.from + time.to) / 2 : time.from) * width))
    const [upper, lower] = a.top < b.top ? [a, b] : [b, a]
    const middle = ({ layout, top, height: size }: typeof a, edge: 'top' | 'bottom') =>
      layout.kind === 'band' ? top + layout.bandTop + (edge === 'bottom' ? TARGET : 0) : top + (layout.marks.find((mark) => Math.abs(mark.x - x) < 1)?.y ?? size / 2)
    const named = links.findIndex((other) => other.kind === link.kind && isDated(other.when) && other.when.from === time.from) === i
    return [{ link, x, from: middle(upper, 'bottom'), to: middle(lower, 'top'), label: named && !link.hidden ? { top: upper.top + upper.height, text: LINK_NAMES[link.kind] } : null }]
  }) : []

  return (
    <div ref={frame} className={`ent-frame${narrow ? ' ent-narrow' : ''}`}>
      <div className="ent-grid panel" style={columns} data-dimming={lit !== null || undefined}>
        <div className="ent-corner ht"><span className="cap backed">{narrow ? <span className="sr">{heading}</span> : heading}</span></div>
        {hasPlot && (
          <div ref={plot} className="ent-years" aria-hidden="true">
            {release ? <ReleaseYears titles={release} width={width} /> : <Years scale={scale!} width={width} />}
          </div>
        )}
        {noYear && <div className="ent-corner ent-corner-end ht"><span className="backed"><b className="cap">No year</b> {!narrow && <span>outside time · unknown</span>}</span></div>}
        <div className="ent-labels">
          {laid.map(({ row, height: size, outside }) => (
            <div key={row.key} className="ent-label" style={scaled({ height: size })} title={narrow ? row.name : undefined}>
              <EmblemMark of={row.entry} size={narrow ? 40 : 44} />
              <div className={narrow ? 'sr' : undefined}>
                <b>{row.name}</b>
                <span className="ent-about">{row.lane && <LaneCode lane={row.lane} />} {row.about}</span>
                {outside.before.length + outside.after.length > 0 && <span className="sr">There is more outside the years shown.</span>}
              </div>
            </div>
          ))}
        </div>
        {hasPlot && (
          <div className="ent-plot" style={scaled({ height })}>
            {axis && !release && <Ground scale={scale!} width={width} lit={lit?.part ?? null} />}
            {laid.slice(1).map(({ top }) => <i key={top} className="ent-rule" style={scaled({ top })} />)}
            {placedLinks.map(({ x, from, to }, i) => <i key={i} className="ent-link" style={scaled({ left: x + EDGE, top: from, height: Math.max(0, to - from) })} />)}
            {laid.map(({ row, layout, top, height: size, outside }) => (
              <div key={row.key} role="group" aria-label={`${row.name}, ${row.about}`} className="ent-row" style={scaled({ top, left: EDGE, width, height: size })} onKeyDown={move}
                onFocus={(event) => setFocused(event.target.matches(':focus-visible'))} onBlur={() => setFocused(false)}>
                {layout.kind === 'marks' ? layout.marks.map(({ item, x, y, label, labelWidth, tags, reach }) => (
                  <span key={item.key} className="ent-mark-box" data-dim={!isLitBy(item, lit) || undefined}>
                    {reach && <i className={`ent-reach${item.segment!.date.kind === 'dated' && item.segment!.date.approximate ? ' ent-reach-loose' : ''}`} style={scaled({ ...laneColour(item.lane.token), left: reach.left, width: reach.width, top: y })} />}
                    {item.tags.length > 0 && (
                      <span className="ent-tags" aria-hidden="true" style={scaled({ top: y - TARGET / 2 - 24, ...(tags === 'right' ? { left: x - 12 } : { right: width - x - 12 }) })}>
                        {item.tags.map(({ kind }, i) => <TagMark key={i} kind={kind} />)}
                      </span>
                    )}
                    {button(item, 'ent-mark', { left: x - TARGET / 2, top: y - TARGET / 2 }, <Shape type={item.shape} />)}
                    {label && <span className="ent-mark-label" aria-hidden="true" style={scaled({ top: y - 10, width: labelWidth - 4, ...(label === 'right' ? { left: x + 16 } : { left: x - 16 - labelWidth, textAlign: 'right' }) })}>{item.label}</span>}
                    {item === lit && label && measureLabel(item.label) + 10 > labelWidth && <FullName text={item.label} at={label === 'right' ? x + 16 : x - 16} side={label} top={y - 10} width={width} />}
                  </span>
                )) : layout.spans.map(({ items, left, width: size, tag, stem, under }) => {
                  const item = items[0]!
                  const look = items.length > 1 ? 'held' : item.span!
                  return (
                    <span key={item.key} className="ent-mark-box" data-dim={!items.some((one) => isLitBy(one, lit)) || undefined}>
                      {tag && <i className="ent-stem" style={scaled({ left: stem, top: 12 + tag.line * 26 + 20, height: layout.bandTop - 12 - tag.line * 26 - 20 })} />}
                      {tag && (
                        <span className="ent-tags" aria-hidden="true" style={scaled({ left: tag.left, top: 12 + tag.line * 26 })}>
                          {items.length > 1 ? <span className="ent-tag mono">×{items.length}</span> : item.tags.map(({ kind }, i) => <TagMark key={i} kind={kind} />)}
                        </span>
                      )}
                      {button(item, `ent-span ent-span-${look}`, { left, width: Math.max(size, 2), top: layout.bandTop }, <SpanFace look={look} label={items.length > 1 ? '' : item.label} who={items.length > 1 ? null : item.who} width={size} />, items)}
                      {under && <span className="ent-under" aria-hidden="true" style={scaled({ left, width: size, top: layout.bandTop + TARGET + 2 })}>{fitWords(item.label, size - 4, 2, 11).lines.join('\n')}</span>}
                      {items.length === 1 && lit === item && nameIsCut(item, size, under) && (
                        <FullName text={item.label} at={left + size / 2} side="middle" top={layout.bandTop + TARGET + 2} width={width} />
                      )}
                    </span>
                  )
                })}
                {outside.before.length > 0 && <Beyond years={outside.before} side="before" />}
                {outside.after.length > 0 && <Beyond years={outside.after} side="after" />}
              </div>
            ))}
            {placedLinks.map(({ x, label }, i) => label && <span key={i} className="ent-link-name" style={scaled({ left: Math.min(x + EDGE + 6, width - 70), top: label.top - 11 })}>{label.text}</span>)}
          </div>
        )}
        {noYear && (
          <div className="ent-without" onKeyDown={move} onFocus={(event) => setFocused(event.target.matches(':focus-visible'))} onBlur={() => setFocused(false)}>
            {laid.map(({ row, without, height: size }) => (
              <div key={row.key} role="group" aria-label={`${row.name}, without a year`} style={scaled({ height: size })}>
                {without.map((item) => (
                  <span key={item.key} className="ent-none" data-dim={!isLitBy(item, lit) || undefined}>
                    {button(item, 'ent-none-button', {}, (
                      <>
                        {item.span ? <span className={`ent-swatch ent-span-${item.span}`}>{item.who && <EmblemMark of={item.who} size={26} />}</span> : <Shape type={item.shape} />}
                        <span className="ent-none-label">{item.label}</span>
                      </>
                    ))}
                    {item.tags.length > 0 && <span className="ent-tags" aria-hidden="true">{item.tags.map(({ kind }, i) => <TagMark key={i} kind={kind} />)}</span>}
                  </span>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
      {children}
    </div>
  )
}

/** Whether a span shows less than its whole name: cut short inside it, cut short under it, or not shown at all. */
function nameIsCut(item: Item, size: number, under: boolean): boolean {
  if (!item.label) return false
  if (under) return fitWords(item.label, size - 4, 2, 11).cut
  const room = size - 12 - (item.who && size >= 34 ? 32 : 0)
  return size < (item.who ? ROOM_FOR_NAME : 56) || measureLabel(item.label) > room
}

/**
 * The whole of a name that is cut short, while its mark is pointed at or has the keyboard's focus. Hidden from screen
 * readers: the mark's own label already says it. On one line, kept inside the plot.
 */
function FullName({ text, at, side, top, width }: { text: string; at: number; side: 'left' | 'right' | 'middle'; top: number; width: number }) {
  const size = Math.min(measureLabel(text) + 16, width)
  const wanted = side === 'right' ? at : side === 'left' ? at - size : at - size / 2
  return <span className="ent-full" aria-hidden="true" style={scaled({ left: Math.max(0, Math.min(width - size, wanted)), top, maxWidth: width })}>{text}</span>
}

const inRelease = (titles: Title[], width: number) => {
  const order = new Map(titles.map(({ id }, i) => [id, i]))
  return ({ segment }: Item) => {
    const i = order.get(segment!.watchableId)
    return i === undefined ? null : { x: ((i + 0.5) / titles.length) * width, reach: null }
  }
}

function Beyond({ years, side }: { years: number[]; side: 'before' | 'after' }) {
  const text = years.length > 2 ? `${years.length} ${side === 'before' ? 'earlier' : 'later'}` : years.map(formatYear).join(', ')
  return <span className={`ent-beyond ent-beyond-${side} mono`} aria-hidden="true">{side === 'before' ? `← ${text}` : `${text} →`}</span>
}

function Years({ scale, width }: { scale: Scale; width: number }) {
  if (width <= 0) return null
  return (
    <>
      {scale.bands.map(({ from, to, name }) => {
        const [left, right] = [scale.axis.at(from) * width, scale.axis.at(to) * width]
        return right - left > name.length * 8 + 6 && <span key={from} className="ent-band cap" style={scaled({ left: EDGE + left, width: right - left })}>{name}</span>
      })}
      {scale.ticks(width).map(({ year, label, x }) => (
        <span key={year} className="ent-tick mono" style={scaled({ left: EDGE + Math.max(0, Math.min(width - label.length * 7.3, x * width - label.length * 3.65)) })}>
          {label}<i style={scaled({ left: x * width - Math.max(0, Math.min(width - label.length * 7.3, x * width - label.length * 3.65)) })} />
        </span>
      ))}
    </>
  )
}

function ReleaseYears({ titles, width }: { titles: Title[]; width: number }) {
  const each = width / titles.length
  let free = 0
  return (
    <>
      <span className="ent-band cap" style={scaled({ left: EDGE, width })}>In the order they came out</span>
      {titles.map(({ id, name, released }, i) => {
        const label = `${name} · ${released.slice(0, 4)}`
        // Every title when there is room for them, or else as many as fit.
        const size = Math.max(each - 8, 110)
        const left = Math.max(0, Math.min(width - size, (i + 0.5) * each - size / 2))
        if (left < free) return null
        free = left + size + 4
        return <span key={id} className="ent-release mono" title={label} style={scaled({ left: EDGE + left, width: size })}>{label}</span>
      })}
    </>
  )
}

/** Behind the marks: the ancient era, the breaks in the scale, and the years something is lit in. */
function Ground({ scale: { axis, bands }, width, lit }: { scale: Scale; width: number; lit: Stretch | null }) {
  const ancient = bands.find(({ name }) => name === 'Ancient')
  const [from, to] = lit ? [axis.at(Math.floor(lit.from)) * width, axis.at(Math.ceil(lit.to)) * width] : [0, 0]
  return (
    <>
      {ancient && bands.length > 1 && <i className="ent-ancient ht" style={scaled({ left: 0, width: EDGE + axis.at(ancient.to) * width })} />}
      {lit && to > from && <i className="ent-lit" style={scaled({ left: EDGE + from, width: Math.max(to - from, 4) })} />}
      {axis.breaks.filter((year) => year > axis.start && year < axis.end).map((year) => <i key={year} className="ent-break" style={scaled({ left: EDGE + axis.at(year) * width })} />)}
    </>
  )
}
