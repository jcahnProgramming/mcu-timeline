import type { CSSProperties } from 'react'
import type { LaneStyle } from './lanes.ts'

/** Hands a lane's colour to the stylesheet. */
export const laneColour = (token: string) => ({ '--lane': `var(${token})` }) as CSSProperties

/** The lane's code on its colour. Lanes are never told apart by colour alone. */
export function LaneCode({ lane: { code, token }, className = '' }: { lane: LaneStyle; className?: string }) {
  return (
    <span className={`lane-code mono ${className}`} style={laneColour(token)}>
      {code}
    </span>
  )
}

export const countLabel = (count: number, noun = 'segment') => `${count} ${noun}${count === 1 ? '' : 's'}`
