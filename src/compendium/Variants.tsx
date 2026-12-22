// An entry's variants as cards. One that hasn't been introduced yet is a card too, saying only which title it comes from.
import { useEffect, useRef } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { Compendium, FullEntry } from '../data/queries.ts'
import { Reveal, RevealArea } from '../shield/Reveal.tsx'
import { introducedName, type ShownFullEntry } from '../shield/shield.ts'
import { LaneCode } from '../timeline/LaneCode.tsx'
import { laneStyle } from '../timeline/lanes.ts'
import { countLabel } from '../timeline/years.ts'
import { isThere, type ShownAppearance } from './appearances.ts'
import { EmblemMark } from './EmblemMark.tsx'
import { hrefOf } from './links.ts'
import { Picture } from './Picture.tsx'
import { variantsBySet, type CanonNames } from './canon.tsx'
import { designationText } from '../data/names.ts'
import { Chunks } from './Story.tsx'

type Names = Compendium['watchableNames']

/**
 * Grouped by canon set, the MCU's first, each under its set's name once there is more than one. A hidden variant goes under the
 * set of the title that brings it in, which its card names already.
 */
export function Variants({ entry, raw, names, appearances, canon }: {
  entry: ShownFullEntry
  /** The same entry before the shield, for what would unlock a hidden variant. */
  raw: FullEntry
  names: Names
  appearances: ShownAppearance[]
  canon: CanonNames
}) {
  const groups = variantsBySet(entry.variants.map((variant, i) => ({ ...variant, at: i })), canon)
  if (groups.length < 2) return <VariantList entry={entry} raw={raw} names={names} appearances={appearances} canon={canon} variants={groups[0]?.variants ?? []} />
  return (
    <>
      {groups.map(({ set, variants }) => (
        <section key={set?.id ?? 'none'} className="variant-set" aria-labelledby={`variants-${set?.id ?? 'none'}`}>
          <h2 id={`variants-${set?.id ?? 'none'}`} className="variant-set-name">
            {set ? set.name : 'No canon set known'} <span className="mono">{variants.length}</span>
          </h2>
          {set && <p className="muted">{set.description}</p>}
          <VariantList entry={entry} raw={raw} names={names} appearances={appearances} canon={canon} variants={variants} />
        </section>
      ))}
    </>
  )
}

function VariantList({ entry, raw, names, appearances, variants, canon }: {
  canon: CanonNames
  entry: ShownFullEntry
  raw: FullEntry
  names: Names
  appearances: ShownAppearance[]
  variants: (ShownFullEntry & { at: number })[]
}) {
  const [params] = useSearchParams()
  return (
    <div className="variants">
      {variants.map(({ at: i, ...variant }) =>
        variant.hidden ? (
          <RevealArea key={variant.id} className="variant panel variant-hidden">
            <div className="variant-head ht-heavy"><EmblemMark of={variant} size={96} /></div>
            <div className="variant-body">
              <h3>{variant.name}</h3>
              <p>Who this is would give something away.</p>
              <Reveal
                id={variant.id} what="Variant" of={`variant ${i + 1} of ${entry.name}`}
                unlocks={introducedName(names, raw.variants[i]!.introducedBy)}
              />
            </div>
          </RevealArea>
        ) : (
          <RevealArea key={variant.id}>
            <VariantCard
              variant={variant} chosen={variant.id === `${entry.id}/${params.get('v')}`} names={names}
              appearances={appearances.filter(({ types }) => types.has(variant.id))}
              designation={variant.universe ? designationText(canon.universeById.get(variant.universe.id) ?? { designation: null }) : null}
            />
          </RevealArea>
        ),
      )}
    </div>
  )
}

function VariantCard({ variant, chosen, names, appearances, designation }: {
  variant: ShownFullEntry
  chosen: boolean
  names: Names
  appearances: ShownAppearance[]
  /** Its universe's number, "Earth-8311 (fan-assigned)", or null when it has none. */
  designation: string | null
}) {
  const ref = useRef<HTMLElement>(null)
  // Someone followed a link to this one.
  useEffect(() => {
    if (chosen) ref.current!.scrollIntoView({ block: 'center' })
  }, [chosen])
  const { universe, image, parentId, promoted, name } = variant
  const parts = appearances.filter(({ types }) => isThere(types.get(variant.id)!)).length
  const slug = variant.id.slice(parentId!.length + 1)
  return (
    <article ref={ref} className={`variant ${promoted ? 'panel-reg' : 'panel'}${chosen ? ' variant-chosen' : ''}`}>
      {image && <Picture image={image} className="variant-picture" />}
      <div className="variant-head ht">
        <EmblemMark of={variant} size={image ? 48 : 96} />
        <div className="backed">
          {promoted && <span className="caption">Own page</span>}
          <h3>{name}</h3>
          <p className="variant-universe">
            {universe ? <><LaneCode lane={laneStyle(universe)} /> {universe.name}</> : 'No source we read says which universe'}
          </p>
          {universe && designation && <p className="variant-designation mono">{designation}</p>}
        </div>
      </div>
      <div className="variant-body">
        <p>{variant.description}</p>
        {!promoted && (variant.bio.length === 0 ? <p className="muted">Story not written yet.</p> : <Chunks entry={variant} names={names} />)}
        <dl className="entry-facts">
          {variant.playedBy && <><dt>Played by</dt><dd>{variant.playedBy}</dd></>}
          <dt>Appears in</dt>
          <dd>
            {parts > 0 ? (
              <Link to={promoted ? `${hrefOf(variant)}?tab=appearances` : `/compendium/${parentId}?tab=appearances&v=${slug}`}>
                <span className="mono">{countLabel(parts, 'part')}</span><span className="sr"> with {name}</span>{' '}
                <span aria-hidden="true">→</span>
              </Link>
            ) : appearances.length > 0 ? (
              'Nothing yet, only mentioned'
            ) : (
              'Not entered yet'
            )}
          </dd>
        </dl>
        {promoted && <Link to={hrefOf(variant)} className="bt bt-cta">Open {name}’s page →</Link>}
      </div>
    </article>
  )
}
