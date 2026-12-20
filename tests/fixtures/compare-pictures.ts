// Compares two folders of screenshots from tests/fixtures/visual.ts, picture by picture. Never shipped.
// node tests/fixtures/compare-pictures.ts <before folder> <after folder> [<diff folder>]
//
// Says for each picture whether it is the same, how many pixels differ, and where the first difference is. With a diff
// folder, writes each differing picture with the changed pixels in red.
import { existsSync, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'

const [before, after, diffs] = process.argv.slice(2) as [string, string, string | undefined]
if (diffs) mkdirSync(diffs, { recursive: true })
let differ = 0
for (const name of readdirSync(before).filter((one) => one.endsWith('.png')).sort()) {
  if (!existsSync(join(after, name))) {
    console.log(`missing  ${name}`)
    differ++
    continue
  }
  const [a, b] = await Promise.all([before, after].map((folder) => sharp(join(folder, name)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })))
  if (a!.info.width !== b!.info.width || a!.info.height !== b!.info.height) {
    console.log(`size     ${name}: ${a!.info.width}×${a!.info.height} → ${b!.info.width}×${b!.info.height}`)
    differ++
    continue
  }
  const { width, height } = a!.info
  let changed = 0
  let first: [number, number] | null = null
  const out = Buffer.from(b!.data)
  for (let i = 0; i < a!.data.length; i += 4) {
    if (a!.data[i] !== b!.data[i] || a!.data[i + 1] !== b!.data[i + 1] || a!.data[i + 2] !== b!.data[i + 2]) {
      changed++
      first ??= [(i / 4) % width, Math.floor(i / 4 / width)]
      out[i] = 255
      out[i + 1] = 0
      out[i + 2] = 0
    }
  }
  if (changed === 0) console.log(`same     ${name}`)
  else {
    differ++
    console.log(`differs  ${name}: ${changed} pixels (${((changed / (width * height)) * 100).toFixed(3)}%), first at ${first!.join(', ')}`)
    if (diffs) await sharp(out, { raw: { width, height, channels: 4 } }).png().toFile(join(diffs, name))
  }
}
console.log(differ === 0 ? 'every picture is the same' : `${differ} differ`)
process.exitCode = differ === 0 ? 0 : 1
