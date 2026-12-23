// What a Compendium timeline shows: rows of marks, or rows of who had something and who was there. Everything here has been
// through the shield, so whatever is hidden isn't in it. Nothing is filled in: a gap between two parts is unknown unless the
// data says otherwise.
import { byPart, isThere, TYPE_NAMES } from '../compendium/appearances.ts'
import { formatYear, formatYears } from '../data/formatDate.ts'
import {
  appearanceKey, type AppearanceType, type Citation, type Compendium, type CustodyRecord, type Entry, type FullEntry, type Holder, type Lives,
  type LifeEvent, type Segment, type Watchable,
} from '../data/queries.ts'
import { hidesSegment, isUnintroduced, shieldEntry, shieldSegment, watchableName, type Shield, type ShownEntry } from '../shield/shield.ts'
import { laneStyle, type LaneStyle } from '../timeline/lanes.ts'
import { stretchOf, type Stretch } from './axis.ts'
import type { SpanLook, TagKind } from './words.ts'

export type Tag = { kind: TagKind; text: string | null }

/** When something is: a stretch of years, or a place in the No year column. */
export type When = Stretch | 'outside-time' | 'undated'
export const isDated = (when: When): when is Stretch => typeof when !== 'string'

/** Whoever has it, as it may be named. */
export type Who = { name: string; entry: ShownEntry | null }

export type Item = {
  /** For React and to remember what is open. Never drawn, because it can hold the id of a hidden variant. */
  key: string
  when: When
  /** When the whole part it is in is set. Null when that has no years, or there is no part. */
  part: Stretch | null
  /** Through the shield already. Null for a stretch that nothing is known about. */
  segment: Segment | null
  hidden: boolean
  /** What a reveal has to open to show this. */
  reveals: string[]
  /** A mark's shape. Null when it is hidden, and for a span. `told`: a later part says something happened to them then. */
  shape: AppearanceType | 'told' | null
  /** True for a mark of something a later part tells of: they aren't seen in the part it is drawn at. */
  told: boolean
  /** How a span is drawn. Null for a mark. */
  span: SpanLook | null
  /** The words on the timeline itself. */
  label: string
  who: ShownEntry | null
  lane: LaneStyle
  tags: Tag[]
  /** For the panel: "From", "To", "Where". */
  facts: { label: string; who: Who[] }[]
  text: string[]
  sources: Citation[]
  premiere: string
}

export type Row = {
  key: string
  name: string
  about: string
  entry: ShownEntry
  lane: LaneStyle | null
  kind: 'marks' | 'band'
  items: Item[]
}

/** Two rows that meet at one time. */
export type Link = { from: string; to: string; when: When; kind: 'branch' | 'copy' | 'becomes' | 'meet'; hidden: boolean }

/** Rows that wait behind a button. */
export type Extra = { id: 'others' | 'where' | 'parts' | 'people' | 'visits'; label: string; rows: Row[] }

export type EntityTimeline = {
  rows: Row[]
  extras: Extra[]
  links: Link[]
  /** People or things that can't be named yet, so they have no row. */
  unnamed: number
  /** What the first column is called. */
  heading: string
  /** True when there is custody, and all of it is unknown. */
  custodyUnknown: boolean
  /** True for an item that nobody has entered any custody for. */
  noCustody: boolean
}

export type World = {
  /** The index: names and emblems of anyone a row or a fact names. */
  compendium: Compendium
  /** What happens to the entry, from its file. Anything about others that its rows need is in it too. */
  lives: Lives
  /** For each other entry with a row: the parts they play in this entry's segments. */
  cast: ReadonlyMap<string, { segmentId: string; type: AppearanceType }[]>
  segments: Segment[]
  watchables: Pick<Watchable, 'id' | 'releaseDate'>[]
  universes: { id: string; name: string }[]
  shield: Shield
}

const MAIN_PEOPLE = 6
export const LINK_NAMES: Record<Link['kind'], string> = { branch: 'Splits off', copy: 'Copied', becomes: 'Becomes', meet: 'Same part' }

/** The order things happen in: by date, then outside time, then those nobody can date. */
const rank = (when: When) => (isDated(when) ? 0 : when === 'outside-time' ? 1 : 2)
const inOrder = (a: When, b: When) => rank(a) - rank(b) || (isDated(a) && isDated(b) ? a.from - b.from || a.to - b.to : 0)

