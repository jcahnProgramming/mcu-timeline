// Checks who is in a segment and what happens to them there: appearances, life events, custody, places and teams.
import { parseDate } from './dates.ts'
import { EVENT_KINDS, type Citation, type Custody, type Entry, type Segment } from './schema.ts'

type Fail = (file: string, field: string, message: string) => void

/** One segment, with what the checks need to know about where it came from. */
export type PlacedSegment = { file: string; at: string; titleId: string; segment: Segment }

type Compendium = {
  entryById: ReadonlyMap<string, Entry>
  /** Every entry and every variant. */
  entryIds: ReadonlySet<string>
  entryOfUniverse: ReadonlyMap<string, string>
  universeIds: { has: (id: string) => boolean }
  checkCitation: (file: string, citation: Citation, placement: null, field: string) => void
}

const entryOf = (id: string) => id.split('/')[0]!
const isHolder = (id: string | undefined): id is string => id !== undefined && id !== 'nobody' && id !== 'unknown'

/** Who someone is in one segment: themselves, or themselves visiting from another year. The two can be there together. */
export const visitorKey = (id: string, travelledFrom: string | undefined) => (travelledFrom === undefined ? id : `${id} from ${travelledFrom}`)
const visitorName = (id: string, travelledFrom: string | undefined) => (travelledFrom === undefined ? `"${id}"` : `"${id}" visiting from "${travelledFrom}"`)

/** A custody record's chain: the item itself, or the item visiting another year, whose records are kept apart. */
export const chainOf = (c: Custody) => visitorKey(c.item, c.travelled_from?.item)
/** Who has it, told apart from themselves visiting from another year. */
export const holderKey = (c: Pick<Custody, 'holder' | 'travelled_from'>) => visitorKey(c.holder, c.travelled_from?.holder)

/** A segment named by a fact, to be checked once every segment is known: a visitor's starting point, or when an event happened. */
export type SegmentLink = { kind: 'travelled' | 'at'; id: string; segment: string; where: string }

/** The earliest and latest day a segment could mean, as numbers that compare. Null when it has no date. */
function window(when: Segment['when']): { start: number; end: number } | null {
  if (!('start' in when)) return null
  const start = parseDate(when.start)!
  const end = parseDate(when.end ?? when.start)!
  return {
    start: start.year * 10000 + (start.month ?? 1) * 100 + (start.day ?? 1),
    end: end.year * 10000 + (end.month ?? 12) * 100 + (end.day ?? 31),
  }
}

/**
 * Everyone and everything in a segment, including the entry about the universe it is set in, and the other segments its facts
 * name, for validate.ts to check once it has them all.
 */
