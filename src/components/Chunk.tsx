// A part of the app that is downloaded when it is first needed. Says so while it waits, and says why when it can't.
import { Component, Suspense, type ReactNode } from 'react'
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

class Boundary extends Component<{ children: ReactNode }, { error: Error | null }> {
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

/** Give it a new `key` when what is inside changes, so a failure doesn't outlive the page it was on. */
export function Chunk({ children }: { children: ReactNode }) {
  return (
    <Boundary>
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
    </Boundary>
  )
}
