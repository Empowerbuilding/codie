// Extra check: the rule for the inside of the thin-line rooms (hollowRooms in floorplanCutout.js).
//
//   node outline_test.mjs
//
// Small sheets are made here, pixel by pixel, so that the answer is known:
//   A  one filled room next to one room drawn with thin lines only (white paper inside)
//   B  one filled room next to a room with a pale fill and a room drawn with thin lines only
//   C  one filled room with an outline 1 px thick, and nothing else
// Every sheet is cut out three times: with the outline rule ('outline', the usual rule of the page from
// v1.2.13.7 to v1.2.13.18), with 'paper' (the usual rule again since v1.2.13.20, and what the page had
// before the outline rule) and with the copy of the module from before the outline rule existed
// (_floorplanCutout.before-outline.mjs, the file as it was at commit 900c810).
import { pathToFileURL } from 'node:url'

const NEW = '/home/node/.openclaw/workspace/repos/render-tool/src/lib/floorplanCutout.js'
const BEFORE = '/home/node/.openclaw/workspace/concept-card/rt-cutout-test/_floorplanCutout.before-outline.mjs'
const load = async (file) => import(pathToFileURL(file).href)
const current = await load(NEW)
const before = await load(BEFORE)

const W = 600
const H = 400
const WHITE = [255, 255, 255]
const PAPER_RULE_CREAM = [250, 247, 240] // what the paper rule makes of pure white paper

/** A white sheet. `paint(x, y)` returns the colour [r, g, b] of a pixel, or null for white. */
function sheet(paint) {
  const rgba = new Uint8ClampedArray(W * H * 4)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const colour = paint(x, y) || WHITE
      const p = (y * W + x) * 4
      rgba[p] = colour[0]
      rgba[p + 1] = colour[1]
      rgba[p + 2] = colour[2]
      rgba[p + 3] = 255
    }
  }
  return rgba
}
const inside = (x, y, x0, y0, x1, y1) => x >= x0 && x <= x1 && y >= y0 && y <= y1
/** Is the pixel on the edge of the rectangle, `width` px thick? */
const edge = (x, y, x0, y0, x1, y1, width) => inside(x, y, x0, y0, x1, y1) && !inside(x, y, x0 + width, y0 + width, x1 - width, y1 - width)

const FILLED = [150, 150, 230, 230] // the filled room: light grey, a black outline 2 px thick
const filledRoom = (x, y) => (edge(x, y, ...FILLED, 2) ? [0, 0, 0] : inside(x, y, ...FILLED) ? [225, 225, 225] : null)

/** The sheet of case A: the filled room, and next to it a room drawn with a black line 1 px thick, with a black label. */
const sheetA = () => sheet((x, y) => {
  if (filledRoom(x, y)) return filledRoom(x, y)
  if (edge(x, y, 230, 150, 330, 230, 1)) return [0, 0, 0] // the thin-line room
  if (inside(x, y, 280, 188, 282, 190)) return [0, 0, 0] // its label: a black block of 3 x 3 px
  return null
})

/** The sheet of case B: the filled room, a room with a pale fill (and its label), and a room drawn with thin lines only. */
const PALE = [250, 248, 230] // a pale yellow fill: light, but with a clear colour in it
const sheetB = () => sheet((x, y) => {
  if (filledRoom(x, y)) return filledRoom(x, y)
  if (edge(x, y, 230, 150, 330, 230, 1)) return [0, 0, 0] // the wall of the pale room
  if (inside(x, y, 230, 150, 330, 230)) return inside(x, y, 280, 188, 282, 190) ? [0, 0, 0] : PALE // the pale room with a black label
  if (edge(x, y, 330, 150, 430, 230, 1)) return [0, 0, 0] // the room drawn with thin lines only
  return null
})

/** The pixel of a cut-out at a pixel of the sheet, as [r, g, b, a]; null when the cut-out does not reach that far. */
function pixelOf(result, sheetWidth, x, y) {
  const cx = x - result.bbox.x
  const cy = y - result.bbox.y
  if (cx < 0 || cy < 0 || cx >= result.width || cy >= result.height) return null
  const o = (cy * result.width + cx) * 4
  return [result.rgba[o], result.rgba[o + 1], result.rgba[o + 2], result.rgba[o + 3]]
}
const same = (a, b) => a === null || b === null ? a === b : a.every((value, i) => value === b[i])
const samePicture = (a, b) => a.width === b.width && a.height === b.height && a.rgba.length === b.rgba.length && a.rgba.every((value, i) => value === b.rgba[i])

