import { readFileSync, writeFileSync } from 'node:fs'
import { runFloorplanCutout, defaultParams } from '/home/node/.openclaw/workspace/repos/render-tool/src/lib/floorplanCutout.js'
const DIR = '/home/node/.openclaw/workspace/concept-card/rt-cutout-test'
const W = 3600, H = 2400
const rgba = new Uint8ClampedArray(readFileSync(`${DIR}/sheet_3600x2400.rgba`))
const heap0 = process.memoryUsage().heapUsed / 1e6
console.log('defaults', JSON.stringify(defaultParams(W)))
const t0 = performance.now()
const r = runFloorplanCutout(rgba, W, H)
console.log('time ms at 3600x2400:', Math.round(performance.now() - t0))
console.log('crop', r.width + 'x' + r.height, 'holes', r.stats.holes, 'footprintFraction', r.stats.footprintFraction.toFixed(4))
console.log('external/array memory during run (MB, approx):', Math.round((process.memoryUsage().arrayBuffers) / 1e6))
writeFileSync(`${DIR}/js3600_cutout.rgba`, Buffer.from(r.rgba.buffer))
console.log(JSON.stringify({ width: r.width, height: r.height }))
