// Serves a built site the way the host does, to measure with and to test a deploy. Never shipped.
// node tests/fixtures/serve.ts <dist> [--port 4180] [--next <second dist>] [--miss <regex>] [--miss-for 2000]
//
// - Headers come from vercel.json, and go on a "not found" too, as the host does. Rewrites send other paths to index.html.
// - Text is gzipped on the way, as the host does. The packed data files are sent as they are.
// - GET /__switch serves the --next folder from then on, as a deploy would. For --miss-for ms after that (with no --next,
//   after the first request for one), paths matching --miss answer 404, with the cache header, as a file that hasn't reached
//   this server yet would.
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'

type Rule = { source: string; headers: { key: string; value: string }[] }
type Config = { rewrites: { source: string; destination: string }[]; headers: Rule[] }

const repo = resolve(import.meta.dirname, '..', '..')
const config = JSON.parse(readFileSync(join(repo, 'vercel.json'), 'utf8')) as Config
/** "/data/mcu.(.*)" and "/((?!data/).*)" are regular expressions once anchored. */
const pattern = (source: string) => new RegExp(`^${source}$`)

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm',
  '.woff2': 'font/woff2', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.gz': 'application/gzip', '.txt': 'text/plain',
}
const PACKS = new Set(['.html', '.js', '.css', '.json', '.wasm', '.svg', '.txt'])

export function serve({ root, next = null, port = 4180, miss = null, missFor = 2000 }: {
  root: string; next?: string | null; port?: number; miss?: RegExp | null; missFor?: number
}) {
  let current = resolve(root)
  let missFrom: number | null = null
  /** Every data and app file asked for, and the answer, for a test to read. */
  const log: string[] = []
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://localhost')
    if (url.pathname === '/__switch') {
      current = resolve(next ?? root)
      missFrom = Date.now()
      log.push('--- switched')
      response.end('switched')
      return
    }
    const headers: Record<string, string> = {}
    for (const rule of config.headers) if (pattern(rule.source).test(url.pathname)) for (const { key, value } of rule.headers) headers[key] = value

    let path = decodeURIComponent(url.pathname)
    let file = normalize(join(current, path))
    const missing = !file.startsWith(current) || !existsSync(file) || statSync(file).isDirectory()
    if (missing && config.rewrites.some(({ source }) => pattern(source).test(url.pathname))) {
      path = '/index.html'
      file = join(current, 'index.html')
    }
    if (miss?.test(url.pathname) && next === null) missFrom ??= Date.now()
    const held = miss !== null && missFrom !== null && Date.now() - missFrom < missFor && miss.test(url.pathname)
    if (held || !existsSync(file) || statSync(file).isDirectory()) {
      log.push(`${request.headers['cache-control'] ?? ''} ${url.pathname} 404${held ? ' (held back)' : ''}`.trim())
      response.writeHead(404, { ...headers, 'Content-Type': 'text/plain' })
      response.end('Not found')
      return
    }
    if (/^\/(data|assets)\//.test(url.pathname) || path === '/index.html') log.push(`${request.headers['cache-control'] ?? ''} ${url.pathname} 200`.trim())
    const type = headers['Content-Type'] ?? TYPES[extname(file)] ?? 'application/octet-stream'
    let body = readFileSync(file)
    const out: Record<string, string> = { ...headers, 'Content-Type': type }
    if (PACKS.has(extname(file)) && /gzip/.test(String(request.headers['accept-encoding'] ?? ''))) {
      body = gzipSync(body, { level: 6 })
      out['Content-Encoding'] = 'gzip'
    }
    out['Content-Length'] = String(body.length)
    response.writeHead(200, out)
    response.end(body)
  })
  return new Promise<{ url: string; log: string[]; close: () => Promise<void> }>((done) => {
    server.listen(port, () => {
      done({ url: `http://localhost:${port}`, log, close: () => new Promise<void>((closed) => { server.closeAllConnections(); server.close(() => closed()) }) })
    })
  })
}

if (process.argv[1] && import.meta.filename === resolve(process.argv[1])) {
  const args = process.argv.slice(2)
  const flag = (name: string) => {
    const at = args.indexOf(`--${name}`)
    return at < 0 ? null : args[at + 1]!
  }
  const { url } = await serve({
    root: args[0]!, next: flag('next'), port: Number(flag('port') ?? 4180),
    miss: flag('miss') === null ? null : new RegExp(flag('miss')!), missFor: Number(flag('miss-for') ?? 2000),
  })
  console.log(`serving ${args[0]} at ${url}`)
}
