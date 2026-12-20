// Extra check: blank, tiny and fully transparent images, plus a shape that
// touches the image border. Runs every case through the module under test and
// (for comparison) through a copy of the module as it was before the thin-line
// rooms were added. Usage: node edge_cases_compare.mjs [path of the old module]
//
// The new module runs with hollowRooms = 'paper', the rule for the inside of the thin-line
// rooms that it had when those rooms were added, so that only the rooms themselves are compared.
// What its usual rule ('outline') makes of these cases is checked by outline_test.mjs.
import { pathToFileURL } from 'node:url'

const NEW = '/home/node/.openclaw/workspace/repos/render-tool/src/lib/floorplanCutout.js'
const OLD = process.argv[2] || '/home/node/.openclaw/workspace/concept-card/rt-cutout-test/out/_old_floorplanCutout.mjs'
const load = async (p) => import(pathToFileURL(p).href)
const mods = { new: await load(NEW), old: await load(OLD) }

function gray(w, h, shade, paint) {
  const rgba = new Uint8ClampedArray(w * h * 4)
  rgba.fill(shade)
  for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255
  if (paint) paint(rgba, w)
  return rgba
}
const rect = (rgba, w, x0, y0, x1, y1, shade) => {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const p = (y * w + x) * 4
    rgba[p] = rgba[p + 1] = rgba[p + 2] = shade
  }
}

const cases = [
  ['block touching left border', () => gray(60, 40, 255, (c, w) => rect(c, w, 0, 10, 14, 29, 0)), 60, 40, { thinRadius: 3, bridgeGap: 9, outerMargin: 4 }],
  ['block 1px from left border', () => gray(60, 40, 255, (c, w) => rect(c, w, 1, 10, 15, 29, 0)), 60, 40, { thinRadius: 3, bridgeGap: 9, outerMargin: 4 }],
  ['hollow box: 1px outline, nothing solid', () => gray(60, 40, 255, (c, w) => { rect(c, w, 10, 5, 49, 6, 0); rect(c, w, 10, 33, 49, 34, 0); rect(c, w, 10, 5, 11, 34, 0); rect(c, w, 48, 5, 49, 34, 0) }), 60, 40, { thinRadius: 3, bridgeGap: 9, outerMargin: 4 }],
  ['hollow box around a solid block', () => gray(60, 40, 255, (c, w) => { rect(c, w, 10, 5, 49, 6, 0); rect(c, w, 10, 33, 49, 34, 0); rect(c, w, 10, 5, 11, 34, 0); rect(c, w, 48, 5, 49, 34, 0); rect(c, w, 25, 18, 34, 27, 0) }), 60, 40, { thinRadius: 3, bridgeGap: 9, outerMargin: 4 }],
  ['transparent image with opaque white block', () => {
    const c = new Uint8ClampedArray(40 * 30 * 4) // everything transparent (black with alpha 0)
    for (let y = 10; y < 20; y++) for (let x = 10; x < 30; x++) { const p = (y * 40 + x) * 4; c[p + 3] = 255 }
    return c
  }, 40, 30, { thinRadius: 2, bridgeGap: 5, outerMargin: 3 }],
  ['fully transparent image', () => new Uint8ClampedArray(40 * 30 * 4), 40, 30, { thinRadius: 2, bridgeGap: 5, outerMargin: 3 }],
  ['blank white 10x10', () => gray(10, 10, 255), 10, 10, undefined],
  ['blank white 2700x1800', () => gray(2700, 1800, 255), 2700, 1800, undefined],
  ['all black 6x4', () => gray(6, 4, 0), 6, 4, undefined],
  ['all black 300x200', () => gray(300, 200, 0), 300, 200, undefined],
  ['1x1 black', () => gray(1, 1, 0), 1, 1, undefined],
  ['1x1 white', () => gray(1, 1, 255), 1, 1, undefined],
  ['1x1 transparent', () => new Uint8ClampedArray(4), 1, 1, undefined],
  ['3x2 black', () => gray(3, 2, 0), 3, 2, undefined],
  ['2x2 white', () => gray(2, 2, 255), 2, 2, undefined],
  ['grey paper 200 with black block', () => gray(60, 40, 200, (c, w) => rect(c, w, 20, 10, 39, 29, 0)), 60, 40, undefined],
  ['near-white paper 254 with a light grey block (level 240)', () => gray(60, 40, 254, (c, w) => rect(c, w, 20, 10, 39, 29, 240)), 60, 40, undefined],
]

const attempt = (mod, rgba, w, h, params) => {
  try {
    const r = mod.runFloorplanCutout(rgba, w, h, params)
    return { ok: true, width: r.width, height: r.height, holes: r.stats.holes, rgba: Array.from(r.rgba), footprint: r.footprint, stats: r.stats }
  } catch (e) {
    return { ok: false, error: e.message }
  }
}

let same = 0
let changed = 0
for (const [label, make, w, h, params] of cases) {
  const a = attempt(mods.new, make(), w, h, { ...(params || {}), hollowRooms: 'paper' })
  const b = attempt(mods.old, make(), w, h, params)
  let identical
  if (a.ok !== b.ok) identical = false
  else if (!a.ok) identical = a.error === b.error
  else identical = a.width === b.width && a.height === b.height && a.holes === b.holes && a.rgba.every((v, i) => v === b.rgba[i])
  if (identical) same++
  else changed++
  const brief = a.ok ? `${a.width}x${a.height}, holes ${a.holes}, footprint px ${a.footprint.reduce((s, v) => s + v, 0)}` : `error: ${a.error}`
  console.log(identical ? 'same as before ' : 'CHANGED        ', '|', label, '->', brief)
  if (a.ok && !identical && b.ok) console.log('                 before:', `${b.width}x${b.height}, holes ${b.holes}, footprint px ${b.footprint.reduce((s, v) => s + v, 0)}`)
}
console.log(`cases: ${cases.length}, identical to the previous version: ${same}, changed: ${changed}`)
console.log('new stats keys of the first case:', JSON.stringify(attempt(mods.new, cases[0][1](), cases[0][2], cases[0][3], cases[0][4]).stats))
