// The small timeline on a title's page. It is not to scale: a title can jump from 5000 BCE to 2024, so each year that a
// part starts or ends in gets one column, and a gap between columns stands for the years nothing starts or ends.
import type { Segment } from '../data/queries.ts'
import { nextYear } from '../timeline/axis.ts'
import { spanOf } from '../timeline/years.ts'

export type MiniColumn = { year: number; /** Years are missing between this column and the one before. */ gap: boolean }

export function miniColumns(segments: Segment[]): MiniColumn[] {
  const years = [...new Set(segments.flatMap((segment) => {
    const span = spanOf(segment)
    return span ? [span.start.year, span.end.year] : []
  }))].sort((a, b) => a - b)
  return years.map((year, i) => ({ year, gap: i > 0 && nextYear(years[i - 1]!) !== year }))
}
