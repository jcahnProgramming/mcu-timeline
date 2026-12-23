// Shape of the YAML source files. Cross-file rules (unique ids, references) live in validate.ts.
import { z } from 'zod'
import { EMBLEM_LANES, PATTERNS } from '../../src/compendium/emblem.ts'
import { hasStrayBrace, plainText } from '../../src/compendium/markup.ts'
import { youtubeId } from '../../src/recaps/youtube.ts'
import { CANON_STATUSES, DESIGNATION_STATUSES, KIND_IDS, kindsShaped, SCOPES, TITLE_KINDS } from '../../src/data/kinds.ts'
import { endsBeforeStart, parseDate } from './dates.ts'

const SLUG = '[a-z0-9]+(?:-[a-z0-9]+)*'
const id = (pattern: string, example: string) =>
  z.string().regex(new RegExp(`^${pattern}$`), `must look like "${example}"`)

const universeId = id(`universe-${SLUG}`, 'universe-earth-616')
const canonSetId = id(`canon-${SLUG}`, 'canon-mcu')
const sourceId = id(`source-${SLUG}`, 'source-official-timeline-book')
const text = z
  .string()
  .trim()
  .min(1, 'must not be empty')
  .refine((s) => plainText(s) === s, 'has a {link|like-this}, which only works in segment names, segment notes and bios')
/** Text that may link to the Compendium: {the Tesseract|item-tesseract}. */
const linkedText = z
  .string()
  .trim()
  .min(1, 'must not be empty')
  .refine((s) => !hasStrayBrace(s), 'has a { or } that isn\'t part of a link; write links as {the Tesseract|item-tesseract}')
const url = z.url({ protocol: /^https$/, error: 'must be an https URL' })
const placeId = id(`place-${SLUG}`, 'place-pinewood-studios')
/** disputed: sources with standing disagree. The note says who says what, and which we chose. Segments only. */
const placement = z.enum(['official', 'fan-placed', 'disputed'])
const storyPlacement = z.enum(['official', 'fan-placed'])
const watchableRef = text
/** A segment id, written in full: film-avengers-endgame-2019/time-machine. Checked against the data in validate.ts. */
const segmentRef = id(`[a-z0-9-]+(?:/[a-z0-9-]+)+`, 'film-the-avengers-2012/new-york')

/** The type an entry has, and what its id starts with. "place-" is taken by the real filming places. */
export const ENTRY_PREFIXES = {
  character: 'character', item: 'item', group: 'group', concept: 'concept', place: 'story-place',
} as const
const entryId = id(`(?:${Object.values(ENTRY_PREFIXES).join('|')})-${SLUG}`, 'character-loki')
const variantId = id(`(?:${Object.values(ENTRY_PREFIXES).join('|')})-${SLUG}/${SLUG}`, 'character-loki/2012')
const entryRef = id(`(?:${Object.values(ENTRY_PREFIXES).join('|')})-${SLUG}(?:/${SLUG})?`, 'item-tesseract/616')
const releaseDate = z.iso.date('must be a real date, YYYY-MM-DD')

export const sourceSchema = z.strictObject({
  id: sourceId,
  name: text,
  authority: z.enum(['official', 'secondary']),
  url: url.optional(),
  note: text.optional(),
})

/** A family of titles and universes that hang together: the MCU, the Spider-Verse films, the comics. */
export const canonSetSchema = z.strictObject({
  id: canonSetId,
  name: text,
  description: text.max(140, 'must be 140 characters or fewer: it is one line'),
  /** On: shown to someone who has chosen nothing. Off: one click away, in the universe picker and the builder. */
  default: z.boolean(),
  order: z.int(),
})

export const aliasSchema = z.strictObject({ old: text, new: text, reason: text })

/**
 * ref = who says so. via = where we actually read it, when that isn't the source itself.
 * first-hand = someone checked it in the source itself. Anything else is secondary, the default.
 */
