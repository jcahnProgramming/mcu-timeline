// The parts of the timeline that aren't on the screen at first, so they don't hold it up.
import { late } from '../components/Chunk.tsx'

/** Brings the Compendium's words and the recaps with it. */
export const { Late: YearPanel, fetchEarly: fetchYearPanel } = late(async () => (await import('./YearPanel.tsx')).YearPanel)

export const { Late: Everything, fetchEarly: fetchEverything } = late(async () => (await import('./Everything.tsx')).default)
