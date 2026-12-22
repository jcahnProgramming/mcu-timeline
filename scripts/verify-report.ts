// Lists every official placement and every filming entry nobody has checked first-hand yet, and counts the facts about who is in
// a segment and what happens to them by the source to check.
// Usage: node scripts/verify-report.ts [dataDir]
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { watchablesOf, type Citation, type Segment, type StoryOrder } from './lib/schema.ts'
import { DataError, loadDataset, type Dataset } from './lib/validate.ts'

function describeWhen(when: Segment['when']): string {
  if ('outside_time' in when) return 'outside time'
  if ('undated' in when) return 'undated'
  if ('sliding' in when) return 'sliding timescale'
  // loadDataset has copied the other segment's date in by now.
  if ('same_time_as' in when) return `same time as ${when.same_time_as}`
  return when.end ? `${when.start} to ${when.end}` : when.start
}

export function verifyReport({ titles, sources, places }: Dataset): string {
  const sourceNames = new Map(sources.map((s) => [s.id, s.name]))
  const placeNames = new Map(places.map((p) => [p.id, p.name]))
  const total = { placements: 0, filming: 0, facts: 0 }
  const lines: string[] = []

  const entry = (what: string, { ref, locator, via }: Citation) => [
    `    [ ] ${what}`,
    `        source: ${sourceNames.get(ref)}${locator ? `, ${locator}` : ''}`,
    ...(via ? [`        read via: ${sourceNames.get(via)}`] : []),
  ]

  for (const title of titles) {
    const placements: string[][] = []
    const filming: string[][] = []
    const facts = new Map<string, number>()
    const watchables: { id: string; story_order?: StoryOrder | undefined; segments: Segment[] }[] =
      watchablesOf(title)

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
        for (const { source } of [...s.appears, ...s.events, ...s.custody, ...s.locations, ...s.membership]) {
          const cited = source ?? s.facts_source!
          if (cited.verification === 'first-hand') continue
          const name = `${s.id}: ${sourceNames.get(cited.ref)}${cited.locator ? `, ${cited.locator}` : ''}`
          facts.set(name, (facts.get(name) ?? 0) + 1)
        }
      }
    }

    total.placements += placements.length
    total.filming += filming.length
    const factCount = [...facts.values()].reduce((sum, n) => sum + n, 0)
    total.facts += factCount
    if (placements.length + filming.length + factCount === 0) continue
    lines.push(title.name)
    if (placements.length > 0) lines.push(`  Official placements (${placements.length})`, ...placements.flat())
    if (filming.length > 0) lines.push(`  Filming locations (${filming.length})`, ...filming.flat())
    if (factCount > 0) {
      lines.push(`  Who is there and what happens to them (${factCount})`, ...[...facts].map(([name, n]) => `    [ ] ${name} (${n})`))
    }
    lines.push('')
  }

  lines.push(`Waiting for a first-hand check: ${total.placements} official placements, ${total.filming} filming entries, ${total.facts} facts about who is there.`)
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
