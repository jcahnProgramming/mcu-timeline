// Fails the build if CHANGELOG.json, the single source of the app's version, is malformed, names something the
// spoiler shield hides, or tells a story. Usage: node scripts/check-changelog.js [changelogPath]
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parse } from 'yaml'

const SECTIONS = ['New', 'Improved', 'Fixed', 'Removed', 'Data']
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)
const isText = (value) => typeof value === 'string' && value.trim() !== ''

function isIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

function compareVersions(a, b) {
  const [left, right] = [a, b].map((v) => v.split('.').map(Number))
  for (let i = 0; i < 3; i++) if (left[i] !== right[i]) return left[i] - right[i]
  return 0
}

/** Returns a list of problems; empty means the changelog is valid. */
export function checkChangelog(text, packageVersion) {
  let changelog
  try {
    changelog = JSON.parse(text)
  } catch (error) {
    return [`not valid JSON: ${error.message}`]
  }
  if (!isObject(changelog) || !Array.isArray(changelog.releases)) return ['must be an object with a "releases" array']
  if (changelog.releases.length === 0) return ['"releases" is empty; it needs at least one release']

  const problems = []
  changelog.releases.forEach((release, i) => {
    const at = `releases[${i}]`
    if (!isObject(release)) {
      problems.push(`${at} must be an object`)
      return
    }
    const { version, date, title, sections } = release
    if (typeof version !== 'string' || !SEMVER.test(version)) {
      problems.push(`${at}.version ${JSON.stringify(version)} is not a semver version like "0.1.0"`)
    }
    if (!isIsoDate(date)) problems.push(`${at}.date ${JSON.stringify(date)} is not a real YYYY-MM-DD date`)
    if (!isText(title)) problems.push(`${at}.title must be non-empty text`)
    if (!isObject(sections) || Object.keys(sections).length === 0) {
      problems.push(`${at}.sections must have at least one of ${SECTIONS.join(', ')}`)
      return
    }
    for (const [name, entries] of Object.entries(sections)) {
      if (!SECTIONS.includes(name)) {
        problems.push(`${at}.sections has unknown section "${name}"; use ${SECTIONS.join(', ')}`)
      } else if (!Array.isArray(entries) || entries.length === 0) {
        problems.push(`${at}.sections.${name} must be a non-empty array; leave the section out instead`)
      } else if (!entries.every(isText)) {
        problems.push(`${at}.sections.${name} must contain only non-empty text`)
      }
    }
  })

  const versions = changelog.releases.map((release) => release?.version)
  if (versions.every((v) => typeof v === 'string' && SEMVER.test(v))) {
    for (let i = 1; i < versions.length; i++) {
      if (compareVersions(versions[i - 1], versions[i]) <= 0) {
        problems.push(`releases[${i}].version ${versions[i]} must be lower than ${versions[i - 1]} above it (newest first)`)
      }
    }
    if (packageVersion !== versions[0]) {
      problems.push(
        `package.json is at ${packageVersion} but the newest release is ${versions[0]}; ` +
          `run: npm version ${versions[0]} --no-git-tag-version`,
      )
    }
  }
  return problems
}

const nameOf = (alias) => (typeof alias === 'string' ? alias : alias?.name)
/** One title or a list of them. `none`, or nothing, introduces nothing: it is shown to everyone. */
const introducers = (one) => [one?.introduced_by ?? []].flat().filter((id) => id !== 'none')
const fold = (text) => text.normalize('NFKC').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').toLowerCase()

/**
 * The names the shield can hide, from the Compendium's source files. The changelog is shown to everyone, with nothing
 * ticked, so it may name none of them. A name is hidden when the shield takes it out before a title is ticked:
 *
 * - the name, aliases and actor of an entry with `introduced_by`, and of all its variants (the whole entry is hidden),
 * - the name, aliases and actor of a variant with `introduced_by` (the whole variant is hidden), and
 * - an alias with `revealed_by`.
 *
 * Other entries' own names are never hidden, and neither is a public alias, a variant with `introduced_by: none`, or the name of
 * a title, season or episode. A hidden name that is exactly one of those is shown anyway, so it isn't counted.
 */
