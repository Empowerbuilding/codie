// Extra check: run the JS port on every random sheet and synthetic hollow-wall
// sheet with fixed size settings; random_compare.py compares the results with
// the Python reference.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'

const MODULE = process.env.CUTOUT_MODULE || '/home/node/.openclaw/workspace/repos/render-tool/src/lib/floorplanCutout.js'
const { runFloorplanCutout } = await import(MODULE)
const DIR = '/home/node/.openclaw/workspace/concept-card/rt-cutout-test/random'
const cases = JSON.parse(readFileSync(`${DIR}/cases.json`, 'utf8'))
const params = { thinRadius: 3, bridgeGap: 9, outerMargin: 4, hollowRooms: 'paper' } // mergeRadius 3 and wallReach 6 come from the defaults; hollowRooms 'paper' is the rule the Python reference has for the inside of the thin-line rooms (the usual rule of the page, 'outline', is checked by outline_test.mjs and outline_sheets.mjs)
const summary = []
for (const c of cases) {
  const rgba = new Uint8ClampedArray(readFileSync(`${DIR}/${c.name}.rgba`))
  const before = rgba.slice()
  try {
    const r = runFloorplanCutout(rgba, c.width, c.height, params)
    const raw = (arr, suffix) => writeFileSync(`${DIR}/${c.name}_${suffix}`, Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength))
    raw(r.rgba, 'js_cutout.rgba'); raw(r.solid, 'js_solid.mask'); raw(r.footprint, 'js_footprint.mask'); raw(r.rooms, 'js_rooms.mask')
    const untouched = before.every((v, i) => v === rgba[i])
    summary.push({ name: c.name, ok: true, width: r.width, height: r.height, bbox: r.bbox, holes: r.stats.holes, inputUntouched: untouched,
      masksSizeOk: r.solid.length === c.width * c.height && r.rooms.length === c.width * c.height && r.footprint.length === c.width * c.height })
  } catch (e) {
    summary.push({ name: c.name, ok: false, error: e.message })
  }
}
writeFileSync(`${DIR}/js_summary.json`, JSON.stringify(summary, null, 1))
for (const s of summary) console.log(JSON.stringify(s))
