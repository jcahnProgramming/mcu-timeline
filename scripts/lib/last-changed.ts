// The day data/ last changed, for "Last updated" in Settings: the day of the last commit that touched it.
//
// Vercel builds from a shallow clone, 10 commits deep. When the last commit to touch the data is older than that, the oldest
// commit in the clone looks as if it made every file, and its day would be wrong. Up to 0.8.1 the last data commit was close
// enough; 0.9.0 was its tenth commit since, and from then on the build said it couldn't tell. So when the history ends before
// the answer, this fetches more of it, a step at a time, and asks again. Without a remote to fetch from, or when fetching
// fails, it still says it can't tell rather than guess.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/** How far back to fetch before giving up: a step at a time, then everything. */
const DEEPEN = [50, 500]

export type LastChanged = {
  /** YYYY-MM-DD, or null when it can't be told honestly. */
  day: string | null
  /** Why it is null, or how it was found. For the build's log. */
  how: string
}

export function lastChanged(dir: string, { fetch = true } = {}): LastChanged {
  const git = (...args: string[]) =>
    execFileSync('git', ['-C', dir, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      // A fetch must never stop to ask for a password, and never hang the build.
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
      timeout: 60_000,
    }).trim()
  const shallowCommits = () => {
    const file = resolve(dir, git('rev-parse', '--git-path', 'shallow'))
    return existsSync(file) ? new Set(readFileSync(file, 'utf8').split('\n').filter(Boolean)) : new Set<string>()
  }
  /** The last commit to touch the data, unless the history runs out first: then it is only where the clone starts. */
  const look = (): { day: string } | 'cut-off' | 'none' => {
    const [commit, day] = git('log', '-1', '--format=%H %cs', '--', '.').split(' ')
    if (!commit || !day) return 'none'
    return shallowCommits().has(commit) ? 'cut-off' : { day }
  }
  try {
    if (git('status', '--porcelain', '--', '.') !== '') return { day: null, how: 'data/ has changes not committed yet' }
    let found = look()
    if (found === 'none') return { day: null, how: 'no commit touches data/' }
    if (typeof found === 'object') return { day: found.day, how: 'from git' }
    if (!fetch) return { day: null, how: 'the clone is too shallow to reach the last data commit' }
    for (const depth of DEEPEN) {
      try {
        git('fetch', '--quiet', `--deepen=${depth}`)
      } catch {
        return { day: null, how: 'the clone is too shallow, and fetching more history failed' }
      }
      found = look()
      if (typeof found === 'object') return { day: found.day, how: `from git, after fetching ${depth} more commits` }
    }
    try {
      git('fetch', '--quiet', '--unshallow')
    } catch {
      return { day: null, how: 'the clone is too shallow, and fetching all of the history failed' }
    }
    found = look()
    return typeof found === 'object'
      ? { day: found.day, how: 'from git, after fetching all of the history' }
      : { day: null, how: 'the history ends before the last data commit' }
  } catch {
    return { day: null, how: 'git could not be asked' }
  }
}