/** The transparent pixels of a cut-out that cannot reach the border of the cut-out: what the QA count would be without its exception. */
function enclosedTransparent(result) {
  const { width, height, rgba } = result
  const state = new Uint8Array(width * height) // 1 = opaque, 0 = transparent, 2 = transparent and connected to the border
  for (let i = 0; i < state.length; i++) state[i] = rgba[i * 4 + 3] === 255 ? 1 : 0
  const queue = []
  const seed = (i) => { if (state[i] === 0) { state[i] = 2; queue.push(i) } }
  for (let x = 0; x < width; x++) { seed(x); seed((height - 1) * width + x) }
  for (let y = 0; y < height; y++) { seed(y * width); seed(y * width + width - 1) }
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head]
    const x = i % width
    if (x > 0) seed(i - 1)
    if (x < width - 1) seed(i + 1)
    if (i >= width) seed(i - width)
    if (i < (height - 1) * width) seed(i + width)
  }
  let enclosed = 0
  for (let i = 0; i < state.length; i++) if (state[i] === 0) enclosed++
  return enclosed
}

let failures = 0
const check = (name, ok, detail = '') => {
  if (!ok) failures++
  console.log(`  ${ok ? 'ok      ' : 'FAILED  '} ${name}${ok ? '' : `   (${detail})`}`)
}
const text = (pixel) => (pixel === null ? 'outside the cut-out' : `rgba(${pixel.join(', ')})`)

/** Do two cut-outs agree on every pixel of the sheet where the footprint mask is 0 (the rim and everything around it)? */
function sameOutsideFootprint(a, b, footprint) {
  for (let i = 0; i < footprint.length; i++) {
    if (footprint[i]) continue
    const x = i % W
    const y = (i - x) / W
    if (!same(pixelOf(a, W, x, y), pixelOf(b, W, x, y))) return false
  }
  return true
}

console.log('A. One filled room next to one room drawn with thin lines only')
const a = sheetA()
const freshA = sheetA() // the same sheet again, to see that the cut-out leaves its input alone
const usualA = current.runFloorplanCutout(a, W, H, { hollowRooms: 'outline' }) // the outline rule, asked for on purpose
const paperA = current.runFloorplanCutout(a, W, H, { hollowRooms: 'paper' })
const beforeA = before.runFloorplanCutout(a, W, H)
check('the sheet was not changed by the cut-out', a.every((value, i) => value === freshA[i]))


// The inside of the thin-line room, a good piece away from its lines and its label
let transparent = 0
let notTransparent = []
for (let y = 160; y <= 220; y++) {
  for (let x = 240; x <= 320; x++) {
    if (inside(x, y, 278, 186, 284, 192)) continue // around the label
    const pixel = pixelOf(usualA, W, x, y)
    if (pixel && pixel[3] === 0) transparent++
    else notTransparent.push(`${x},${y}: ${text(pixel)}`)
  }
}
check('with the outline rule the inside of the thin-line room is fully transparent', notTransparent.length === 0, `${notTransparent.length} pixels are not, for example ${notTransparent.slice(0, 3).join('; ')}`)
check('   and it is a real room: thousands of pixels', transparent > 4000, String(transparent))
check('   its lines are white and opaque: the right line (x 330), the top line (y 150), the bottom line (y 230)',
  same(pixelOf(usualA, W, 330, 200), [255, 255, 255, 255]) && same(pixelOf(usualA, W, 300, 150), [255, 255, 255, 255]) && same(pixelOf(usualA, W, 300, 230), [255, 255, 255, 255]),
  `${text(pixelOf(usualA, W, 330, 200))}, ${text(pixelOf(usualA, W, 300, 150))}, ${text(pixelOf(usualA, W, 300, 230))}`)
check('   the paper next to a line is white too, 1 px wide: just inside the right line and just inside the top line',
  same(pixelOf(usualA, W, 329, 200), [255, 255, 255, 255]) && same(pixelOf(usualA, W, 300, 151), [255, 255, 255, 255]),
  `${text(pixelOf(usualA, W, 329, 200))}, ${text(pixelOf(usualA, W, 300, 151))}`)
check('   but no further: 2 px inside the right line the paper is transparent again',
  same(pixelOf(usualA, W, 328, 200), [0, 0, 0, 0]), text(pixelOf(usualA, W, 328, 200)))
