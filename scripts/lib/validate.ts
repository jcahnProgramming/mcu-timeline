// Reads the YAML source files and checks everything that spans more than one field or file.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseDocument } from 'yaml'
import { z } from 'zod'
import { emblemsOf, tooAlike } from '../../src/compendium/emblem.ts'
import { linkedIds } from '../../src/compendium/markup.ts'
import { hashedPart, hashId } from '../../src/share/ids.ts'
import { checkCustodyOrder, checkFacts, type PlacedSegment, type SegmentLink } from './facts.ts'
import { endsBeforeStart, parseDate } from './dates.ts'
import { imageFiles, imageProblems } from './images.ts'
import { TITLE_KINDS } from '../../src/data/kinds.ts'
import {
  aliasSchema, canonSetSchema, isRun, isSeries, entrySchema, placeSchema, sourceSchema, titleSchema, universeSchema,
  type Alias, type CanonSet, type Citation, type Crossover, type Entry, type Place, type Recap, type Segment, type Source,
  type StoryOrder, type Title, type Universe, watchablesOf,
} from './schema.ts'

export type Dataset = {
  canonSets: CanonSet[]
  sources: Source[]
  places: Place[]
  universes: Universe[]
  aliases: Alias[]
  titles: Title[]
  entries: Entry[]
  /**
   * Segments dated `same_time_as` another, and the one each takes its date from. Their `when` already holds that date: it was
   * copied in when the data was read, so nothing else has to look it up.
   */
  sameTimeAs: ReadonlyMap<string, string>
}

/** Every segment of a title, with the path to it in the title's file. */
function segmentsWithPaths(title: Title): { at: string; watchableId: string; segment: Segment }[] {
  if (isSeries(title)) {
    return title.seasons.flatMap((season, si) => season.episodes.flatMap((episode, ei) =>
      episode.segments.map((segment, i) => ({ at: `seasons[${si}].episodes[${ei}].segments[${i}]`, watchableId: episode.id, segment }))))
  }
  return watchablesOf(title).flatMap((w) => w.segments.map((segment, i) => ({ at: `segments[${i}]`, watchableId: w.id, segment })))
}

/** The variants of an entry count as the entry itself: "item-tesseract/616" → "item-tesseract". */
const entryOf = (id: string) => id.split('/')[0]!

/** Thrown with every problem found, not just the first. */
export class DataError extends Error {
  readonly problems: string[]
  constructor(problems: string[]) {
    super(problems.join('\n'))
    this.name = 'DataError'
    this.problems = problems
  }
}

function formatPath(path: readonly PropertyKey[]): string {
  return path.reduce<string>((out, key) => {
    if (typeof key === 'number') return `${out}[${key}]`
    return out ? `${out}.${String(key)}` : String(key)
  }, '')
}

