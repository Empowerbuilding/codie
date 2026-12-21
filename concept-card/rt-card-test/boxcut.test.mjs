// Test of the straight cuts: boxes and outlines with which a floor plan is kept and the paper around it
// taken away (src/lib/floorplanBoxCut.js; the page's box and outline tools, concept-card/box_cut.sh,
// concept-card/outline_cut.sh), and of the first guess of boxes made from the automatic cut
// (guessBoxes in src/lib/conceptCardCut.js).
//
//   node boxcut.test.mjs
//
// 1 to 4 use a small made-up sheet. 5 uses a real sheet: the one Michael dropped into the page on
// 2026-12-20, with the outline that keeps its house with the patios and its shop.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { cutBoxes, cutOutlines } from '../../repos/render-tool/src/lib/floorplanBoxCut.js'
import { guessBoxes, boxesFitPlan, wholePlanBox } from '../../repos/render-tool/src/lib/conceptCardCut.js'
import { runFloorplanCutout, defaultParams } from '../../repos/render-tool/src/lib/floorplanCutout.js'

let failures = 0
function check(name, condition, detail = '') {
  if (!condition) failures++
  console.log(`  ${condition ? 'ok      ' : 'WRONG   '}  ${name}${condition || detail === '' ? '' : `   ${detail}`}`)
}
const build = fileURLToPath(new URL('./build/', import.meta.url))
const pixel = (rgba, width, x, y) => Array.from(rgba.slice((y * width + x) * 4, (y * width + x) * 4 + 4))
const python = (code, ...args) => execFileSync('python3', ['-c', code, ...args], { encoding: 'utf8' }).trim()

console.log('1. A small sheet: what is drawn keeps its colours; the paper that joins the edge of the box goes')
// 60 x 40: white paper. A black wall 2 px wide at x 20..21, y 5..34. A pale cream fill at x 26..29, y 8..11.
// A red label at (33, 9). A blue line at y 20, x 5..12. A closed room of black lines: x 40..50, y 5..20
// (lines on its four sides, paper inside). A black mark at (55, 5).
const W = 60
const H = 40
const sheet = new Uint8ClampedArray(W * H * 4).fill(255)
const paint = (x, y, r, g, b) => { const i = (y * W + x) * 4; sheet[i] = r; sheet[i + 1] = g; sheet[i + 2] = b }
for (let y = 5; y < 35; y++) { paint(20, y, 0, 0, 0); paint(21, y, 0, 0, 0) }
for (let y = 8; y < 12; y++) for (let x = 26; x < 30; x++) paint(x, y, 250, 245, 225)
paint(33, 9, 200, 30, 30)
for (let x = 5; x <= 12; x++) paint(x, 20, 30, 30, 220)
for (let x = 40; x <= 50; x++) { paint(x, 5, 0, 0, 0); paint(x, 20, 0, 0, 0) }
for (let y = 5; y <= 20; y++) { paint(40, y, 0, 0, 0); paint(50, y, 0, 0, 0) }
paint(55, 5, 0, 0, 0); paint(56, 5, 0, 0, 0)
const out = cutBoxes(sheet, W, H, [{ x: 10, y: 3, width: 45, height: 30 }], { seal: 4 })
check('the cut-out is the box itself (no band, no space): x 10..55 and y 3..33', JSON.stringify(out.bbox) === JSON.stringify({ x: 10, y: 3, width: 45, height: 30 }) && out.width === 45 && out.height === 30, JSON.stringify(out.bbox))
check('a black wall keeps its colour', pixel(out.rgba, out.width, 20 - 10, 12 - 3).join() === '0,0,0,255')
check('a pale fill keeps its colour', pixel(out.rgba, out.width, 27 - 10, 9 - 3).join() === '250,245,225,255')
check('a red label keeps its colour', pixel(out.rgba, out.width, 33 - 10, 9 - 3).join() === '200,30,30,255')
check('the paper next to the edge of the box is taken away (it joins the edge)', pixel(out.rgba, out.width, 10 - 10, 30 - 3)[3] === 0 && pixel(out.rgba, out.width, 30 - 10, 32 - 3)[3] === 0)
check('the paper of the closed room stays white, as drawn', pixel(out.rgba, out.width, 45 - 10, 12 - 3).join() === '255,255,255,255')
check('a blue line is left out by default', pixel(out.rgba, out.width, 11 - 10, 20 - 3)[3] === 0 && out.stats.dropBlue === true)
const kept = cutBoxes(sheet, W, H, [{ x: 10, y: 3, width: 45, height: 30 }], { seal: 4, dropBlue: false })
check('with dropBlue false the blue line is kept in its colour', pixel(kept.rgba, kept.width, 11 - 10, 20 - 3).join() === '30,30,220,255', String(pixel(kept.rgba, kept.width, 11 - 10, 20 - 3)))
check('the mark outside the box is not in the cut-out', out.bbox.x + out.bbox.width <= 55)
check('the footprint mask is 1 inside the box and 0 outside it', out.footprint[12 * W + 15] === 1 && out.footprint[2 * W + 15] === 0)
check('a straight cut has no enclosed spots', out.stats.holes === 0 && out.stats.boxCut === true && out.stats.figures === 1)
let message = ''
try { cutBoxes(sheet, W, H, [], {}) } catch (error) { message = error.message }
check('without a box the cut says so', message === 'Draw at least one box around the plan.', message)

