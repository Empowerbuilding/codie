// Debug helper: write the intermediate masks of the thin-line room step
// (lines, lines after the sheet frame is cleared, enclosed-area labels) so
// they can be compared with the Python reference step by step.
// The module keeps these helpers private, so a copy of the module with one
// extra export line at the end is used. Nothing else in the copy is changed.
// Usage: node debug_masks.mjs <sheet name>
import { readFileSync, writeFileSync, copyFileSync, appendFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const DIR = '/home/node/.openclaw/workspace/concept-card/rt-cutout-test'
const REPO = '/home/node/.openclaw/workspace/repos/render-tool'
const name = process.argv[2]
const copy = `${DIR}/out/_debug_floorplanCutout.mjs`
copyFileSync(`${REPO}/src/lib/floorplanCutout.js`, copy)
appendFileSync(copy, '\nexport { clearSheetFrame, enclosedRegionLabels, findThinLineRooms, dilate, erode, fillHoles, keepLargestComponent }\n')
const mod = await import(copy)

const sheet = JSON.parse(readFileSync(`${DIR}/sheets/${name}.json`, 'utf8'))
const { width: W, height: H } = sheet
const rgba = new Uint8ClampedArray(readFileSync(`${DIR}/sheets/${name}.rgba`))
const count = W * H
const lines = new Uint8Array(count)
for (let i = 0; i < count; i++) {
  const p = i * 4
  const luminance = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2]
  if (luminance < 200) lines[i] = 1
}
const cleared = mod.clearSheetFrame(lines, W, H)
const { labels, count: labelCount } = mod.enclosedRegionLabels(cleared, W, H, new Int32Array(count))

const raw = (arr, suffix) => writeFileSync(`${DIR}/out/${name}_js_${suffix}`, Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength))
raw(lines, 'lines.mask')
raw(cleared, 'lines_cleared.mask')
raw(labels, 'labels.i32')
console.log(name, 'line pixels', lines.reduce((a, b) => a + b, 0), 'after frame clearing', cleared.reduce((a, b) => a + b, 0), 'enclosed areas', labelCount)