const citation = z
  .strictObject({
    ref: sourceId,
    locator: text.optional(),
    via: sourceId.optional(),
    verification: z.enum(['secondary', 'first-hand']).default('secondary'),
    verified_by: text.optional(),
    verified_on: z.iso.date('must be a real date, YYYY-MM-DD').optional(),
  })
  .superRefine((c, ctx) => {
    if (c.verification === 'first-hand') {
      if (c.via !== undefined) {
        ctx.addIssue({ code: 'custom', path: ['via'], message: 'contradicts first-hand: remove it once "ref" itself has been checked' })
      }
      return
    }
    for (const field of ['verified_by', 'verified_on'] as const) {
      if (c[field] !== undefined) {
        ctx.addIssue({ code: 'custom', path: [field], message: 'is only allowed when verification is "first-hand"' })
      }
    }
  })

/**
 * "creator" is never on screen, so it can't cite the title itself, and its note says who gave the number and where: a director on
 * a commentary, a writer in a script.
 */
const creatorCited = (d: { status: string; source: { ref: string }; note?: string | undefined }, ctx: z.RefinementCtx) => {
  if (d.status !== 'creator') return
  if (d.source.ref === 'source-in-title') {
    ctx.addIssue({ code: 'custom', path: ['source', 'ref'], message: 'can\'t be "source-in-title" for "creator": cite the commentary, script or interview it was given in' })
  }
  if (d.note === undefined) ctx.addIssue({ code: 'custom', path: ['note'], message: 'is required for "creator": say who gave the number, and where' })
}
/** A universe's number, such as Earth-1610, how sure we are of it, and who says so. Never invent one: leave it null. */
const designationSchema = z.strictObject({
  name: z.string().trim().regex(/^Earth-[0-9A-Z]+$/, 'must look like "Earth-1610"'),
  status: z.enum(Object.keys(DESIGNATION_STATUSES) as [keyof typeof DESIGNATION_STATUSES]),
  source: citation,
  note: text.optional(),
  /** Other numbers it has been given, each with its own standing and source: the MCU's old handbook number, Earth-199999. */
  aliases: z.array(z.strictObject({
    name: z.string().trim().regex(/^Earth-[0-9A-Z]+$/, 'must look like "Earth-199999"'),
    status: z.enum(Object.keys(DESIGNATION_STATUSES) as [keyof typeof DESIGNATION_STATUSES]),
    source: citation,
    note: text.optional(),
  }).superRefine(creatorCited)).default([]),
}).superRefine(creatorCited)

export const universeSchema = z
  .strictObject({
    id: universeId,
    name: text,
    /** sliding-time: the comics' kind of history, which slides along so that it always ends about now. It holds only {sliding: true}. */
    kind: z.enum(['universe', 'branch', 'outside-time', 'sliding-time']),
    parent: universeId.optional(),
    designation: designationSchema.nullable(),
    /** Universes that share its number but are not the same place, such as the MCU's Earth-616 and the comics'. Both must say so. */
    distinct_from: z.array(universeId).default([]),
    canon_set: canonSetId,
    /** Off for a universe that waits to be asked for even in a set that is on. Left out: as its canon set. */
    default: z.boolean().optional(),
    /** Its place among the universes of its canon set. */
    lane_order: z.int(),
    description: text,
  })
  .refine((u) => (u.kind === 'branch') === (u.parent !== undefined), {
    path: ['parent'],
    error: 'is required for kind "branch" and not allowed for any other kind',
  })

/** One row per real place, however many titles used it. The only home for coordinates. */
export const placeSchema = z.strictObject({
  id: placeId,
  name: text,
  kind: z.enum(['studio', 'backlot', 'on-location']),
  city: text,
  region: text,
  country: text,
  coordinates: z.strictObject({
    latitude: z.number().min(-90, 'must be between -90 and 90').max(90, 'must be between -90 and 90'),
    longitude: z.number().min(-180, 'must be between -180 and 180').max(180, 'must be between -180 and 180'),
    source: z.strictObject({ ref: sourceId, locator: text.optional() }),
  }),
  note: text.optional(),
})

const needsNote = {
  path: ['note'],
  error: 'is required when placement is "fan-placed" or "disputed": explain the reasoning, or who says what',
}

// YAML reads a bare 1995 as a number and 1943-06 as a string; accept both.
const inUniverseDate = z
  .union([z.int(), z.string()])
  .transform(String)
  .refine((s) => parseDate(s) !== null, {
    error: 'must be YYYY, YYYY-MM or YYYY-MM-DD; negative years are BCE and there is no year 0',
  })

