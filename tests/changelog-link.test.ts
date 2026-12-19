// The bottom bar's "vX.Y.Z · changelog" is the only way to /changelog. This reads the source rather than a rendered
// page, so it also covers links that only show in some states, such as an error or an empty list.
import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const root = join(import.meta.dirname, '..')
/** A string that is a path to the changelog, however it is written. Not imports ("../changelog.ts") or class names. */
const PATH = /["'`][^"'`\s]*?\bchangelog(?![\w.-])[^"'`\s]*["'`]/g

test('the pattern finds paths and nothing else', () => {
  const found = (code: string) => [...code.matchAll(PATH)].length
  for (const link of ['to="/changelog"', "navigate('changelog')", '<a href="/changelog#v0.4.0">', '`${base}/changelog`']) {
    assert.equal(found(link), 1, link)
  }
  for (const other of ["from '../changelog.ts'", "import './changelog.css'", 'className="page changelog"', '"changelog-link"']) {
    assert.equal(found(other), 0, other)
  }
})

test('only the footer links to /changelog', () => {
  const files = [...globSync('src/**/*.{ts,tsx}', { cwd: root }), 'index.html']
  const uses = files.flatMap((file) =>
    [...readFileSync(join(root, file), 'utf8').matchAll(PATH)].map(([path]) => `${file.replaceAll('\\', '/')}: ${path}`),
  )
  assert.deepEqual(uses.sort(), ['src/App.tsx: "/changelog"', 'src/components/Layout.tsx: "/changelog"'])

  const footer = /<footer[\s\S]*<\/footer>/.exec(readFileSync(join(root, 'src/components/Layout.tsx'), 'utf8'))
  assert.match(footer![0], /<Link to="\/changelog"/)
})