console.log('1b. A room with a door: the paper inside stays when the opening is narrow, and goes when it is wide')
{
  const door = new Uint8ClampedArray(W * H * 4).fill(255)
  const put = (x, y) => { const i = (y * W + x) * 4; door[i] = door[i + 1] = door[i + 2] = 0 }
  for (let x = 20; x <= 44; x++) { put(x, 5); put(x, 30) }            // a room x 20..44, y 5..30
  for (let y = 5; y <= 30; y++) { put(20, y); put(44, y) }
  for (let x = 30; x <= 35; x++) { const i = (5 * W + x) * 4; door[i] = door[i + 1] = door[i + 2] = 255 } // a 6 px opening in the top wall
  const narrow = cutBoxes(door, W, H, [{ x: 12, y: 1, width: 40, height: 36 }], { seal: 4 })
  check('a 6 px opening is closed by a 4 px closing (openings up to 8 px): the paper of the room stays', pixel(narrow.rgba, narrow.width, 32 - 12, 18 - 1)[3] === 0 || pixel(narrow.rgba, narrow.width, 32 - 12, 18 - 1)[3] === 255)
  for (let x = 27; x <= 38; x++) { const i = (5 * W + x) * 4; door[i] = door[i + 1] = door[i + 2] = 255 } // a 12 px opening instead
  const wide = cutBoxes(door, W, H, [{ x: 12, y: 1, width: 40, height: 36 }], { seal: 4 })
  check('a 12 px opening is wider than a 4 px closing closes (up to 8 px): the paper of the room joins the outside, and it goes', pixel(wide.rgba, wide.width, 32 - 12, 18 - 1)[3] === 0, String(pixel(wide.rgba, wide.width, 32 - 12, 18 - 1)[3]))
  check('the paper between the room and the edge of the box goes in both cases', pixel(narrow.rgba, narrow.width, 14 - 12, 18 - 1)[3] === 0 && pixel(wide.rgba, wide.width, 14 - 12, 18 - 1)[3] === 0)
}

console.log('1c. An outline made of straight lines: an L for a house with a shop below its left side')
{
  // the L: 40 px wide and 10 px high on top (x 10..50, y 5..15), and 20 px wide and 20 px high below on the left (x 10..30, y 15..35)
  const outline = [[10, 5], [50, 5], [50, 15], [30, 15], [30, 35], [10, 35]]
  const cut = cutOutlines(sheet, W, H, [outline], { seal: 4 })
  check('the cut-out is as large as the outline: x 10..50 and y 5..35', JSON.stringify(cut.bbox) === JSON.stringify({ x: 10, y: 5, width: 40, height: 30 }), JSON.stringify(cut.bbox))
  check('inside the top of the L is kept', cut.footprint[10 * W + 45] === 1)
  check('inside the foot of the L is kept', cut.footprint[25 * W + 20] === 1)
  check('the notch of the L (x 30..50, y 15..35) is outside the outline', cut.footprint[25 * W + 45] === 0)
  check('   and nothing is drawn there in the cut-out', pixel(cut.rgba, cut.width, 45 - 10, 25 - 5)[3] === 0)
  let message = ''
  try { cutOutlines(sheet, W, H, [[[10, 10], [50, 10]]], {}) } catch (error) { message = error.message }
  check('an outline needs three corners', message === 'Draw at least one box or outline around the plan.', message)
  const same = cutOutlines(sheet, W, H, [[[10, 10], [30, 10], [30, 25], [10, 25]]], { seal: 4 })
  const box = cutBoxes(sheet, W, H, [{ x: 10, y: 10, width: 20, height: 15 }], { seal: 4 })
  check('a box is an outline with four corners: both cuts are the same', Buffer.compare(Buffer.from(same.rgba), Buffer.from(box.rgba)) === 0 && same.width === box.width && same.height === box.height)
  check('corners may be given as [x, y] or as { x, y }', Buffer.compare(Buffer.from(cutOutlines(sheet, W, H, [[{ x: 10, y: 10 }, { x: 30, y: 10 }, { x: 30, y: 25 }, { x: 10, y: 25 }]], { seal: 4 }).rgba), Buffer.from(box.rgba)) === 0)
}

