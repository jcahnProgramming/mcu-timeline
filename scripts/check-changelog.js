// Fails the build if CHANGELOG.json, the single source of the app's version, is malformed.
// Usage: node scripts/check-changelog.js [changelogPath]
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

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

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = join(import.meta.dirname, '..')
  const path = resolve(process.argv[2] ?? join(root, 'CHANGELOG.json'))
  let problems
  try {
    const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
    problems = checkChangelog(readFileSync(path, 'utf8'), version)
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
