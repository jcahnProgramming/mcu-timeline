import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import './fonts.css'
import './tokens.css'
import './base.css'
import { App } from './App.tsx'
import { reloadForNewVersion } from './components/Chunk.tsx'
import { ThemeProvider } from './theme/ThemeProvider.tsx'

reloadForNewVersion()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ThemeProvider>
  </StrictMode>,
)
