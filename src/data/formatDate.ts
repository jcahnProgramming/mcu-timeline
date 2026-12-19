export type DateParts = { year: number; month: number | null; day: number | null }

export type SegmentDate =
  | { kind: 'dated'; start: DateParts; end: DateParts; approximate: boolean; asStated: string | null }
  | { kind: 'outside-time' }
  | { kind: 'undated' }

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

/** -5000 → "5000 BCE", 400 → "400 CE", 1995 → "1995". */
export function formatYear(year: number): string {
  if (year < 0) return `${-year} BCE`
  return year < 1000 ? `${year} CE` : String(year)
}

function formatParts({ year, month, day }: DateParts): string {
  return [day, month && MONTHS[month - 1], formatYear(year)].filter((part) => part !== null).join(' ')
}

export function formatSegmentDate(date: SegmentDate): string {
  if (date.kind === 'outside-time') return 'Outside time'
  if (date.kind === 'undated') return 'Date unknown'
  const start = formatParts(date.start)
  const end = formatParts(date.end)
  const range = start === end ? start : `${start} – ${end}`
  if (date.approximate) return start === end ? `Around ${start}` : `Sometime in ${range}`
  return date.asStated ?? range
}
