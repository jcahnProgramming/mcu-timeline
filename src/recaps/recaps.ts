import type { Recap, Watchable } from '../data/queries.ts'

/** Recaps of exactly this title, season or episode. */
export const recapsOf = (recaps: Recap[], ownerId: string) => recaps.filter((recap) => recap.ownerId === ownerId)

/** Recaps that help with one film or episode: its own first, then its season's, then its series'. */
export const recapsFor = (recaps: Recap[], { id, titleId, episode }: Pick<Watchable, 'id' | 'titleId' | 'episode'>) =>
  [...new Set([id, episode?.seasonId, titleId])].flatMap((owner) => (owner ? recapsOf(recaps, owner) : []))

/** The same for a whole season or series: everything on it, under it and above it, each once. */
export const recapsForAll = (recaps: Recap[], items: Parameters<typeof recapsFor>[1][]) =>
  [...new Set(items.flatMap((item) => recapsFor(recaps, item)))]
