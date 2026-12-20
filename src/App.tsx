import { lazy } from 'react'
import { Route, Routes } from 'react-router'
import { Chunk } from './components/Chunk.tsx'
import { Layout } from './components/Layout.tsx'
import { ToastProvider } from './components/Toast.tsx'
import { TimelinePage } from './pages/TimelinePage.tsx'
import { SHARE_PATH } from './share/link.ts'

// The timeline comes with the app, because most people start there. Every other page is fetched when it is first opened.
const BuilderPage = lazy(async () => ({ default: (await import('./pages/BuilderPage.tsx')).BuilderPage }))
const ChecklistPage = lazy(async () => ({ default: (await import('./pages/ChecklistPage.tsx')).ChecklistPage }))
const TitlePage = lazy(async () => ({ default: (await import('./pages/TitlePage.tsx')).TitlePage }))
const PlacePage = lazy(async () => ({ default: (await import('./pages/PlacePage.tsx')).PlacePage }))
const CompendiumPage = lazy(async () => ({ default: (await import('./pages/CompendiumPage.tsx')).CompendiumPage }))
const EntryPage = lazy(async () => ({ default: (await import('./pages/EntryPage.tsx')).EntryPage }))
const SharedPage = lazy(async () => ({ default: (await import('./pages/SharedPage.tsx')).SharedPage }))
const SettingsPage = lazy(async () => ({ default: (await import('./pages/SettingsPage.tsx')).SettingsPage }))
const ChangelogPage = lazy(async () => ({ default: (await import('./pages/ChangelogPage.tsx')).ChangelogPage }))
const NotFoundPage = lazy(async () => ({ default: (await import('./pages/NotFoundPage.tsx')).NotFoundPage }))

// Every state, toast and modal on one page, to look at while working. `npm run dev` only; builds leave it out.
const ComponentsPage = import.meta.env.DEV ? lazy(() => import('./pages/ComponentsPage.tsx')) : null

export function App() {
  return (
    <ToastProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<TimelinePage />} />
          <Route path="/build" element={<Chunk key="BuilderPage"><BuilderPage /></Chunk>} />
          <Route path="/checklist" element={<Chunk key="ChecklistPage"><ChecklistPage /></Chunk>} />
          <Route path="/title/*" element={<Chunk key="TitlePage"><TitlePage /></Chunk>} />
          <Route path="/place/:id" element={<Chunk key="PlacePage"><PlacePage /></Chunk>} />
          <Route path="/compendium" element={<Chunk key="CompendiumPage"><CompendiumPage /></Chunk>} />
          <Route path="/compendium/*" element={<Chunk key="EntryPage"><EntryPage /></Chunk>} />
          <Route path={SHARE_PATH} element={<Chunk key="SharedPage"><SharedPage /></Chunk>} />
          <Route path="/settings" element={<Chunk key="SettingsPage"><SettingsPage /></Chunk>} />
          <Route path="/changelog" element={<Chunk key="ChangelogPage"><ChangelogPage /></Chunk>} />
          {ComponentsPage && (
            <Route path="/dev/components" element={<Chunk><ComponentsPage /></Chunk>} />
          )}
          <Route path="*" element={<Chunk key="NotFoundPage"><NotFoundPage /></Chunk>} />
        </Route>
      </Routes>
    </ToastProvider>
  )
}
