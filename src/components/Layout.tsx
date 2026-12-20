import { useLayoutEffect, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigationType } from 'react-router'
import { currentVersion } from '../changelog.ts'
import { countOf } from '../checklist/outline.ts'
import { SavedNotice } from '../checklist/SavedNotice.tsx'
import { useWatchedCount } from '../checklist/store.ts'
import { useManifest } from '../data/useDatabase.ts'
import { ShieldSwitch } from '../shield/Reveal.tsx'
import { ShieldProvider } from '../shield/ShieldProvider.tsx'
import './layout.css'

type Destination = { to: string; name: string; shortName?: string; icon: ReactNode }

const DESTINATIONS: Destination[] = [
  { to: '/', name: 'Timeline', icon: <path d="M3 12h18M7 8v8M12 6v12M17 9v6" /> },
  { to: '/checklist', name: 'Checklist', icon: <path d="M4 6l2 2 3-3M4 13l2 2 3-3M12 7h8M12 14h8M12 20h8" /> },
  { to: '/build', name: 'Build a list', shortName: 'Build', icon: <path d="M4 6h16M4 12h10M4 18h6M18 14v6M15 17h6" /> },
  {
    to: '/compendium',
    name: 'Compendium',
    icon: <path d="M4 5a2 2 0 0 1 2-2h5v17H6a2 2 0 0 0-2 2zM20 5a2 2 0 0 0-2-2h-5v17h5a2 2 0 0 1 2 2z" />,
  },
  {
    to: '/settings',
    name: 'Settings',
    icon: <path d="M12 3v3M12 18v3M3 12h3M18 12h3M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0" />,
  },
]

/** Inline in the masthead on desktop and tablet; the same links become bottom tabs on a phone. */
function MainNav() {
  return (
    <nav className="main-nav" aria-label="Main">
      {DESTINATIONS.map(({ to, name, shortName = name, icon }) => (
        <NavLink key={to} to={to} end={to === '/'} className={`nav-link nav-${shortName.toLowerCase()}`}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
            {icon}
          </svg>
          <span className="nav-name">{name}</span>
          <span className="nav-short-name">{shortName}</span>
        </NavLink>
      ))}
    </nav>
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
      className="watched-meter"
      aria-label={`${countOf(watched, total)} ${of} watched. ${hasList ? 'Open your checklist' : 'Build a checklist'}`}
    >
      <span className="mono">{countOf(watched, total, '/')}</span>
      <span className="watched-track">
        <span style={{ width: `${(watched / total) * 100}%` }} />
      </span>
      <span className="watched-word">watched</span>
    </Link>
  )
}

/** The database's name is its content hash, so the start of that hash is the data's version. */
export function DataVersion() {
  const state = useManifest()
  if (state.status === 'loading') return 'version loading…'
  if (state.status === 'failed') return 'version unavailable'
  return state.manifest.file.split('.')[1]!.slice(0, 8)
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <span className="disclaimer">Unofficial fan project. Not affiliated with or endorsed by Marvel or Disney.</span>
        <span className="mono">
          data <DataVersion />
        </span>
        <Link to="/changelog" className="mono changelog-link">v{currentVersion} · changelog</Link>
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
            <span className="disp">MCU Timeline</span>
            <span className="cap muted">fan-made</span>
          </Link>
          <MainNav />
          <div className="masthead-tools">
            <ShieldSwitch />
            <WatchedMeter />
          </div>
        </div>
      </header>
      <main id="content" className="site-main" tabIndex={-1}>
        <SavedNotice />
        <ShieldProvider view={pathname}><Outlet /></ShieldProvider>
      </main>
      <Footer />
    </div>
  )
}
