import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import './fonts.css'
import './tokens.css'
import './base.css'
import { App } from './App.tsx'
import { watchForMissingFiles } from './newVersion.ts'
import { ThemeProvider } from './theme/ThemeProvider.tsx'

watchForMissingFiles()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ThemeProvider>
  </StrictMode>,
)
