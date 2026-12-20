import { laneColour } from './LaneCode.tsx'

/** What each shape on the timeline means. */
export function Key({ present }: { present: number }) {
  return (
    <div className="key" style={laneColour('--lane-616')}>
      <span className="cap">Key</span>
      <ul>
        <li><span className="key-range" />Year range</li>
        <li><span className="key-short-range" />Short range, with its years</li>
        <li><span className="key-single" />Single year</li>
        <li><span className="key-fan" /><span className="key-single key-single-fan" />Fan-placed: a reasoned guess, not Marvel’s date</li>
        <li><span className="key-approximate">≈</span>Approximate: somewhere in this window</li>
        <li><span className="key-crossover" />Crossover between universes, from the dot to the ring</li>
        <li><span className="key-break mono">//</span>The scale changes</li>
        <li><span className="key-beyond mono">{present + 1} →</span>Set after {present}</li>
      </ul>
    </div>
  )
}
