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

/** Everyone and everything in a segment, including the entry about the universe it is set in. */
export function checkFacts({ file, at, segment: s }: PlacedSegment, compendium: Compendium, fail: Fail): Set<string> {
  const { entryById, entryIds, entryOfUniverse, universeIds, checkCitation } = compendium
  const setting = entryOfUniverse.get(s.universe)
  if (s.facts_source) checkCitation(file, s.facts_source, null, `${at}.facts_source`)
  const inIt = new Set<string>()

  const checkRef = (id: string, where: string): boolean => {
    const variants = entryById.get(id)?.variants ?? []
    if (!entryIds.has(id)) fail(file, where, `"${id}" is not in the Compendium`)
    else if (variants.length > 0) fail(file, where, `"${id}" has variants; name one of them: ${variants.map((v) => v.id).join(', ')}`)
    else return true
    return false
  }
  s.appears.forEach(({ id, source }, i) => {
    const where = `${at}.appears[${i}]`
    checkRef(id, `${where}.id`)
    if (source) checkCitation(file, source, null, `${where}.source`)
    if (inIt.has(id)) fail(file, `${where}.id`, `"${id}" is listed twice`)
    if (setting === id) fail(file, `${where}.id`, `"${id}" is the universe this segment is set in, so it already counts`)
    inIt.add(id)
  })
  if (setting) inIt.add(setting)

  /** A fact has to be about something in this segment. */
  const present = (id: string, where: string) => {
    if (checkRef(id, where) && !inIt.has(id)) fail(file, where, `"${id}" is not in this segment; list it under "appears" first`)
  }
  const typeOf = (id: string) => entryById.get(entryOf(id))?.type

  s.events.forEach((event, i) => {
    const where = `${at}.events[${i}]`
    present(event.who, `${where}.who`)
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
    present(c.item, `${where}.item`)
    if (typeOf(c.item) && typeOf(c.item) !== 'item') fail(file, `${where}.item`, `"${c.item}" is not an item`)
    for (const field of ['holder', 'from'] as const) {
      const id = c[field]
      if (!isHolder(id)) continue
      present(id, `${where}.${field}`)
      const type = typeOf(id)
      if (type && type !== 'character' && type !== 'group') fail(file, `${where}.${field}`, `"${id}" is a ${type}; only a character or a group can hold something`)
    }
    const before = last.get(c.item)
    if (before) {
      if (c.how === 'held') fail(file, `${where}.how`, `"held" is for the first record only; here ${before.holder} already has it`)
      if (c.how === 'kept' && c.holder !== before.holder) fail(file, `${where}.holder`, `can't have "kept" it: the record before gives it to ${before.holder}`)
      if (c.from !== undefined && before.holder !== 'unknown' && c.from !== before.holder) {
        fail(file, `${where}.from`, `contradicts the record before, which gives it to ${before.holder}`)
      }
    }
    if (c.source) checkCitation(file, c.source, null, `${where}.source`)
    last.set(c.item, c)
  })

  const seen = new Set<string>()
  s.locations.forEach((l, i) => {
    const where = `${at}.locations[${i}]`
    present(l.who, `${where}.who`)
    present(l.place, `${where}.place`)
    if (typeOf(l.place) && typeOf(l.place) !== 'place') fail(file, `${where}.place`, `"${l.place}" is not a place in the Compendium`)
    if (['place', 'concept'].includes(typeOf(l.who) ?? '')) fail(file, `${where}.who`, `"${l.who}" can't be somewhere`)
    if (seen.has(`${l.who} ${l.place}`)) fail(file, where, 'is listed twice')
    seen.add(`${l.who} ${l.place}`)
    if (l.source) checkCitation(file, l.source, null, `${where}.source`)
  })
  const membership = new Map<string, string>()
  s.membership.forEach((m, i) => {
    const where = `${at}.membership[${i}]`
    present(m.who, `${where}.who`)
    present(m.group, `${where}.group`)
    if (typeOf(m.group) && typeOf(m.group) !== 'group') fail(file, `${where}.group`, `"${m.group}" is not a group`)
    if (typeOf(m.who) && typeOf(m.who) !== 'character') fail(file, `${where}.who`, `"${m.who}" is not a character`)
    const pair = `${m.who} ${m.group}`
    const before = membership.get(pair)
    if (before !== undefined && (before === 'left') !== (m.how === 'joined')) {
      fail(file, `${where}.how`, `"${m.how}" can't follow "${before}" in the same segment`)
    }
    membership.set(pair, m.how)
    if (m.source) checkCitation(file, m.source, null, `${where}.source`)
  })
  return inIt
}

export type CustodyRecord = { segment: Segment; titleId: string; index: number; record: Custody }

/** Every custody record by item, in the order things happened: dated ones first, then outside time, then undated. */
export function custodyByItem(segments: readonly Pick<PlacedSegment, 'segment' | 'titleId'>[]): Map<string, CustodyRecord[]> {
  const items = new Map<string, CustodyRecord[]>()
  segments.forEach(({ segment, titleId }) => segment.custody.forEach((record, index) => {
    items.set(record.item, [...(items.get(record.item) ?? []), { segment, titleId, index, record }])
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
  for (const [item, records] of custodyByItem(segments)) {
    const where = ({ segment, index }: CustodyRecord) => [placed.get(segment.id)!.file, `${placed.get(segment.id)!.at}.custody[${index}]`] as const
    const firsts = records.filter((r, i) => r.segment.id !== records[i - 1]?.segment.id)
    const settled = (a: CustodyRecord, b: CustodyRecord) =>
      records.some(({ segment, record }) =>
        (segment.id === a.segment.id && record.after === b.segment.id) || (segment.id === b.segment.id && record.after === a.segment.id) ||
        (record.order_unknown !== undefined && (segment.id === a.segment.id || segment.id === b.segment.id)))

    firsts.forEach((b, i) => firsts.slice(0, i).forEach((a) => {
      const [wa, wb] = [window(a.segment.when), window(b.segment.when)]
      // Within one title the order in the file decides. Across titles, only the dates can.
      if (!wa || !wb || a.titleId === b.titleId || wa.end < wb.start || wb.end < wa.start || settled(a, b)) return
      fail(...where(b), `"${item}" also changes hands in "${a.segment.id}", and the dates don't say which came first; add "after: ${a.segment.id}", or "order_unknown" with a note`)
    }))
    records.forEach((r, i) => {
      const { after, how, holder } = r.record
      if (after !== undefined) {
        const other = records.find(({ segment }) => segment.id === after)
        const [mine, theirs] = [window(r.segment.when), other ? window(other.segment.when) : null]
        if (!other || after === r.segment.id) fail(where(r)[0], `${where(r)[1]}.after`, `"${after}" is not another segment with custody of "${item}"`)
        else if (mine && theirs && mine.end < theirs.start) fail(where(r)[0], `${where(r)[1]}.after`, `contradicts the dates: "${after}" is later`)
      }
      const before = records[i - 1]?.record
      if (how === 'kept' && before?.holder !== holder) {
        fail(where(r)[0], `${where(r)[1]}.how`, before ? `"kept" needs the same holder as the record before, which is ${before.holder}` : '"kept" needs a record before it; use "held"')
      }
      if (before && (before.how === 'destroyed' || before.how === 'split') && !['restored', 'created', 'copied', 'kept'].includes(how)) {
        fail(where(r)[0], `${where(r)[1]}.how`, `"${item}" was ${before.how} in the record before; only "restored", "created" or "copied" can follow`)
      }
    })
  }
}
