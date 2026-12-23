// The shared pieces of every Compendium timeline: a shape for each part played, and a tag for each thing that happens.
// None of them is told apart by colour alone.
import { square } from '../size.ts'
import type { ReactNode } from 'react'
import { EmblemMark } from '../compendium/EmblemMark.tsx'
import type { AppearanceType } from '../data/queries.ts'
import type { ShownEntry } from '../shield/shield.ts'
import { ROOM_FOR_NAME } from './layout.ts'
import { TAG_WORDS, type SpanLook, type TagKind } from './words.ts'

const SHAPES: Record<AppearanceType | 'told' | 'hidden', ReactNode> = {
  told: <path d="M4 5h16v10H11l-5 4v-4H4z" className="shape-empty shape-dotted" />,
  lead: <rect x="3" y="3" width="18" height="18" />,
  supporting: <circle cx="12" cy="12" r="8" />,
  guest: <path d="M12 3l9 9-9 9-9-9z" />,
  cameo: <path d="M12 4l8.5 15h-17z" />,
  voice: <><circle cx="12" cy="12" r="8" className="shape-empty shape-thick" /><circle cx="12" cy="12" r="2.6" className="shape-dot" /></>,
  flashback: <><circle cx="15" cy="9" r="7" className="shape-empty" /><circle cx="10" cy="14" r="7" /></>,
  unknown: <rect x="3" y="9" width="18" height="6" />,
  setting: <><rect x="3" y="3" width="18" height="18" className="shape-empty" /><rect x="8" y="8" width="8" height="8" className="shape-empty" /></>,
  mentioned: <rect x="4" y="4" width="16" height="16" className="shape-empty shape-dotted" />,
  hidden: <><rect x="4" y="4" width="16" height="16" className="shape-empty shape-dashed" /><path d="M6 13l7-7M7 18l11-11M12 18l6-6" className="shape-hatch" /></>,
}

/** `--lane` is the universe's colour, from whatever it is in. Always next to its words, or inside something with a label. */
export const Shape = ({ type, size = 24 }: { type: AppearanceType | 'told' | null; size?: number }) => (
  <svg width={size} height={size} style={square(size)} viewBox="0 0 24 24" className="shape-mark" aria-hidden="true">{SHAPES[type ?? 'hidden']}</svg>
)

const ICONS: Record<TagKind, ReactNode> = {
  first: <path d="M5 21V4M5 4h11l-2 4 2 4H5" />,
  dies: <path d="M6 6l12 12M18 6L6 18" />,
  returns: <path d="M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3" />,
  missing: <path d="M9 9a3 3 0 1 1 4 2.8c-.7.3-1 1-1 1.7V15M12 19v.5" />,
  blip: <circle cx="12" cy="12" r="8" strokeDasharray="3 3" />,
  unblip: <><circle cx="12" cy="12" r="8" /><path d="M12 8v8M8 12h8" /></>,
  crosses: <path d="M4 12h14M14 6l6 6-6 6M4 4v16" />,
  becomes: <path d="M4 8h13l-3-3M20 16H7l3 3" />,
  formed: <path d="M12 4v16M4 12h16" />,
  disbanded: <path d="M12 3l-2 6 4 3-2 6M4 12h4M16 12h4" />,
  reformed: <path d="M3 12a9 9 0 1 0 3-6.7M3 3v4h4" />,
  built: <path d="M4 20h16M6 20V10l6-6 6 6v10" />,
  found: <><circle cx="10" cy="10" r="6" /><path d="M15 15l6 6" /></>,
  given: <path d="M3 12h13M12 7l5 5-5 5M20 5v14" />,
  taken: <path d="M4 4l7 7M4 11V4h7M13 13l7 7" />,
  traded: <path d="M4 8h14l-3-3M20 16H6l3 3" />,
  created: <path d="M12 4v16M4 12h16" />,
  copied: <><rect x="8" y="8" width="12" height="12" /><path d="M4 16V4h12" /></>,
  split: <path d="M12 3l-2 6 4 3-2 6M4 12h4M16 12h4" />,
  destroyed: <><circle cx="12" cy="12" r="9" /><path d="M7 7l10 10M17 7L7 17" /></>,
  restored: <path d="M3 12a9 9 0 1 0 3-6.7M3 3v4h4" />,
  lost: <path d="M12 4v10M12 19v1" />,
  returned: <path d="M20 12H7M11 7l-5 5 5 5M4 5v14" />,
  visit: <><circle cx="12" cy="12" r="8" /><path d="M12 7v5l3 2" /></>,
  through: <><circle cx="8" cy="12" r="5" /><circle cx="16" cy="12" r="5" strokeDasharray="2 2" /></>,
  unknown: <path d="M9 9a3 3 0 1 1 4 2.8c-.7.3-1 1-1 1.7V15M12 19v.5" />,
  hidden: null,
}

const DARK: TagKind[] = ['dies', 'split', 'destroyed', 'disbanded']

export const TagMark = ({ kind }: { kind: TagKind }) => (
  <span className={`ent-tag${DARK.includes(kind) ? ' ent-tag-dark' : ''}${kind === 'unknown' || kind === 'hidden' ? ' ent-tag-dashed' : ''}`}>
    {ICONS[kind] && (
      <svg
        width="12" height="12" style={square(12)} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
        aria-hidden="true"
      >
        {ICONS[kind]}
      </svg>
    )}
    {TAG_WORDS[kind].name}
  </span>
)

/** What fills a span: the holder's emblem and name, as far as there is room. The label is backed wherever it is on a pattern. */
export const SpanFace = ({ look, label, who, width }: { look: SpanLook; label: string; who: ShownEntry | null; width: number }) => (
  <>
    {who && width >= 34 && <EmblemMark of={who} size={26} />}
    {width >= (who ? ROOM_FOR_NAME : look === 'unknown' ? 78 : 56) && <span className={look === 'unknown' || look === 'hidden' || look === 'vanished' ? 'backed' : undefined}>{label}</span>}
  </>
)
