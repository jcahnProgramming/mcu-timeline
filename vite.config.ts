import { readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The same file src/data/db.ts downloads, so the loading bar knows its size before any of it arrives.
const engine = fileURLToPath(import.meta.resolve('sql.js/dist/sql-wasm-browser.wasm'))

// The version alone, so only the changelog's own page carries the whole changelog.
const { releases } = JSON.parse(readFileSync(new URL('CHANGELOG.json', import.meta.url), 'utf8')) as { releases: { version: string }[] }

export default defineConfig({
  plugins: [react()],
  define: { __ENGINE_BYTES__: statSync(engine).size, __APP_VERSION__: JSON.stringify(releases[0]!.version) },
})
