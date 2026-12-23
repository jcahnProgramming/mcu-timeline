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
        <li><span className="key-fan" /><span className="key-single key-single-fan" />Fan-placed or disputed: not Marvel’s date</li>
        <li><span className="key-approximate">≈</span>Approximate: somewhere in this window</li>
        <li><span className="key-group mono">3</span>Parts of one title, where a lane is full. Zoom in or open the year to see each</li>
        <li><span className="key-crossover" />Crossover between universes, from the dot to the ring</li>
        <li><span className="key-break mono">//</span>The scale changes</li>
        <li><span className="key-beyond mono">{present + 1} →</span>Set after {present}</li>
      </ul>
    </div>
  )
}

/** What is on the calm view. `spine` is the phone's list of years, which has only the lanes' codes. */
export function CalmKey({ spine }: { spine: boolean }) {
  return (
    <div className="key" style={laneColour('--lane-616')}>
      <span className="cap">Key</span>
      <ul>
        {spine ? (
          <li><span className="lane-code mono">616</span>A universe with something set then</li>
        ) : (
          <>
            <li><span className="calm-bar" />One segment. The number under a year is how many it has</li>
            <li><span className="calm-bar calm-fan-placed" />Fan-placed or disputed: not Marvel’s date</li>
            <li><span className="calm-bar calm-approximate" />Approximate: somewhere in this window</li>
            <li><span className="calm-bar calm-bar-group"><span className="mono">3</span></span>Parts of one title, where a year is full. Open the year to see each</li>
            <li><span className="calm-band">1943–1945</span>A long story, over every year it is in</li>
          </>
        )}
        <li><span className="placement placement-official">Official</span>Dated by Marvel</li>
        <li><span className="placement placement-fan-placed">Fan-placed</span>Dated by reasoning, with the reasons in its details</li>
        <li><span className="placement placement-fan-placed">Disputed</span>Sources disagree, and its details say who says what</li>
      </ul>
    </div>
  )
}
