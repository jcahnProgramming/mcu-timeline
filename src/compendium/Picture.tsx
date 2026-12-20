import type { EntryImage } from '../data/queries.ts'

/** Our own copy, with its credit under it. The build resized and checked the file: see scripts/lib/images.ts. */
export function Picture({ image, className }: { image: EntryImage; className: string }) {
  return (
    <figure className={className}>
      <img src={`/data/images/${image.file}`} width={image.width} height={image.height} alt={image.alt} />
      <figcaption>
        Image: {image.credit} · <a href={image.sourceUrl}>source <span aria-hidden="true">↗</span></a>
        {image.licence && ` · ${image.licence}`}
      </figcaption>
    </figure>
  )
}
