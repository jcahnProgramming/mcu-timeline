// Shape of the YAML source files. Cross-file rules (unique ids, references) live in validate.ts.
import { z } from 'zod'
import { EMBLEM_LANES, PATTERNS } from '../../src/compendium/emblem.ts'
import { hasStrayBrace, plainText } from '../../src/compendium/markup.ts'
import { youtubeId } from '../../src/recaps/youtube.ts'
import { endsBeforeStart, parseDate } from './dates.ts'

const SLUG = '[a-z0-9]+(?:-[a-z0-9]+)*'
const id = (pattern: string, example: string) =>
  z.string().regex(new RegExp(`^${pattern}$`), `must look like "${example}"`)

const universeId = id(`universe-${SLUG}`, 'universe-earth-616')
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
const placement = z.enum(['official', 'fan-placed'])
const watchableRef = text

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

export const universeSchema = z
  .strictObject({
    id: universeId,
    name: text,
    kind: z.enum(['universe', 'branch', 'outside-time']),
    parent: universeId.optional(),
    designation: text.nullable(),
    lane_order: z.int(),
    description: text,
  })
  .refine((u) => (u.kind === 'branch') === (u.parent !== undefined), {
    path: ['parent'],
    error: 'is required for kind "branch" and not allowed for any other kind',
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
  error: 'is required when placement is "fan-placed": explain the reasoning',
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
      return 'must be {start, end?, precision}, {outside_time: true} or {undated: true}'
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
 * record before, and a source says so. unknown: it changed hands, and nobody shows how.
 */
export const CUSTODY_KINDS = [
  'held', 'kept', 'found', 'given', 'taken', 'traded', 'created', 'copied', 'split', 'destroyed', 'restored', 'lost', 'unknown',
] as const

/** "nobody": it is lying somewhere, lost or destroyed. "unknown": somebody has it, and we can't say who. */
const holder = z.union([z.enum(['nobody', 'unknown']), entryRef], { error: 'must be a Compendium id, "nobody" or "unknown"' })
const factText = text.max(140, 'must be 140 characters or fewer: it is one line')

const appearanceSchema = z.strictObject({ id: entryRef, type: z.enum(APPEARANCE_TYPES), source: citation.optional() })
const eventSchema = z
  .strictObject({ who: entryRef, kind: z.enum(EVERY_EVENT_KIND), to: universeId.optional(), text: factText, source: citation.optional() })
  .refine((e) => (e.kind === 'crosses') === (e.to !== undefined), {
    path: ['to'], error: 'is required for kind "crosses", and not allowed for any other: the universe it goes to',
  })
const custodySchema = z
  .strictObject({
    item: entryRef,
    holder,
    how: z.enum(CUSTODY_KINDS),
    from: holder.optional(),
    text: factText.optional(),
    /** Only when the dates can't tell which of two records came first: the segment this one follows, or a note saying nobody knows. */
    after: text.optional(),
    order_unknown: text.optional(),
    source: citation.optional(),
  })
  .superRefine((c, ctx) => {
    const gone = ['destroyed', 'lost', 'split'].includes(c.how)
    if (gone && c.holder !== 'nobody') ctx.addIssue({ code: 'custom', path: ['holder'], message: `must be "nobody" when it is ${c.how}` })
    if (c.holder === 'nobody' && !gone && c.how !== 'kept' && c.how !== 'held') {
      ctx.addIssue({ code: 'custom', path: ['holder'], message: `can't be "nobody" when "how" is "${c.how}"` })
    }
    if (c.from !== undefined && ['held', 'kept', 'created'].includes(c.how)) {
      ctx.addIssue({ code: 'custom', path: ['from'], message: `makes no sense when "how" is "${c.how}"` })
    }
    if (c.from !== undefined && c.from === c.holder) ctx.addIssue({ code: 'custom', path: ['from'], message: 'is the same as "holder"' })
  })
const locationSchema = z.strictObject({ who: entryRef, place: entryRef, source: citation.optional() })
/** member: in it here, and that is all a source says. still: in it ever since the record before. */
const membershipSchema = z.strictObject({
  who: entryRef, group: entryRef, how: z.enum(['joined', 'member', 'still', 'left']), source: citation.optional(),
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
    placement,
    source: citation,
    note: text.optional(),
  })
  .refine((s) => s.placement === 'official' || s.note !== undefined, needsNote)

/** What films and episodes have in common: they are the things you can tick off. */
const watchableFields = {
  runtime_minutes: z.int().positive().optional(),
  story_order: storyOrderSchema.optional(), // absent = not placed yet
  crossovers: z.array(crossover).default([]),
  segments: z.array(segmentSchema).default([]),
}

const titleFields = {
  name: text,
  scope: z.enum(['marvel-studios', 'marvel-tv', 'sony-ssu', 'fox']),
  release_date: releaseDate,
  where_to_stream: z.array(text).default([]),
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

const standaloneSchema = z.strictObject({
  id: id(`(?:film|special|short|one-shot)-${SLUG}`, 'film-iron-man-2008'),
  kind: z.enum(['film', 'special', 'short', 'one-shot']),
  ...titleFields,
  ...watchableFields,
})

const seriesSchema = z.strictObject({
  id: id(`series-${SLUG}`, 'series-loki'),
  kind: z.literal('series'),
  ...titleFields,
  seasons: z.array(seasonSchema).min(1, 'must list at least one season'),
})

export const titleSchema = z.discriminatedUnion('kind', [standaloneSchema, seriesSchema])

/** Null: safe for anyone, always shown. Otherwise the film or episode that gives it away. "none" is written out on purpose. */
const revealedBy = watchableRef.transform((s) => (s === 'none' ? null : s))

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
  /** The film or episode that first shows there is such a variant. Until it is watched the whole variant is hidden. */
  introduced_by: revealedBy,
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
    related: z.array(entryId).default([]),
    variants: z.array(variantSchema).min(2, 'must list at least two, or be left out').default([]),
  })
  .superRefine((e, ctx) => {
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
export type Alias = z.infer<typeof aliasSchema>
export type Title = z.infer<typeof titleSchema>
export type Segment = z.infer<typeof segmentSchema>
export type StoryOrder = z.infer<typeof storyOrderSchema>
export type Recap = z.infer<typeof recapSchema>
export type Crossover = z.infer<typeof crossover>
export type Citation = z.infer<typeof citation>
export type Custody = z.infer<typeof custodySchema>
export type Membership = z.infer<typeof membershipSchema>