const datedWhen = z
  .strictObject({
    start: inUniverseDate,
    end: inUniverseDate.optional(),
    // approximate: start..end is the window it happened in, not how long it lasted.
    precision: z.enum(['year', 'month', 'day', 'approximate']),
    as_stated: text.optional(),
  })
  .superRefine((when, ctx) => {
    const start = parseDate(when.start)
    const end = when.end === undefined ? null : parseDate(when.end)
    if (start && end && endsBeforeStart(start, end)) {
      ctx.addIssue({ code: 'custom', path: ['end'], message: 'is before start' })
    }
    if (when.precision === 'approximate') return
    for (const [field, date] of [['start', start], ['end', end]] as const) {
      if (!date) continue
      const actual = date.day !== null ? 'day' : date.month !== null ? 'month' : 'year'
      if (actual !== when.precision) {
        ctx.addIssue({
          code: 'custom',
          path: [field],
          message: `is written to the ${actual}, but precision is "${when.precision}"`,
        })
      }
    }
  })

const when = z.union(
  [
    datedWhen,
    z.strictObject({ outside_time: z.literal(true) }),
    z.strictObject({ undated: z.literal(true) }),
    // In a universe whose history slides along (the comics): placed by when it was published, never by a year in the story.
    z.strictObject({ sliding: z.literal(true) }),
    // The same moment another segment shows: its date and precision are that one's, read from it, so the two never drift apart.
    z.strictObject({ same_time_as: segmentRef }),
  ],
  {
    error: (issue) => {
      // A union only says "no match". If a dated form was clearly meant, report its own problems.
      const input = issue.input
      if (typeof input === 'object' && input !== null && 'start' in input) {
        const dated = datedWhen.safeParse(input)
        if (!dated.success) {
          return dated.error.issues.map((i) => `${i.path.join('.')} ${i.message}`.trim()).join('; ')
        }
      }
      return 'must be {start, end?, precision}, {same_time_as: segment id}, {outside_time: true}, {sliding: true} or {undated: true}'
    },
  },
)

const crossover = z.strictObject({ universe: universeId, note: text })

const filmingLocation = z.strictObject({
  place: placeId,
  depicts: text.optional(), // absent = the place plays itself
  source: citation,
  note: text.optional(),
})

/** Absent = not researched yet. {unknown: true} = researched, nothing reliable found. A list = known. */
const filming = z.union([z.array(filmingLocation).min(1), z.strictObject({ unknown: z.literal(true), note: text })], {
  error: (issue) => {
    // A union only says "no match". Report the problems of the form that was meant.
    const { input } = issue
    if (Array.isArray(input) && input.length > 0) {
      const list = z.array(filmingLocation).safeParse(input)
      if (!list.success) return list.error.issues.map((i) => `${i.path.join('.')} ${i.message}`.trim()).join('; ')
    }
    return 'must be a list of places, or {unknown: true, note: what was searched}; leave it out if not researched yet'
  },
})

/**
 * What part it plays. "mentioned" is named, or seen only in a photo or old footage: never counted as being there.
 * "unknown" means a source puts it there, and none we read says what part it has. Never use it to save looking.
 */
export const APPEARANCE_TYPES = ['lead', 'supporting', 'guest', 'cameo', 'voice', 'flashback', 'mentioned', 'unknown'] as const

/** What can happen to whom. "first" is never written: the build works it out from the dates. */
export const EVENT_KINDS = {
  character: ['dies', 'returns', 'missing', 'blip', 'unblip', 'crosses', 'becomes'],
  group: ['formed', 'disbanded', 'reformed'],
  place: ['built', 'destroyed', 'restored'],
} as const
const EVERY_EVENT_KIND = Object.values(EVENT_KINDS).flat()

/**
 * How a thing came to its holder. held: already had it, and no source we read says how. kept: still has it since the
 * record before, and a source says so. unknown: it changed hands, and nobody shows how. returned: put back where it was taken
 * from, which can be lying where it was found ("nobody").
 */
export const CUSTODY_KINDS = [
  'held', 'kept', 'found', 'given', 'taken', 'traded', 'created', 'copied', 'split', 'destroyed', 'restored', 'lost', 'returned', 'unknown',
] as const

