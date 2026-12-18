import { readFileSync } from 'node:fs'
import { runFloorplanCutout } from '/home/node/.openclaw/workspace/repos/render-tool/src/lib/floorplanCutout.js'
const rgba = new Uint8ClampedArray(readFileSync('/home/node/.openclaw/workspace/concept-card/rt-cutout-test/sheet_3600x2400.rgba'))
for (const p of [{}, { bridgeGap: 20 }, { bridgeGap: 22 }, { bridgeGap: 25 }, { outerMargin: 8 }, { outerMargin: 6 }, { outerMargin: 15 }, { thinRadius: 4, bridgeGap: 25, outerMargin: 15 }]) {
  const t0 = performance.now()
  const r = runFloorplanCutout(rgba, 3600, 2400, p)
  console.log(JSON.stringify(p).padEnd(58), 'crop', `${r.width}x${r.height}`.padEnd(10), 'holes', String(r.stats.holes).padEnd(6), 'ms', Math.round(performance.now() - t0))
}
