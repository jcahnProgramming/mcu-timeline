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

export type Runtime = { minutes: number; unknown: number }
export type Totals = { titles: number; episodes: number; runtime: Runtime }

export const runtimeOf = (items: Watchable[]): Runtime => ({
  minutes: items.reduce((sum, { runtimeMinutes }) => sum + (runtimeMinutes ?? 0), 0),
  unknown: items.filter(({ runtimeMinutes }) => runtimeMinutes === null).length,
})

export const totalsOf = (items: Watchable[]): Totals => ({
  titles: new Set(items.map(({ titleId }) => titleId)).size,
  episodes: items.filter(({ episode }) => episode).length,
  runtime: runtimeOf(items),
})

/** "4 h 12 m", "52 m", "2 h". */
export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  return [hours > 0 && `${hours} h`, minutes % 60 > 0 && `${minutes % 60} m`].filter(Boolean).join(' ')
}

/** "4 h 12 m + 1 runtime unknown". Unknown ones are counted, never estimated. */
export function formatRuntime({ minutes, unknown }: Runtime): string {
  const parts = [minutes > 0 && formatMinutes(minutes), unknown > 0 && `${unknown} runtime${unknown === 1 ? '' : 's'} unknown`]
  return parts.filter(Boolean).join(' + ') || 'None'
}

/** "3 of 7". None is a word, as everywhere: see countLabel in timeline/years.ts. */
export const countOf = (count: number, total: number, between = 'of') =>
  count === 0 ? `None of ${total}` : `${count} ${between} ${total}`

/** "3 h 40 m left", "2 h + 1 runtime unknown left", "Nothing left". */
export const formatLeft = (items: Watchable[]) =>
  items.length === 0 ? 'Nothing left to watch' : `${formatRuntime(runtimeOf(items))} left`