export function checkFacts(
  { file, at, segment: s }: PlacedSegment, compendium: Compendium, fail: Fail,
): { ids: Set<string>; links: SegmentLink[] } {
  const { entryById, entryIds, entryOfUniverse, universeIds, checkCitation } = compendium
  const setting = entryOfUniverse.get(s.universe)
  if (s.facts_source) checkCitation(file, s.facts_source, null, `${at}.facts_source`)
  const inIt = new Set<string>()
  const links: SegmentLink[] = []
  const travelled = (id: string, segment: string | undefined, where: string) => {
    if (segment !== undefined) links.push({ kind: 'travelled', id, segment, where })
  }

  const checkRef = (id: string, where: string): boolean => {
    const variants = entryById.get(id)?.variants ?? []
    if (!entryIds.has(id)) fail(file, where, `"${id}" is not in the Compendium`)
    else if (variants.length > 0) fail(file, where, `"${id}" has variants; name one of them: ${variants.map((v) => v.id).join(', ')}`)
    else return true
    return false
  }
  s.appears.forEach(({ id, source, travelled_from: from }, i) => {
    const where = `${at}.appears[${i}]`
    checkRef(id, `${where}.id`)
    if (source) checkCitation(file, source, null, `${where}.source`)
    const key = visitorKey(id, from)
    if (inIt.has(key)) fail(file, `${where}.id`, `${visitorName(id, from)} is listed twice${from === undefined ? '; if one of them is visiting from another year, give it "travelled_from"' : ''}`)
    if (setting === id) fail(file, `${where}.id`, `"${id}" is the universe this segment is set in, so it already counts`)
    if (from === s.id) fail(file, `${where}.travelled_from`, 'is this segment itself; name the segment they set off from')
    travelled(id, from, `${where}.travelled_from`)
    inIt.add(key)
  })
  if (setting) inIt.add(setting)
  // Acting through another's body: that body is in this segment too, as itself, and is someone else.
  s.appears.forEach(({ id, type, through }, i) => {
    if (through === undefined) return
    const where = `${at}.appears[${i}].through`
    if (through === id) fail(file, where, 'is this same one; "through" names the other body they act through')
    else if (type === 'mentioned') fail(file, where, 'makes no sense for someone only "mentioned": they don\'t act here')
    else if (!s.appears.some((other) => other.id === through && other.type !== 'mentioned')) {
      fail(file, where, `"${through}" is not in this segment; list the body they act through under "appears" as itself, and not as "mentioned"`)
    }
  })

  /** A fact has to be about something in this segment, and about the same one: the visitor or the one who lives here. */
  const present = (id: string, where: string, from?: string) => {
    if (checkRef(id, where) && !inIt.has(visitorKey(id, from))) {
      fail(file, where, `${visitorName(id, from)} is not in this segment; list it under "appears"${from === undefined ? '' : ' with the same "travelled_from"'} first`)
    }
  }
  const typeOf = (id: string) => entryById.get(entryOf(id))?.type

  s.events.forEach((event, i) => {
    const where = `${at}.events[${i}]`
    present(event.who, `${where}.who`, event.travelled_from)
    if (event.at === s.id) fail(file, `${where}.at`, 'is this segment itself; leave "at" out')
    if (event.at !== undefined) links.push({ kind: 'at', id: event.who, segment: event.at, where: `${where}.at` })
    const type = typeOf(event.who)
    const kinds: readonly string[] = type && type in EVENT_KINDS ? EVENT_KINDS[type as keyof typeof EVENT_KINDS] : []
    if (type && !kinds.includes(event.kind)) {
      fail(file, `${where}.kind`, `"${event.kind}" doesn't happen to a ${type}${kinds.length > 0 ? `; use ${kinds.join(', ')}` : ', which has no events'}`)
    }
    if (event.to !== undefined && !universeIds.has(event.to)) fail(file, `${where}.to`, `unknown universe "${event.to}"`)
    if (event.source) checkCitation(file, event.source, null, `${where}.source`)
  })

  const last = new Map<string, Custody>()
  s.custody.forEach((c, i) => {
    const where = `${at}.custody[${i}]`
    const visit = c.travelled_from ?? {}
    present(c.item, `${where}.item`, visit.item)
    if (typeOf(c.item) && typeOf(c.item) !== 'item') fail(file, `${where}.item`, `"${c.item}" is not an item`)
    for (const field of ['item', 'holder', 'from'] as const) {
      if (visit[field] === s.id) fail(file, `${where}.travelled_from.${field}`, 'is this segment itself; name the segment it set off from')
      if (field === 'item' || isHolder(c[field])) travelled(c[field] as string, visit[field], `${where}.travelled_from.${field}`)
    }
    for (const field of ['holder', 'from'] as const) {
      const id = c[field]
      if (!isHolder(id)) continue
      present(id, `${where}.${field}`, visit[field])
      const type = typeOf(id)
      // A thing can be inside another, as a stone is set in a gauntlet. The gauntlet's own records say who has that.
      if (type === 'item' && entryOf(id) === entryOf(c.item)) fail(file, `${where}.${field}`, `"${id}" is the item itself`)
      else if (type && type !== 'character' && type !== 'group' && type !== 'item') {
        fail(file, `${where}.${field}`, `"${id}" is a ${type}; only a character, a group, or an item it is set in can hold something`)
      }
    }
    const before = last.get(chainOf(c))
    if (before) {
      if (c.how === 'held') fail(file, `${where}.how`, `"held" is for the first record only; here ${before.holder} already has it`)
      if (c.how === 'kept' && holderKey(c) !== holderKey(before)) fail(file, `${where}.holder`, `can't have "kept" it: the record before gives it to ${before.holder}`)
      // Put back from a visit to another year: who brings it back is in the visit's own records.
      const from = c.from === undefined ? undefined : visitorKey(c.from, visit.from)
      if (from !== undefined && c.how !== 'returned' && before.holder !== 'unknown' && from !== holderKey(before)) {
        fail(file, `${where}.from`, `contradicts the record before, which gives it to ${before.holder}`)
      }
    }
    if (c.source) checkCitation(file, c.source, null, `${where}.source`)
    last.set(chainOf(c), c)
  })

  const seen = new Set<string>()
  s.locations.forEach((l, i) => {
    const where = `${at}.locations[${i}]`
    present(l.who, `${where}.who`, l.travelled_from)
    present(l.place, `${where}.place`)
    travelled(l.who, l.travelled_from, `${where}.travelled_from`)
    if (typeOf(l.place) && typeOf(l.place) !== 'place') fail(file, `${where}.place`, `"${l.place}" is not a place in the Compendium`)
    if (['place', 'concept'].includes(typeOf(l.who) ?? '')) fail(file, `${where}.who`, `"${l.who}" can't be somewhere`)
    const pair = `${visitorKey(l.who, l.travelled_from)} ${l.place}`
    if (seen.has(pair)) fail(file, where, 'is listed twice')
    seen.add(pair)
    if (l.source) checkCitation(file, l.source, null, `${where}.source`)
  })
  const membership = new Map<string, string>()
  s.membership.forEach((m, i) => {
    const where = `${at}.membership[${i}]`
    present(m.who, `${where}.who`, m.travelled_from)
    present(m.group, `${where}.group`)
    travelled(m.who, m.travelled_from, `${where}.travelled_from`)
    if (typeOf(m.group) && typeOf(m.group) !== 'group') fail(file, `${where}.group`, `"${m.group}" is not a group`)
    if (typeOf(m.who) && typeOf(m.who) !== 'character') fail(file, `${where}.who`, `"${m.who}" is not a character`)
    const pair = `${visitorKey(m.who, m.travelled_from)} ${m.group}`
    const before = membership.get(pair)
    if (before !== undefined && (before === 'left') !== (m.how === 'joined')) {
      fail(file, `${where}.how`, `"${m.how}" can't follow "${before}" in the same segment`)
    }
    membership.set(pair, m.how)
    if (m.source) checkCitation(file, m.source, null, `${where}.source`)
  })
  return { ids: new Set([...s.appears.map(({ id }) => id), ...(setting ? [setting] : [])]), links }
}

