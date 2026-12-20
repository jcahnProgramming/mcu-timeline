import { useEffect } from 'react'

/** Marks the first frame with the timeline in it. Compare with mcu:database-ready, which db.ts marks. */
export function DrawnMark() {
  useEffect(() => {
    if (performance.getEntriesByName('mcu:timeline-drawn').length > 0) return
    // The second callback runs once the first frame has been handed over.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        performance.mark('mcu:timeline-drawn')
      })
    })
  }, [])
  return null
}