export function buildTimeline(entry: FullEntry, world: World): EntityTimeline {
  const { compendium, lives, shield } = world
  const names = compendium.watchableNames
  const raw = new Map(world.segments.map((segment) => [segment.id, segment]))
  const premieres = new Map(world.watchables.map(({ id, releaseDate }) => [id, releaseDate]))
  const universeNames = new Map(world.universes.map(({ id, name }) => [id, name]))
  const shown = (id: string) => shieldEntry(compendium.byId.get(id)!, shield, names)
  const whenOf = (id: string): When => {
    const { date } = raw.get(id)!
    return stretchOf(date) ?? (date.kind as 'outside-time' | 'undated')
  }
  const byWhen = (a: { segmentId: string }, b: { segmentId: string }) => inOrder(whenOf(a.segmentId), whenOf(b.segmentId))
  /** Someone who can't be named yet goes by their entry's name, as everywhere else. */
  const who = (id: string): Who => {
    const { parentId } = compendium.byId.get(id)!
    const own = shown(id)
    // A whole entry nobody may know of yet: never linked, so its address isn't in the page.
    if (parentId === null && own.hidden) return { name: own.name, entry: null }
    if (parentId === null || own.promoted) return { name: own.hidden ? compendium.byId.get(parentId!)!.name : own.name, entry: own.hidden ? shown(parentId!) : own }
    return { name: compendium.byId.get(parentId)!.name, entry: own.hidden ? shown(parentId) : own }
  }
  /** "2023": the year a visitor set off from. */
  const yearOf = (segmentId: string) => {
    const when = whenOf(segmentId)
    return isDated(when) ? formatYear(Math.floor(when.from)) : 'another time'
  }
  /** Someone holding it, an item it is inside, and who came from another year. */
  const holder = (one: Holder, travelledFrom: string | null = null): Who => {
    if (one.kind !== 'entry') return { name: one.kind === 'nobody' ? 'Nobody' : 'Unknown', entry: null }
    const named = who(one.id)
    const inside = compendium.byId.get(one.id)!.type === 'item' && !named.name.startsWith('An ')
    const name = inside ? `Inside ${named.name.replace(/^The /, 'the ')}` : named.name
    return { ...named, name: travelledFrom === null ? name : `${name} (from ${yearOf(travelledFrom)})` }
  }

  /** What every item in a segment has in common. `owner` is whose row it is in. */
  const common = (segmentId: string, owner: Entry) => {
    const segment = raw.get(segmentId)!
    const secret = isUnintroduced(shield, owner.id, owner.introducedBy)
    const hidden = secret || hidesSegment(shield, segment)
    const when = whenOf(segmentId)
    return {
      when,
      part: isDated(when) ? when : null,
      // A variant nobody may know of: not even which part it is in, when the part itself would show.
      segment: secret && !hidesSegment(shield, segment) ? shieldSegment(segment, { ...shield, watched: new Set(), revealed: new Set() }) : shieldSegment(segment, shield),
      hidden,
      reveals: [...(secret ? [owner.id] : []), ...(hidesSegment(shield, segment) ? [segment.id] : [])],
      lane: laneStyle({ id: segment.universeId, name: segment.universeName }),
      premiere: premieres.get(segment.watchableId) ?? '',
      told: false,
    }
  }

  /**
   * What happens to them at this moment, as themselves or as a visitor from `travelledFrom`. An event with `at` happened at that
   * segment, and is drawn there, but the part that tells of it is what hides it.
   */
  const eventsOf = (id: string, segmentId: string, travelledFrom: string | null = null) =>
    lives.events.filter((event) => event.entryId === id && (event.at ?? event.segmentId) === segmentId && event.travelledFrom === travelledFrom)
  const toldHidden = (event: LifeEvent) => hidesSegment(shield, raw.get(event.segmentId)!)
  const shownEvents = (id: string, segmentId: string, travelledFrom: string | null = null) =>
    eventsOf(id, segmentId, travelledFrom).filter((event) => !toldHidden(event))
  const eventTag = ({ kind, text, to }: LifeEvent): Tag => ({
    kind, text: to === null ? text : `${text} To: ${universeNames.get(to) ?? 'another universe'}.`,
  })
  const eventTags = (id: string, segmentId: string, travelledFrom: string | null = null): Tag[] => {
    const all = eventsOf(id, segmentId, travelledFrom)
    const tags = all.filter((event) => !toldHidden(event)).map(eventTag)
    return all.some(toldHidden) ? [...tags, HIDDEN_TAG] : tags
  }
  const HIDDEN_TAG: Tag = { kind: 'hidden', text: null }
  /** Acting through another's body. Whose body it is stays hidden until that one may be named, as well as the part. */
  const throughTags = (through: string | null): Tag[] => {
    if (through === null) return []
    const body = shown(through)
    return body.hidden ? [HIDDEN_TAG] : [{ kind: 'through', text: `Through ${body.name}.` }]
  }
  /**
   * The fourth thing that closes a gap: a part shows them vanish, and the next part on the row shows them back. Hidden when the
   * part that tells either is. Only those two parts: a blip somewhere between leaves the gap unknown.
   */
  const vanished = (id: string, before: string, after: string): 'vanished' | 'hidden' | null => {
    const gone = eventsOf(id, before).filter(({ kind }) => kind === 'blip')
    const back = eventsOf(id, after).filter(({ kind }) => kind === 'unblip')
    if (gone.length === 0 || back.length === 0) return null
    return [...gone, ...back].some(toldHidden) ? 'hidden' : 'vanished'
  }

  const nameOfRow = (owner: ShownEntry) => owner.name
  const laneOf = ({ universe }: ShownEntry) => (universe === null ? null : laneStyle(universe))

  /**
   * Their parts, as themselves, or with `travelledFrom` as a visitor from that segment: a visit is a row of its own. Something a
   * later part tells of, at a part they aren't in, is a mark of its own there.
   */
  function marksRow(owner: FullEntry, key: string, about?: string, travelledFrom: string | null = null): Row {
    const own = shieldEntry(owner, shield, names)
    const parts = owner.appearances.filter((one) => one.travelledFrom === travelledFrom)
    const visit: Tag[] = travelledFrom === null ? [] : [{ kind: 'visit', text: `From ${yearOf(travelledFrom)}.` }]
    const items = parts.map(({ segmentId, type, through }): Item => {
      const base = common(segmentId, owner)
      const events = [...throughTags(through), ...eventTags(owner.id, segmentId, travelledFrom)]
      const source = lives.appearanceSources.get(appearanceKey(segmentId, owner.id, travelledFrom))
      return {
        ...base,
        key: `${key} ${segmentId}`,
        shape: base.hidden ? null : type,
        span: null,
        label: watchableName(base.segment),
        who: null,
        tags: base.hidden ? (events.length > 0 ? [HIDDEN_TAG] : []) : [...visit, ...events],
        facts: [],
        text: [],
        sources: base.hidden ? [] : [...(source ? [source] : []), ...shownEvents(owner.id, segmentId, travelledFrom)],
      }
    })
    const inParts = new Set(parts.map(({ segmentId }) => segmentId))
    const told = lives.events.filter((event) => event.entryId === owner.id && event.at !== null && event.travelledFrom === travelledFrom && !inParts.has(event.at))
    const toldItems = told.map((event, i): Item => {
      const base = common(event.segmentId, owner)
      const when = whenOf(event.at!)
      return {
        ...base,
        when,
        part: isDated(when) ? when : null,
        key: `${key} ${event.segmentId} told ${i}`,
        told: true,
        shape: base.hidden ? null : 'told',
        span: null,
        label: watchableName(base.segment),
        who: null,
        tags: base.hidden ? [HIDDEN_TAG] : [eventTag(event)],
        facts: [],
        text: base.hidden ? [] : [`Told in ${watchableName(base.segment)}. They aren't seen at this moment.`],
        sources: base.hidden ? [] : [event],
      }
    })
    const there = parts.filter(({ type }) => isThere(type)).length
    return {
      key, name: nameOfRow(own), entry: own, lane: laneOf(own), kind: 'marks', items: [...items, ...toldItems].sort((a, b) => inOrder(a.when, b.when)),
      about: about ?? (there === 0 ? 'Only mentioned' : `${there} ${there === 1 ? 'part' : 'parts'}`),
    }
  }

  /** Each visit from another year, on a row of its own. Never "first": a visit is not where they begin. */
  function visitRows(owner: FullEntry): Row[] {
    const from = [...new Set(owner.appearances.map(({ travelledFrom }) => travelledFrom).filter((one) => one !== null))]
    return from.map((segmentId) => {
      const row = marksRow(owner, `${owner.id} from ${segmentId}`, 'A visit', segmentId)
      return { ...row, name: `${row.name}, from ${yearOf(segmentId)}` }
    })
  }

  /** Stretches between what is known. Each is unknown, unless `bridge` says what the later item knows about it. */
  function withGaps(items: Item[], apart: string, bridge: (before: Item, after: Item, index: number) => 'joined' | 'nobody' | 'vanished' | 'hidden' | null): Item[] {
    const spans: Item[] = []
    items.forEach((item, i) => {
      const before = items[i - 1]
      if (before && isDated(before.when) && isDated(item.when) && item.when.from > before.when.to) {
        const gap = { from: before.when.to, to: item.when.from }
        const known = bridge(before, item, i)
        // What the later part says of the years before it is hidden with that part.
        if (known === 'joined' && !before.hidden && !item.hidden) before.when = { from: before.when.from, to: gap.to }
        else {
          const look: SpanLook = before.hidden || item.hidden || known === 'hidden' ? 'hidden' : known === 'nobody' || known === 'vanished' ? known : 'unknown'
          spans.push(stretch(`${item.key} before`, gap, look, item.lane, apart))
        }
      }
      spans.push(item)
    })
    return spans
  }

  const custodyRow = (owner: Entry, records: CustodyRecord[], key: string): Row => {
    const own = shieldEntry(owner, shield, names)
    const times = sharedOut(records.map(({ segmentId }) => whenOf(segmentId)))
    const inSegment = Map.groupBy(records, ({ segmentId }) => segmentId)
    const items = records.map((record, i): Item => {
      const base = common(record.segmentId, owner)
      const turn = inSegment.get(record.segmentId)!.indexOf(record)
      const has = holder(record.holder, record.travelled.holder)
      // The one before is hidden, so who it came from would say what that one hides.
      const earlierHidden = i > 0 && common(records[i - 1]!.segmentId, owner).hidden
      const from: Who = earlierHidden ? { name: 'Hidden', entry: null } : record.from ? holder(record.from, record.travelled.from) : { name: 'Unknown', entry: null }
      const look: SpanLook = base.hidden ? 'hidden' : record.holder.kind === 'entry' ? 'held' : record.holder.kind
      const handover = record.how === 'held' || record.how === 'kept' ? null : record.how
      const where = lives.locations.filter((one) => one.segmentId === record.segmentId && one.entryId === owner.id)
      return {
        ...base,
        when: times[i]!,
        key: `${key} ${record.segmentId} ${turn}`,
        shape: null,
        span: look,
        label: base.hidden ? 'Hidden' : record.how === 'destroyed' ? 'Destroyed' : record.how === 'split' ? 'In pieces' : record.how === 'returned' ? 'Put back' : has.name,
        who: base.hidden ? null : has.entry,
        tags: base.hidden ? [HIDDEN_TAG] : [
          ...(i === 0 && record.travelled.item !== null ? [{ kind: 'visit' as const, text: `Brought from ${yearOf(record.travelled.item)}.` }] : []),
          ...(handover ? [{ kind: handover, text: record.text }] : []),
        ],
        facts: base.hidden
          ? []
          : [
              ...(record.how === 'kept' ? [] : [{ label: 'From', who: [from] }]),
              { label: record.how === 'kept' ? 'Still with' : 'To', who: [has] },
              ...(where.length > 0 ? [{ label: 'Where', who: where.map(({ placeId }) => who(placeId)) }] : []),
            ],
        text: base.hidden ? [] : [handover ? null : record.text, record.orderNote].filter((text) => text !== null),
        sources: base.hidden ? [] : [record],
      }
    })
    const spans = withGaps(items, 'Gone', (_, __, i) => (records[i]!.how === 'kept' ? 'joined' : null))
    const dated = spans.filter(({ when }) => isDated(when))
    const [first, last] = [dated[0], dated.at(-1)]
    if (first) {
      // It was somewhere before, and it is somewhere still, unless it was made or destroyed there.
      const [start, end] = [(first.when as Stretch).from, (last!.when as Stretch).to]
      const opening = records[0]!.how
      // One that split off from another was the other until then.
      const began = opening === 'created' || opening === 'copied' || lives.origins.some(({ id }) => id === owner.id)
      if (first.hidden || !began) {
        spans.unshift(stretch(`${key} before`, { from: -Infinity, to: start }, first.hidden ? 'hidden' : 'unknown', first.lane))
      }
      const ending = records.findLast(({ segmentId }) => isDated(whenOf(segmentId)))!.how
      spans.splice(spans.indexOf(last!) + 1, 0, stretch(`${key} after`, { from: end, to: Infinity }, last!.hidden ? 'hidden' : ending === 'destroyed' ? 'nobody' : 'unknown', last!.lane))
    }
    const changes = records.filter(({ how }) => how !== 'held' && how !== 'kept').length
    return {
      key, name: nameOfRow(own), entry: own, lane: laneOf(own), kind: 'band', items: spans,
      about: `Who had it · ${changes === 0 ? 'no handovers' : changes === 1 ? '1 handover' : `${changes} handovers`}`,
    }
  }

  /** A row of where something was, or of when someone was somewhere. The stays are in order already. */
  type Stay = { segmentId: string; label: string; who: string | null; span: SpanLook; tags: Tag[]; facts: Item['facts']; text: string[]; sources: Citation[] }
  const stayRow = (owner: Entry, head: { key: string; name: string; about: string; entry: ShownEntry }, stays: Stay[], bridge: (i: number) => 'joined' | 'nobody' | 'vanished' | 'hidden' | null, apart = 'Gone'): Row => {
    const times = sharedOut(stays.map(({ segmentId }) => whenOf(segmentId)))
    const items = stays.map((stay, i): Item => {
      const base = common(stay.segmentId, owner)
      return {
        ...base,
        when: times[i]!,
        key: `${head.key} ${stay.segmentId} ${i}`,
        shape: null,
        span: base.hidden ? 'hidden' : stay.span,
        label: base.hidden ? 'Hidden' : stay.label,
        who: base.hidden || stay.who === null ? null : who(stay.who).entry,
        tags: base.hidden ? (stay.tags.length > 0 ? [HIDDEN_TAG] : []) : stay.tags,
        facts: base.hidden ? [] : stay.facts,
        text: base.hidden ? [] : stay.text,
        sources: base.hidden ? [] : stay.sources,
      }
    })
    return { ...head, lane: laneOf(head.entry), kind: 'band', items: withGaps(items, apart, (_, __, i) => bridge(i)) }
  }

  const whereRow = (owner: Entry): Row | null => {
    const stays = lives.locations.filter(({ entryId }) => entryId === owner.id).sort(byWhen)
    if (stays.length === 0) return null
    const places = new Set(stays.map(({ placeId }) => placeId))
    return stayRow(
      owner,
      {
        key: 'where', name: 'Where it was', about: `${places.size} ${places.size === 1 ? 'place' : 'places'} in the story`,
        // Its own emblem: a place's would show where it was before the part is watched.
        entry: shown(owner.id),
      },
      stays.map((stay): Stay => ({
        segmentId: stay.segmentId, label: who(stay.placeId).name, who: stay.placeId, span: 'held', tags: [],
        facts: [{ label: 'Where', who: [who(stay.placeId)] }], text: [], sources: [stay],
      })),
      () => null,
    )
  }

  /** The group or the place itself: the parts it is in, and what became of it. */
  const ownRow = (owner: FullEntry, label: string, about: string, lasting: (segmentId: string) => boolean): Row => {
    const own = shieldEntry(owner, shield, names)
    const segmentsThere = owner.appearances.filter(({ type, travelledFrom }) => isThere(type) && type !== 'flashback' && travelledFrom === null)
    const ends = (segmentId: string) => eventsOf(owner.id, segmentId).some(({ kind }) => kind === 'disbanded' || kind === 'destroyed')
    const stays = segmentsThere.map(({ segmentId, type }): Stay => {
      const source = lives.appearanceSources.get(appearanceKey(segmentId, owner.id))
      return {
        segmentId, label, who: null, span: 'held', tags: eventTags(owner.id, segmentId),
        facts: [{ label: 'Part played', who: [{ name: TYPE_NAMES[type], entry: null }] }], text: [],
        sources: [...(source ? [source] : []), ...shownEvents(owner.id, segmentId)],
      }
    }).sort(byWhen)
    return stayRow(owner, { key: 'itself', name: own.name, about, entry: own }, stays, (i) => {
      const [before, after] = [stays[i - 1]!, stays[i]!]
      if (ends(before.segmentId)) return eventsOf(owner.id, after.segmentId).some(({ kind }) => kind === 'reformed' || kind === 'restored') ? 'nobody' : null
      return lasting(after.segmentId) ? 'joined' : null
    }, owner.type === 'group' ? 'Split up' : 'Gone')
  }

  /** Everyone with something to say about them, the ones seen most and in the largest parts first. */
  function people(records: Map<string, unknown[]>, of: FullEntry, row: (person: Entry) => Row): { rows: Row[]; unnamed: number } {
    const size = (person: Entry) => Math.min(...(world.cast.get(person.id) ?? []).filter(({ segmentId }) => of.appearances.some((one) => one.segmentId === segmentId))
      .map((one) => (one.type === 'lead' ? 0 : one.type === 'supporting' ? 1 : 2)), 3)
    const everyone = [...records.keys()].map((id) => compendium.byId.get(id)!)
    // Someone only ever seen in parts that are hidden can't be named: that they are there is part of those.
    const nameable = everyone.filter((person) => !shieldEntry(person, shield, names).hidden &&
      (records.get(person.id) as { segmentId: string }[]).some(({ segmentId }) => !hidesSegment(shield, raw.get(segmentId)!)))
    return {
      rows: nameable.sort((a, b) => records.get(b.id)!.length - records.get(a.id)!.length || size(a) - size(b)).map(row),
      unnamed: everyone.length - nameable.length,
    }
  }

  const typeWord: Record<Entry['type'], string> = { character: 'Character', item: 'Item', group: 'Group', concept: 'Concept', place: 'Place' }
  const done = (parts: Partial<EntityTimeline> & { rows: Row[] }): EntityTimeline => {
    const extras = (parts.extras ?? []).filter(({ rows }) => rows.length > 0)
    return {
      unnamed: 0, heading: 'Row', custodyUnknown: false, noCustody: false, ...parts, extras,
      links: linksOf(entry, [...parts.rows, ...extras.flatMap(({ rows }) => rows)]),
      rows: parts.rows.map((row) => row.kind === 'marks' ? withFirst(row) : row),
    }
  }
  function linksOf(owner: Entry, rows: Row[]): Link[] {
    const here = new Set(rows.map(({ key }) => key))
    const ids = new Set(owner.variants.map(({ id }) => id))
    const origins = lives.origins.filter(({ id, fromId }) => ids.has(id) && here.has(id) && here.has(fromId)).map(({ id, fromId, segmentId, kind }): Link => ({
      from: fromId, to: id, when: whenOf(segmentId), kind, hidden: hidesSegment(shield, raw.get(segmentId)!) || shown(id).hidden,
    }))
    if (owner.type !== 'character') return origins
    // Two versions who are really there at once.
    const meetings = Map.groupBy(
      rows.filter(({ kind }) => kind === 'marks').flatMap((row) => row.items.filter(({ shape, hidden, told }) => !told && (hidden || there(shape))).map((item) => ({ row, item }))),
      ({ item }) => item.segment!.id,
    )
    return [...origins, ...[...meetings].filter(([id, met]) => met.length > 1 && isDated(whenOf(id))).flatMap(([id, met]) => {
      const order = met.map(({ row }) => row.key)
      return order.slice(1).map((to, i): Link => ({ from: order[i]!, to, when: whenOf(id), kind: 'meet', hidden: met.some(({ item }) => item.hidden) }))
    })]
  }

  const variants = entry.variants
  const self = variants[0] ?? entry
  const others = variants.slice(1)

  if (entry.type === 'item') {
    // Its own chain. A visit from another year is a chain of its own, and a row of its own.
    const custodyOf = (id: string) => lives.custody.filter(({ itemId, travelled }) => itemId === id && travelled.item === null)
    const version = (one: FullEntry) => (custodyOf(one.id).length > 0 ? custodyRow(one, custodyOf(one.id), one.id) : marksRow(one, one.id))
    const visitsOf = (one: FullEntry): Row[] => {
      const chains = Map.groupBy(lives.custody.filter(({ itemId, travelled }) => itemId === one.id && travelled.item !== null), ({ travelled }) => travelled.item!)
      const banded = [...chains].map(([from, records]) => {
        const row = custodyRow(one, records, `${one.id} from ${from}`)
        return { ...row, name: `${row.name}, brought from ${yearOf(from)}` }
      })
      // A visit with no custody entered is drawn as its parts.
      return [...banded, ...visitRows(one).filter(({ key }) => !chains.has(key.slice(`${one.id} from `.length)))]
    }
    const main = version(self)
    const where = whereRow(self)
    return done({
      rows: [main],
      custodyUnknown: main.kind === 'band' && custodyOf(self.id).every((one) => one.holder.kind === 'unknown'),
      noCustody: main.kind === 'marks',
      extras: [
        { id: 'where', label: 'where it was', rows: where ? [where] : [] },
        { id: 'visits', label: 'visits from other years', rows: [self, ...others].flatMap(visitsOf) },
        { id: 'others', label: 'other versions', rows: others.map(version) },
        { id: 'parts', label: 'every part it is in', rows: main.kind === 'band' ? [{ ...withFirst(marksRow(self, 'parts')), name: 'Every part it is in' }] : [] },
      ],
    })
  }

  if (entry.type === 'group' && lives.memberships.some(({ groupId }) => groupId === entry.id)) {
    const records = lives.memberships.filter(({ groupId }) => groupId === entry.id)
    // Someone who never stopped being a member was in a group that never stopped.
    const lasting = new Set(records.filter(({ how }) => how === 'still').map(({ segmentId }) => segmentId))
    const byPerson = Map.groupBy(records, ({ entryId }) => entryId)
    const { rows, unnamed } = people(byPerson, entry, (person) => {
      const own = byPerson.get(person.id)!.toSorted(byWhen)
      const inSegment = Map.groupBy(own, ({ segmentId }) => segmentId)
      const stays = own.map((one): Stay => {
        const together = inSegment.get(one.segmentId)!
        const turn = together.indexOf(one)
        return {
          segmentId: one.segmentId, label: one.how === 'left' ? 'Left' : 'Member', who: null, span: one.how === 'left' ? 'nobody' : 'held',
          tags: turn === together.length - 1 ? eventTags(person.id, one.segmentId) : [],
          facts: [{ label: 'In the group', who: [{ name: { joined: 'Joins here', member: 'A member here', still: 'Still a member', left: 'Leaves here' }[one.how], entry: null }] }],
          text: [], sources: [one, ...shownEvents(person.id, one.segmentId)],
        }
      })
      return stayRow(person, { key: person.id, name: who(person.id).name, about: 'Member', entry: shown(person.id) }, stays, (i) =>
        own[i]!.how === 'still' ? 'joined' : own[i - 1]!.how === 'left' && own[i]!.how === 'joined' ? 'nobody'
          : vanished(person.id, own[i - 1]!.segmentId, own[i]!.segmentId), 'Away')
    })
    return done({
      rows: [ownRow(entry, 'Together', 'When it was together', (id) => lasting.has(id)), ...rows.slice(0, MAIN_PEOPLE)],
      unnamed,
      extras: [
        { id: 'people', label: 'all members', rows: rows.slice(MAIN_PEOPLE) },
        { id: 'parts', label: 'every part it is in', rows: [{ ...withFirst(marksRow(entry, 'parts')), name: 'Every part it is in' }] },
      ],
    })
  }

  if (entry.type === 'place' && lives.locations.some(({ placeId }) => placeId === entry.id)) {
    const byPerson = Map.groupBy(lives.locations.filter(({ placeId }) => placeId === entry.id), ({ entryId }) => entryId)
    const { rows, unnamed } = people(byPerson, entry, (person) => {
      const own = byPerson.get(person.id)!.toSorted(byWhen)
      return stayRow(
        person, { key: person.id, name: who(person.id).name, about: typeWord[person.type], entry: shown(person.id) },
        own.map((one): Stay => ({
          segmentId: one.segmentId, label: 'There', who: null, span: 'held', tags: eventTags(person.id, one.segmentId, one.travelledFrom),
          facts: one.travelledFrom === null ? [] : [{ label: 'Visiting', who: [{ name: `From ${yearOf(one.travelledFrom)}`, entry: null }] }],
          text: [], sources: [one, ...shownEvents(person.id, one.segmentId, one.travelledFrom)],
        })),
        (i) => vanished(person.id, own[i - 1]!.segmentId, own[i]!.segmentId),
      )
    })
    return done({
      rows: [ownRow(entry, 'Standing', 'The place itself', () => false), ...rows.slice(0, MAIN_PEOPLE)],
      unnamed,
      extras: [
        { id: 'people', label: 'everyone and everything there', rows: rows.slice(MAIN_PEOPLE) },
        { id: 'parts', label: 'every part it is in', rows: [{ ...withFirst(marksRow(entry, 'parts')), name: 'Every part it is in' }] },
      ],
    })
  }

  return done({
    heading: variants.length > 0 ? 'Variant' : 'Row',
    rows: [marksRow(self, self.id)],
    extras: [
      { id: 'others', label: 'other variants', rows: others.map((one) => withFirst(marksRow(one, one.id))) },
      { id: 'visits', label: 'visits from other years', rows: [self, ...others].flatMap(visitRows) },
    ],
  })
}

