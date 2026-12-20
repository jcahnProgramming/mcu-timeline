import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { UnreadableError } from '../src/saved.ts'
import { DEFAULT_SIZE, fitScreen, parseSize, scaled, SCREENS, SIZE_KEY, SIZES } from '../src/size.ts'
import { fitWords } from '../src/timeline/measureLabel.ts'

/** Just enough of <html> for the inline script and fitScreen: its font size and its attributes. */
function fakeRoot() {
  const attributes = new Map<string, string>()
  const root = {
    style: { fontSize: '' },
    dataset: {} as Record<string, string>,
    setAttribute: (name: string, value: string) => {
      attributes.set(name, value)
      if (name === 'data-screen') root.dataset['screen'] = value
    },
    removeAttribute: (name: string) => attributes.delete(name),
    toggleAttribute: (name: string, on: boolean) => (on ? attributes.set(name, '') : attributes.delete(name)),
    attributes,
  }
  return root
}
type Root = ReturnType<typeof fakeRoot>
/** The browser's text size is 16 px; a percentage on the root is of that. */
const computed = (root: Root) => ({ fontSize: root.style.fontSize === '' ? '16px' : `${(Number.parseFloat(root.style.fontSize) * 16) / 100}px` })

/** Runs the size script from index.html, and returns the font size and attributes it leaves on <html>. */
function beforePaint(getItem: (key: string) => string | null, innerWidth: number) {
  const scripts = [...readFileSync(join(import.meta.dirname, '..', 'index.html'), 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)]
  const script = scripts.map((match) => match[1]!).find((text) => text.includes(SIZE_KEY))!
  const root = fakeRoot()
  runInNewContext(script, { document: { documentElement: root }, localStorage: { getItem }, innerWidth, getComputedStyle: computed })
  root.dataset['screen'] = root.attributes.get('data-screen')!
  return root
}

/** What src/size.ts makes of the same size and window. */
function inApp(percent: number, innerWidth: number) {
  const root = fakeRoot()
  root.style.fontSize = percent === DEFAULT_SIZE ? '' : `${percent}%`
  Object.assign(globalThis, { innerWidth, getComputedStyle: computed })
  fitScreen(root as unknown as HTMLElement)
  // A real element's dataset is its data- attributes.
  root.attributes.set('data-screen', root.dataset['screen']!)
  return root
}

const saved = (percent: unknown, version = 1) => (key: string) => (key === SIZE_KEY ? JSON.stringify({ version, percent }) : null)
const WIDTHS = [320, 360, 390, 412, 640, 641, 768, 820, 834, 1023, 1024, 1280, 1366, 1440, 1536, 1800, 1920, 2560]

test('the inline script puts on the saved size and the screen size the app works out, at every size and width', () => {
  for (const percent of SIZES) {
    for (const width of WIDTHS) {
      const early = beforePaint(saved(percent), width)
      const app = inApp(percent, width)
      assert.equal(early.style.fontSize, app.style.fontSize, `${percent}% at ${width}`)
      assert.deepEqual(new Map([...early.attributes].sort()), new Map([...app.attributes].sort()), `${percent}% at ${width}`)
    }
  }
})

test('the inline script falls back to the default for anything it can’t use, and never throws', () => {
  const fallbacks: ((key: string) => string | null)[] = [
    () => null,
    () => 'not json',
    saved(120),
    saved('150'),
    saved(150, 2),
    () => JSON.stringify(150),
    () => {
      throw new Error('blocked')
    },
  ]
  for (const getItem of fallbacks) {
    const root = beforePaint(getItem, 1440)
    assert.equal(root.style.fontSize, '')
    assert.equal(root.attributes.get('data-screen'), 'desktop')
  }
})

test('a size makes the window count as smaller, so the layout changes as it would on a smaller screen', () => {
  assert.equal(inApp(100, 1024).dataset['screen'], 'desktop')
  assert.equal(inApp(150, 1024).dataset['screen'], 'tablet')
  assert.equal(inApp(150, 1440).dataset['screen'], 'tablet')
  assert.equal(inApp(150, 1920).dataset['screen'], 'desktop')
  assert.equal(inApp(85, 640).dataset['screen'], 'tablet')
  assert.ok(inApp(150, 390).attributes.has('data-tighter'))
  assert.ok(!inApp(100, 360).attributes.has('data-tight'))
  assert.equal(SCREENS.phone, 640)
})

test('only the listed sizes are read; anything else is set aside', () => {
  for (const percent of SIZES) assert.deepEqual(parseSize({ percent }), { percent })
  for (const percent of [0, 99, 200, '100', null, undefined]) assert.throws(() => parseSize({ percent }), UnreadableError)
  assert.ok((SIZES as readonly number[]).includes(DEFAULT_SIZE))
  assert.equal(SIZES[0], 85)
  assert.equal(SIZES.at(-1), 150)
})

test('scaled multiplies lengths and leaves everything else', () => {
  const style = { left: 10, width: 20, opacity: 0.5, zIndex: 2, flex: 1, lineHeight: 1.2, color: 'red', top: '1rem' }
  assert.equal(scaled(style, 1), style)
  assert.deepEqual(scaled(style, 1.5), { ...style, left: 15, width: 30 })
})

test('fitWords breaks only between words, and cuts with an ellipsis', () => {
  // A stand-in canvas: every character is 6 px wide.
  const context = { font: '', measureText: (text: string) => ({ width: text.length * 6 }) }
  Object.assign(globalThis, { document: { createElement: () => ({ getContext: () => context }) } })
  const text = 'Johann Schmidt of the Sacred Timeline'
  for (const width of [30, 60, 90, 120, 200, 400]) {
    for (const lines of [1, 2, 3]) {
      const fitted = fitWords(text, width, lines)
      assert.ok(fitted.lines.length <= lines)
      for (const [i, line] of fitted.lines.entries()) {
        const words = line.replace(/…$/, '').split(' ').filter(Boolean)
        const last = i === fitted.lines.length - 1 && fitted.cut
        for (const [n, word] of words.entries()) {
          // Every word is whole, except the last one shown when it alone was too long, which ends in the ellipsis.
          if (last && n === words.length - 1 && line.endsWith('…') && !text.split(' ').includes(word)) {
            assert.ok(text.split(' ').some((whole) => whole.startsWith(word)), `${word} is the start of a word`)
          } else {
            assert.ok(text.split(' ').includes(word), `“${word}” is a whole word at ${width} px, ${lines} lines`)
          }
        }
      }
      assert.equal(fitted.cut, fitted.lines.join(' ').replace('…', '') !== text)
    }
  }
  assert.deepEqual(fitWords('Goose', 400, 2), { lines: ['Goose'], cut: false })
})
