import { readFileSync, writeFileSync } from 'node:fs'
import { runFloorplanCutout } from '/home/node/.openclaw/workspace/repos/render-tool/src/lib/floorplanCutout.js'
const rgba = new Uint8ClampedArray(readFileSync('/home/node/.openclaw/workspace/concept-card/rt-cutout-test/sheet_3600x2400.rgba'))
const r = runFloorplanCutout(rgba, 3600, 2400)
writeFileSync('/home/node/.openclaw/workspace/concept-card/rt-cutout-test/js_footprint_3600.mask', Buffer.from(r.footprint))
console.log('js footprint written, holes', r.stats.holes)