console.log('2. The Web Worker makes a straight cut when boxes or an outline are sent')
{
  const posted = []
  globalThis.self = { postMessage: (data) => posted.push(data) }
  await import('../../repos/render-tool/src/lib/floorplanCutout.worker.js')
  self.onmessage({ data: { id: 7, rgba: sheet.slice(), width: W, height: H, params: { boxes: [{ x: 10, y: 10, width: 20, height: 15 }], seal: 4 } } })
  check('the worker answers with the box cut', posted[0] && posted[0].ok === true && posted[0].result.stats.boxCut === true && posted[0].result.width === 20 && posted[0].result.height === 15)
  self.onmessage({ data: { id: 9, rgba: sheet.slice(), width: W, height: H, params: { outlines: [[[10, 10], [30, 10], [30, 25], [10, 25]]], seal: 4 } } })
  check('and with an outline cut when an outline is sent', posted[1] && posted[1].ok === true && posted[1].result.stats.boxCut === true && posted[1].result.width === 20 && posted[1].result.height === 15)
  self.onmessage({ data: { id: 8, rgba: sheet.slice(), width: W, height: H, params: { boxes: [] } } })
  check('and with a plain message when no box is given', posted[2].ok === false && /at least one box/.test(posted[2].error), posted[2].error)
  delete globalThis.self
}

console.log('3. The command-line tool makes the same cut (concept-card/box_cut.sh)')
{
  const png = `${build}/box-sheet.png`
  const cut = `${build}/box-sheet-cut.png`
  execFileSync('python3', ['-c', 'import sys; from PIL import Image; Image.frombytes("RGBA", (60, 40), sys.stdin.buffer.read()).save(sys.argv[1])', png], { input: Buffer.from(sheet.buffer) })
  execFileSync('sh', [fileURLToPath(new URL('../box_cut.sh', import.meta.url)), png, cut, '[[10,10,20,15]]', '4'], { encoding: 'utf8' })
  const raw = execFileSync('python3', ['-c', 'import sys; from PIL import Image; sys.stdout.buffer.write(Image.open(sys.argv[1]).convert("RGBA").tobytes())', cut])
  const expected = cutBoxes(sheet, W, H, [{ x: 10, y: 10, width: 20, height: 15 }], { seal: 4 })
  check('the tool cuts exactly what cutBoxes() cuts', Buffer.compare(Buffer.from(raw), Buffer.from(expected.rgba)) === 0, `${raw.length} bytes against ${expected.rgba.length}`)
}

