// In-universe dates. Years are signed and historical: -5000 is 5000 BCE, 1995 is 1995 CE.
// There is no year 0, as in the ordinary calendar, so 1 BCE (-1) is followed by 1 CE (1).

export type DateParts = { year: number; month: number | null; day: number | null }

const PATTERN = /^(-?[1-9]\d{0,4})(?:-(\d{2})(?:-(\d{2}))?)?$/

/** Parses "1943", "1943-06", "1943-06-14" or "-5000". Returns null if it isn't a real date. */
export function parseDate(text: string): DateParts | null {
  const match = PATTERN.exec(text)
  if (!match) return null
  const year = Number(match[1])
  const month = match[2] === undefined ? null : Number(match[2])
  const day = match[3] === undefined ? null : Number(match[3])
  if (month !== null && (month < 1 || month > 12)) return null
  if (month !== null && day !== null) {
    // Astronomical year numbering (1 BCE = 0) for the leap-year rule.
    const y = year < 0 ? year + 1 : year
    const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
    const lengths = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    if (day < 1 || day > lengths[month - 1]!) return null
  }
  return { year, month, day }
}

/** True if `end` is definitely earlier than `start`, comparing only the parts both dates have. */
export function endsBeforeStart(start: DateParts, end: DateParts): boolean {
  if (end.year !== start.year) return end.year < start.year
  if (end.month === null || start.month === null) return false
  if (end.month !== start.month) return end.month < start.month
  if (end.day === null || start.day === null) return false
  return end.day < start.day
}
