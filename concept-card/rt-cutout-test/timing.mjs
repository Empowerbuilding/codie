// Timing helper: where does the time go at a large sheet? Runs the port once
// per call and prints the time. Run with `node --cpu-prof` for a profile.
// Usage: node timing.mjs <sheet name>
import { readFileSync } from 'node:fs'
const DIR = '/home/node/.openclaw/workspace/concept-card/rt-cutout-test'
const { runFloorplanCutout } = await import(process.env.CUTOUT_MODULE || '/home/node/.openclaw/workspace/repos/render-tool/src/lib/floorplanCutout.js')
const name = process.argv[2] || 'deubner_3600'
const sheet = JSON.parse(readFileSync(`${DIR}/sheets/${name}.json`, 'utf8'))
const rgba = new Uint8ClampedArray(readFileSync(`${DIR}/sheets/${name}.rgba`))
for (let run = 0; run < 2; run++) {
  const t0 = performance.now()
  const r = runFloorplanCutout(rgba, sheet.width, sheet.height)
  console.log(name, sheet.width + 'x' + sheet.height, 'run', run, Math.round(performance.now() - t0), 'ms', 'crop', r.width + 'x' + r.height)
}