/** Where in a part one of several things happens: each gets an equal share of it, in order. */
const slice = ({ from, to }: Stretch, i: number, of: number): Stretch => ({ from: from + ((to - from) * i) / of, to: from + ((to - from) * (i + 1)) / of })

/**
 * When each of a row's things is drawn. Those in one part share it evenly, and so do those in several parts set in the same
 * stretch, such as three parts of one film in one year: their order is known, and nothing more exact.
 */
function sharedOut(whens: When[]): When[] {
  const together = Map.groupBy(whens.map((when, i) => ({ when, i })).filter(({ when }) => isDated(when)), ({ when }) => `${(when as Stretch).from} ${(when as Stretch).to}`)
  const times = [...whens]
  for (const all of together.values()) all.forEach(({ when, i }, turn) => { times[i] = slice(when as Stretch, turn, all.length) })
  return times
}

/** A stretch that nothing entered says anything about, or that the shield hides. */
const stretch = (key: string, when: Stretch, span: SpanLook, lane: LaneStyle, apart = 'Gone'): Item => ({
  key, when, part: null, segment: null, hidden: span === 'hidden', reveals: [], shape: null, told: false, span, lane, who: null, tags: [], facts: [], sources: [], premiere: '',
  label: span === 'hidden' ? 'Hidden' : span === 'nobody' ? apart : span === 'vanished' ? 'Vanished' : 'Unknown',
  text: span === 'unknown' ? ['No title entered so far says what happened in these years, so nothing is filled in.']
    : span === 'vanished' ? ['One part shows them vanish and the next shows them back. In between they were gone.'] : [],
})

