// Shape of the YAML source files. Cross-file rules (unique ids, references) live in validate.ts.
import { z } from 'zod'
import { youtubeId } from '../../src/recaps/youtube.ts'
import { endsBeforeStart, parseDate } from './dates.ts'

const SLUG = '[a-z0-9]+(?:-[a-z0-9]+)*'
const id = (pattern: string, example: string) =>
  z.string().regex(new RegExp(`^${pattern}$`), `must look like "${example}"`)

const universeId = id(`universe-${SLUG}`, 'universe-earth-616')
const sourceId = id(`source-${SLUG}`, 'source-official-timeline-book')
const text = z.string().trim().min(1, 'must not be empty')
const url = z.url({ protocol: /^https$/, error: 'must be an https URL' })
const placeId = id(`place-${SLUG}`, 'place-pinewood-studios')
const placement = z.enum(['official', 'fan-placed'])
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

const segmentSchema = z
  .strictObject({
    id: text,
    name: text.max(60, 'must be 60 characters or fewer (see docs/CONTENT.md)'),
    universe: universeId,
    when,
    placement,
    source: citation,
    note: text.optional(),
    crossovers: z.array(crossover).default([]),
    filming: filming.optional(),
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
