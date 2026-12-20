// What a list includes and in which order. Plain data, so it can be saved now and put in a share link later.
import type { Catalog, TitleKind, Watchable } from '../data/queries.ts'
import { SCOPE_NAMES } from '../data/names.ts'
import { isRecord, UnreadableError } from '../saved.ts'
import { countLabel } from '../timeline/years.ts'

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
    options: Object.entries(SCOPE_NAMES).map(([id, name]) => ({ id, name })),
  },
  {
    id: 'universes',
    name: 'Universes',
    hint: 'a title is left out only when every part of it is set in universes you exclude',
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

const chosen = (filters: Filters, group: GroupId, choice: Choice) =>
  Object.keys(filters[group]).filter((id) => filters[group][id] === choice)

/**
 * The excluded universes an entry has parts set in. A part is in its home universe only. A crossover records someone
 * or something from another universe, not where the part is set, so it doesn't count here or keep an entry in.
 */
export const excludedUniverses = ({ universes }: Pick<Watchable, 'universes'>, filters: Filters) =>
  universes.filter(({ id }) => filters.universes[id] === 'out')

/** Left out only when every part is in an excluded universe. With no parts entered there is nothing to judge it by. */
function universesAllow(item: Watchable, filters: Filters): boolean {
  if (item.universes.length === 0) return true
  const included = chosen(filters, 'universes', 'in')
  return (
    excludedUniverses(item, filters).length < item.universes.length &&
    (included.length === 0 || included.some((id) => hasOption(item, 'universes', id)))
  )
}

function optionsAllow(item: Watchable, filters: Filters, group: 'types' | 'scopes'): boolean {
  const included = chosen(filters, group, 'in')
  return (
    !chosen(filters, group, 'out').some((id) => hasOption(item, group, id)) &&
    (included.length === 0 || included.some((id) => hasOption(item, group, id)))
  )
}

/**
 * What a list holds. The only place that decides it: the totals, the checklist and the masthead all ask here.
 * Included options within a group add up, and groups narrow each other down.
 */
export function matching(watchables: Watchable[], filters: Filters): Watchable[] {
  return watchables.filter(
    (item) =>
      optionsAllow(item, filters, 'types') &&
      optionsAllow(item, filters, 'scopes') &&
      universesAllow(item, filters) &&
      !(item.episode && filters.skippedSeasons.includes(item.episode.seasonId)),
  )
}

/** The same without the season checkboxes: what the chips alone let through. */
export const matchingChips = (watchables: Watchable[], filters: Filters) =>
  matching(watchables, { ...filters, skippedSeasons: [] })

/** A filter that can be taken off. A group's included options are one; each exclusion is its own. */
export type Conflict = { group: GroupId | 'seasons'; choice: Choice; options: string[] }

const without = (filters: Filters, { group, options }: Conflict): Filters =>
  group === 'seasons'
    ? withSeasons(filters, options, true)
    : options.reduce((rest, id) => withChoice(rest, group, id, 'any'), filters)

/**
 * For a selection that matches nothing: the filters that would each, on their own, let something through if taken
 * off. When no single one is enough, all of them.
 */
export function conflictsIn(watchables: Watchable[], filters: Filters): Conflict[] {
  const all = [
    ...GROUP_IDS.flatMap((group): Conflict[] => {
      const included = chosen(filters, group, 'in')
      return [
        ...(included.length > 0 ? [{ group, choice: 'in' as const, options: included }] : []),
        ...chosen(filters, group, 'out').map((id) => ({ group, choice: 'out' as const, options: [id] })),
      ]
    }),
    ...filters.skippedSeasons.map((id): Conflict => ({ group: 'seasons', choice: 'out', options: [id] })),
  ]
  const enough = all.filter((conflict) => matching(watchables, without(filters, conflict)).length > 0)
  return enough.length > 0 ? enough : all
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

/** The choices in a selection, one by one: "Films", "not Shorts", "2 seasons left out". Empty when it is everything. */
export function choiceNames(saved: Filters, catalog: Catalog): string[] {
  const { filters } = readFilters(saved, catalog)
  const names = filterGroups(catalog).flatMap(({ id: group, options }) =>
    options.flatMap(({ id, name }) => {
      const choice = choiceOf(filters, group, id)
      return choice === 'any' ? [] : choice === 'in' ? name : `not ${name}`
    }),
  )
  const skipped = filters.skippedSeasons.length
  return skipped > 0 ? [...names, `${countLabel(skipped, 'season')} left out`] : names
}

/** A selection in words: "Films, Marvel Studios, not Shorts · story order". */
export const describeFilters = (saved: Filters, catalog: Catalog) =>
  `${choiceNames(saved, catalog).join(', ') || 'Everything'} · ${saved.order} order`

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