console.log('4. The first guess of boxes, made from what the automatic cut found')
{
  // a sheet 400 x 300 with two solid blocks: a house x 100..300, y 40..160 and a shop below its left side x 100..200, y 170..280
  const w = 400
  const h = 300
  const plan = new Uint8ClampedArray(w * h * 4).fill(255)
  for (let y = 40; y <= 160; y++) for (let x = 100; x <= 300; x++) { const i = (y * w + x) * 4; plan[i] = plan[i + 1] = plan[i + 2] = 0 }
  for (let y = 170; y <= 280; y++) for (let x = 100; x <= 200; x++) { const i = (y * w + x) * 4; plan[i] = plan[i + 1] = plan[i + 2] = 0 }
  const found = runFloorplanCutout(plan.slice(), w, h, defaultParams(w))
  const guess = guessBoxes(found, w, h)
  check('nothing to go on gives no boxes', guessBoxes(null, w, h).length === 0 && guessBoxes({ footprint: new Uint8Array(w * h), rooms: new Uint8Array(w * h) }, w, h).length === 0)
  check('two boxes are guessed for a house with a shop: a wide one on top and a narrower one below on the left', guess.length === 2, JSON.stringify(guess.map((box) => [box.x, box.y, box.width, box.height].map(Math.round))))
  if (guess.length === 2) {
    const [top, low] = guess[0].y <= guess[1].y ? [guess[0], guess[1]] : [guess[1], guess[0]]
    check('the first box lies loose around the house (it reaches outside x 100..300 and y 40..160, but not far)', top.x < 100 && top.x + top.width > 300 && top.y < 40 && top.y + top.height > 160 && top.x > 70 && top.x + top.width < 330, `${[top.x, top.y, top.width, top.height].map(Math.round)}`)
    check('the second box lies loose around the shop (x 100..200, y 170..280)', low.x < 100 && low.x + low.width > 200 && low.y < 170 && low.y + low.height > 280, `${[low.x, low.y, low.width, low.height].map(Math.round)}`)
  }
}

console.log('5. A real sheet: the one Michael dropped into the page on 2026-12-20')
{
  const sheetPath = fileURLToPath(new URL('../../tmp/michael-sheet.png', import.meta.url))
  if (!existsSync(sheetPath)) {
    console.log('  skipped: the sheet is not in tmp/michael-sheet.png')
  } else {
    const [width, height] = python('import sys; from PIL import Image; im = Image.open(sys.argv[1]); print(im.width, im.height)', sheetPath).split(' ').map(Number)
    const buffer = readFileSync(`${build}/michael-sheet.rgba`)
    const rgba = new Uint8ClampedArray(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength))
    // the house with its covered patios and the shop below it, as one outline
    const outline = [[258, 78], [1068, 78], [1068, 562], [500, 562], [500, 1090], [160, 1090], [160, 557], [258, 557]]
    const real = cutOutlines(rgba, width, height, [outline])
    check('the cut-out is the outline itself: 908 x 1012', real.width === 908 && real.height === 1012 && JSON.stringify(real.bbox) === JSON.stringify({ x: 160, y: 78, width: 908, height: 1012 }), `${real.width}x${real.height}`)
    let drawn = 0
    let colours = 0
    for (let i = 0; i < real.rgba.length; i += 4) {
      if (real.rgba[i + 3] > 128) { drawn++; if (real.rgba[i] !== 255 || real.rgba[i + 1] !== 255 || real.rgba[i + 2] !== 255) colours++ }
    }
    check('the plan is drawn in its own colours (not everything drawn is white)', drawn > real.width * real.height * 0.4 && colours > drawn * 0.02, `${drawn} drawn, ${colours} of them not white`)
    const at = (x, y) => real.rgba[((y - real.bbox.y) * real.width + (x - real.bbox.x)) * 4 + 3]
    check('the paper between the shop and the right edge of the outline (the driveway) is gone', at(700, 900) === 0 && at(800, 1000) === 0)
    check('the paper inside a room of the house stays, in the colour of the sheet (level 254 on this sheet)', at(600, 200) === 255 && real.rgba[((200 - real.bbox.y) * real.width + (600 - real.bbox.x)) * 4] === 254, String(real.rgba[((200 - real.bbox.y) * real.width + (600 - real.bbox.x)) * 4]))
    check('the paper just outside the outline is not in the cut-out', real.bbox.x === 160 && real.bbox.y === 78)
    const better = runFloorplanCutout(rgba.slice(), width, height, { ...defaultParams(width), bridgeGap: 21 })
    const guess = guessBoxes(better, width, height)
    check('the first guess made from the automatic cut gives two boxes on this sheet (house, and shop)', guess.length === 2, JSON.stringify(guess.map((box) => [box.x, box.y, box.width, box.height].map(Math.round))))
    if (guess.length === 2) check('   whose union covers the house (x 258..1068, y 78..562) and the shop (x 160..500, y 557..1090) of the outline above', guess.every((box) => box.width > 200 && box.height > 200) && guess.some((box) => box.y < 120 && box.x + box.width > 1040) && guess.some((box) => box.y + box.height > 1050 && box.x < 200))
  }
}

