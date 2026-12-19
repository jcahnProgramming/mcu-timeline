import { statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The same file src/data/db.ts downloads, so the loading bar knows its size before any of it arrives.
const engine = fileURLToPath(import.meta.resolve('sql.js/dist/sql-wasm-browser.wasm'))

export default defineConfig({
  plugins: [react()],
  define: { __ENGINE_BYTES__: statSync(engine).size },
})
