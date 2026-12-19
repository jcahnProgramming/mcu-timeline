// What a list includes and in which order. Plain data, so it can be saved now and put in a share link later.
import type { Catalog, TitleKind, Watchable } from '../data/queries.ts'
import { isRecord, UnreadableError } from '../saved.ts'

export const FILTERS_VERSION = 1

export type Choice = 'in' | 'out'
export type Order = 'story' | 'release'
/** Anything not listed is "any". */
export type Choices = Record<string, Choice>

export type Filters = {
  order: Order
  types: Choices
  scopes: Choices
  /** By universe id. */
  universes: Choices
  /** By season id. Seasons are in unless listed, so one added to the data later turns up by itself. */
  skippedSeasons: string[]
}

export const EVERYTHING: Filters = { order: 'story', types: {}, scopes: {}, universes: {}, skippedSeasons: [] }

/** `list` is null until the first list is built. `default` is what the builder opens with, set in Settings. */
export type SavedFilters = { list: Filters | null; default: Filters | null }
export const NO_FILTERS: SavedFilters = { list: null, default: null }

type TypeId = 'film' | 'series' | 'special' | 'short'
/** Marvel's One-Shots are short films, and the design has no chip of their own for them. */
const TYPE_OF: Record<TitleKind, TypeId> = {
  film: 'film', series: 'series', special: 'special', short: 'short', 'one-shot': 'short',
}

export type GroupId = 'types' | 'scopes' | 'universes'
export type Option = { id: string; name: string }
export type Group = { id: GroupId; name: string; hint: string; options: Option[] }

export const filterGroups = ({ universes }: Pick<Catalog, 'universes'>): Group[] => [
  {
    id: 'types',
    name: 'Type',
    hint: 'press: include → exclude → any',
    options: [
      { id: 'film', name: 'Films' },
      { id: 'series', name: 'Series' },
      { id: 'special', name: 'Specials' },
      { id: 'short', name: 'Shorts' },
    ],
  },
  {
    id: 'scopes',
    name: 'Scope',
    hint: 'who made it',
    options: [
      { id: 'marvel-studios', name: 'Marvel Studios' },
      { id: 'marvel-tv', name: 'Marvel TV era' },
      { id: 'sony-ssu', name: 'Sony' },
      { id: 'fox', name: 'Fox' },
    ],
  },
  {
    id: 'universes',
    name: 'Universes',
    hint: 'any part set there counts',
    options: universes.map(({ id, name }) => ({ id, name })),
  },
]

const optionsOf: Record<GroupId, (item: Watchable) => string[]> = {
  types: ({ kind }) => [TYPE_OF[kind]],
  scopes: ({ scope }) => [scope],
  universes: ({ universes }) => universes.map(({ id }) => id),
}
const GROUP_IDS = Object.keys(optionsOf) as GroupId[]

export const hasOption = (item: Watchable, group: GroupId, option: string) => optionsOf[group](item).includes(option)

const NEXT = { any: 'in', in: 'out', out: 'any' } as const
export const choiceOf = (filters: Filters, group: GroupId, option: string): Choice | 'any' => filters[group][option] ?? 'any'
export const nextChoice = (choice: Choice | 'any') => NEXT[choice]

export function withChoice(filters: Filters, group: GroupId, option: string, choice: Choice | 'any'): Filters {
  const { [option]: _, ...rest } = filters[group]
  return { ...filters, [group]: choice === 'any' ? rest : { ...rest, [option]: choice } }
}

export function withSeasons(filters: Filters, seasonIds: string[], included: boolean): Filters {
  const others = filters.skippedSeasons.filter((id) => !seasonIds.includes(id))
  return { ...filters, skippedSeasons: included ? others : [...others, ...seasonIds] }
}

/** One thing an entry has to satisfy. A group's included options are one condition; each exclusion is its own. */
type Condition = { group: GroupId | 'seasons'; choice: Choice; options: string[]; allows: (item: Watchable) => boolean }

function conditionsOf(filters: Filters): Condition[] {
  const chosen = GROUP_IDS.flatMap((group) => {
    const pick = (choice: Choice) => Object.keys(filters[group]).filter((id) => filters[group][id] === choice)
    const included = pick('in')
    const conditions: Condition[] = pick('out').map((id) => ({
      group, choice: 'out', options: [id], allows: (item) => !hasOption(item, group, id),
    }))
    if (included.length > 0) {
      conditions.unshift({
        group, choice: 'in', options: included, allows: (item) => included.some((id) => hasOption(item, group, id)),
      })
    }
    return conditions
  })
  const skipped = filters.skippedSeasons.map((id): Condition => ({
    group: 'seasons', choice: 'out', options: [id], allows: ({ episode }) => episode?.seasonId !== id,
  }))
  return [...chosen, ...skipped]
}

