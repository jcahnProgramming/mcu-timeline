// A part of the app that is downloaded when it is first needed. Says so while it waits, and says why when it can't.
import { Component, lazy, Suspense, useState, type ComponentType, type ReactNode } from 'react'
import { filesIn, recover, reloadPage } from '../newVersion.ts'
import './states.css'

/** Fetches something before anyone asks for it. If that fails, nobody needs to know: asking for it tries again. */
export async function fetchAhead(fetch: () => Promise<unknown>) {
  try {
    await fetch()
  } catch {
    // See above.
  }
}

/** Only a failed download is ours to explain. */
const isDownload = (error: Error) => /import|module|preload|fetch/i.test(error.message)

/**
 * When a part can't be fetched, gets the new version of the site if that is why, and says what went wrong if it isn't. Give it a `key`, so a failure doesn't outlive the page it was on.
 */
export class ChunkFailure extends Component<{ children: ReactNode }, { error: Error | null; recovering: boolean }> {
  override state = { error: null as Error | null, recovering: false }
  static getDerivedStateFromError = (error: Error) => ({ error, recovering: isDownload(error) })
  override componentDidCatch(error: Error) {
    if (!isDownload(error)) return
    void recover(filesIn(error.message)).then((going) => {
      if (!going) this.setState({ recovering: false })
    })
  }
  override render() {
    const { error, recovering } = this.state
    if (!error) return this.props.children
    if (!isDownload(error)) throw error
    if (recovering) return <Waiting>Getting this part again…</Waiting>
    return (
      <section className="state state-failed" role="alert">
        <div className="state-strip"><span className="cap">Part of the app didn’t load</span></div>
        <div className="state-body">
          <h1 className="disp state-title">Couldn’t load this part</h1>
          <p>The rest of it is working, and your list and ticks are safe on this device. Check your connection, then reload.</p>
          <div className="mono failure">Reason: {error.message}</div>
          <div className="state-actions">
            <button type="button" className="bt bt-primary" onClick={() => void reloadPage(filesIn(error.message))}>Reload the page</button>
          </div>
        </div>
      </section>
    )
  }
}

const Waiting = ({ children }: { children: ReactNode }) => (
  <section className="state state-small">
    <div className="state-strip ht"><span className="cap backed">Loading</span></div>
    <div className="state-body"><b role="status">{children}</b></div>
  </section>
)

/**
 * Shown while what is inside is fetched. Around pages it stays mounted from one to the next, and then React keeps the old
 * page until the new one is here, so this only shows on the first.
 */
export function ChunkLoading({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<Waiting>Loading this part of the app…</Waiting>}>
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
  const Lazy = lazy(async () => ({ default: await fetch() }))
  function Late(props: Props) {
    const [Part] = useState(() => here ?? (Lazy as unknown as ComponentType<Props>))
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
