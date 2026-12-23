// What the app's own words mean, one plain line each. The only place these are written: see docs/CONTENT.md.
export const TERMS = {
  segment: ['Segment, or part', 'One stretch of a film or episode, set in one time and place. A title that jumps around in time has several.'],
  universe: ['Universe', 'A separate version of reality with its own history. Characters sometimes cross from one to another.'],
  lane: ['Lane', 'One row of the timeline. It usually holds one universe, so you can read that universe’s history from left to right.'],
  official: ['Official', 'Marvel itself says when this happens or where it comes in the story: in its timeline book, on Disney+, on Marvel.com or in the title.'],
  'fan-placed': ['Fan-placed', 'Marvel hasn’t said, so this is a reasoned guess, based on fans or the press. The note gives the reasons.'],
  disputed: ['Disputed', 'Sources with standing disagree about where or when this goes. The note says who says what, and which we chose.'],
  approximate: ['Approximate (≈), or possibly this year', 'It happened at some point in these years, but nobody can say exactly when.'],
  crossover: ['Crossover', 'Someone or something from one universe turns up in another.'],
  variant: ['Variant', 'The same person or thing in another universe, or one that split off from the original. Each has a story of its own.'],
  'outside-time': ['Outside time', 'Set somewhere that has no years, so it has no place on a scale of years.'],
  sliding: ['Sliding timescale', 'The comics never say what year it is, and their stories keep moving forward with the present. So they are in the order they came out, not on a scale of years.'],
  'canon-set': ['Canon set', 'Titles that share one story, such as the MCU or the Spider-Verse films. The MCU is shown at first; you can add the others.'],
  designation: ['Designation', 'A universe’s number, such as Earth-616. Some are Marvel’s own; others come from a handbook, from the people who made a title, or from fans, and say so.'],
  undated: ['Date unknown', 'It does happen in some year, but no source we read says which.'],
  unchecked: ['Not checked first-hand', 'We read this in a secondary source, such as an article about the title. Nobody here has checked it in the original yet.'],
} as const satisfies Record<string, readonly [name: string, meaning: string]>

export type Term = keyof typeof TERMS

type Placement = 'official' | 'fan-placed' | 'disputed'
/** "Official", "Fan-placed" or "Disputed". */
export const placementName = (placement: Placement) => TERMS[placement][0]
/** How a placement is drawn. A disputed one looks fan-placed: it is not Marvel's date either. Its word says which it is. */
export const placementLook = (placement: Placement): 'official' | 'fan-placed' => (placement === 'official' ? 'official' : 'fan-placed')
/**
 * For parts drawn as one: their word when they share it, or else how many are official, such as "3 of 9 official". Drawn
 * fan-placed unless every one is official, so it never looks surer than its parts.
 */
export function placementOfMany(placements: Placement[]): { name: string; look: 'official' | 'fan-placed' } {
  const official = placements.filter((placement) => placement === 'official').length
  const same = placements.every((placement) => placement === placements[0])
  return {
    name: same ? placementName(placements[0]!) : `${official} of ${placements.length} official`,
    look: official === placements.length ? 'official' : 'fan-placed',
  }
}