/** "nobody": it is lying somewhere, lost or destroyed. "unknown": somebody has it, and we can't say who. */
const holder = z.union([z.enum(['nobody', 'unknown']), entryRef], { error: 'must be a Compendium id, "nobody" or "unknown"' })
const factText = text.max(140, 'must be 140 characters or fewer: it is one line')

/**
 * Someone or something visiting another year: the segment they set off from. The same person can then be in one segment twice,
 * as they are there and as the visitor. A visit never counts as anyone's first part, and it is drawn on a row of its own.
 */
const travelledFrom = segmentRef.optional()

const appearanceSchema = z.strictObject({
  id: entryRef, type: z.enum(APPEARANCE_TYPES), travelled_from: travelledFrom,
  /**
   * Seen only acting through another's body, such as someone using a spell to work a counterpart. The body is listed in the same
   * segment as itself. Still a part played, but never a place they are in person.
   */
  through: entryRef.optional(),
  source: citation.optional(),
})
const eventSchema = z
  .strictObject({
    who: entryRef, travelled_from: travelledFrom, kind: z.enum(EVERY_EVENT_KIND), to: universeId.optional(), text: factText,
    /** When a later title tells of it: the segment where it happened. It is drawn there, and hidden with this segment's title. */
    at: segmentRef.optional(),
    source: citation.optional(),
  })
  .refine((e) => (e.kind === 'crosses') === (e.to !== undefined), {
    path: ['to'], error: 'is required for kind "crosses", and not allowed for any other: the universe it goes to',
  })
const custodySchema = z
  .strictObject({
    item: entryRef,
    holder,
    how: z.enum(CUSTODY_KINDS),
    from: holder.optional(),
    /** Which of the three is a visitor, and the segment each set off from. A visiting item's records are a chain of their own. */
    travelled_from: z.strictObject({ item: travelledFrom, holder: travelledFrom, from: travelledFrom }).optional(),
    text: factText.optional(),
    /** Only when the dates can't tell which of two records came first: the segment this one follows, or a note saying nobody knows. */
    after: text.optional(),
    order_unknown: text.optional(),
    source: citation.optional(),
  })
  .superRefine((c, ctx) => {
    const gone = ['destroyed', 'lost', 'split'].includes(c.how)
    if (gone && c.holder !== 'nobody') ctx.addIssue({ code: 'custom', path: ['holder'], message: `must be "nobody" when it is ${c.how}` })
    if (c.holder === 'nobody' && !gone && !['kept', 'held', 'returned'].includes(c.how)) {
      ctx.addIssue({ code: 'custom', path: ['holder'], message: `can't be "nobody" when "how" is "${c.how}"` })
    }
    if (c.from !== undefined && ['held', 'kept', 'created'].includes(c.how)) {
      ctx.addIssue({ code: 'custom', path: ['from'], message: `makes no sense when "how" is "${c.how}"` })
    }
    const visit = c.travelled_from ?? {}
    if (c.from !== undefined && c.from === c.holder && visit.from === visit.holder) {
      ctx.addIssue({ code: 'custom', path: ['from'], message: 'is the same as "holder"; if one of them is visiting from another year, say so in "travelled_from"' })
    }
    for (const side of ['holder', 'from'] as const) {
      if (visit[side] !== undefined && (c[side] === undefined || c[side] === 'nobody' || c[side] === 'unknown')) {
        ctx.addIssue({ code: 'custom', path: ['travelled_from', side], message: `is only for a "${side}" that is a Compendium id` })
      }
    }
  })
const locationSchema = z.strictObject({ who: entryRef, travelled_from: travelledFrom, place: entryRef, source: citation.optional() })
/** member: in it here, and that is all a source says. still: in it ever since the record before. */
const membershipSchema = z.strictObject({
  who: entryRef, travelled_from: travelledFrom, group: entryRef, how: z.enum(['joined', 'member', 'still', 'left']), source: citation.optional(),
})

