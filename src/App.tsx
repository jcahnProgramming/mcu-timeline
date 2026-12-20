import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router'
import { Layout } from './components/Layout.tsx'
import { ToastProvider } from './components/Toast.tsx'
import { BuilderPage } from './pages/BuilderPage.tsx'
import { ChangelogPage } from './pages/ChangelogPage.tsx'
import { ChecklistPage } from './pages/ChecklistPage.tsx'
import { CompendiumPage } from './pages/CompendiumPage.tsx'
import { EntryPage } from './pages/EntryPage.tsx'
import { SettingsPage } from './pages/SettingsPage.tsx'
import { TimelinePage } from './pages/TimelinePage.tsx'
import { NotFoundPage } from './pages/NotFoundPage.tsx'
import { PlacePage } from './pages/PlacePage.tsx'
import { SharedPage } from './pages/SharedPage.tsx'
import { TitlePage } from './pages/TitlePage.tsx'
import { SHARE_PATH } from './share/link.ts'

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
          <Route path="/compendium" element={<CompendiumPage />} />
          <Route path="/compendium/*" element={<EntryPage />} />
          <Route path={SHARE_PATH} element={<SharedPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/changelog" element={<ChangelogPage />} />
          {ComponentsPage && (
            <Route path="/dev/components" element={<Suspense><ComponentsPage /></Suspense>} />
          )}
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </ToastProvider>
  )
}
