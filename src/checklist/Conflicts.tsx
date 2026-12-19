import { Fragment } from 'react'
import { NoMatches } from '../components/States.tsx'
import type { Catalog } from '../data/queries.ts'
import { filterGroups, hasOption, withChoice, withSeasons, type Conflict, type Filters } from './filters.ts'

/** Names the filters that leave nothing between them, each with a button that takes it off. */
export function Conflicts({ catalog, conflicts, onChange, onClear }: {
  catalog: Catalog
  conflicts: Conflict[]
  onChange: (edit: (filters: Filters) => Filters, what: string) => void
  onClear: () => void
}) {
  const groups = filterGroups(catalog)
  const nameOf = ({ group }: Conflict, id: string) => {
    if (group !== 'seasons') return groups.find((one) => one.id === group)!.options.find((option) => option.id === id)!.name
    const { titleName, episode } = catalog.watchables.find((item) => item.episode?.seasonId === id)!
    return `${titleName} ${episode!.seasonName}`
  }
  const parts = conflicts.map((conflict) => {
    const names = conflict.options.map((id) => nameOf(conflict, id))
    return `${conflict.choice === 'in' ? 'only' : 'no'} ${names.join(' or ')}`
  })
  const empty = conflicts.flatMap((conflict) => {
    const { group, options } = conflict
    if (group === 'seasons') return []
    return options.filter((id) => !catalog.watchables.some((item) => hasOption(item, group, id))).map((id) => nameOf(conflict, id))
  })
  const chips = conflicts.flatMap((conflict) =>
    conflict.options.map((option) => ({ conflict, option, id: `${conflict.group}/${option}`, name: nameOf(conflict, option) })),
  )
  return (
    <NoMatches
      filters={chips.map(({ id, name, conflict }) => ({ id, name: `${conflict.choice === 'in' ? 'Only' : 'No'} ${name}` }))}
      onRemove={(id) => {
        const { conflict, option, name } = chips.find((chip) => chip.id === id)!
        onChange(
          (now) =>
            conflict.group === 'seasons' ? withSeasons(now, [option], true) : withChoice(now, conflict.group, option, 'any'),
          `Removed the ${name} filter`,
        )
      }}
      onClear={onClear}
    >
      {parts.length === 1 ? 'This filter leaves nothing: ' : 'Nothing fits all of these: '}
      {parts.map((part, i) => (
        <Fragment key={part}>
          {i > 0 && ', '}
          <b>{part}</b>
        </Fragment>
      ))}
      .
      {empty.length > 0 && <> Nothing has been entered yet for {empty.join(' or ')}.</>}
    </NoMatches>
  )
}