const segmentSchema = z
  .strictObject({
    id: text,
    // As read: a link counts as its words, not its id.
    name: linkedText.refine((s) => plainText(s).length <= 60, 'must be 60 characters or fewer (see docs/CONTENT.md)'),
    universe: universeId,
    when,
    placement,
    source: citation,
    note: linkedText.optional(),
    crossovers: z.array(crossover).default([]),
    filming: filming.optional(),
    /** Where the five lists below were read. A line with a `source` of its own uses that instead. */
    facts_source: citation.optional(),
    /** Who and what is in it, and the part each plays: ids of Compendium entries, or of one variant where there are variants. */
    appears: z.array(appearanceSchema).default([]),
    /** In the order they happen, and so are the next three. */
    events: z.array(eventSchema).default([]),
    custody: z.array(custodySchema).default([]),
    locations: z.array(locationSchema).default([]),
    membership: z.array(membershipSchema).default([]),
  })
  .superRefine((s, ctx) => {
    if (s.facts_source) return
    for (const list of ['appears', 'events', 'custody', 'locations', 'membership'] as const) {
      s[list].forEach((line, i) => {
        if (!line.source) ctx.addIssue({ code: 'custom', path: [list, i, 'source'], message: 'is required, here or as the segment\'s "facts_source"' })
      })
    }
  })
  .refine((s) => s.placement === 'official' || s.note !== undefined, needsNote)
  .refine(
    (s) => !('precision' in s.when && s.when.precision === 'approximate') || s.note !== undefined,
    { path: ['note'], error: 'is required when precision is "approximate": explain the uncertainty' },
  )
  .refine(
    (s) => !('same_time_as' in s.when) || s.note !== undefined,
    { path: ['note'], error: 'is required when the date is "same_time_as" another segment: say which scene it shares, and where that date comes from' },
  )

/**
 * YouTube channels that Marvel itself runs, by the id that never changes. marvel.com links to it on every page. Anyone can
 * take a handle that looks official, so a recap is only "official" when its channel is in here.
 */
export const MARVEL_CHANNELS: Record<string, string> = { 'UCvC4D8onUfXzvjTOM-dBfEA': 'Marvel Entertainment' }

const recapSchema = z
  .strictObject({
    id: text,
    url: url.refine((u) => youtubeId(u) !== null, 'must be a link to one YouTube video'),
    kind: z.enum(['official', 'curated']),
    label: text, // the video's own title
    channel: text,
    channel_id: z.string().regex(/^UC[\w-]{22}$/, 'must look like "UCvC4D8onUfXzvjTOM-dBfEA"').optional(),
    checked_on: z.iso.date('must be a real date, YYYY-MM-DD'),
  })
  .refine((r) => r.kind === 'curated' || MARVEL_CHANNELS[r.channel_id ?? ''] === r.channel, {
    path: ['channel_id'],
    error: 'and "channel" must name a channel Marvel runs when kind is "official" (MARVEL_CHANNELS in schema.ts)',
  })

const storyOrderSchema = z
  .strictObject({
    key: z.int().positive(),
    placement: storyPlacement,
    source: citation,
    note: text.optional(),
  })
  .refine((s) => s.placement === 'official' || s.note !== undefined, needsNote)

/** What films and episodes have in common: they are the things you can tick off. */
const watchableFields = {
  runtime_minutes: z.int().positive().optional(),
  /** For something under a few minutes long, such as a web video: its length in seconds instead. Never both. */
  runtime_seconds: z.int().positive().optional(),
  story_order: storyOrderSchema.optional(), // absent = not placed yet
  crossovers: z.array(crossover).default([]),
  segments: z.array(segmentSchema).default([]),
}

/** Where a title stands as canon, and who says so. Contradicted and disputed say what, in the note. */
const canonSchema = z
  .strictObject({
    status: z.enum(Object.keys(CANON_STATUSES) as [keyof typeof CANON_STATUSES]),
    source: citation,
    note: text.optional(),
  })
  .refine((c) => (c.status !== 'contradicted' && c.status !== 'disputed') || c.note !== undefined, {
    path: ['note'], error: 'is required when status is "contradicted" or "disputed": say what contradicts it, or who disagrees',
  })

/** Who made it, as plain text: "Writer: Stan Lee". Never a picture or a cover. */
const creditSchema = z.strictObject({ role: text, name: text })

const titleFields = {
  name: text,
  scope: z.enum(Object.keys(SCOPES) as [keyof typeof SCOPES]),
  canon_set: canonSetId,
  canon: canonSchema,
  release_date: releaseDate,
  where_to_stream: z.array(text).default([]),
  credits: z.array(creditSchema).default([]),
  note: text.optional(),
  recaps: z.array(recapSchema).default([]),
}

