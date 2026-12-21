import { DESIGNATION_STATUSES } from './kinds.ts'
import type { Scope, TitleKind, Universe, Watchable } from './queries.ts'

import { SCOPES, TITLE_KINDS } from './kinds.ts'

export const KIND_NAMES = Object.fromEntries(Object.entries(TITLE_KINDS).map(([kind, { name }]) => [kind, name])) as Record<TitleKind, string>

export const SCOPE_NAMES: Record<Scope, string> = SCOPES

/** "Captain Marvel", or "Loki S1 E1, Glorious Purpose". */
export const fullName = ({ name, titleName, episode }: Pick<Watchable, 'name' | 'titleName' | 'episode'>) =>
  episode ? `${titleName} S${episode.season} E${episode.number}, ${name}` : name

/** "Earth-1610", or "Earth-616 (fan-assigned)" when nobody official gives the number. */
export const designationText = ({ designation }: Pick<Universe, 'designation'>) =>
  designation === null ? null : designation.status === 'official' ? designation.name : `${designation.name} (${DESIGNATION_STATUSES[designation.status].toLowerCase()})`