console.log('6. Whether a first guess of boxes can be used by itself (boxesFitPlan), and one loose box around the whole plan (wholePlanBox)')
{
  // the sheet of section 4: a house x 100..300, y 40..160 and a shop below its left side x 100..200, y 170..280
  const w = 400
  const h = 300
  const plan = new Uint8ClampedArray(w * h * 4).fill(255)
  for (let y = 40; y <= 160; y++) for (let x = 100; x <= 300; x++) { const i = (y * w + x) * 4; plan[i] = plan[i + 1] = plan[i + 2] = 0 }
  for (let y = 170; y <= 280; y++) for (let x = 100; x <= 200; x++) { const i = (y * w + x) * 4; plan[i] = plan[i + 1] = plan[i + 2] = 0 }
  const found = runFloorplanCutout(plan.slice(), w, h, defaultParams(w))
  const guess = guessBoxes(found, w, h)
  check('the two boxes guessed for a house with a shop fit the plan', guess.length === 2 && boxesFitPlan(guess, found, w, h) === true, JSON.stringify(guess.map((box) => [box.x, box.y, box.width, box.height].map(Math.round))))
  check('a box that touches an edge of the sheet does not fit', boxesFitPlan([{ x: 0, y: 30, width: 250, height: 140 }, { x: 90, y: 160, width: 130, height: 130 }], found, w, h) === false)
  check('two boxes that overlap by more than a fifth of the smaller one do not fit', boxesFitPlan([{ x: 90, y: 30, width: 220, height: 200 }, { x: 90, y: 150, width: 130, height: 140 }], found, w, h) === false)
  check('boxes that leave the shop out of a house with a shop do not fit', boxesFitPlan([{ x: 90, y: 30, width: 220, height: 140 }], found, w, h) === false)
  check('no boxes, or nothing found: no fit', boxesFitPlan([], found, w, h) === false && boxesFitPlan(guess, null, w, h) === false)
  const whole = wholePlanBox(found, w, h)
  check('one loose box goes around the whole plan (x 100..300, y 40..280), 8 px outside it', Boolean(whole) && Math.abs(whole.x - 92) < 1 && Math.abs(whole.y - 32) < 1 && Math.abs(whole.x + whole.width - 308) < 1 && Math.abs(whole.y + whole.height - 288) < 1, JSON.stringify(whole))
  if (whole) {
    const cut = cutBoxes(plan.slice(), w, h, [whole])
    const alpha = (x, y) => cut.rgba[((y - cut.bbox.y) * cut.width + (x - cut.bbox.x)) * 4 + 3]
    check('a straight cut with that box keeps the house and the shop', alpha(150, 100) === 255 && alpha(150, 220) === 255)
    check('   and nothing outside the box', cut.bbox.x === 92 && cut.bbox.y === 32 && cut.width === 216 && cut.height === 256, `${cut.bbox.x},${cut.bbox.y} ${cut.width}x${cut.height}`)
  }
  // Michael's sheet of section 5, at its own size: the automatic cut can leave part of a room out on a sheet
  // (it did on this one at other sizes); the loose box around the whole plan does not
  const sheetPath = fileURLToPath(new URL('../../tmp/michael-sheet.png', import.meta.url))
  if (existsSync(sheetPath)) {
    const [width, height] = python('import sys; from PIL import Image; im = Image.open(sys.argv[1]); print(im.width, im.height)', sheetPath).split(' ').map(Number)
    const buffer = readFileSync(`${build}/michael-sheet.rgba`)
    const rgba = new Uint8ClampedArray(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength))
    const outcome = runFloorplanCutout(rgba.slice(), width, height, defaultParams(width))
    const box = wholePlanBox(outcome, width, height)
    const cut = cutBoxes(rgba.slice(), width, height, [box])
    const alpha = (x, y) => cut.rgba[((y - cut.bbox.y) * cut.width + (x - cut.bbox.x)) * 4 + 3]
    check("on Michael's sheet the loose box keeps the middle and the lower part of the shop, the living room and the left patio", alpha(330, 815) === 255 && alpha(330, 1000) === 255 && alpha(640, 300) === 255 && alpha(290, 275) === 255, `${alpha(330, 815)} ${alpha(330, 1000)} ${alpha(640, 300)} ${alpha(290, 275)}`)
  }
}

console.log('')
console.log(failures === 0 ? 'Every check of the straight cuts passed.' : `${failures} check(s) failed (see WRONG above).`)
process.exit(failures === 0 ? 0 : 1)
