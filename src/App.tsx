import { lazy } from 'react'
import { Route, Routes } from 'react-router'
import { ChunkFailure } from './components/Chunk.tsx'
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
          <Route path="/build" element={<ChunkFailure key="BuilderPage"><BuilderPage /></ChunkFailure>} />
          <Route path="/checklist" element={<ChunkFailure key="ChecklistPage"><ChecklistPage /></ChunkFailure>} />
          <Route path="/title/*" element={<ChunkFailure key="TitlePage"><TitlePage /></ChunkFailure>} />
          <Route path="/place/:id" element={<ChunkFailure key="PlacePage"><PlacePage /></ChunkFailure>} />
          <Route path="/compendium" element={<ChunkFailure key="CompendiumPage"><CompendiumPage /></ChunkFailure>} />
          <Route path="/compendium/*" element={<ChunkFailure key="EntryPage"><EntryPage /></ChunkFailure>} />
          <Route path={SHARE_PATH} element={<ChunkFailure key="SharedPage"><SharedPage /></ChunkFailure>} />
          <Route path="/settings" element={<ChunkFailure key="SettingsPage"><SettingsPage /></ChunkFailure>} />
          <Route path="/changelog" element={<ChunkFailure key="ChangelogPage"><ChangelogPage /></ChunkFailure>} />
          {ComponentsPage && (
            <Route path="/dev/components" element={<ChunkFailure key="ComponentsPage"><ComponentsPage /></ChunkFailure>} />
          )}
          <Route path="*" element={<ChunkFailure key="NotFoundPage"><NotFoundPage /></ChunkFailure>} />
        </Route>
      </Routes>
    </ToastProvider>
  )
}
