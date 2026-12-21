// What a list includes and in which order. Plain data, so it can be saved now and put in a share link later.
import { TYPES } from '../data/kinds.ts'
import type { Catalog, Watchable } from '../data/queries.ts'
import { SCOPE_NAMES } from '../data/names.ts'
import { isRecord, UnreadableError } from '../saved.ts'
import { countLabel } from '../timeline/years.ts'

/** 2 (0.10.0) added canon sets. A version 1 list gets none chosen, which leaves it holding what it held. */
export const FILTERS_VERSION = 2

export type Choice = 'in' | 'out'
export type Order = 'story' | 'release'
/** Anything not listed is "any". */
export type Choices = Record<string, Choice>

export type Filters = {
  order: Order
  types: Choices
  scopes: Choices
  /**
   * By canon set id, against each set's own default: "in" adds a set that is off, "out" takes away one that is on. Not a
   * narrowing filter like the others: see `canonAllows`.
   */
  sets: Choices
  /** By universe id. */
  universes: Choices
  /** By season id. Seasons are in unless listed, so one added to the data later turns up by itself. */
  skippedSeasons: string[]
}

/** Everything in MCU canon: nothing chosen, so every canon set is as it is by default. */
export const EVERYTHING: Filters = { order: 'story', types: {}, scopes: {}, sets: {}, universes: {}, skippedSeasons: [] }

/** `list` is null until the first list is built. `default` is what the builder opens with, set in Settings. */
export type SavedFilters = { list: Filters | null; default: Filters | null }
export const NO_FILTERS: SavedFilters = { list: null, default: null }

export type GroupId = 'types' | 'scopes' | 'sets' | 'universes'
export type Option = { id: string; name: string }
export type Group = { id: GroupId; name: string; hint: string; options: Option[] }

/** The Type chips that something in the data falls under, in their order. Films, series, specials and shorts always. */
const typesIn = (watchables: Watchable[]) => {
  const present = new Set(watchables.map(({ type }) => type))
  return (Object.keys(TYPES) as (keyof typeof TYPES)[]).filter((id) => ['film', 'series', 'special', 'short'].includes(id) || present.has(id))
}

export const filterGroups = ({ universes, canonSets, watchables }: Pick<Catalog, 'universes' | 'canonSets' | 'watchables'>): Group[] => [
  {
    id: 'sets',
    name: 'Canon',
    hint: 'MCU canon is in to start with; add any other set',
    // Only sets with something in them to watch, read or play.
    options: canonSets.filter(({ id }) => watchables.some(({ canonSet }) => canonSet === id)).map(({ id, name }) => ({ id, name })),
  },
  {
    id: 'types',
    name: 'Type',
    hint: 'press: include → exclude → any',
    options: typesIn(watchables).map((id) => ({ id, name: TYPES[id] })),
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
  types: ({ type }) => [type],
  scopes: ({ scope }) => [scope],
  sets: ({ canonSet }) => [canonSet],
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

/**
 * MCU canon unless chosen otherwise: something is in when its canon set is on by default, or Marvel counts it as MCU, unless
 * its set is taken out; and anything in a set that was added. Sets that aren't in the data count as off.
 */
export function canonAllows(item: Pick<Watchable, 'canonSet' | 'canon'>, filters: Pick<Filters, 'sets'>, canonSets: Catalog['canonSets']): boolean {
  const choice = filters.sets[item.canonSet]
  if (choice === 'in') return true
  if (choice === 'out') return false
  return canonSets.some(({ id, on }) => id === item.canonSet && on) || item.canon.status === 'treated-as-mcu'
}

/** Whether a canon set counts as on in these filters, for showing its checkbox. */
export const setIsOn = (filters: Pick<Filters, 'sets'>, set: { id: string; on: boolean }) =>
  filters.sets[set.id] === 'in' || (set.on && filters.sets[set.id] !== 'out')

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
export function matching(watchables: Watchable[], filters: Filters, canonSets: Catalog['canonSets']): Watchable[] {
  return watchables.filter(
    (item) =>
      canonAllows(item, filters, canonSets) &&
      optionsAllow(item, filters, 'types') &&
      optionsAllow(item, filters, 'scopes') &&
      universesAllow(item, filters) &&
      !(item.episode && filters.skippedSeasons.includes(item.episode.seasonId)),
  )
}

/** The same without the season checkboxes: what the chips alone let through. */
export const matchingChips = (watchables: Watchable[], filters: Filters, canonSets: Catalog['canonSets']) =>
  matching(watchables, { ...filters, skippedSeasons: [] }, canonSets)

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
export function conflictsIn(watchables: Watchable[], filters: Filters, canonSets: Catalog['canonSets']): Conflict[] {
  const all = [
    ...GROUP_IDS.flatMap((group): Conflict[] => {
      // Adding a canon set never narrows a list down. Taking one away can.
      const included = group === 'sets' ? [] : chosen(filters, group, 'in')
      return [
        ...(included.length > 0 ? [{ group, choice: 'in' as const, options: included }] : []),
        ...chosen(filters, group, 'out').map((id) => ({ group, choice: 'out' as const, options: [id] })),
      ]
    }),
    ...filters.skippedSeasons.map((id): Conflict => ({ group: 'seasons', choice: 'out', options: [id] })),
  ]
  const enough = all.filter((conflict) => matching(watchables, without(filters, conflict), canonSets).length > 0)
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
    sets: choices('sets'),
    universes: choices('universes'),
    skippedSeasons: [...new Set<string>(skippedSeasons)],
  }
}

/** A list saved before canon sets: no set chosen, so it holds MCU canon, which is everything 0.9.1 had. */
export const upgradeFilters = (filters: unknown) =>
  isRecord(filters) && !('sets' in filters) ? { ...filters, sets: {} } : filters

export const FILTER_UPGRADES = {
  1: ({ list, default: chosen, ...rest }: Record<string, unknown>) => ({ ...rest, list: upgradeFilters(list), default: upgradeFilters(chosen) }),
}

export function parseSavedFilters(document: Record<string, unknown>): SavedFilters {
  const read = (value: unknown) => (value === null ? null : parseFilters(value))
  return { list: read(document.list), default: read(document.default) }
}
