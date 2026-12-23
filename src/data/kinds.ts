// Every kind of title, declared once: what it is called, whether it is watched, read or played, the start of its ids, and its
// shape. The build (scripts/lib/schema.ts) and the app both read this. A new kind is a line here, then its words wherever a
// test says they are missing.

/**
 * standalone: the title itself is ticked off, as a film is. episodes: it holds seasons of episodes, which are ticked off one by
 * one, as a series does. run: a comic series or run, which holds nothing itself; its issues are titles of their own that name it.
 */
export type KindShape = 'standalone' | 'episodes' | 'run'
export type Verb = 'watch' | 'read' | 'play'

export type KindInfo = {
  /** Lower case, for running text: "an animated film". The checklist capitalises it. */
  name: string
  plural: string
  verb: Verb
  /** What its id starts with, before the hyphen. Ids are permanent, so this never changes for a kind once used. */
  prefix: string
  shape: KindShape
  /** The builder's Type chip it falls under. */
  type: TypeId
}

export const TITLE_KINDS = {
  film: { name: 'film', plural: 'films', verb: 'watch', prefix: 'film', shape: 'standalone', type: 'film' },
  'animated-film': { name: 'animated film', plural: 'animated films', verb: 'watch', prefix: 'film', shape: 'standalone', type: 'film' },
  series: { name: 'series', plural: 'series', verb: 'watch', prefix: 'series', shape: 'episodes', type: 'series' },
  'animated-series': { name: 'animated series', plural: 'animated series', verb: 'watch', prefix: 'series', shape: 'episodes', type: 'series' },
  'web-series': { name: 'web series', plural: 'web series', verb: 'watch', prefix: 'series', shape: 'episodes', type: 'web' },
  special: { name: 'special', plural: 'specials', verb: 'watch', prefix: 'special', shape: 'standalone', type: 'special' },
  short: { name: 'short', plural: 'shorts', verb: 'watch', prefix: 'short', shape: 'standalone', type: 'short' },
  // Marvel's One-Shots are short films, and the design has no chip of their own for them.
  'one-shot': { name: 'One-Shot', plural: 'One-Shots', verb: 'watch', prefix: 'one-shot', shape: 'standalone', type: 'short' },
  'comic-issue': { name: 'comic issue', plural: 'comic issues', verb: 'read', prefix: 'comic', shape: 'standalone', type: 'comic' },
  'comic-series': { name: 'comic series', plural: 'comic series', verb: 'read', prefix: 'comic-series', shape: 'run', type: 'comic' },
  novel: { name: 'novel', plural: 'novels', verb: 'read', prefix: 'novel', shape: 'standalone', type: 'novel' },
  game: { name: 'game', plural: 'games', verb: 'play', prefix: 'game', shape: 'standalone', type: 'game' },
} as const satisfies Record<string, KindInfo>

export type TitleKind = keyof typeof TITLE_KINDS
export const KIND_IDS = Object.keys(TITLE_KINDS) as TitleKind[]
export const kindsShaped = (shape: KindShape) => KIND_IDS.filter((kind) => TITLE_KINDS[kind].shape === shape)

/** The builder's Type chips, in order. */
export const TYPES = {
  film: 'Films', series: 'Series', web: 'Web series', special: 'Specials', short: 'Shorts', comic: 'Comics', novel: 'Novels', game: 'Games',
} as const
export type TypeId = keyof typeof TYPES

/** The words for ticking something off, by verb. */
export const VERBS = {
  watch: { done: 'watched', doing: 'watching', do: 'watch', Done: 'Watched' },
  read: { done: 'read', doing: 'reading', do: 'read', Done: 'Read' },
  play: { done: 'played', doing: 'playing', do: 'play', Done: 'Played' },
} as const satisfies Record<Verb, Record<string, string>>

export const verbOf = (kind: TitleKind) => VERBS[TITLE_KINDS[kind].verb]

/** "watched", or "done" when a list mixes things watched, read and played. */
export function doneWord(kinds: Iterable<TitleKind>): string {
  const verbs = new Set([...kinds].map((kind) => TITLE_KINDS[kind].verb))
  return verbs.size === 1 ? VERBS[[...verbs][0]!].done : verbs.size === 0 ? VERBS.watch.done : 'done'
}

/**
 * Where a title stands as canon. core: canon in its own canon set. treated-as-mcu: Marvel counts it in the MCU's story, though
 * it is a tie-in or comes from elsewhere. contradicted: a later title says otherwise; still listed. disputed: sources disagree.
 * unstated: we found nobody with standing who says either way. A finding, not a guess.
 */
export const CANON_STATUSES = {
  core: 'Canon in its set',
  'treated-as-mcu': 'Marvel counts it as MCU',
  contradicted: 'Contradicted later',
  disputed: 'Canon disputed',
  unstated: 'Canon not stated',
} as const
export type CanonStatus = keyof typeof CANON_STATUSES

/** Who made it: the builder's Scope chips. */
export const SCOPES = {
  'marvel-studios': 'Marvel Studios', 'marvel-tv': 'Marvel TV era', 'sony-ssu': 'Sony', fox: 'Fox',
  'sony-animation': 'Sony Pictures Animation', 'marvel-comics': 'Marvel Comics', 'marvel-animation': 'Marvel Animation', games: 'Game studios',
} as const
export type Scope = keyof typeof SCOPES

/**
 * How sure we are of a universe's number. official: on screen, on the page, or published by Marvel. handbook: given by a reference
 * book, such as Marvel's own handbooks, but never in the story. creator: given by someone who made the title, such as a director
 * on a commentary or a writer in a script, and never on screen nor in Marvel's own publications. fan: given by fans or a fan wiki.
 */
export const DESIGNATION_STATUSES = {
  official: 'Official',
  handbook: 'From a handbook',
  creator: 'From its makers',
  fan: 'Fan-assigned',
} as const
export type DesignationStatus = keyof typeof DESIGNATION_STATUSES
