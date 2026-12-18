// Step 2 of the test: run the JS port on a raw RGBA sheet and write the
// cut-out RGBA plus the masks (solid, rooms, footprint) as raw files.
// Usage: node run_js.mjs <sheet name> [overrides as JSON]
import { readFileSync, writeFileSync } from 'node:fs'

const DIR = '/home/node/.openclaw/workspace/concept-card/rt-cutout-test'
const MODULE = process.env.CUTOUT_MODULE || '/home/node/.openclaw/workspace/repos/render-tool/src/lib/floorplanCutout.js'
const { runFloorplanCutout, defaultParams } = await import(MODULE)

const name = process.argv[2]
if (!name) throw new Error('sheet name missing')
const overrides = process.argv[3] ? JSON.parse(process.argv[3]) : {}
const sheet = JSON.parse(readFileSync(`${DIR}/sheets/${name}.json`, 'utf8'))
const { width: W, height: H } = sheet
const rgba = new Uint8ClampedArray(readFileSync(`${DIR}/sheets/${name}.rgba`))
const before = rgba.slice()

console.log('defaults for width', W, JSON.stringify(defaultParams(W)))
console.log('overrides', JSON.stringify(overrides))
const t0 = performance.now()
let result
let failure = null
try {
  result = runFloorplanCutout(rgba, W, H, overrides)
} catch (err) {
  failure = err && err.message ? err.message : String(err)
}
const ms = Math.round(performance.now() - t0)

if (failure) {
  writeFileSync(`${DIR}/out/${name}_js_run.json`, JSON.stringify({ name, overrides, timeMs: ms, error: failure }))
  console.log(JSON.stringify({ name, overrides, timeMs: ms, error: failure }))
  process.exit(0)
}

const raw = (arr, suffix) => writeFileSync(`${DIR}/out/${name}_js_${suffix}`, Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength))
raw(result.rgba, 'cutout.rgba')
raw(result.solid, 'solid.mask')
raw(result.footprint, 'footprint.mask')
if (result.rooms) raw(result.rooms, 'rooms.mask')

const run = {
  name,
  overrides,
  timeMs: ms,
  width: result.width,
  height: result.height,
  bbox: result.bbox,
  stats: result.stats,
  masksSize: result.solid.length,
  expectedSize: W * H,
  inputUntouched: before.every((v, i) => v === rgba[i]),
}
writeFileSync(`${DIR}/out/${name}_js_run.json`, JSON.stringify(run, null, 1))
console.log(JSON.stringify(run))
