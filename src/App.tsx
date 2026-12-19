import { Link, Route, Routes } from 'react-router'
import { currentVersion } from './changelog.ts'
import { ChangelogPage } from './pages/ChangelogPage.tsx'
import { ProofPage } from './pages/ProofPage.tsx'
import { SettingsPage } from './pages/SettingsPage.tsx'

export function App() {
  return (
    <>
      <header>
        <Link to="/">MCU Timeline</Link> · <Link to="/settings">Settings</Link>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<ProofPage />} />
          <Route path="/changelog" element={<ChangelogPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<h1>Page not found</h1>} />
        </Routes>
      </main>
      <footer className="bottom-bar">
        Version {currentVersion} · <Link to="/changelog">Changelog</Link>
      </footer>
    </>
  )
}
