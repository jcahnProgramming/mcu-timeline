import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The version alone, so only the changelog's own page carries the whole changelog.
const { releases } = JSON.parse(readFileSync(new URL('CHANGELOG.json', import.meta.url), 'utf8')) as { releases: { version: string }[] }

export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(releases[0]!.version) },
})