export function loadDataset(dir: string): Dataset {
  const problems: string[] = []
  const fail = (file: string, field: string, message: string) => {
    problems.push(`${file} → ${field || '(whole file)'}: ${message}`)
  }

  function read<T>(file: string, schema: z.ZodType<T>): T | null {
    const path = join(dir, file)
    if (!existsSync(path)) {
      fail(file, '', 'file is missing')
      return null
    }
    const doc = parseDocument(readFileSync(path, 'utf8'))
    if (doc.errors.length > 0) {
      for (const error of doc.errors) fail(file, '', `invalid YAML: ${error.message}`)
      return null
    }
    const result = schema.safeParse(doc.toJS())
    if (result.success) return result.data
    for (const issue of result.error.issues) fail(file, formatPath(issue.path), issue.message)
    return null
  }

  const sources = read('sources.yaml', z.array(sourceSchema)) ?? []
  const places = read('places.yaml', z.array(placeSchema)) ?? []
  const canonSets = read('canon-sets.yaml', z.array(canonSetSchema)) ?? []
  const universes = read('universes.yaml', z.array(universeSchema)) ?? []
  const aliases = read('aliases.yaml', z.array(aliasSchema)) ?? []

  /** One file each, in a folder that may be missing: there is simply nothing of that kind then. */
  function readAll<T>(folder: string, schema: z.ZodType<T>): { file: string; value: T }[] {
    const found: { file: string; value: T }[] = []
    for (const name of existsSync(join(dir, folder)) ? readdirSync(join(dir, folder)).sort() : []) {
      const file = `${folder}/${name}`
      if (!name.endsWith('.yaml')) {
        fail(file, '', 'only .yaml files belong here')
        continue
      }
      const value = read(file, schema)
      if (value) found.push({ file, value })
    }
    return found
  }
  const titles = readAll('titles', titleSchema).map(({ file, value }) => ({ file, title: value }))
  const entries = readAll('compendium', entrySchema).map(({ file, value }) => ({ file, entry: value }))

  // With unreadable files, reference checks would only report knock-on errors.
  if (problems.length > 0) throw new DataError(problems)

  const ids = new Map<string, string>()
  const claim = (id: string, file: string, field: string) => {
    const owner = ids.get(id)
    if (owner) fail(file, field, `duplicate id "${id}", already used at ${owner}`)
    else ids.set(id, `${file} → ${field}`)
  }

  sources.forEach((s, i) => claim(s.id, 'sources.yaml', `[${i}].id`))
  canonSets.forEach((c, i) => claim(c.id, 'canon-sets.yaml', `[${i}].id`))
  const canonSetIds = new Set(canonSets.map(({ id }) => id))
  const setOrders = new Map<number, string>()
  canonSets.forEach((c, i) => {
    const taken = setOrders.get(c.order)
    if (taken) fail('canon-sets.yaml', `[${i}].order`, `${c.order} is already used by "${taken}"`)
    setOrders.set(c.order, c.id)
  })
  universes.forEach((u, i) => claim(u.id, 'universes.yaml', `[${i}].id`))
  const sourceById = new Map(sources.map((s) => [s.id, s]))
  const universeById = new Map(universes.map((u) => [u.id, u]))

  const placeIds = new Set(places.map((p) => p.id))
  const pins = new Map<string, string>()
  places.forEach((p, i) => {
    claim(p.id, 'places.yaml', `[${i}].id`)
    const { latitude, longitude, source } = p.coordinates
    if (!sourceById.has(source.ref)) {
      fail('places.yaml', `[${i}].coordinates.source.ref`, `unknown source "${source.ref}"`)
    }
    const pin = `${latitude}, ${longitude}`
    const twin = pins.get(pin)
    if (twin) fail('places.yaml', `[${i}].coordinates`, `same spot as "${twin}"; reuse that place instead`)
    pins.set(pin, p.id)
  })

  const storyKeys = new Map<number, string>()
  const watchableIds = new Set(
    titles.flatMap(({ title }) =>
      'seasons' in title ? title.seasons.flatMap(({ episodes }) => episodes.map(({ id }) => id)) : title.kind === 'comic-series' ? [] : [title.id],
    ),
  )

  const checkCitation = (file: string, citation: Citation, placement: string | null, field: string) => {
    const source = sourceById.get(citation.ref)
    if (!source) {
      fail(file, `${field}.ref`, `unknown source "${citation.ref}"`)
    } else if (placement === 'official' && source.authority !== 'official') {
      fail(file, `${field}.ref`, `an official placement needs an official source; "${citation.ref}" is secondary`)
    }
    if (citation.via !== undefined && !sourceById.has(citation.via)) {
      fail(file, `${field}.via`, `unknown source "${citation.via}"`)
    }
    if (citation.verification === 'first-hand' && source?.authority === 'secondary') {
      fail(file, `${field}.verification`, `"${citation.ref}" is itself a secondary source; cite the original you checked`)
    }
  }

  // Lane order counts within a canon set: each set's universes are listed together.
  const lanes = new Map<string, string>()
  universes.forEach((u, i) => {
    if (u.parent !== undefined && !universeById.has(u.parent)) {
      fail('universes.yaml', `[${i}].parent`, `unknown universe "${u.parent}"`)
    }
    if (u.parent === u.id) fail('universes.yaml', `[${i}].parent`, 'a universe cannot branch from itself')
    if (!canonSetIds.has(u.canon_set)) fail('universes.yaml', `[${i}].canon_set`, `unknown canon set "${u.canon_set}" (canon-sets.yaml)`)
    const lane = `${u.canon_set} ${u.lane_order}`
    const taken = lanes.get(lane)
    if (taken) fail('universes.yaml', `[${i}].lane_order`, `${u.lane_order} is already used by "${taken}" in ${u.canon_set}`)
    lanes.set(lane, u.id)
    if (u.designation) {
      checkCitation('universes.yaml', u.designation.source, null, `[${i}].designation.source`)
      u.designation.aliases.forEach((a, ai) => checkCitation('universes.yaml', a.source, null, `[${i}].designation.aliases[${ai}].source`))
    }
    u.distinct_from.forEach((other, oi) => {
      const twin = universeById.get(other)
      if (!twin) fail('universes.yaml', `[${i}].distinct_from[${oi}]`, `unknown universe "${other}"`)
      else if (!twin.distinct_from.includes(u.id)) fail('universes.yaml', `[${i}].distinct_from[${oi}]`, `"${other}" must name "${u.id}" in its distinct_from too`)
    })
  })
  // The same number can stand for two histories, such as the MCU's Earth-616 and the comics'. Both must say they are not the same.
  const numbered = new Map<string, Universe[]>()
  for (const u of universes) {
    for (const name of u.designation ? [u.designation.name, ...u.designation.aliases.map((a) => a.name)] : []) {
      numbered.set(name, [...(numbered.get(name) ?? []), u])
    }
  }
  for (const [name, list] of numbered) {
    for (const u of list) {
      for (const other of list) {
        if (other !== u && !u.distinct_from.includes(other.id)) {
          fail('universes.yaml', `[${universes.indexOf(u)}].distinct_from`, `"${u.id}" and "${other.id}" are both ${name}; list each in the other's distinct_from, so they are never merged`)
        }
      }
    }
  }

  const entryById = new Map(entries.map(({ entry }) => [entry.id, entry]))
  const entryIds = new Set(entries.flatMap(({ entry }) => [entry.id, ...entry.variants.map(({ id }) => id)]))
  const entryOfUniverse = new Map<string, string>()

  const checkLinks = (file: string, source: string, field: string) => {
    const seen = new Set<string>()
    for (const id of linkedIds(source)) {
      if (!entryIds.has(id)) fail(file, field, `links to "${id}", which is not in the Compendium`)
      if (seen.has(entryOf(id))) fail(file, field, `links to "${entryOf(id)}" twice; link the first mention only`)
      seen.add(entryOf(id))
    }
  }

  /**
   * An entry whose name is a secret can be linked only from words that wait for the same title, or the link would give it
   * away before that title is watched.
   */
  const checkHiddenLinks = (file: string, source: string, revealedBy: string | null, field: string) => {
    for (const id of linkedIds(source)) {
      const introducers = entryById.get(entryOf(id))?.introduced_by ?? []
      if (introducers.length > 0 && (revealedBy === null || !introducers.includes(revealedBy))) {
        fail(file, field, `links to "${entryOf(id)}", whose name stays hidden until ${introducers.join(' or ')} is watched; these words are shown ${revealedBy === null ? 'to anyone' : `once ${revealedBy} is`}. Add it to that entry's introduced_by, or don't link it here`)
      }
    }
  }

  for (const { file, entry } of entries) {
    claim(entry.id, file, 'id')
    entry.introduced_by.forEach((id, i) => {
      if (!watchableIds.has(id)) fail(file, `introduced_by[${i}]`, `"${id}" is not a film or episode here`)
    })
    if (file !== `compendium/${entry.id}.yaml`) fail(file, 'id', `file must be named "${entry.id}.yaml"`)

    const described: { item: Entry | Entry['variants'][number]; at: string }[] = [
      { item: entry, at: '' }, ...entry.variants.map((variant, i) => ({ item: variant, at: `variants[${i}].` })),
    ]
    const checkReveal = (id: string | null, field: string) => {
      if (id !== null && !watchableIds.has(id)) fail(file, field, `"${id}" is not a film or episode here (or "none")`)
    }
    for (const { item, at } of described) {
      checkCitation(file, item.source, null, `${at}source`)
      checkReveal(item.description.revealed_by, `${at}description.revealed_by`)
      item.aliases.forEach((alias, i) => checkReveal(alias.revealed_by, `${at}aliases[${i}].revealed_by`))
      item.bio.forEach((chunk, i) => {
        checkReveal(chunk.revealed_by, `${at}bio[${i}].revealed_by`)
        checkCitation(file, chunk.source, null, `${at}bio[${i}].source`)
        checkLinks(file, chunk.text, `${at}bio[${i}].text`)
        checkHiddenLinks(file, chunk.text, chunk.revealed_by, `${at}bio[${i}].text`)
        if (linkedIds(chunk.text).some((id) => id === item.id)) fail(file, `${at}bio[${i}].text`, 'links to the page it is on')
      })
      if (item.universe !== undefined && !universeById.has(item.universe)) {
        fail(file, `${at}universe`, `unknown universe "${item.universe}"`)
      }
      if (item.image) for (const problem of imageProblems(dir, item.id, item.image.file)) fail(file, `${at}image.file`, problem)
    }

    if (entry.universe) {
      const twin = entryOfUniverse.get(entry.universe)
      if (twin) fail(file, 'universe', `"${entry.universe}" already has the entry "${twin}"`)
      entryOfUniverse.set(entry.universe, entry.id)
    }
    entry.related.forEach((id, i) => {
      if (!entryById.has(id)) fail(file, `related[${i}]`, `"${id}" is not in the Compendium`)
      if (id === entry.id || entry.related.indexOf(id) !== i) fail(file, `related[${i}]`, `"${id}" is this entry, or listed twice`)
    })
    entry.variants.forEach((variant, i) => {
      if (entryOf(variant.id) !== entry.id) fail(file, `variants[${i}].id`, `"${variant.id}" must look like "${entry.id}/some-name"`)
      claim(variant.id, file, `variants[${i}].id`)
      variant.introduced_by.forEach((id, n) => checkReveal(id, `variants[${i}].introduced_by[${n}]`))
    })
    const universe = (id: string | undefined) => (id === undefined ? null : (universeById.get(id) ?? null))
    const emblems = emblemsOf(
      { ...entry, universe: null, variants: entry.variants.map((variant) => ({ ...variant, universe: universe(variant.universe) })) }, null,
    ).variants
    emblems.forEach((emblem, i) => {
      const twin = emblems.findIndex((other, j) => j < i && tooAlike(emblem, other))
      if (twin >= 0) {
        fail(file, `variants[${i}].emblem`, `looks too much like "${entry.variants[twin]!.id}"; two of monogram, pattern and lane must differ`)
      }
    })
  }

  // A segment dated by another takes that one's date now, before anything reads a date.
  const everySegment = new Map(titles.flatMap(({ file, title }) => segmentsWithPaths(title).map((one) => [one.segment.id, { file, ...one }] as const)))
  const sameTimeAs = new Map<string, string>()
  for (const { file, at, segment } of everySegment.values()) {
    if (!('same_time_as' in segment.when)) continue
    const wanted = segment.when.same_time_as
    const target = everySegment.get(wanted)?.segment
    const field = `${at}.when.same_time_as`
    if (!target) fail(file, field, `unknown segment "${wanted}"`)
    else if (target === segment) fail(file, field, 'is this segment itself')
    else if ('same_time_as' in target.when) fail(file, field, `"${wanted}" takes its own date from "${target.when.same_time_as}"; name that one instead`)
    else if (!('start' in target.when)) fail(file, field, `"${wanted}" has no date to share`)
    else if (segment.placement === 'official' && target.placement !== 'official') {
      fail(file, `${at}.placement`, `can't be "official": its date is "${wanted}"'s, which is ${target.placement}`)
    } else {
      segment.when = { ...target.when }
      sameTimeAs.set(segment.id, wanted)
    }
  }

  const segments: PlacedSegment[] = []
  const segmentLinks: { file: string; segmentId: string; link: SegmentLink }[] = []
  const issues: { file: string; title: Title; run: string; issue: string }[] = []
  for (const { file, title } of titles) {
    const claimChild = (id: string, parent: string, pattern: string, shape: string, field: string) => {
      if (!new RegExp(`^${parent}/${pattern}$`).test(id)) {
        fail(file, field, `"${id}" must look like "${parent}/${shape}"`)
      }
      claim(id, file, field)
    }

    const checkCrossovers = (crossovers: Crossover[], home: string | null, field: string) => {
      const seen = new Set<string>()
      crossovers.forEach((c, i) => {
        const at = `${field}[${i}].universe`
        if (!universeById.has(c.universe)) fail(file, at, `unknown universe "${c.universe}"`)
        if (c.universe === home) fail(file, at, "is already the segment's own universe")
        if (seen.has(c.universe)) fail(file, at, `"${c.universe}" is listed twice`)
        seen.add(c.universe)
      })
    }

    const checkRecaps = (recaps: Recap[], owner: string, prefix: string) => {
      recaps.forEach((r, i) => {
        claimChild(r.id, owner, 'recap-[a-z0-9-]+', 'recap-some-name', `${prefix}recaps[${i}].id`)
      })
    }

    const checkWatchable = (
      w: { id: string; story_order?: StoryOrder | undefined; crossovers: Crossover[]; segments: Segment[] },
      prefix: string,
    ) => {
      if (w.story_order) {
        const { key, placement, source } = w.story_order
        const taken = storyKeys.get(key)
        if (taken) fail(file, `${prefix}story_order.key`, `${key} is already used by "${taken}"`)
        storyKeys.set(key, w.id)
        checkCitation(file, source, placement, `${prefix}story_order.source`)
      }
      checkCrossovers(w.crossovers, null, `${prefix}crossovers`)
      w.segments.forEach((s, i) => {
        const at = `${prefix}segments[${i}]`
        claimChild(s.id, w.id, '[a-z0-9]+(?:-[a-z0-9]+)*', 'some-name', `${at}.id`)
        checkCitation(file, s.source, s.placement, `${at}.source`)
        checkCrossovers(s.crossovers, s.universe, `${at}.crossovers`)
        if (Array.isArray(s.filming)) {
          const used = new Set<string>()
          s.filming.forEach((f, fi) => {
            const field = `${at}.filming[${fi}]`
            if (!placeIds.has(f.place)) fail(file, `${field}.place`, `unknown place "${f.place}"`)
            if (used.has(f.place)) fail(file, `${field}.place`, `"${f.place}" is listed twice; describe both uses in one entry`)
            used.add(f.place)
            checkCitation(file, f.source, null, `${field}.source`)
          })
        }
        const placed = { file, at, titleId: title.id, segment: s }
        segments.push(placed)
        const facts = checkFacts(placed, { entryById, entryIds, entryOfUniverse, universeIds: universeById, checkCitation }, fail)
        for (const link of facts.links) segmentLinks.push({ file, segmentId: s.id, link })
        // A row links each thing once, and links only to what it says is in it.
        const known = new Set([...facts.ids].map(entryOf))
        checkLinks(file, `${s.name} ${s.note ?? ''}`, `${at}.name and note`)
        checkHiddenLinks(file, `${s.name} ${s.note ?? ''}`, w.id, `${at}.name and note`)
        for (const id of linkedIds(`${s.name} ${s.note ?? ''}`)) {
          if (entryIds.has(id) && !known.has(entryOf(id))) fail(file, `${at}.appears`, `"${id}" is linked in the name or note; list it here, as "mentioned" if it is only talked about`)
        }
        const universe = universeById.get(s.universe)
        if (!universe) {
          fail(file, `${at}.universe`, `unknown universe "${s.universe}"`)
        } else if (universe.kind === 'sliding-time' && !('sliding' in s.when)) {
          fail(file, `${at}.when`, `must be {sliding: true}: "${s.universe}" slides along, so its stories are placed by when they were published`)
        } else if (universe.kind !== 'sliding-time' && 'sliding' in s.when) {
          fail(file, `${at}.when`, `can only be {sliding: true} in a universe of kind sliding-time; "${s.universe}" isn't one`)
        } else if (universe.kind === 'outside-time' && !('outside_time' in s.when)) {
          fail(file, `${at}.when`, `must be {outside_time: true}, because "${s.universe}" is outside time`)
        } else if (universe.kind !== 'outside-time' && 'outside_time' in s.when) {
          fail(file, `${at}.when`, `cannot be outside time, because "${s.universe}" is not an outside-time universe`)
        }
      })
    }

    claim(title.id, file, 'id')
    if (file !== `titles/${title.id}.yaml`) fail(file, 'id', `file must be named "${title.id}.yaml"`)
    checkRecaps(title.recaps, title.id, '')
    const { prefix } = TITLE_KINDS[title.kind as keyof typeof TITLE_KINDS]
    if (!title.id.startsWith(`${prefix}-`) || (prefix === 'comic' && title.id.startsWith('comic-series-'))) {
      fail(file, 'id', `must start with "${prefix}-" for kind "${title.kind}"`)
    }
    if (!canonSetIds.has(title.canon_set)) fail(file, 'canon_set', `unknown canon set "${title.canon_set}" (canon-sets.yaml)`)
    checkCitation(file, title.canon.source, null, 'canon.source')

    if (isRun(title)) continue
    if (!isSeries(title)) {
      if ('comic' in title && title.comic) issues.push({ file, title, run: title.comic.run, issue: title.comic.issue })
      checkWatchable(title, '')
      continue
    }

    const seasonNumbers = new Set<number>()
    title.seasons.forEach((season, si) => {
      const sp = `seasons[${si}].`
      claimChild(season.id, title.id, 's\\d{2,}', 's01', `${sp}id`)
      if (seasonNumbers.has(season.number)) fail(file, `${sp}number`, `season ${season.number} is listed twice`)
      seasonNumbers.add(season.number)
      checkRecaps(season.recaps, season.id, sp)

      const episodeNumbers = new Set<number>()
      season.episodes.forEach((episode, ei) => {
        const ep = `${sp}episodes[${ei}].`
        claimChild(episode.id, season.id, 'e\\d{2,}', 'e01', `${ep}id`)
        if (episodeNumbers.has(episode.number)) fail(file, `${ep}number`, `episode ${episode.number} is listed twice`)
        episodeNumbers.add(episode.number)
        checkRecaps(episode.recaps, episode.id, ep)
        checkWatchable(episode, ep)
      })
    })
  }

  // Each issue names its run, and no run has two issues with the same number.
  const runs = new Map(titles.filter(({ title }) => title.kind === 'comic-series').map(({ title }) => [title.id, title]))
  const printed = new Map<string, string>()
  for (const { file, title, run, issue } of issues) {
    const owner = runs.get(run)
    if (!owner) fail(file, 'comic.run', `"${run}" is not a comic series here`)
    else if (owner.canon_set !== title.canon_set) fail(file, 'canon_set', `differs from its run's, "${owner.canon_set}"`)
    const twin = printed.get(`${run} ${issue}`)
    if (twin) fail(file, 'comic.issue', `#${issue} of "${run}" is already "${twin}"`)
    printed.set(`${run} ${issue}`, title.id)
  }

  checkCustodyOrder(segments, fail)
  const segmentById = new Map(segments.map(({ segment }) => [segment.id, segment]))

  // Where a visitor set off from, and when something a later title tells of happened.
  for (const { file, segmentId, link } of segmentLinks) {
    const target = segmentById.get(link.segment)
    const own = segmentById.get(segmentId)!
    if (!target) {
      fail(file, link.where, `unknown segment "${link.segment}"`)
    } else if (link.kind === 'travelled' && !target.appears.some(({ id }) => id === link.id)) {
      fail(file, link.where, `"${link.id}" is not in "${link.segment}", so it can't have set off from there`)
    } else if (link.kind === 'at' && 'start' in target.when && 'start' in own.when) {
      const [then, told] = [parseDate(target.when.start)!, parseDate(own.when.end ?? own.when.start)!]
      if (endsBeforeStart(then, told)) fail(file, link.where, `"${link.segment}" comes later than this segment; "at" is for something that happened before, told of here`)
    }
  }
  for (const { file, entry } of entries) {
    entry.variants.forEach((variant, i) => {
      const link = variant.comes_from
      if (!link) return
      const at = `variants[${i}].comes_from`
      checkCitation(file, link.source, null, `${at}.source`)
      if (link.variant === variant.id || !entry.variants.some(({ id }) => id === link.variant)) {
        fail(file, `${at}.variant`, `"${link.variant}" is not another variant of this entry`)
      }
      const segment = segmentById.get(link.segment)
      if (!segment) fail(file, `${at}.segment`, `unknown segment "${link.segment}"`)
      else if (!segment.appears.some(({ id }) => id === variant.id)) fail(file, `${at}.segment`, `"${variant.id}" is not in "${link.segment}"`)
    })
  }

  const usedImages = new Set(entries.flatMap(({ entry }) => [entry, ...entry.variants].map(({ image }) => image?.file)))
  for (const file of imageFiles(dir)) {
    if (!usedImages.has(file)) fail(`images/compendium/${file}`, '', 'no entry uses this picture; add its image fields, or delete it')
  }

  aliases.forEach((a, i) => {
    if (ids.has(a.old)) fail('aliases.yaml', `[${i}].old`, `"${a.old}" is still a live id`)
    if (!ids.has(a.new)) fail('aliases.yaml', `[${i}].new`, `"${a.new}" does not exist`)
    if (aliases.findIndex((b) => b.old === a.old) !== i) fail('aliases.yaml', `[${i}].old`, `"${a.old}" is listed twice`)
  })

  // Share links hold a short hash of these ids. Two with the same hash would turn one into the other.
  const hashes = new Map<number, string>()
  for (const id of [...titles.map(({ title }) => title.id), ...aliases.map(({ old }) => hashedPart(old))]) {
    const twin = hashes.get(hashId(id))
    if (twin !== undefined && twin !== id) {
      const file = titles.find(({ title }) => title.id === id)?.file ?? 'aliases.yaml'
      fail(file, 'id', `"${id}" looks the same as "${twin}" in a share link; change whichever id has not been released`)
    }
    hashes.set(hashId(id), id)
  }

  if (problems.length > 0) throw new DataError(problems)
  return {
    canonSets, sources, places, universes, aliases, titles: titles.map(({ title }) => title), entries: entries.map(({ entry }) => entry),
    sameTimeAs,
  }
}
