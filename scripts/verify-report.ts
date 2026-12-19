// Lists every official placement and every filming entry nobody has checked first-hand yet.
// Usage: node scripts/verify-report.ts [dataDir]
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Citation, Segment, StoryOrder } from './lib/schema.ts'
import { DataError, loadDataset, type Dataset } from './lib/validate.ts'

function describeWhen(when: Segment['when']): string {
  if ('outside_time' in when) return 'outside time'
  if ('undated' in when) return 'undated'
  return when.end ? `${when.start} to ${when.end}` : when.start
}

export function verifyReport({ titles, sources, places }: Dataset): string {
  const sourceNames = new Map(sources.map((s) => [s.id, s.name]))
  const placeNames = new Map(places.map((p) => [p.id, p.name]))
  const total = { placements: 0, filming: 0 }
  const lines: string[] = []

  const entry = (what: string, { ref, locator, via }: Citation) => [
    `    [ ] ${what}`,
    `        source: ${sourceNames.get(ref)}${locator ? `, ${locator}` : ''}`,
    ...(via ? [`        read via: ${sourceNames.get(via)}`] : []),
  ]

  for (const title of titles) {
    const placements: string[][] = []
    const filming: string[][] = []
    const watchables: { id: string; story_order?: StoryOrder | undefined; segments: Segment[] }[] =
      title.kind === 'series' ? title.seasons.flatMap((season) => season.episodes) : [title]

    for (const { id, story_order: order, segments } of watchables) {
      if (order?.placement === 'official' && order.source.verification === 'secondary') {
        placements.push(entry(`${id}: story order ${order.key}`, order.source))
      }
      for (const s of segments) {
        if (s.placement === 'official' && s.source.verification === 'secondary') {
          placements.push(entry(`${s.id}: ${describeWhen(s.when)}`, s.source))
        }
        for (const f of Array.isArray(s.filming) ? s.filming : []) {
          if (f.source.verification === 'first-hand') continue
          filming.push(entry(`${s.id}: ${placeNames.get(f.place)} → ${f.depicts ?? 'itself'}`, f.source))
        }
      }
    }

    total.placements += placements.length
    total.filming += filming.length
    if (placements.length + filming.length === 0) continue
    lines.push(title.name)
    if (placements.length > 0) lines.push(`  Official placements (${placements.length})`, ...placements.flat())
    if (filming.length > 0) lines.push(`  Filming locations (${filming.length})`, ...filming.flat())
    lines.push('')
  }

  lines.push(`Waiting for a first-hand check: ${total.placements} official placements, ${total.filming} filming entries.`)
  return lines.join('\n')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(verifyReport(loadDataset(resolve(process.argv[2] ?? join(import.meta.dirname, '..', 'data')))))
  } catch (error) {
    if (!(error instanceof DataError)) throw error
    console.error(`verify-report: the data has problems; fix these first\n\n${error.message}`)
    process.exit(1)
  }
}