const episodeSchema = z.strictObject({
  id: text,
  number: z.int().nonnegative(),
  name: text,
  release_date: releaseDate,
  note: text.optional(),
  recaps: z.array(recapSchema).default([]),
  ...watchableFields,
})

const seasonSchema = z.strictObject({
  id: text,
  number: z.int().nonnegative(),
  name: text,
  release_date: releaseDate,
  recaps: z.array(recapSchema).default([]),
  episodes: z.array(episodeSchema).min(1, 'must list at least one episode'),
})

const kindIn = (shape: 'standalone' | 'episodes' | 'run') => {
  const kinds = kindsShaped(shape)
  return z.enum(kinds as [string, ...string[]])
}
const prefixes = (shape: 'standalone' | 'episodes' | 'run') =>
  [...new Set(kindsShaped(shape).map((kind) => TITLE_KINDS[kind].prefix))].join('|')

/** A film, special, short, comic issue, novel or game: the title itself is ticked off. */
const standaloneSchema = z.strictObject({
  id: id(`(?:${prefixes('standalone')})-${SLUG}`, 'film-iron-man-2008'),
  kind: kindIn('standalone'),
  ...titleFields,
  ...watchableFields,
  /** Comic issues only: the series or run it is in, and its number as printed, which may be "½" or "1.MU". */
  comic: z.strictObject({
    run: id(`comic-series-${SLUG}`, 'comic-series-amazing-fantasy-1962'),
    issue: z.coerce.string().trim().min(1, 'must not be empty'),
    /** The month printed on the cover, which is usually later than it went on sale. */
    cover_date: z.coerce.string().regex(/^\d{4}-\d{2}$/, 'must be YYYY-MM').optional(),
  }).optional(),
  /** Comic issues and novels: how many pages, when a source says. Never estimate it. */
  pages: z.int().positive().optional(),
})

/** A series of any kind: its seasons hold the episodes that are ticked off. */
const seriesSchema = z.strictObject({
  id: id(`(?:${prefixes('episodes')})-${SLUG}`, 'series-loki'),
  kind: kindIn('episodes'),
  ...titleFields,
  seasons: z.array(seasonSchema).min(1, 'must list at least one season'),
})

/** A comic series or run. It holds nothing to tick off: each of its issues is a title that names it. */
const runSchema = z.strictObject({
  id: id(`comic-series-${SLUG}`, 'comic-series-amazing-fantasy-1962'),
  kind: kindIn('run'),
  ...titleFields,
  /** Volume 1 unless the publisher started the numbering again. */
  volume: z.int().positive(),
  publisher: text,
})

// Each kind has one shape, so the kind picks the schema and every problem keeps its own field's path.
export const titleSchema = z
  .discriminatedUnion('kind', [standaloneSchema, seriesSchema, runSchema], { error: () => `kind must be one of ${KIND_IDS.join(', ')}` })
  .superRefine((t, ctx) => {
    const timed = (w: { runtime_minutes?: number | undefined; runtime_seconds?: number | undefined }, at: (string | number)[]) => {
      if (w.runtime_minutes !== undefined && w.runtime_seconds !== undefined) {
        ctx.addIssue({ code: 'custom', path: [...at, 'runtime_seconds'], message: 'can\'t be given with runtime_minutes: use one' })
      }
      if ((w.runtime_minutes !== undefined || w.runtime_seconds !== undefined) && TITLE_KINDS[t.kind as keyof typeof TITLE_KINDS].verb !== 'watch') {
        ctx.addIssue({ code: 'custom', path: [...at, 'runtime_minutes'], message: 'is only for something watched' })
      }
    }
    if ('seasons' in t) t.seasons.forEach((season, si) => season.episodes.forEach((episode, ei) => timed(episode, ['seasons', si, 'episodes', ei])))
    else if (t.kind !== 'comic-series') timed(t as Parameters<typeof timed>[0], [])
    if ('comic' in t && t.comic !== undefined && t.kind !== 'comic-issue') {
      ctx.addIssue({ code: 'custom', path: ['comic'], message: 'is only for a comic issue' })
    }
    if (t.kind === 'comic-issue' && !('comic' in t && t.comic)) {
      ctx.addIssue({ code: 'custom', path: ['comic'], message: 'is required for a comic issue: its run and its number' })
    }
    if ('pages' in t && t.pages !== undefined && TITLE_KINDS[t.kind as keyof typeof TITLE_KINDS].verb !== 'read') {
      ctx.addIssue({ code: 'custom', path: ['pages'], message: 'is only for something read' })
    }
  })

