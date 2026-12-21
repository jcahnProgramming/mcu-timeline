export type DateParts = { year: number; month: number | null; day: number | null }

export type SegmentDate =
  | { kind: 'dated'; start: DateParts; end: DateParts; approximate: boolean; asStated: string | null }
  | { kind: 'outside-time' }
  /** In a universe whose history slides along: placed by when its title came out, never by a year in the story. */
  | { kind: 'sliding'; published: string }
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

/** "1943–1945", "575–525 BCE", "20 BCE–4 CE". A single year is written as just that year. */
export function formatYears(from: number, to: number): string {
  if (from === to) return formatYear(from)
  return `${from < 0 && to < 0 ? -from : formatYear(from)}–${formatYear(to)}`
}

function formatParts({ year, month, day }: DateParts): string {
  return [day, month && MONTHS[month - 1], formatYear(year)].filter((part) => part !== null).join(' ')
}

export function formatSegmentDate(date: SegmentDate): string {
  if (date.kind === 'outside-time') return 'Outside time'
  if (date.kind === 'undated') return 'Date unknown'
  if (date.kind === 'sliding') return `Sliding timescale · published ${formatDay(date.published)}`
  const start = formatParts(date.start)
  const end = formatParts(date.end)
  const range = start === end ? start : `${start} – ${end}`
  if (date.approximate) return start === end ? `Around ${start}` : `Sometime in ${range}`
  return date.asStated ?? range
}

/** How exact a date is: "to the year", "month range", "approximate". Null when there is no date to be exact about. */
export function formatPrecision(date: SegmentDate): string | null {
  if (date.kind !== 'dated') return null
  if (date.approximate) return 'approximate'
  const { start, end } = date
  const unit = start.day !== null ? 'day' : start.month !== null ? 'month' : 'year'
  const single = start.year === end.year && start.month === end.month && start.day === end.day
  return single ? `to the ${unit}` : `${unit} range`
}

/** A real-world date: "2026-12-19" → "19 Dec 2026". */
export const formatDay = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

/** A month as printed on a cover: "1962-08" → "Aug 1962". */
export const formatMonth = (yearMonth: string) =>
  new Date(`${yearMonth}-01`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' })
