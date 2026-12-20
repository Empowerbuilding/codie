// Runs the Render Tool's own floor plan cut-out (src/lib/floorplanCutout.js) on a raw RGBA sheet.
// usage: node js_cutout.mjs <in.rgba> <width> <height> <outprefix>
import { readFileSync, writeFileSync } from 'node:fs'
const { runFloorplanCutout } = await import('/home/node/.openclaw/workspace/repos/render-tool/src/lib/floorplanCutout.js')
const [,, inFile, w, h, outPrefix] = process.argv
const width = Number(w), height = Number(h)
const buf = readFileSync(inFile)
const rgba = new Uint8ClampedArray(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
const t0 = Date.now()
const result = runFloorplanCutout(rgba, width, height)
writeFileSync(`${outPrefix}.rgba`, Buffer.from(result.rgba.buffer.slice(result.rgba.byteOffset, result.rgba.byteOffset + result.rgba.byteLength)))
writeFileSync(`${outPrefix}.json`, JSON.stringify({ width: result.width, height: result.height, stats: result.stats, ms: Date.now() - t0 }))
console.log(outPrefix, result.width, result.height, JSON.stringify(result.stats), `${Date.now() - t0} ms`)
