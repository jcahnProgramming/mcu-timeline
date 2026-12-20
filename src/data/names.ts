import type { Scope, TitleKind, Watchable } from './queries.ts'

export const KIND_NAMES: Record<TitleKind, string> = {
  film: 'film', series: 'series', special: 'special', short: 'short', 'one-shot': 'One-Shot',
}

export const SCOPE_NAMES: Record<Scope, string> = {
  'marvel-studios': 'Marvel Studios', 'marvel-tv': 'Marvel TV era', 'sony-ssu': 'Sony', fox: 'Fox',
}

/** "Captain Marvel", or "Loki S1 E1, Glorious Purpose". */
export const fullName = ({ name, titleName, episode }: Pick<Watchable, 'name' | 'titleName' | 'episode'>) =>
  episode ? `${titleName} S${episode.season} E${episode.number}, ${name}` : name
