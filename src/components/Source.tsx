import type { Citation } from '../data/queries.ts'

function verificationLabel({ verification, verifiedBy, verifiedOn }: Citation): string {
  if (verification === 'secondary') return 'Not checked first-hand'
  return ['Checked first-hand', verifiedBy && `by ${verifiedBy}`, verifiedOn && `on ${verifiedOn}`].filter(Boolean).join(' ')
}

/** Who says so, where it was actually read, and whether anyone has checked the original. */
export function Source({ cite }: { cite: Citation }) {
  return (
    <>
      {cite.sourceUrl ? <a href={cite.sourceUrl}>{cite.source}</a> : cite.source}
      {cite.locator && `, ${cite.locator}`}
      {cite.via && <> (read via {cite.viaUrl ? <a href={cite.viaUrl}>{cite.via}</a> : cite.via})</>}
      {' · '}
      <span className={`verification verification-${cite.verification}`}>
        <span aria-hidden="true">{cite.verification === 'first-hand' ? '✓' : '◐'}</span> {verificationLabel(cite)}
      </span>
    </>
  )
}