/** Really there: a part played, not a mention or something told later. */
const there = (shape: Item['shape']): shape is AppearanceType => shape !== null && shape !== 'told' && isThere(shape)

/** The earliest dated part that they are really in is their first. It is worked out here, and never in the data. */
function withFirst(row: Row): Row {
  const first = row.items.find(({ when, shape }) => isDated(when) && there(shape))
  // With something hidden before it, nobody can say it is the first.
  if (!first || row.items.slice(0, row.items.indexOf(first)).some(({ hidden }) => hidden)) return row
  return {
    ...row,
    items: row.items.map((item) => (item === first ? { ...item, tags: [{ kind: 'first', text: 'The earliest part entered so far.' }, ...item.tags] } : item)),
  }
}

/** What has to have room on an axis that fits the story, and how much. */
export function busyStretches(rows: Row[]): (Stretch & { count: number })[] {
  const busy = new Map<string, Stretch & { count: number }>()
  for (const row of rows) {
    // A band's things share a stretch between them, however many parts are set in it. Marks each have their own place.
    const inRow = Map.groupBy(row.items.filter(({ part }) => part !== null), ({ part, segment, told, key }) => (row.kind === 'band' ? `${part!.from} ${part!.to}` : told ? key : segment!.id))
    for (const [id, items] of inRow) {
      busy.set(id, { ...items[0]!.part!, count: Math.max(busy.get(id)?.count ?? 0, items.length) })
    }
  }
  return [...busy.values()]
}

/** "1942", "1943–1945", or why there is no year. */
export function whenText(when: When): string {
  if (when === 'outside-time') return 'Outside time'
  if (when === 'undated') return 'Date unknown'
  if (when.from === -Infinity) return `Before ${formatYear(Math.floor(when.to))}`
  if (when.to === Infinity) return `After ${formatYear(Math.ceil(when.from) - 1)}`
  const [from, to] = [Math.floor(when.from), Math.ceil(when.to) - 1]
  return formatYears(from === 0 ? 1 : from, Math.max(from === 0 ? 1 : from, to === 0 ? -1 : to))
}

export const typesIn = (rows: Row[]): { type: AppearanceType; count: number }[] => {
  const counts = new Map<AppearanceType, number>()
  for (const { items } of rows) for (const { shape } of items) if (shape && shape !== 'told') counts.set(shape, (counts.get(shape) ?? 0) + 1)
  return [...counts].map(([type, count]) => ({ type, count })).sort(byPart)
}
