// Turns the entries in a list into ordered rows, with totals.
import type { Watchable } from '../data/queries.ts'
import type { Order } from './filters.ts'

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

/** Story keys are unique, so two entries only tie here when neither has been placed. */
const byStory = (a: Watchable, b: Watchable) => {
  if (a.storyOrder && b.storyOrder) return a.storyOrder.key - b.storyOrder.key
  if (a.storyOrder || b.storyOrder) return a.storyOrder ? -1 : 1
  return byText(a.releaseDate, b.releaseDate) || byText(a.id, b.id)
}

/** Every release date is known, but several entries can share one. Those follow story order. */
const byRelease = (a: Watchable, b: Watchable) => byText(a.releaseDate, b.releaseDate) || byStory(a, b)

export const inOrder = (items: Watchable[], order: Order) => items.toSorted(order === 'story' ? byStory : byRelease)

export type SeasonRow = { id: string; name: string; items: Watchable[] }
export type Row =
  | { kind: 'single'; item: Watchable; sameDay: boolean }
  | {
      kind: 'series'
      titleId: string
      name: string
      items: Watchable[]
      seasons: SeasonRow[]
      sameDay: boolean
      /** A series other titles come in the middle of has a row for each stretch, so the order stays true. */
      part: number
      parts: number
    }

function rowsOf(items: Watchable[], order: Order): Row[] {
  const rows: Row[] = []
  for (const item of items) {
    const last = rows.at(-1)
    if (item.episode && last?.kind === 'series' && last.titleId === item.titleId) {
      last.items.push(item)
      const season = last.seasons.at(-1)!
      if (season.id === item.episode.seasonId) season.items.push(item)
      else last.seasons.push({ id: item.episode.seasonId, name: item.episode.seasonName, items: [item] })
      continue
    }
    const before = last && (last.kind === 'single' ? last.item : last.items.at(-1)!)
    const sameDay = order === 'release' && before?.releaseDate === item.releaseDate
    rows.push(
      item.episode
        ? {
            kind: 'series', titleId: item.titleId, name: item.titleName, items: [item], sameDay, part: 1, parts: 1,
            seasons: [{ id: item.episode.seasonId, name: item.episode.seasonName, items: [item] }],
          }
        : { kind: 'single', item, sameDay },
    )
  }
  for (const stretch of Map.groupBy(rows.filter((row) => row.kind === 'series'), ({ titleId }) => titleId).values()) {
    stretch.forEach((row, i) => {
      row.part = i + 1
      row.parts = stretch.length
    })
  }
  return rows
}

/** In story order, entries nobody has placed come last, apart from the rest. */
export function outline(items: Watchable[], order: Order): { placed: Row[]; unplaced: Row[] } {
  const ordered = inOrder(items, order)
  if (order === 'release') return { placed: rowsOf(ordered, order), unplaced: [] }
  return {
    placed: rowsOf(ordered.filter(({ storyOrder }) => storyOrder), order),
    unplaced: rowsOf(ordered.filter(({ storyOrder }) => !storyOrder), order),
  }
}

/**
 * How long a list is, kept apart by kind, since minutes and pages don't add up. `unknown` and `unpaged` count what has no
 * runtime or page count entered: they are never estimated. A game has no length to give, so games are only counted.
 */
export type Runtime = { minutes: number; unknown: number; pages: number; unpaged: number; games: number }
export type Totals = { titles: number; episodes: number; runtime: Runtime }

export const runtimeOf = (items: Watchable[]): Runtime => {
  const watched = items.filter(({ verb }) => verb === 'watch')
  const read = items.filter(({ verb }) => verb === 'read')
  return {
    minutes: watched.reduce((sum, { runtimeMinutes }) => sum + (runtimeMinutes ?? 0), 0),
    unknown: watched.filter(({ runtimeMinutes }) => runtimeMinutes === null).length,
    pages: read.reduce((sum, { pages }) => sum + (pages ?? 0), 0),
    unpaged: read.filter(({ pages }) => pages === null).length,
    games: items.filter(({ verb }) => verb === 'play').length,
  }
}

export const totalsOf = (items: Watchable[]): Totals => ({
  titles: new Set(items.map(({ titleId }) => titleId)).size,
  episodes: items.filter(({ episode }) => episode).length,
  runtime: runtimeOf(items),
})

/** "4 h 12 m", "52 m", "2 h", and for something seconds long, "34 s" or "1 m 12 s". Seconds go once it is ten minutes or more. */
export function formatMinutes(minutes: number): string {
  const seconds = Math.round(minutes * 60)
  if (seconds < 600) {
    const parts = [Math.floor(seconds / 60) > 0 && `${Math.floor(seconds / 60)} m`, seconds % 60 > 0 && `${seconds % 60} s`]
    return parts.filter(Boolean).join(' ') || '0 m'
  }
  const whole = Math.round(minutes)
  const hours = Math.floor(whole / 60)
  return [hours > 0 && `${hours} h`, whole % 60 > 0 && `${whole % 60} m`].filter(Boolean).join(' ')
}

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`

/** "4 h 12 m + 1 runtime unknown", "22 pages + 1 page count unknown". Unknown ones are counted, never estimated. */
export function formatRuntime({ minutes, unknown, pages = 0, unpaged = 0, games = 0 }: Pick<Runtime, 'minutes' | 'unknown'> & Partial<Runtime>): string {
  const parts = [
    minutes > 0 && formatMinutes(minutes),
    unknown > 0 && `${plural(unknown, 'runtime')} unknown`,
    pages > 0 && plural(pages, 'page'),
    unpaged > 0 && `${plural(unpaged, 'page count')} unknown`,
    games > 0 && `${plural(games, 'game')}, no length given`,
  ]
  return parts.filter(Boolean).join(' + ') || 'None'
}

/** "3 of 7". None is a word, as everywhere: see countLabel in timeline/years.ts. */
export const countOf = (count: number, total: number, between = 'of') =>
  count === 0 ? `None of ${total}` : `${count} ${between} ${total}`

/** "3 h 40 m left", "2 h + 1 runtime unknown left", "Nothing left". */
export const formatLeft = (items: Watchable[]) =>
  items.length === 0 ? 'Nothing left' : `${formatRuntime(runtimeOf(items))} left`