/** Null: safe for anyone, always shown. Otherwise the film or episode that gives it away. "none" is written out on purpose. */
const revealedBy = watchableRef.transform((s) => (s === 'none' ? null : s))
/**
 * What first shows that something exists: "none", one film or episode, or a list of them, when several titles each show it
 * first in their own way. It is shown as soon as any of them is watched. Empty: always shown.
 */
const introducedBy = z.union([
  watchableRef.transform((s) => (s === 'none' ? [] : [s])),
  z.array(watchableRef.refine((s) => s !== 'none', 'can\'t be "none" in a list: leave the list out instead')).min(1, 'must name at least one, or be "none"'),
], { error: 'must be "none", a film or episode id, or a list of them' })

const emblemSchema = z.strictObject({
  monogram: z.coerce.string().regex(/^[A-Z0-9]{1,3}$/, 'must be 1 to 3 capital letters or digits').optional(),
  pattern: z.enum(PATTERNS).optional(),
  lane: z.coerce.string().pipe(z.enum(EMBLEM_LANES)).optional(),
})

/** One paragraph of a bio. It stays hidden until the film or episode that reveals it is watched. */
const chunkSchema = z.strictObject({ revealed_by: revealedBy, text: linkedText, source: citation })

export const LINK_HOSTS = {
  marvel: /^www\.marvel\.com$/, wikipedia: /^[a-z-]+\.wikipedia\.org$/, 'disney-plus': /^www\.disneyplus\.com$/, other: /./,
} as const

const seeThemSchema = z
  .strictObject({
    kind: z.enum(['marvel', 'wikipedia', 'disney-plus', 'other']),
    label: text,
    url,
    checked_on: z.iso.date('must be a real date, YYYY-MM-DD'),
  })
  .refine((l) => !URL.canParse(l.url) || LINK_HOSTS[l.kind].test(new URL(l.url).hostname), {
    path: ['url'],
    error: 'is not on the site that "kind" names',
  })

const required = (what: string) =>
  z.string({ error: `is required: ${what}` }).trim().min(1, `is required: ${what}`)

/** A picture the owner has the right to use. images.ts checks the file itself. */
const imageSchema = z.strictObject({
  file: required('the file\'s name in data/images/compendium/').regex(
    /^[a-z0-9/-]+\.(?:jpg|jpeg|png|webp)$/,
    'must be a .jpg, .png or .webp file in data/images/compendium/, never a web address',
  ),
  credit: required('who made the picture'),
  source: z.url({ protocol: /^https$/, error: 'is required: the https page the picture came from' }),
  alt: required('what the picture shows, for people who can\'t see it'),
  licence: text.optional(),
})

/** Also called this. One that gives the story away names the film or episode that does. */
const alsoCalled = z.union([
  text.transform((name) => ({ name, revealed_by: null })),
  z.strictObject({ name: text, revealed_by: revealedBy }),
], { error: 'must be a name, or {name, revealed_by}' })

const oneLine = text.max(140, 'must be 140 characters or fewer: it is one line')
const description = z.union([
  oneLine.transform((line) => ({ text: line, revealed_by: null })),
  z.strictObject({ text: oneLine, revealed_by: revealedBy }),
], {
  error: ({ input }) =>
    typeof input === 'string'
      ? (oneLine.safeParse(input).error?.issues[0]?.message ?? 'is not valid')
      : 'must be one line of text, or {text, revealed_by} when it gives the story away',
})

/** What entries and variants share. */
const describedFields = {
  name: text,
  aliases: z.array(alsoCalled).default([]),
  description,
  played_by: text.optional(),
  emblem: emblemSchema.optional(),
  bio: z.array(chunkSchema).default([]), // empty = not written yet
  links: z.array(seeThemSchema).default([]),
  image: imageSchema.optional(),
  source: citation, // for the name, the one line and who plays them
}

