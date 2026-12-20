import { rem } from '../size.ts'
import type { CSSProperties } from 'react'
import type { Entry } from '../data/queries.ts'
import { DESIGN_LANES } from '../timeline/lanes.ts'

type Emblemed = Pick<Entry, 'type' | 'emblem' | 'parentId' | 'universe'>

/** The code on a variant's emblem, so its universe isn't told by colour alone. "?" when no source says which it is. */
const codeOf = (lane: string) => DESIGN_LANES.find(({ token }) => token === `--lane-${lane}`)?.code ?? '?'

/**
 * An entry's emblem. Its shape says what kind of thing it is. Always next to the name, so a screen reader skips it.
 * Below 40 px there is no room for a variant's code.
 */
export function EmblemMark({ of: { type, emblem, parentId, universe }, size }: { of: Emblemed; size: number }) {
  const { monogram, pattern, lane } = emblem
  const small = size < 40
  // Parts of --size, so a stylesheet can shrink the whole emblem.
  const letter = (monogram.length > 2 ? 0.2 : 0.27) * (small ? 1.4 : 1)
  const style = { '--size': rem(size), '--lane': `var(--lane-${lane})`, '--letter': letter } as CSSProperties
  return (
    <span className={`emblem emblem-${type}${small ? ' emblem-small' : ''}`} style={style} aria-hidden="true">
      <span className="emblem-edge" />
      <span className={`emblem-face em-${pattern}`} />
      <span className="emblem-disc disp">{monogram}</span>
      {parentId !== null && !small && <span className="emblem-code mono" style={{ fontSize: rem(Math.max(10, size * 0.12)) }}>{universe ? codeOf(lane) : '?'}</span>}
    </span>
  )
}
