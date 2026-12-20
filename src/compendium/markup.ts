// Links to the Compendium inside segment names, notes and bios: "steals {the Tesseract|item-tesseract/616}".
// The build and the app both read them with this, so a name is measured the way it is shown.

export type LinkedPart = string | { text: string; id: string }

const LINK = /\{([^{}|]+)\|([^{}|]+)\}/g

/** The plain text and the links, in order. */
export function parseLinked(source: string): LinkedPart[] {
  const parts: LinkedPart[] = []
  let from = 0
  for (const match of source.matchAll(LINK)) {
    if (match.index > from) parts.push(source.slice(from, match.index))
    parts.push({ text: match[1]!, id: match[2]! })
    from = match.index + match[0].length
  }
  if (from < source.length) parts.push(source.slice(from))
  return parts
}

/** What someone reads: the links' words without their ids. */
export const plainText = (source: string) => source.replace(LINK, '$1')

export const linkedIds = (source: string) => parseLinked(source).flatMap((part) => (typeof part === 'string' ? [] : [part.id]))

/** A brace that isn't part of a finished link. It would be shown to people as it is. */
export const hasStrayBrace = (source: string) => /[{}]/.test(plainText(source))
