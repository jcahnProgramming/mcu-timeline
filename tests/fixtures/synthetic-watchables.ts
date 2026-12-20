// A made-up catalogue of about 3,000 films and episodes, for measuring share links. Test code only: never shipped.
import type { Watchable } from '../../src/data/queries.ts'
import { random } from './synthetic-segments.ts'

const WORDS = ['amazing', 'agents', 'doctor', 'spider', 'captain', 'guardians', 'runaways', 'inhumans', 'legion', 'gifted', 'iron', 'web']

/** 150 films and 130 series of one to eight seasons, with ids shaped like the real ones. */
export function syntheticWatchables(like: Watchable, size = 3000): Watchable[] {
  const next = random(7)
  const pick = () => WORDS[Math.floor(next() * WORDS.length)]!
  const films = Array.from({ length: 150 }, (_, i): Watchable => {
    const id = `film-${pick()}-${pick()}-${i}-${1990 + (i % 40)}`
    return { ...like, id, name: id, titleId: id, titleName: id, episode: null }
  })
  const episodes: Watchable[] = []
  const series = 130
  for (let i = 0; i < series; i++) {
    const titleId = `series-${pick()}-${pick()}-${i}`
    const target = films.length + Math.round(((size - films.length) * (i + 1)) / series)
    for (let season = 1; films.length + episodes.length < target; season++) {
      const seasonId = `${titleId}/s${String(season).padStart(2, '0')}`
      const length = Math.min(6 + Math.floor(next() * 17), target - films.length - episodes.length)
      for (let number = 1; number <= length; number++) {
        episodes.push({
          ...like, id: `${seasonId}/e${String(number).padStart(2, '0')}`, name: `Episode ${number}`, titleId, titleName: titleId,
          kind: 'series', episode: { seasonId, seasonName: `Season ${season}`, season, number },
        })
      }
    }
  }
  return [...films, ...episodes]
}

/**
 * Which ids someone has watched. `scattered` picks at random, which is the hardest to pack. `in order` watches series from
 * the start, one after another, as people do.
 */
export function watchedShare(items: Watchable[], share: number, how: 'scattered' | 'in order'): string[] {
  const next = random(11)
  const count = Math.round(items.length * share)
  if (how === 'scattered') {
    return items.map(({ id }) => ({ id, at: next() })).sort((a, b) => a.at - b.at).slice(0, count).map(({ id }) => id)
  }
  const titles = [...Map.groupBy(items, ({ titleId }) => titleId).values()].map((inTitle) => ({ inTitle, at: next() }))
  return titles.sort((a, b) => a.at - b.at).flatMap(({ inTitle }) => inTitle).slice(0, count).map(({ id }) => id)
}