export type CustodyRecord = { segment: Segment; titleId: string; index: number; record: Custody }

/**
 * Every custody record by chain, in the order things happened: dated ones first, then outside time, then undated. A chain is an
 * item, or an item visiting another year (`chainOf`), whose records are apart from the item's own.
 */
export function custodyByItem(segments: readonly Pick<PlacedSegment, 'segment' | 'titleId'>[]): Map<string, CustodyRecord[]> {
  const items = new Map<string, CustodyRecord[]>()
  segments.forEach(({ segment, titleId }) => segment.custody.forEach((record, index) => {
    items.set(chainOf(record), [...(items.get(chainOf(record)) ?? []), { segment, titleId, index, record }])
  }))
  const order = new Map(segments.map(({ segment }, i) => [segment.id, i]))
  const rank = ({ segment: { when } }: CustodyRecord) => ('start' in when ? 0 : 'outside_time' in when ? 1 : 2)
  for (const records of items.values()) {
    records.sort((a, b) => {
      if (a.segment.id === b.segment.id) return a.index - b.index
      const [wa, wb] = [window(a.segment.when), window(b.segment.when)]
      return rank(a) - rank(b) || (wa && wb ? wa.start - wb.start || wa.end - wb.end : 0) || order.get(a.segment.id)! - order.get(b.segment.id)!
    })
    // "after" moves a segment's records to just behind the segment it names.
    for (const { segment, record } of [...records]) {
      if (record.after === undefined) continue
      const moved = records.filter((r) => r.segment.id === segment.id)
      const rest = records.filter((r) => r.segment.id !== segment.id)
      const behind = rest.findLastIndex((r) => r.segment.id === record.after)
      if (behind >= 0) records.splice(0, records.length, ...rest.slice(0, behind + 1), ...moved, ...rest.slice(behind + 1))
    }
  }
  return items
}