export function hiddenNames(entries, titles = []) {
  const hidden = new Map()
  const hideWhole = (one, why) => {
    for (const name of [one.name, ...(one.aliases ?? []).map(nameOf), one.played_by].filter(Boolean)) hidden.set(fold(name), { name, why })
  }
  for (const entry of entries) {
    if (introducers(entry).length > 0) {
      const why = `${entry.id}, an entry introduced by ${introducers(entry).join(' or ')}`
      hideWhole(entry, why)
      for (const variant of entry.variants ?? []) hideWhole(variant, why)
      continue
    }
    for (const alias of entry.aliases ?? []) {
      if (typeof alias === 'object' && alias.revealed_by) hidden.set(fold(alias.name), { name: alias.name, why: `${entry.id}, an alias revealed by ${alias.revealed_by}` })
    }
    for (const variant of entry.variants ?? []) {
      if (introducers(variant).length === 0) continue
      hideWhole(variant, `${variant.id}, a variant introduced by ${introducers(variant).join(' or ')}`)
    }
  }
  for (const name of publicNames(entries, titles)) hidden.delete(fold(name))
  return hidden
}

/**
 * Every name that anyone may read with nothing ticked: entries' names and actors, public aliases, public variants and their
 * actors, and the names of
 * titles, seasons and episodes. A hidden name may be part of one ("The Winter Soldier" in "Captain America: The Winter
 * Soldier"), and the changelog may still use the public name whole.
 */
export function publicNames(entries, titles = []) {
  const shown = new Set()
  for (const entry of entries) {
    if (introducers(entry).length > 0) continue
    shown.add(entry.name)
    if (entry.played_by) shown.add(entry.played_by)
    for (const alias of entry.aliases ?? []) if (!(typeof alias === 'object' && alias.revealed_by)) shown.add(nameOf(alias))
    for (const variant of entry.variants ?? []) {
      if (introducers(variant).length > 0) continue
      for (const name of [variant.name, ...(variant.aliases ?? []).map(nameOf), variant.played_by].filter(Boolean)) shown.add(name)
    }
  }
  for (const title of titles) {
    shown.add(title.name)
    for (const season of title.seasons ?? []) {
      for (const episode of season.episodes ?? []) shown.add(episode.name)
    }
  }
  return [...shown].filter(isText)
}

export function readCompendium(dir) {
  return readdirSync(dir).filter((file) => file.endsWith('.yaml')).map((file) => parse(readFileSync(join(dir, file), 'utf8')))
}

/** Titles are one file each, like the Compendium. */
export const readTitles = readCompendium

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const wholeWords = (name, flags = 'u') => new RegExp(`(?<![\\p{L}\\p{N}])${escape(name)}(?![\\p{L}\\p{N}])`, flags)

/**
 * Every place the changelog's text names a hidden name, as a whole word or words, ignoring case and quote style.
 *
 * `shown` are the public names (see `publicNames`). Where the text uses one whole, and it holds a hidden name, that
 * stretch is passed over: "Captain America: The Winter Soldier" names a film. The hidden name by itself still fails.
 */
export function checkSpoilers(text, hidden, shown = []) {
  const changelog = JSON.parse(text)
  const problems = []
  const words = [...hidden.keys()].map((name) => [name, wholeWords(name)])
  const covers = [...new Set(shown.map(fold))]
    .filter((name) => !hidden.has(name) && words.some(([, pattern]) => pattern.test(name)))
    .sort((a, b) => b.length - a.length)
    .map((name) => wholeWords(name, 'gu'))
  for (const [i, release] of (changelog.releases ?? []).entries()) {
    const texts = [['title', release.title], ...Object.entries(release.sections ?? {}).flatMap(([section, lines]) =>
      (Array.isArray(lines) ? lines : []).map((line, n) => [`sections.${section}[${n}]`, line]))]
    for (const [where, line] of texts) {
      if (typeof line !== 'string') continue
      // A public name is blanked to one character that is not a letter, so the words either side stay apart.
      const read = covers.reduce((folded, pattern) => folded.replace(pattern, '\u0000'), fold(line))
      for (const [name, pattern] of words) {
        if (pattern.test(read)) {
          problems.push(`releases[${i}] (${release.version}) ${where} names “${hidden.get(name).name}”, which the spoiler shield hides (${hidden.get(name).why})`)
        }
      }
    }
  }
  return problems
}

