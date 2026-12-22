// A word that leads to the Compendium, with a small card about it: on hover, on keyboard focus, or from the first tap.
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { preloadEntry } from '../data/db.ts'
import type { Compendium, Entry } from '../data/queries.ts'
import { useCompendium } from '../data/useDatabase.ts'
import { hidesEntry, introducedName, shieldEntry } from '../shield/shield.ts'
import { useShield } from '../shield/ShieldProvider.tsx'
import { EmblemMark } from './EmblemMark.tsx'
import { typeName, TypeIcon } from './kinds.tsx'
import { hrefOf } from './links.ts'
import { parseLinked } from './markup.ts'
import './compendium.css'

const OPEN_AFTER = 300
const CLOSE_AFTER = 200
const CARD_WIDTH = 340

/** A sheet is what touch gets: at the bottom of the screen, with a Close button. */
type Mode = 'pointer' | 'focus' | 'sheet'

/**
 * Text with links to the Compendium. The text has to have been through the shield, like any other. Until the index is here, the
 * words are plain. So are words for an entry whose name is still a secret: they lead nowhere and open no card until it is shown.
 */
export function Linked({ text }: { text: string }) {
  const state = useCompendium()
  const { shield } = useShield()
  return parseLinked(text).map((part, i) => {
    if (typeof part === 'string') return part
    const entry = state.status === 'ready' ? state.data.byId.get(part.id) : undefined
    if (!entry || state.status !== 'ready') return part.text
    const owner = entry.parentId === null ? entry : state.data.byId.get(entry.parentId)!
    if (hidesEntry(shield, owner)) return part.text
    return <Term key={i} entry={entry} compendium={state.data}>{part.text}</Term>
  })
}

export function Term({ entry, compendium, children }: { entry: Entry; compendium: Compendium; children: ReactNode }) {
  const { shield } = useShield()
  const [mode, setMode] = useState<Mode | null>(null)
  const link = useRef<HTMLAnchorElement>(null)
  const timer = useRef(0)
  const touched = useRef(false)
  const shown = shieldEntry(entry, shield, compendium.watchableNames)
  const href = hrefOf(shown)

  const later = (next: Mode | null, delay: number) => {
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setMode(next), delay)
  }
  const now = (next: Mode | null) => {
    clearTimeout(timer.current)
    setMode(next)
  }
  useEffect(() => {
    return () => {
      clearTimeout(timer.current)
    }
  }, [])

  return (
    <>
      <Link
        ref={link}
        to={href}
        className="term"
        aria-haspopup="dialog"
        onPointerEnter={(event) => {
          // Whoever points at a name may well open it.
          preloadEntry(compendium, entry.id)
          if (event.pointerType === 'mouse' && mode === null) later('pointer', OPEN_AFTER)
        }}
        onPointerLeave={(event) => event.pointerType === 'mouse' && mode !== 'focus' && mode !== 'sheet' && later(null, CLOSE_AFTER)}
        onPointerDown={(event) => {
          touched.current = event.pointerType !== 'mouse'
        }}
        onFocus={(event) => {
          preloadEntry(compendium, entry.id)
          if (!touched.current && event.currentTarget.matches(':focus-visible')) now('focus')
        }}
        onBlur={() => {
          if (mode === 'focus') now(null)
          touched.current = false
        }}
        onClick={(event) => {
          if (touched.current && mode === null) {
            event.preventDefault()
            now('sheet')
          } else now(null)
        }}
      >
        {children}
      </Link>
      {mode && (
        <Card
          entry={shown}
          hiddenUntil={shown.hidden ? introducedName(compendium.watchableNames, entry.introducedBy) : compendium.watchableNames.get(entry.descriptionRevealedBy ?? '')}
          href={href} mode={mode} anchor={link.current!}
          onEnter={() => mode === 'pointer' && now('pointer')}
          onLeave={() => mode === 'pointer' && later(null, CLOSE_AFTER)}
          onClose={(refocus) => {
            now(null)
            if (refocus) link.current?.focus()
          }}
        />
      )}
    </>
  )
}

/**
 * In the top layer, so nothing cuts it off, and next to its link in the page, so it also works inside the phone's dialog.
 * All spans: it can sit inside a paragraph.
 */
function Card({ entry, hiddenUntil, href, mode, anchor, onEnter, onLeave, onClose }: {
  entry: ReturnType<typeof shieldEntry>
  hiddenUntil: string | undefined
  href: string
  mode: Mode
  anchor: HTMLAnchorElement
  onEnter: () => void
  onLeave: () => void
  onClose: (refocus: boolean) => void
}) {
  const ref = useRef<HTMLSpanElement>(null)
  const nameId = useId()
  const sheet = mode === 'sheet'

  useLayoutEffect(() => {
    const card = ref.current!
    card.showPopover()
    if (sheet) {
      card.focus({ preventScroll: true })
      return
    }
    const place = () => {
      // The first line's box: a link that wraps has one per line.
      const at = anchor.getClientRects()[0]
      if (!at) return
      const { offsetWidth: width, offsetHeight: height } = card
      const left = Math.max(8, Math.min(at.left, document.documentElement.clientWidth - width - 8))
      const above = at.top - height - 8
      card.style.left = `${left}px`
      card.style.top = `${above >= 8 ? above : Math.min(at.bottom + 8, window.innerHeight - height - 8)}px`
    }
    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [anchor, sheet])

  useEffect(() => {
    // Caught before anything else sees it, so Esc closes this and not the year panel under it.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      onClose(sheet)
    }
    const onPress = (event: PointerEvent) => {
      const target = event.target as Node
      if (!ref.current?.contains(target) && !anchor.contains(target)) onClose(false)
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('pointerdown', onPress, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('pointerdown', onPress, true)
    }
  })

  return (
    <span
      ref={ref} popover="manual" role="dialog" aria-labelledby={nameId} tabIndex={-1}
      className={sheet ? 'term-card term-sheet' : 'term-card'} style={sheet ? undefined : { width: CARD_WIDTH }}
      onPointerEnter={onEnter} onPointerLeave={onLeave}
    >
      <span className="term-head">
        <EmblemMark of={entry} size={56} />
        <span>
          <b id={nameId}>{entry.name}</b>
          <span className="term-type"><TypeIcon of={entry} size={14} /> {typeName(entry)}</span>
        </span>
      </span>
      {entry.description === null ? (
        <span className="term-hidden ht-heavy"><span className="backed">Hidden until you watch {hiddenUntil}</span></span>
      ) : (
        <span>{entry.description}</span>
      )}
      {/* On a keyboard the word itself already opens the entry, so these would only be in the way. */}
      <Link to={href} className="bt bt-primary" tabIndex={sheet ? undefined : -1} onClick={() => onClose(false)}>Open in Compendium</Link>
      {sheet && <button type="button" className="bt" onClick={() => onClose(true)}>Close</button>}
    </span>
  )
}
