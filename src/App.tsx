import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router'
import { Layout } from './components/Layout.tsx'
import { ToastProvider } from './components/Toast.tsx'
import { ChangelogPage } from './pages/ChangelogPage.tsx'
import { ProofPage } from './pages/ProofPage.tsx'
import { SettingsPage } from './pages/SettingsPage.tsx'
import { TimelinePage } from './pages/TimelinePage.tsx'
import { BuilderPage, ChecklistPage, NotFoundPage, PlacePage, TitlePage } from './pages/stubs.tsx'

// Every state, toast and modal on one page, to look at while working. `npm run dev` only; builds leave it out.
const ComponentsPage = import.meta.env.DEV ? lazy(() => import('./pages/ComponentsPage.tsx')) : null

export function App() {
  return (
    <ToastProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<TimelinePage />} />
          <Route path="/build" element={<BuilderPage />} />
          <Route path="/checklist" element={<ChecklistPage />} />
          <Route path="/title/*" element={<TitlePage />} />
          <Route path="/place/:id" element={<PlacePage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/changelog" element={<ChangelogPage />} />
          <Route path="/proof" element={<ProofPage />} />
          {ComponentsPage && (
            <Route path="/dev/components" element={<Suspense><ComponentsPage /></Suspense>} />
          )}
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </ToastProvider>
  )
}
