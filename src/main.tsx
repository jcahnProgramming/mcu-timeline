import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import './fonts.css'
import './tokens.css'
import './base.css'
import { App } from './App.tsx'
import { savedSize } from './checklist/store.ts'
import { watchForMissingFiles } from './newVersion.ts'
import { applySize } from './size.ts'
import { ThemeProvider } from './theme/ThemeProvider.tsx'

watchForMissingFiles()

// index.html put the saved size on before the first paint. This keeps it in step when Settings or another tab changes it.
let size = savedSize.get().value.percent
applySize(size)
savedSize.subscribe(() => {
  const next = savedSize.get().value.percent
  if (next === size) return
  size = next
  applySize(size)
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ThemeProvider>
  </StrictMode>,
)