/**
 * Words that tell what happens in a story. The spoiler shield doesn't cover the changelog, so it says what the data and the
 * features are, never who dies, vanishes, comes back or travels, who is a version from another year, or how something ends.
 * Each is matched as whole words, in the folded text.
 */
export const STORY_WORDS = [
  ['a death', /\b(die[sd]?|dying|death|deaths|dead|kill(s|ed|ing|er)?|murder(s|ed)?)\b/u],
  ['a vanishing', /\b(vanish(es|ed|ing)?|disappear(s|ed|ing|ance)?)\b/u],
  ['a return', /\b(return(s|ed|ing)?|(came|comes|come|coming) back|resurrect\w*|brought back to life)\b/u],
  ['the Blip', /\b(blip(s|ped)?|snap(s|ped)?)\b/u],
  ['time travel', /\b((time )?heist|time[- ]travel\w*|travel(s|led|ling)? (to|back|through|forward)|trips? to|back in time)\b/u],
  ['a version from another year', /\b((versions?|variants?|ones?)\b[^.;]{0,30}\bfrom \d{3,4}(?! ?bce)\b|\d{3,4}(’s|'s)? (versions?|variants?))\b/u],
  ['how a story ends', /\b(last years|ending|ends with|(by|at) the end of|final battle)\b/u],
  // The multiverse films (0.11.5 on): a spell everyone forgets, worlds destroyed, one body worked through another, visitors sent
  // back, and the TVA's branches cut off.
  ['a memory taken', /\b(forget(s|ting)?|forgot(ten)?|memor(y|ies) (is |are )?(erased|wiped|taken|lost)|(erase[sd]?|wipe[sd]?) \w+ from (every|the world))\b/u],
  ['an incursion', /\bincursions?\b/u],
  ['a possession', /\b(dream ?walk(s|ed|ing|er|ers)?|possess(es|ed|ing)|possession of (a|another|her|his|their) (body|counterpart|corpse)|takes? (control|over) of (a|another|her|his|their) (body|counterpart|corpse))\b/u],
  ['a sending home', /\b(sent|sends?|sending) (back|home)\b/u],
  ['a pruning', /\bprun(e|es|ed|ing)\b/u],
]

/**
 * Softer words, which only tell a story beside someone's name: "Thanos from 2014", "she becomes".
 * An entry's name in the same sentence as one of these, or as a story word, fails.
 */
export const NEAR_WORDS = [
  ['a change of who they are', /\b(becomes?|became|takes a new name)\b/u],
  ['a crossing', /\bcross(es|ed)? (into|over)\b/u],
  ['a capture', /\b(captured|trapped|imprisoned|stranded|sentenced?|prison)\b/u],
  ['a theft or an attack', /\b(steals?|stole|stolen|attacks?|attacked)\b/u],
  ['a waking', /\b(wakes? up|woke up|frozen)\b/u],
  ['another year', /\b(from|of) (the year )?\d{3,4}(?! ?bce)\b/u],
  // A feature may speak of the multiverse. Beside someone's name it says where they go: "Peter Parker crosses the multiverse".
  ['another universe', /\b(multiverse|portals?|(an)?other (universe|world)s?|counterparts?)\b/u],
]

/**
 * The app's own labels, which use a story word as the name of a feature. They pass only written as the label, in quotes,
 * as on the timeline: “Returned”. Beside an entry's name they still fail.
 */
export const LABELS = ['Returned', 'Vanished']

/** A line split into sentences, so a name and a word count together only when one sentence holds both. */
const sentences = (text) => text.split(/(?<=[.!?;:])\s+/u)

/**
 * Every line of the changelog that tells a story: (a) any story word, unless it is one of the app's quoted labels, and
 * (b) an entry's name in the same sentence as a story word, a label or a softer word. `names` are the entries' public names,
 * `titleNames` the titles', seasons' and episodes'.
 */
export function checkStories(text, names = [], titleNames = []) {
  const changelog = JSON.parse(text)
  const problems = []
  const labels = LABELS.map((label) => new RegExp(`"${escape(fold(label))}"`, 'gu'))
  const folded = new Set(names.filter((name) => isText(name) && name.length >= 3).map(fold))
  const named = [...folded].map((name) => [name, wholeWords(name)])
  // A title's name holds an entry's ("Iron Man 3"), but names the film: it is passed over, unless it is the entry's name too.
  const titles = [...new Set(titleNames.filter(isText).map(fold))].filter((name) => !folded.has(name))
    .sort((a, b) => b.length - a.length).map((name) => wholeWords(name, 'gu'))
  for (const [i, release] of (changelog.releases ?? []).entries()) {
    const texts = [['title', release.title], ...Object.entries(release.sections ?? {}).flatMap(([section, lines]) =>
      (Array.isArray(lines) ? lines : []).map((line, n) => [`sections.${section}[${n}]`, line]))]
    for (const [where, line] of texts) {
      if (typeof line !== 'string') continue
      const at = `releases[${i}] (${release.version}) ${where}`
      for (const sentence of sentences(fold(line))) {
        const bare = labels.reduce((read, pattern) => read.replace(pattern, '\u0000'), sentence)
        const story = STORY_WORDS.filter(([, pattern]) => pattern.test(bare))
        for (const [what, pattern] of story) {
          problems.push(`${at} tells a story (${what}): “${sentence.match(pattern)[0]}” in “${sentence}”`)
        }
        const near = [...STORY_WORDS, ...NEAR_WORDS].filter(([, pattern]) => pattern.test(sentence))
        if (near.length === 0) continue
        const read = titles.reduce((rest, pattern) => rest.replace(pattern, '\u0000'), sentence)
        const who = named.filter(([, pattern]) => pattern.test(read)).map(([name]) => name)
        if (who.length > 0) {
          problems.push(`${at} names ${who.map((name) => `“${name}”`).join(', ')} beside ${near.map(([what]) => what).join(', ')}: “${sentence}”`)
        }
      }
    }
  }
  return problems
}

/** Every title's, season's and episode's name. */
export const titleNames = (titles) =>
  titles.flatMap((title) => [title.name, ...(title.seasons ?? []).flatMap((season) => (season.episodes ?? []).map((episode) => episode.name))]).filter(isText)

/** Every name of an entry anyone may read: its name, its public aliases, and its public variants' names. */
export function entryNames(entries) {
  const names = []
  for (const entry of entries) {
    if (introducers(entry).length > 0) continue
    names.push(entry.name, ...(entry.aliases ?? []).filter((alias) => !(typeof alias === 'object' && alias.revealed_by)).map(nameOf))
    for (const variant of entry.variants ?? []) if (introducers(variant).length === 0) names.push(variant.name)
  }
  return names.filter(isText)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = join(import.meta.dirname, '..')
  const path = resolve(process.argv[2] ?? join(root, 'CHANGELOG.json'))
  let problems
  try {
    const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
    const text = readFileSync(path, 'utf8')
    problems = checkChangelog(text, version)
    if (problems.length === 0) {
      const entries = readCompendium(join(root, 'data', 'compendium'))
      const titles = readTitles(join(root, 'data', 'titles'))
      problems = [
        ...checkSpoilers(text, hiddenNames(entries, titles), publicNames(entries, titles)),
        ...checkStories(text, entryNames(entries), titleNames(titles)),
      ]
    }
  } catch (error) {
    problems = [error.code === 'ENOENT' ? `file not found: ${error.path}` : error.message]
  }
  if (problems.length > 0) {
    console.error(`check-changelog: ${path} has ${problems.length} problem(s)\n`)
    for (const problem of problems) console.error(`  ✗ ${problem}`)
    process.exit(1)
  }
  console.log('check-changelog: OK')
}
