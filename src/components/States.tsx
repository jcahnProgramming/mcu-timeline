// The six states every screen shares, then the Compendium's own. "Not entered yet" is an open task: dashed, with a way to help.
// "Nothing exists here" is a fact: solid, on heavy halftone, with no call to contribute. Keep them apart.
import { square } from '../size.ts'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { LoadError, Progress } from '../data/db.ts'
import { formatBytes } from '../data/formatBytes.ts'
import type { QueryState } from '../data/useDatabase.ts'
import { reloadPage } from '../newVersion.ts'
import type { ShareError } from '../share/link.ts'
import { useToast } from './Toast.tsx'
import './states.css'

const DATA_ON_GITHUB = 'https://github.com/jcahnProgramming/mcu-timeline/tree/main/data'
const COMPENDIUM_ON_GITHUB = `${DATA_ON_GITHUB}/compendium`

/** h1 when the state is the whole page, h2 when it sits in a section of one, h3 under a section's own heading. */
type Heading = { as?: 'h1' | 'h2' | 'h3' }

/** What the page under it will look like: lanes and bars, or emblems and lines. */
type Shape = 'timeline' | 'entries'

/** What is on its way, in words: "the timeline", "the Compendium", "this entry". */
type What = { what?: string | undefined }

export function Loading({ progress, shape = 'timeline', what = 'the data' }: { progress: Progress | null; shape?: Shape | undefined } & What) {
  // Rounded down, so it can't say 100% or "Opening" while anything is still downloading.
  const percent = progress && Math.min(100, Math.floor((progress.received / progress.total) * 100))
  const label = percent === 100 ? `Opening ${what}…` : `Loading ${what}…`
  return (
    <section className="state" aria-label={`Loading ${what}`}>
      <div className="state-strip ht">
        <span className="cap backed">Loading</span>
      </div>
      <div className="state-loading">
        <div className="loading-label">
          <b role="status">{label}</b>
          {progress && (
            <span className="mono">
              {formatBytes(progress.received)} / {formatBytes(progress.total)}
            </span>
          )}
        </div>
        {/* No value until the first byte count arrives: "unknown" is not 0%. */}
        <div
          className="loading-track"
          role="progressbar"
          aria-label={`Download of ${what}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent ?? undefined}
        >
          <div className="loading-fill ht-heavy" style={{ width: `${percent ?? 0}%` }} />
        </div>
        <div className={`skeleton skeleton-${shape}`} aria-hidden="true">
          <span className="shimmer" />
          <span className="shimmer" style={{ width: '70%' }} />
          <span className="shimmer" />
          <span className="shimmer" style={{ width: '45%', marginLeft: '30%' }} />
          <span className="shimmer" />
          <span className="shimmer" style={{ width: '55%', marginLeft: '15%' }} />
        </div>
      </div>
    </section>
  )
}

export function LoadFailed({ error, retry, as: Title = 'h1' }: { error: LoadError; retry: () => void } & Heading) {
  const toast = useToast()
  const copyDetails = async () => {
    const details = [
      `Reason: ${error.message}`,
      error.request && `Request: ${error.request}`,
      `Page: ${location.href}`,
      `App: v${__APP_VERSION__}`,
      `Browser: ${navigator.userAgent}`,
      `Time: ${new Date().toISOString()}`,
    ]
    try {
      await navigator.clipboard.writeText(details.filter(Boolean).join('\n'))
      toast('Details copied')
    } catch {
      toast('Couldn’t copy. Select the reason and copy it yourself.', 'error')
    }
  }
  return (
    <section className="state state-failed" role="alert">
      <div className="state-strip">
        <span className="cap">Data failed to load</span>
      </div>
      <div className="state-body">
        <Title className="disp state-title">Couldn’t load the data</Title>
        <p>The page is working, but the data for this part of it didn’t load. Your watched ticks are safe on this device.</p>
        <div className="mono failure">
          Reason: {error.message}
          {error.request && (
            <>
              <br />
              {error.request}
            </>
          )}
        </div>
        <div className="state-actions">
          <button type="button" className="bt bt-primary" onClick={retry}>Try again</button>
          <button type="button" className="bt" onClick={copyDetails}>Copy details</button>
        </div>
      </div>
    </section>
  )
}

/** Shows the loading or failed state until the query has an answer, then hands it to `children`. */
export function DatabaseResult<T>({ state, children, as, shape, what }: {
  state: QueryState<T>
  shape?: Shape | undefined
  children: (data: T) => ReactNode
} & Heading & What) {
  if (state.status === 'loading') return <Loading progress={state.progress} shape={shape} what={what} />
  if (state.status === 'failed') return <LoadFailed error={state.error} retry={state.retry} as={as} />
  return children(state.data)
}

type ActiveFilter = { id: string; name: string }

/** `children` names the filters that conflict, in a sentence. */
export function NoMatches({ filters, onRemove, onClear, children, as: Title = 'h2' }: {
  filters: ActiveFilter[]
  onRemove: (id: string) => void
  onClear: () => void
  children: ReactNode
} & Heading) {
  return (
    <section className="state">
      <div className="state-strip ht">
        <span className="cap backed">Nothing matches your filters</span>
      </div>
      <div className="state-body">
        <Title className="disp state-title">No matches</Title>
        <p>{children}</p>
        <div className="state-actions">
          {filters.map(({ id, name }) => (
            <button key={id} type="button" className="filter-chip" onClick={() => onRemove(id)}>
              <span className="sr">Remove filter: </span>
              {name} <span aria-hidden="true">✕</span>
            </button>
          ))}
        </div>
        <button type="button" className="bt" onClick={onClear}>Clear all filters</button>
      </div>
    </section>
  )
}

export function NotEnteredYet({ children, as: Title = 'h2' }: { children: ReactNode } & Heading) {
  return (
    <section className="state state-open-task">
      <div className="state-strip">
        <span className="cap">No data entered yet</span>
      </div>
      <div className="state-body">
        <svg width="44" height="44" style={square(44)} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M4 20h4L19 9l-4-4L4 16z" />
          <path d="M13 7l4 4" />
        </svg>
        <Title className="disp state-title">Not entered yet</Title>
        <p>{children}</p>
        <a className="state-link" href={DATA_ON_GITHUB}>
          Add it on GitHub <span aria-hidden="true">↗</span>
        </a>
      </div>
    </section>
  )
}

export function NothingHere({ title, children, as: Title = 'h2' }: { title: string; children: ReactNode } & Heading) {
  return (
    <section className="state">
      <div className="state-strip">
        <span className="cap">Nothing exists here</span>
      </div>
      <div className="state-body state-fact ht-heavy">
        <div className="panel fact">
          <Title className="disp state-title">{title}</Title>
          {children}
        </div>
      </div>
    </section>
  )
}

export function ComingSoon({ title, when = 'a later issue', children, actions, as: Title = 'h1' }: {
  title: string
  /** Finishes "Coming in …". */
  when?: string
  children: ReactNode
  actions?: ReactNode
} & Heading) {
  return (
    <section className="state">
      <div className="state-strip ht">
        <span className="cap backed">Coming soon</span>
      </div>
      <div className="state-body">
        <span className="caption">Coming in {when}</span>
        <Title className="disp state-title">{title}</Title>
        <p>{children}</p>
        {actions && <div className="state-actions">{actions}</div>}
      </div>
    </section>
  )
}

const LINK_PROBLEMS: Record<ShareError['kind'], { title: string; advice: string }> = {
  broken: {
    title: 'This link is damaged',
    advice: 'Part of it was probably lost when it was copied or sent. Ask for it again, and copy all of it.',
  },
  future: {
    title: 'This link is too new',
    advice: 'It was made by a newer version of the site than the one open here. Reloading the page usually fixes that.',
  },
  empty: { title: 'No list in this link', advice: 'A shared list is in the part of the link after the “#”, and this one has none.' },
}

/** A shared link that can't be opened. */
export function LinkProblem({ error, as: Title = 'h1' }: { error: ShareError } & Heading) {
  const { title, advice } = LINK_PROBLEMS[error.kind]
  return (
    <section className="state state-failed" role="alert">
      <div className="state-strip"><span className="cap">Shared link didn’t open</span></div>
      <div className="state-body">
        <Title className="disp state-title">{title}</Title>
        <p>{advice} Your own list and ticks haven’t been touched.</p>
        <div className="mono failure">Reason: {error.message}</div>
        <div className="state-actions">
          {error.kind === 'future' && (
            <button type="button" className="bt" onClick={() => void reloadPage()}>Reload the page</button>
          )}
          <BackToTimeline />
        </div>
      </div>
    </section>
  )
}

export const BackToTimeline = () => <Link to="/" className="bt bt-primary">Back to timeline</Link>

/** There is an entry, and nobody has written its story. An open task. `NoSuchEntry` is the other thing. */
export function NotWrittenYet({ name, as: Title = 'h2' }: { name: string } & Heading) {
  return (
    <section className="state state-open-task state-small">
      <div className="state-strip"><span className="cap">Nothing entered yet</span></div>
      <div className="state-body">
        <Title className="disp state-title">Story not written yet</Title>
        <p>{name} has an entry, but nobody has written about it here. Everything else on this page is what we have so far.</p>
        <a className="state-link" href={COMPENDIUM_ON_GITHUB}>Help write it on GitHub <span aria-hidden="true">↗</span></a>
      </div>
    </section>
  )
}

/** In the Compendium, but tagged in none of the entered parts. Being talked about is a different, finished answer. */
export function NoAppearances({ name, mentions }: { name: string; mentions: number }) {
  return mentions > 0 ? (
    <NothingHere title="Only mentioned" as="h3">
      <p>{name} isn’t in any part entered so far, but {mentions === 1 ? 'one talks' : `${mentions} talk`} about it.</p>
    </NothingHere>
  ) : (
    <NotEnteredYet as="h3">Nobody has tagged {name} in any part of a title yet.</NotEnteredYet>
  )
}

/** Custody was entered, and no source says who had it. A finished answer, unlike a missing one. */
export function CustodyUnknown({ name }: { name: string }) {
  return (
    <section className="state state-small">
      <div className="state-strip"><span className="cap">Who had it is unknown</span></div>
      <div className="state-body state-hatched">
        <p className="backed">We looked. No source we read says who had {name}, so its band is hatched.</p>
      </div>
    </section>
  )
}

/** The Timeline tab of something that isn't an event in time. The tab isn't there, so only a direct link gets this. */
export function NothingToPlace({ name, to }: { name: string; to: string }) {
  return (
    <NothingHere title="Nothing to place" as="h3">
      <p>{name} isn’t tied to any year or any part of a title, so it has no timeline.</p>
      <Link to={to}>Go to the overview →</Link>
    </NothingHere>
  )
}

/** No such address. `id` is what was asked for, and `children` are the nearest entries, if any are close. */
export function NoSuchEntry({ id, children }: { id: string; children?: ReactNode }) {
  return (
    <section className="state">
      <div className="state-strip"><span className="cap">No such entry</span></div>
      <div className="state-body state-fact ht-heavy">
        <div className="panel fact">
          <h1 className="disp state-title">Not in the Compendium</h1>
          <p>There is no entry with the id <span className="mono id">{id}</span>.</p>
          {children}
          <Link to="/compendium" className="bt bt-primary">Search the Compendium</Link>
        </div>
      </div>
    </section>
  )
}

/** `children` are the nearest entries, if any are close. */
export function NothingFound({ query, section, elsewhere, onAllSections, onClear, children }: {
  query: string
  /** The section it was looked for in, or null for all of them. */
  section: string | null
  /** What the other sections have that matches: "2 entries". Null when nothing does. */
  elsewhere: string | null
  onAllSections: () => void
  onClear: () => void
  children?: ReactNode
}) {
  return (
    <section className="state state-small">
      <div className="state-strip ht"><span className="cap backed">Nothing matches your search</span></div>
      <div className="state-body">
        <h2 className="disp state-title">No matches</h2>
        <p>{section ? <>Nothing in <b>{section}</b> matches</> : 'No entry matches'} “{query}”.</p>
        {children}
        <div className="state-actions">
          {section && elsewhere && (
            <button type="button" className="bt bt-primary" onClick={onAllSections}>
              Show {elsewhere} in other sections
            </button>
          )}
          <button type="button" className="bt" onClick={onClear}>Clear search</button>
        </div>
      </div>
    </section>
  )
}
