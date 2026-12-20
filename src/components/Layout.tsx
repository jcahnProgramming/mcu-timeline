import { square } from '../size.ts'
import { useLayoutEffect } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate, useNavigationType } from 'react-router'
import { countOf } from '../checklist/outline.ts'
import { SavedNotice } from '../checklist/SavedNotice.tsx'
import { useWatchedCount } from '../checklist/store.ts'
import { useManifest } from '../data/useDatabase.ts'
import { ShieldToggle } from '../shield/Reveal.tsx'
import { ShieldProvider } from '../shield/ShieldProvider.tsx'
import { ChunkLoading } from './Chunk.tsx'
import { Menu } from './Menu.tsx'
import './layout.css'

const ICONS = {
  timeline: <path d="M3 12h18M7 8v8M12 6v12M17 9v6" />,
  list: <path d="M4 6l2 2 3-3M4 13l2 2 3-3M12 7h8M12 14h8M12 20h8" />,
  compendium: <path d="M4 5a2 2 0 0 1 2-2h5v17H6a2 2 0 0 0-2 2zM20 5a2 2 0 0 0-2-2h-5v17h5a2 2 0 0 1 2 2z" />,
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" />
    </>
  ),
  search: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></>,
}

const Icon = ({ of }: { of: keyof typeof ICONS }) => (
  <svg width="20" height="20" style={square(20)} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
    {ICONS[of]}
  </svg>
)

/** Both pages about the watch list. It shows as current on either. */
function WatchListMenu() {
  const { pathname } = useLocation()
  const state = useWatchedCount()
  const { watched, total, hasList } = state.status === 'ready' ? state.data : { watched: 0, total: 0, hasList: false }
  return (
    <Menu
      name="Watch list" className="nav-menu" current={pathname === '/checklist' || pathname === '/build'}
      button={<><Icon of="list" />Watch list</>}
    >
      <NavLink role="menuitem" to="/checklist">
        My checklist
        <small>{hasList ? `${countOf(watched, total)} watched, and what’s next` : 'What to watch next. Needs a list first'}</small>
      </NavLink>
      <NavLink role="menuitem" to="/build">Build a list<small>Choose what goes in, and in what order</small></NavLink>
    </Menu>
  )
}

/** Inline in the masthead on desktop and tablet. The same links become bottom tabs on a phone, with Settings among them. */
function MainNav() {
  return (
    <nav className="main-nav" aria-label="Main">
      <NavLink to="/" end className="nav-link"><Icon of="timeline" />Timeline</NavLink>
      <WatchListMenu />
      <NavLink to="/compendium" className="nav-link"><Icon of="compendium" />Compendium</NavLink>
      <NavLink to="/settings" className="nav-link nav-settings"><Icon of="settings" />Settings</NavLink>
    </nav>
  )
}

/** Looks names up in the Compendium, which is all there is to search. Where there is no room for a field, it is a link to the one there. */
function Search() {
  const navigate = useNavigate()
  return (
    <>
      <form
        role="search"
        className="masthead-search"
        onSubmit={(event) => {
          event.preventDefault()
          const field = event.currentTarget.elements.namedItem('q') as HTMLInputElement
          const query = field.value.trim()
          if (query === '') return
          field.value = ''
          void navigate(`/compendium?${new URLSearchParams({ q: query })}`)
        }}
      >
        <Icon of="search" />
        <input type="search" name="q" aria-label="Search the Compendium" placeholder="Search names" autoComplete="off" />
      </form>
      <Link
        to="/compendium" state={{ search: true }} className="masthead-button masthead-search-link"
        aria-label="Search the Compendium" title="Search the Compendium"
      >
        <Icon of="search" />
      </Link>
    </>
  )
}

/** How much of the list is watched, or of everything entered until there is a list. Nothing while that isn't known. */
function WatchedMeter() {
  const state = useWatchedCount()
  if (state.status !== 'ready' || state.data.total === 0) return null
  const { watched, total, hasList } = state.data
  const of = hasList ? 'in your list' : 'entered so far'
  return (
    <Link
      to="/checklist"
      className="masthead-button watched-meter"
      title={`${countOf(watched, total)} ${of} watched`}
      aria-label={`${countOf(watched, total, '/')} ${of} watched. ${hasList ? 'Open your checklist' : 'Build a checklist'}`}
    >
      <span className="mono">{countOf(watched, total, '/')}</span>
      <span className="watched-track">
        <span style={{ width: `${(watched / total) * 100}%` }} />
      </span>
    </Link>
  )
}

/** The database's name is its content hash, so the start of that hash is the data's version. */
export function DataVersion() {
  const state = useManifest()
  if (state.status === 'loading') return 'version loading…'
  if (state.status === 'failed') return 'version unavailable'
  return state.manifest.version.slice(0, 8)
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <span className="disclaimer">Unofficial fan project. Not affiliated with or endorsed by Marvel or Disney.</span>
        <span className="mono">
          data <DataVersion />
        </span>
        <Link to="/changelog" className="mono changelog-link">v{__APP_VERSION__} · changelog</Link>
      </div>
    </footer>
  )
}

export function Layout() {
  const { pathname } = useLocation()
  const navigation = useNavigationType()

  // A new page starts at its top. Back and forward keep the browser's own scroll position.
  useLayoutEffect(() => {
    if (navigation !== 'POP') window.scrollTo(0, 0)
  }, [pathname, navigation])

  return (
    <div className="site">
      <a className="skip-link bt" href="#content">Skip to content</a>
      <header className="masthead">
        <div className="masthead-inner">
          <Link to="/" className="brand">
            <span className="disp">MCU<span className="brand-rest"> Timeline</span></span>
            <span className="cap muted">fan-made</span>
          </Link>
          <MainNav />
          <div className="masthead-tools">
            <Search />
            <ShieldToggle />
            <WatchedMeter />
            <NavLink to="/settings" className="masthead-button masthead-settings" aria-label="Settings" title="Settings">
              <Icon of="settings" /><span className="masthead-word">Settings</span>
            </NavLink>
          </div>
        </div>
      </header>
      <main id="content" className="site-main" tabIndex={-1}>
        <SavedNotice />
        <ShieldProvider view={pathname}><ChunkLoading><Outlet /></ChunkLoading></ShieldProvider>
      </main>
      <Footer />
    </div>
  )
}
