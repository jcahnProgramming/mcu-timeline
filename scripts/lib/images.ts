// Pictures for Compendium entries: what a file has to be, and how it is made ready for the web.
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { DataError, type Dataset } from './validate.ts'

/** The largest file anyone may add. */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024
/** The longest side of what is published. Smaller pictures keep their size. */
export const MAX_IMAGE_SIDE = 800
const QUALITY = 80

export type ReadyImage = { file: string; width: number; height: number; bytes: Uint8Array }

const folder = (dir: string) => join(dir, 'images', 'compendium')
const slashes = (path: string) => path.replaceAll('\\', '/')

/** Every file in data/images/compendium/, as written in an entry's `file`. */
export const imageFiles = (dir: string): string[] =>
  existsSync(folder(dir))
    ? readdirSync(folder(dir), { recursive: true, encoding: 'utf8' })
        .map(slashes)
        .filter((name) => !/(^|\/)\./.test(name) && statSync(join(folder(dir), name)).isFile())
        .sort()
    : []

export function imageProblems(dir: string, id: string, file: string): string[] {
  const problems: string[] = []
  if (file.replace(/\.[a-z]+$/, '') !== id) problems.push(`"${file}" must be named after its entry: "${id}.jpg", .png or .webp`)
  // Compared with the folder's own listing, so a wrong capital letter fails here and not only on the server.
  if (!imageFiles(dir).includes(file)) return [...problems, `"${file}" is not in data/images/compendium/`]
  const { size } = statSync(join(folder(dir), file))
  if (size > MAX_IMAGE_BYTES) {
    problems.push(`"${file}" is ${(size / 1024 / 1024).toFixed(1)} MB; the limit is ${MAX_IMAGE_BYTES / 1024 / 1024} MB`)
  }
  return problems
}

/** Each entry's picture as WebP, with no camera data left in it. Named after its contents, so browsers can keep it. */
export async function readyImages(dir: string, { entries }: Dataset): Promise<Map<string, ReadyImage>> {
  const ready = new Map<string, ReadyImage>()
  const problems: string[] = []
  for (const entry of entries) {
    for (const [i, { id, image }] of [entry, ...entry.variants].entries()) {
      if (!image) continue
      // Only loaded when there is a picture to work on.
      const { default: sharp } = await import('sharp')
      try {
        const { data, info } = await sharp(readFileSync(join(folder(dir), image.file)))
          .rotate()
          .resize({ width: MAX_IMAGE_SIDE, height: MAX_IMAGE_SIDE, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: QUALITY })
          .toBuffer({ resolveWithObject: true })
        const hash = createHash('sha256').update(data).digest('hex').slice(0, 16)
        ready.set(id, { file: `${id.replace('/', '.')}.${hash}.webp`, width: info.width, height: info.height, bytes: data })
      } catch (error) {
        const field = i === 0 ? 'image.file' : `variants[${i - 1}].image.file`
        problems.push(`compendium/${entry.id}.yaml → ${field}: "${image.file}" can't be read as a picture (${(error as Error).message})`)
      }
    }
  }
  if (problems.length > 0) throw new DataError(problems)
  return ready
}