/** The order across titles, and what can't follow what. */
export function checkCustodyOrder(segments: readonly PlacedSegment[], fail: Fail): void {
  const placed = new Map(segments.map((one) => [one.segment.id, one]))
  for (const [chain, records] of custodyByItem(segments)) {
    const item = chain.replace(' from ', '", visiting from "')
    const where = ({ segment, index }: CustodyRecord) => [placed.get(segment.id)!.file, `${placed.get(segment.id)!.at}.custody[${index}]`] as const
    const firsts = records.filter((r, i) => r.segment.id !== records[i - 1]?.segment.id)
    // "after" puts a segment just behind the one it names. Within a title the order in the file decides, so that places the one
    // segment against every segment of the other's title, both ways round.
    const titleOf = (id: string | undefined) => (id === undefined ? undefined : placed.get(id)?.titleId)
    const places = (one: string, other: string | undefined, title: string) => one === other ? false : titleOf(other) === title
    const settled = (a: CustodyRecord, b: CustodyRecord) =>
      records.some(({ segment, record, titleId }) =>
        (segment.id === a.segment.id && places(a.segment.id, record.after, b.titleId)) ||
        (segment.id === b.segment.id && places(b.segment.id, record.after, a.titleId)) ||
        (record.after === a.segment.id && titleId === b.titleId) || (record.after === b.segment.id && titleId === a.titleId) ||
        (record.order_unknown !== undefined && (segment.id === a.segment.id || segment.id === b.segment.id)))

    firsts.forEach((b, i) => firsts.slice(0, i).forEach((a) => {
      const [wa, wb] = [window(a.segment.when), window(b.segment.when)]
      // Within one title the order in the file decides. Across titles, only the dates can.
      if (!wa || !wb || a.titleId === b.titleId || wa.end < wb.start || wb.end < wa.start || settled(a, b)) return
      fail(...where(b), `"${item}" also changes hands in "${a.segment.id}", and the dates don't say which came first; add "after: ${a.segment.id}", or "order_unknown" with a note`)
    }))
    records.forEach((r, i) => {
      const { after, how } = r.record
      if (after !== undefined) {
        const other = records.find(({ segment }) => segment.id === after)
        const [mine, theirs] = [window(r.segment.when), other ? window(other.segment.when) : null]
        if (!other || after === r.segment.id) fail(where(r)[0], `${where(r)[1]}.after`, `"${after}" is not another segment with custody of "${item}"`)
        else if (mine && theirs && mine.end < theirs.start) fail(where(r)[0], `${where(r)[1]}.after`, `contradicts the dates: "${after}" is later`)
      }
      const before = records[i - 1]?.record
      if (how === 'kept' && (!before || holderKey(before) !== holderKey(r.record))) {
        fail(where(r)[0], `${where(r)[1]}.how`, before ? `"kept" needs the same holder as the record before, which is ${before.holder}` : '"kept" needs a record before it; use "held"')
      }
      if (before && (before.how === 'destroyed' || before.how === 'split') && !['restored', 'created', 'copied', 'kept'].includes(how)) {
        fail(where(r)[0], `${where(r)[1]}.how`, `"${item}" was ${before.how} in the record before; only "restored", "created" or "copied" can follow`)
      }
    })
  }
}
