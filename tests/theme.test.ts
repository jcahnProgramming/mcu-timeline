import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { DARK_QUERY, resolveTheme, STORAGE_KEY, themeClass, THEMES } from '../src/theme/theme.ts'

const read = (path: string) => readFileSync(join(import.meta.dirname, '..', path), 'utf8')
const css = read('src/tokens.css')
const tokens = JSON.parse(read('design/tokens/tokens.json')) as {
  themes: Record<string, { name: string; dark: boolean; vars: Record<string, string> }>
}

test('tokens.css is the design file, unchanged, plus additions', () => {
  assert.ok(css.startsWith(read('design/tokens/themes.css')))
})

test('the themes match the design data', () => {
  assert.deepEqual(THEMES.map(({ id, name }) => [id, name]), Object.entries(tokens.themes).map(([id, t]) => [id, t.name]))
  for (const [id, { dark, vars }] of Object.entries(tokens.themes)) {
    const block = css.match(new RegExp(`^\\.t-${id}\\{(.*)\\}$`, 'm'))?.[1]
    assert.ok(block, `no .t-${id} class`)
    const declared = Object.fromEntries(block.split(';').map((line) => line.split(/:(.*)/).slice(0, 2)))
    const expected = Object.fromEntries(Object.entries(vars).map(([name, value]) => [`--${name}`, value]))
    assert.deepEqual(declared, { 'color-scheme': dark ? 'dark' : 'light', ...expected })
  }
})

/** Runs the real inline script from index.html and returns the class it leaves on <html>. */
function classBeforePaint(getItem: (key: string) => string | null, systemIsDark: boolean): string {
  const script = read('index.html').match(/<script>([\s\S]*?)<\/script>/)![1]!
  const documentElement = { className: '' }
  runInNewContext(script, {
    document: { documentElement },
    localStorage: { getItem },
    matchMedia: (query: string) => ({ matches: query === DARK_QUERY && systemIsDark }),
  })
  return documentElement.className
}

for (const systemIsDark of [false, true]) {
  const system = themeClass(resolveTheme('system', systemIsDark))
  test(`the inline script agrees with the app when the system is ${systemIsDark ? 'dark' : 'light'}`, () => {
    for (const { id } of THEMES) {
      assert.equal(classBeforePaint((key) => (key === STORAGE_KEY ? id : null), systemIsDark), themeClass(id))
    }
    assert.equal(classBeforePaint(() => null, systemIsDark), system)
    assert.equal(classBeforePaint(() => 'system', systemIsDark), system)
    assert.equal(classBeforePaint(() => 'not-a-theme', systemIsDark), system)
    assert.equal(classBeforePaint(() => { throw new Error('blocked') }, systemIsDark), system)
  })
}