const variantSchema = z.strictObject({
  id: variantId,
  ...describedFields,
  universe: universeId.optional(), // absent = no source we read names it
  /** The film or episode that first shows there is such a variant, or several. Until one is watched the whole variant is hidden. */
  introduced_by: introducedBy,
  promoted: z.boolean().default(false),
  /** Where one variant turns into, or splits off from, another. Their custody and events stay separate. */
  comes_from: z
    .strictObject({ variant: variantId, segment: text, kind: z.enum(['branch', 'copy', 'becomes']), source: citation })
    .optional(),
})

export const entrySchema = z
  .strictObject({
    id: entryId,
    type: z.enum(['character', 'item', 'group', 'concept', 'place']),
    subtype: z.enum(['book', 'tool', 'organisation', 'universe', 'time', 'event']).optional(),
    ...describedFields,
    /** For an entry that is a universe in universes.yaml: everything set there counts as an appearance. */
    universe: universeId.optional(),
    /**
     * Only for an entry whose very name gives a story away. Until one of these is watched it is left out of the Compendium, its
     * search and its counts, and a link to it is plain words. Leave it out for anything else: names are shown.
     */
    introduced_by: introducedBy.default([]),
    related: z.array(entryId).default([]),
    /**
     * At least two, the main one included. Or exactly one, with its universe: the only version known of someone from another
     * world, such as a visitor whose own films aren't placed yet. It says where they are from, and a second version can join it later.
     */
    variants: z.array(variantSchema).default([]),
  })
  .superRefine((e, ctx) => {
    if (e.variants.length === 1 && e.variants[0]!.universe === undefined) {
      ctx.addIssue({ code: 'custom', path: ['variants'], message: 'must list at least two, or one with its "universe": the home world of the only version known' })
    }
    if (!e.id.startsWith(`${ENTRY_PREFIXES[e.type]}-`)) {
      ctx.addIssue({ code: 'custom', path: ['id'], message: `must start with "${ENTRY_PREFIXES[e.type]}-" for type "${e.type}"` })
    }
    if (e.subtype && !SUBTYPES[e.type]!.includes(e.subtype)) {
      ctx.addIssue({ code: 'custom', path: ['subtype'], message: `"${e.subtype}" doesn't go with type "${e.type}"` })
    }
    if (e.universe && (e.type === 'character' || e.type === 'item')) {
      ctx.addIssue({ code: 'custom', path: ['universe'], message: 'is for an entry that is itself a universe; a variant can have one' })
    }
  })

const SUBTYPES: Record<string, string[]> = {
  character: [], item: ['book', 'tool'], group: ['organisation'], concept: ['universe', 'time', 'event'], place: [],
}

export type Entry = z.infer<typeof entrySchema>
export type Variant = z.infer<typeof variantSchema>
export type EntryImage = z.infer<typeof imageSchema>
export type Source = z.infer<typeof sourceSchema>
export type Place = z.infer<typeof placeSchema>
export type Universe = z.infer<typeof universeSchema>
export type CanonSet = z.infer<typeof canonSetSchema>
export type Alias = z.infer<typeof aliasSchema>
export type Title = z.infer<typeof titleSchema>
export type Segment = z.infer<typeof segmentSchema>
export type StoryOrder = z.infer<typeof storyOrderSchema>
export type Recap = z.infer<typeof recapSchema>
export type Crossover = z.infer<typeof crossover>
export type Citation = z.infer<typeof citation>
export type Custody = z.infer<typeof custodySchema>
export type Appearance = z.infer<typeof appearanceSchema>
export type LifeEventLine = z.infer<typeof eventSchema>
export type Membership = z.infer<typeof membershipSchema>
export type StandaloneTitle = z.infer<typeof standaloneSchema>
export type SeriesTitle = z.infer<typeof seriesSchema>
export type RunTitle = z.infer<typeof runSchema>
export const isSeries = (title: Title): title is SeriesTitle => 'seasons' in title
export const isRun = (title: Title): title is RunTitle => title.kind === 'comic-series'
export const isStandalone = (title: Title): title is StandaloneTitle => !isSeries(title) && !isRun(title)
/** What is ticked off: the title itself, its episodes, or nothing for a run, whose issues are titles of their own. */
export const watchablesOf = (title: Title): (StandaloneTitle | SeriesTitle['seasons'][number]['episodes'][number])[] =>
  isSeries(title) ? title.seasons.flatMap(({ episodes }) => episodes) : isStandalone(title) ? [title] : []
