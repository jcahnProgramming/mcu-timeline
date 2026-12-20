// Keeps an open page working when a new version of the site replaces the files it was about to ask for.
//
// Two things go wrong, and they need different answers:
// 1. This page is the old version, and its files are gone. Loading the page again gets the new one.
// 2. This page is the new version, and asked for a file just before it got there. The host marks even a "not found" to be
//    kept, so the browser repeats it without asking, and loading the page again doesn't help. The file has to be asked for
//    again past the browser's cache first.
// The script in index.html does the same for the app's first file, when none of this has loaded. Change both together.

export const TRIED_KEY = 'mcu-timeline:reloads'

const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

/** Asks the server itself, and replaces whatever the browser had kept. A deploy takes a few seconds to reach every server. */
export async function fetchPastCache(url: string, waits: readonly number[] = [0, 1000, 3000]): Promise<boolean> {
  for (const wait of waits) {
    if (wait > 0) await pause(wait)
    try {
      if ((await fetch(url, { cache: 'reload' })).ok) return true
    } catch {
      // Offline, or blocked. Try again.
    }
  }
  return false
}

/** Files named in an import's error. Safari doesn't name any. */
export const filesIn = (message: string): string[] => message.match(/(?:https?:\/\/[^\s"']+)?\/assets\/[^\s"']+\.(?:js|css)/g) ?? []

const failedLinks = new Set<string>()
/** Vite fetches what a page needs through links, and those say what failed in every browser. */
export function watchForMissingFiles() {
  addEventListener('error', ({ target }) => {
    if (target instanceof HTMLLinkElement && target.href) failedLinks.add(target.href)
  }, true)
}

/** Files of ours that came back as missing, such as one that the file in the message needs. */
const missingFiles = () => [
  ...failedLinks,
  ...(performance.getEntriesByType('resource') as PerformanceResourceTiming[])
    .filter(({ name, responseStatus }) => responseStatus >= 400 && new URL(name).origin === location.origin)
    .map(({ name }) => name),
]

const firstFile = (html: string) => /<script[^>]+type="module"[^>]+src="([^"]+)"/.exec(html)?.[1] ?? null

/** Whether the server has another version than the one running here. Null when it can't say. */
async function isOutdated(): Promise<boolean | null> {
  try {
    const response = await fetch(import.meta.env.BASE_URL, { cache: 'no-store' })
    const now = response.ok ? firstFile(await response.text()) : null
    return now === null ? null : !document.querySelector(`script[type="module"][src="${now}"]`)
  } catch {
    return null
  }
}

/** Remembers each reload for as long as the tab is open, so that none happens twice. False when it has, or can't be remembered. */
export function claimReload(storage: Pick<Storage, 'getItem' | 'setItem'>, why: string): boolean {
  try {
    const before: unknown = JSON.parse(storage.getItem(TRIED_KEY) ?? '[]')
    const tried = Array.isArray(before) ? before : []
    if (tried.includes(why)) return false
    storage.setItem(TRIED_KEY, JSON.stringify([...tried, why]))
    return true
  } catch {
    return false
  }
}

let recovering: Promise<boolean> | null = null

async function attempt(files: string[]): Promise<boolean> {
  if (import.meta.env.DEV) return false
  const running = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src ?? ''
  const outdated = await isOutdated()
  if (outdated === null) return false
  if (!outdated) {
    const missing = [...new Set([...files.map((file) => new URL(file, location.href).href), ...missingFiles()])]
    // Not a missing file, so loading the page again would only lose what is on it.
    if (missing.length === 0) return false
    if (!(await Promise.all(missing.map((file) => fetchPastCache(file)))).every(Boolean)) return false
  }
  if (!claimReload(sessionStorage, outdated ? running : `${running} ${files.join(' ')}`)) return false
  location.reload()
  return true
}

/** Loads the page again if that will fix it, at the same address. False when it won't, and then say what went wrong. */
export function recover(files: string[]): Promise<boolean> {
  recovering ??= attempt(files).then((going) => {
    if (!going) recovering = null
    return going
  })
  return recovering
}

/** What "Reload the page" does. Anything missing is asked for again first, or the browser would repeat its old answer. */
export async function reloadPage(files: string[] = []) {
  await Promise.race([pause(4000), Promise.all([...files, ...missingFiles()].map((file) => fetchPastCache(file, [0])))])
  location.reload()
}