check('   its label is white and opaque, with a white edge of 1 px around it',
  same(pixelOf(usualA, W, 281, 189), [255, 255, 255, 255]) && same(pixelOf(usualA, W, 279, 189), [255, 255, 255, 255]) && same(pixelOf(usualA, W, 283, 189), [255, 255, 255, 255])
  && same(pixelOf(usualA, W, 281, 187), [255, 255, 255, 255]) && same(pixelOf(usualA, W, 281, 191), [255, 255, 255, 255]),
  `${text(pixelOf(usualA, W, 281, 189))}, ${text(pixelOf(usualA, W, 279, 189))}, ${text(pixelOf(usualA, W, 281, 187))}`)
check('   and the paper around that edge is transparent', same(pixelOf(usualA, W, 278, 189), [0, 0, 0, 0]), text(pixelOf(usualA, W, 278, 189)))

// The filled room keeps every pixel of the sheet
const filledChanged = []
for (let y = FILLED[1]; y <= FILLED[3]; y++) {
  for (let x = FILLED[0]; x <= FILLED[2]; x++) {
    const p = (y * W + x) * 4
    if (!same(pixelOf(usualA, W, x, y), [a[p], a[p + 1], a[p + 2], 255])) filledChanged.push(`${x},${y}`)
  }
}
check('the filled room is unchanged: its grey fill and its black outline are the pixels of the sheet', filledChanged.length === 0, `${filledChanged.length} pixels changed, for example ${filledChanged.slice(0, 3).join(', ')}`)
check('   for example the middle of the fill', same(pixelOf(usualA, W, 190, 190), [225, 225, 225, 255]), text(pixelOf(usualA, W, 190, 190)))
check('   and the outline it shares with the thin-line room is still black', same(pixelOf(usualA, W, 230, 190), [0, 0, 0, 255]) && same(pixelOf(usualA, W, 229, 190), [0, 0, 0, 255]),
  `${text(pixelOf(usualA, W, 230, 190))}, ${text(pixelOf(usualA, W, 229, 190))}`)

// The rim and everything outside the footprint
check('the rim and everything outside the footprint are as with the paper rule', sameOutsideFootprint(usualA, paperA, usualA.footprint))
check('the footprint and the other masks are the same with both rules', samePicture({ rgba: usualA.footprint }, { rgba: paperA.footprint }) && samePicture({ rgba: usualA.solid }, { rgba: paperA.solid }) && usualA.width === paperA.width && usualA.height === paperA.height)

// The QA count
check('the inside of the thin-line room is enclosed by opaque pixels (so the old count would have called it a hole)', enclosedTransparent(usualA) > 5000, String(enclosedTransparent(usualA)))
check('but the QA count of enclosed transparent spots is 0 with the outline rule', usualA.stats.holes === 0, String(usualA.stats.holes))

console.log('   With the paper rule the result is as before')
check('the inside of the thin-line room keeps its paper: cream, opaque', same(pixelOf(paperA, W, 300, 200), [...PAPER_RULE_CREAM, 255]), text(pixelOf(paperA, W, 300, 200)))
check('   its lines are the black of the sheet', same(pixelOf(paperA, W, 330, 200), [0, 0, 0, 255]), text(pixelOf(paperA, W, 330, 200)))
check('the cut-out is pixel for pixel the one the module made before the rule existed', samePicture(paperA, beforeA) && paperA.stats.holes === beforeA.stats.holes)
check('the cut-out is of the same size as before', usualA.width === beforeA.width && usualA.height === beforeA.height, `${usualA.width}x${usualA.height} vs ${beforeA.width}x${beforeA.height}`)

console.log('   The paper rule is used when the setting is missing or not one of the two rules (since v1.2.13.20)')
const noSettingA = current.runFloorplanCutout(a, W, H)
const unknownA = current.runFloorplanCutout(a, W, H, { hollowRooms: 'Paper' })
check('"Paper" (wrong case) gives the usual rule', samePicture(unknownA, noSettingA))
check('no setting gives the same as the paper rule', samePicture(noSettingA, paperA))
check('so the inside of the thin-line room keeps its paper when nothing is asked for', same(pixelOf(noSettingA, W, 328, 200), [...PAPER_RULE_CREAM, 255]), text(pixelOf(noSettingA, W, 328, 200)))
check('and the outline rule, asked for on purpose, is not the same as no setting', !samePicture(current.runFloorplanCutout(a, W, H, { hollowRooms: 'outline' }), noSettingA))

