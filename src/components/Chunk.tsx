// A part of the app that is downloaded when it is first needed. Says so while it waits, and says why when it can't.
import { Component, lazy, Suspense, useState, type ComponentType, type ReactNode } from 'react'
import './states.css'

const RELOADED = 'mcu-timeline:reloaded-for'

let ahead = 0
/** Fetches something before anyone asks for it. If that fails, nobody needs to know: asking for it tries again. */
export async function fetchAhead(fetch: () => Promise<unknown>) {
  ahead++
  try {
    await fetch()
  } catch {
    // See above.
  } finally {
    ahead--
  }
}

/**
 * A new version of the site replaces the files of the old one, so a page that was open before then can't fetch the rest of
 * itself. Reloading fixes that, once for each file, so a connection that is down can't make it go round in circles.
 */
export function reloadForNewVersion() {
  addEventListener('vite:preloadError', (event) => {
    // Offline, a reload would lose the page that is still working.
    if (!navigator.onLine || ahead > 0) return
    const file = event.payload.message
    try {
      if (sessionStorage.getItem(RELOADED) === file) return
      sessionStorage.setItem(RELOADED, file)
    } catch {
      // Nowhere to remember it, so don't risk it. The message below has a button.
      return
    }
    event.preventDefault()
    location.reload()
  })
}

/** Says why a part couldn't be fetched. Give it a `key`, so a failure doesn't outlive the page it was on. */
export class ChunkFailure extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state = { error: null as Error | null }
  static getDerivedStateFromError = (error: Error) => ({ error })
  override render() {
    const { error } = this.state
    if (!error) return this.props.children
    // Only a failed download is this component's to explain.
    if (!/import|module|preload|fetch/i.test(error.message)) throw error
    return (
      <section className="state state-failed" role="alert">
        <div className="state-strip"><span className="cap">Part of the app didn’t load</span></div>
        <div className="state-body">
          <h1 className="disp state-title">Couldn’t load this part</h1>
          <p>The rest of it is working, and your list and ticks are safe on this device. Check your connection, then reload.</p>
          <div className="mono failure">Reason: {error.message}</div>
          <div className="state-actions">
            <button type="button" className="bt bt-primary" onClick={() => location.reload()}>Reload the page</button>
          </div>
        </div>
      </section>
    )
  }
}

/**
 * Shown while what is inside is fetched. Around pages it stays mounted from one to the next, and then React keeps the old
 * page until the new one is here, so this only shows on the first.
 */
export function ChunkLoading({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <section className="state state-small">
          <div className="state-strip ht"><span className="cap backed">Loading</span></div>
          <div className="state-body"><b role="status">Loading this part of the app…</b></div>
        </section>
      }
    >
      {children}
    </Suspense>
  )
}

export const Chunk = ({ children }: { children: ReactNode }) => <ChunkFailure><ChunkLoading>{children}</ChunkLoading></ChunkFailure>

/**
 * A component in a file of its own. `fetch` gets it early, and then it is drawn at once. `lazy` alone would still show its
 * loading state for a third of a second, and a key pressed meanwhile would miss it.
 */
export function late<Props extends object>(load: () => Promise<ComponentType<Props>>) {
  let here: ComponentType<Props> | null = null
  const fetch = async () => (here = await load())
  const Waiting = lazy(async () => ({ default: await fetch() }))
  function Late(props: Props) {
    const [Part] = useState(() => here ?? (Waiting as unknown as ComponentType<Props>))
    return <Chunk><Part {...props} /></Chunk>
  }
  return { Late, fetchEarly: () => void fetchAhead(fetch) }
}

/** Once the page is drawn and the browser has nothing better to do. Returns a way to call it off. */
export function whenIdle(then: () => void): () => void {
  // Safari has only just learned this.
  if (!('requestIdleCallback' in window)) {
    const timer = setTimeout(then, 500)
    return () => clearTimeout(timer)
  }
  const idle = requestIdleCallback(then, { timeout: 2000 })
  return () => cancelIdleCallback(idle)
}
