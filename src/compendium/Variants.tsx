// An entry's variants as cards. One that hasn't been introduced yet is a card too, saying only which title it comes from.
import { useEffect, useRef } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { Compendium, FullEntry } from '../data/queries.ts'
import { Reveal, RevealArea } from '../shield/Reveal.tsx'
import type { ShownFullEntry } from '../shield/shield.ts'
import { LaneCode } from '../timeline/LaneCode.tsx'
import { laneStyle } from '../timeline/lanes.ts'
import { countLabel } from '../timeline/years.ts'
import { isThere, type ShownAppearance } from './appearances.ts'
import { EmblemMark } from './EmblemMark.tsx'
import { hrefOf } from './links.ts'
import { Picture } from './Picture.tsx'
import { Chunks } from './Story.tsx'

type Names = Compendium['watchableNames']

export function Variants({ entry, raw, names, appearances }: {
  entry: ShownFullEntry
  /** The same entry before the shield, for what would unlock a hidden variant. */
  raw: FullEntry
  names: Names
  appearances: ShownAppearance[]
}) {
  const [params] = useSearchParams()
  return (
    <div className="variants">
      {entry.variants.map((variant, i) =>
        variant.hidden ? (
          <RevealArea key={variant.id} className="variant panel variant-hidden">
            <div className="variant-head ht-heavy"><EmblemMark of={variant} size={96} /></div>
            <div className="variant-body">
              <h3>{variant.name}</h3>
              <p>Who this is would give something away.</p>
              <Reveal
                id={variant.id} what="Variant" of={`variant ${i + 1} of ${entry.name}`}
                unlocks={names.get(raw.variants[i]!.introducedBy!)}
              />
            </div>
          </RevealArea>
        ) : (
          <RevealArea key={variant.id}>
            <VariantCard
              variant={variant} chosen={variant.id === `${entry.id}/${params.get('v')}`} names={names}
              appearances={appearances.filter(({ types }) => types.has(variant.id))}
            />
          </RevealArea>
        ),
      )}
    </div>
  )
}

function VariantCard({ variant, chosen, names, appearances }: {
  variant: ShownFullEntry
  chosen: boolean
  names: Names
  appearances: ShownAppearance[]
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