console.log('B. A room with a pale fill is a room with furniture: it stays as it is, the room next to it becomes an outline')
const b = sheetB()
const usualB = current.runFloorplanCutout(b, W, H, { hollowRooms: 'outline' }) // the outline rule, asked for on purpose
const paperB = current.runFloorplanCutout(b, W, H, { hollowRooms: 'paper' })
const beforeB = before.runFloorplanCutout(b, W, H)
check('with the paper rule the cut-out is pixel for pixel the one the module made before the rule existed', samePicture(paperB, beforeB) && paperB.stats.holes === beforeB.stats.holes)
let paleChanged = []
for (let y = 150; y <= 230; y++) {
  for (let x = 230; x <= 330; x++) {
    const p = (y * W + x) * 4
    if (!same(pixelOf(usualB, W, x, y), [b[p], b[p + 1], b[p + 2], 255])) paleChanged.push(`${x},${y}: ${text(pixelOf(usualB, W, x, y))}`)
  }
}
check('with the outline rule the pale room keeps every pixel of the sheet: its fill, its wall and its label', paleChanged.length === 0, `${paleChanged.length} pixels changed, for example ${paleChanged.slice(0, 3).join('; ')}`)
check('   for example its fill', same(pixelOf(usualB, W, 300, 200), [...PALE, 255]), text(pixelOf(usualB, W, 300, 200)))
check('   its wall', same(pixelOf(usualB, W, 230, 200), [0, 0, 0, 255]), text(pixelOf(usualB, W, 230, 200)))
check('   and its label', same(pixelOf(usualB, W, 281, 189), [0, 0, 0, 255]), text(pixelOf(usualB, W, 281, 189)))
check('the room drawn with thin lines only next to it is an outline: its inside is transparent', same(pixelOf(usualB, W, 400, 200), [0, 0, 0, 0]), text(pixelOf(usualB, W, 400, 200)))
check('   and its line on the far side is white', same(pixelOf(usualB, W, 430, 200), [255, 255, 255, 255]), text(pixelOf(usualB, W, 430, 200)))
check('   the wall it shares with the pale room stays as it is, like the pale room', same(pixelOf(usualB, W, 330, 200), [0, 0, 0, 255]), text(pixelOf(usualB, W, 330, 200)))
check('the rim and everything outside the footprint are as with the paper rule', sameOutsideFootprint(usualB, paperB, usualB.footprint))
check('the QA count of enclosed transparent spots is 0', usualB.stats.holes === 0, String(usualB.stats.holes))

console.log('C. A filled room with a thin outline keeps its outline: the wall lines right around the solid part of the house are never made white')
// The outline is 1 px thick, so the opening step drops it and it is not part of the solid footprint.
// Only the outline and the paper right outside it are what step 5 adds; there is no room drawn with thin lines only.
const sheetC = () => sheet((x, y) => (edge(x, y, 150, 150, 230, 230, 1) ? [0, 0, 0] : inside(x, y, 150, 150, 230, 230) ? [225, 225, 225] : null))
const c = sheetC()
const usualC = current.runFloorplanCutout(c, W, H, { hollowRooms: 'outline' }) // the outline rule, asked for on purpose
const paperC = current.runFloorplanCutout(c, W, H, { hollowRooms: 'paper' })
check('with the paper rule the cut-out is pixel for pixel the one the module made before the rule existed', samePicture(paperC, before.runFloorplanCutout(c, W, H)))
let outlineChanged = []
for (let x = 150; x <= 230; x++) {
  for (const [px, py] of [[x, 150], [x, 230], [150, x], [230, x]]) {
    if (!same(pixelOf(usualC, W, px, py), [0, 0, 0, 255])) outlineChanged.push(`${px},${py}: ${text(pixelOf(usualC, W, px, py))}`)
  }
}
check('with the outline rule every pixel of the thin outline is still black', outlineChanged.length === 0, `${outlineChanged.length} pixels changed, for example ${outlineChanged.slice(0, 3).join('; ')}`)
check('   and the fill of the room is unchanged', same(pixelOf(usualC, W, 190, 190), [225, 225, 225, 255]), text(pixelOf(usualC, W, 190, 190)))
check('the paper outside the outline, which the cut-out keeps a little of, is transparent with the outline rule', same(pixelOf(usualC, W, 190, 149), [0, 0, 0, 0]), text(pixelOf(usualC, W, 190, 149)))
check('   and cream with the paper rule', same(pixelOf(paperC, W, 190, 149), [...PAPER_RULE_CREAM, 255]), text(pixelOf(paperC, W, 190, 149)))
check('the QA count of enclosed transparent spots is 0', usualC.stats.holes === 0, String(usualC.stats.holes))

console.log(failures === 0 ? 'OUTLINE RULE OK' : `${failures} check(s) FAILED`)
process.exit(failures === 0 ? 0 : 1)