/** Included options within a group add up, groups narrow each other down, and an exclusion always wins. */
export function matching(watchables: Watchable[], filters: Filters): Watchable[] {
  const conditions = conditionsOf(filters)
  return watchables.filter((item) => conditions.every(({ allows }) => allows(item)))
}

/** The same without the season checkboxes: what the chips alone let through. */
export const matchingChips = (watchables: Watchable[], filters: Filters) =>
  matching(watchables, { ...filters, skippedSeasons: [] })

export type Conflict = { group: GroupId | 'seasons'; choice: Choice; options: string[] }

/**
 * For a selection that matches nothing: the conditions that would each, on their own, have to go for something to
 * match. When no single one is enough, all of them.
 */
export function conflictsIn(watchables: Watchable[], filters: Filters): Conflict[] {
  const conditions = conditionsOf(filters)
  const enough = conditions.filter((removed) =>
    watchables.some((item) => conditions.every((condition) => condition === removed || condition.allows(item))),
  )
  return (enough.length > 0 ? enough : conditions).map(({ group, choice, options }) => ({ group, choice, options }))
}

/** Points retired ids at the entries that replaced them. Ids that name nothing stay, in case a later release knows them. */
export function followAliases(filters: Filters, { aliases }: Catalog): Filters {
  const live = (id: string) => aliases.get(id) ?? id
  const followed = { ...filters, skippedSeasons: [...new Set(filters.skippedSeasons.map(live))] }
  for (const group of GROUP_IDS) {
    followed[group] = Object.fromEntries(Object.entries(filters[group]).map(([id, choice]) => [live(id), choice]))
  }
  return followed
}

/**
 * The filters as they apply to this data. Ids that name nothing in it are left out and returned as `unknown`, because
 * an include nothing can meet would empty the list. What is saved keeps them.
 */
export function readFilters(saved: Filters, catalog: Catalog): { filters: Filters; unknown: string[] } {
  const filters = followAliases(saved, catalog)
  const unknown: string[] = []
  const keep = (id: string, known: boolean) => {
    if (!known) unknown.push(id)
    return known
  }
  for (const { id: group, options } of filterGroups(catalog)) {
    const known = new Set(options.map(({ id }) => id))
    filters[group] = Object.fromEntries(Object.entries(filters[group]).filter(([id]) => keep(id, known.has(id))))
  }
  const seasons = new Set(catalog.watchables.map(({ episode }) => episode?.seasonId))
  filters.skippedSeasons = filters.skippedSeasons.filter((id) => keep(id, seasons.has(id)))
  return { filters, unknown }
}

export function sameFilters(a: Filters, b: Filters): boolean {
  const canonical = (filters: Filters) =>
    JSON.stringify([
      filters.order,
      ...GROUP_IDS.map((group) => Object.entries(filters[group]).sort(([x], [y]) => (x < y ? -1 : 1))),
      [...filters.skippedSeasons].sort(),
    ])
  return canonical(a) === canonical(b)
}

/** Takes anything, so a share link can be checked the same way as the storage. */
export function parseFilters(value: unknown): Filters {
  if (!isRecord(value)) throw new UnreadableError('a list in it isn’t a set of filters')
  const { order, skippedSeasons } = value
  if (order !== 'story' && order !== 'release') throw new UnreadableError('a list in it has no valid order')
  const choices = (group: GroupId): Choices => {
    const saved = value[group]
    if (!isRecord(saved) || !Object.values(saved).every((choice) => choice === 'in' || choice === 'out')) {
      throw new UnreadableError(`a list in it has an invalid “${group}” filter`)
    }
    return saved as Choices
  }
  if (!Array.isArray(skippedSeasons) || !skippedSeasons.every((id) => typeof id === 'string')) {
    throw new UnreadableError('a list in it has invalid seasons')
  }
  return {
    order,
    types: choices('types'),
    scopes: choices('scopes'),
    universes: choices('universes'),
    skippedSeasons: [...new Set<string>(skippedSeasons)],
  }
}

export function parseSavedFilters(document: Record<string, unknown>): SavedFilters {
  const read = (value: unknown) => (value === null ? null : parseFilters(value))
  return { list: read(document.list), default: read(document.default) }
}
