// Test of the background removal of a floor plan sheet (src/lib/floorplanKnockout.js), the default tool of the
// concept card page since v1.2.13.22 (Michael, 2026-12-21).
//
//   node knockout.test.mjs
//
// 1 uses a small made-up sheet with a known answer. 2 compares the module with the Python reference
// (plan_knockout_ref.py) on real sheets. 3 runs a large sheet, which the module makes smaller first.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { knockoutPlan, knockoutDefaults, planMask } from '../../repos/render-tool/src/lib/floorplanKnockout.js'

let failures = 0
function check(name, condition, detail = '') {
  if (!condition) failures++
  console.log(`  ${condition ? 'ok      ' : 'WRONG   '}  ${name}${condition || detail === '' ? '' : `   ${detail}`}`)
}
const here = fileURLToPath(new URL('./', import.meta.url))
const build = `${here}build/`
mkdirSync(build, { recursive: true })
const workspace = fileURLToPath(new URL('../../', import.meta.url))
const python = (code, ...args) => execFileSync('python3', ['-c', code, ...args], { encoding: 'utf8' }).trim()

/** A PNG file as raw pixel data: { rgba, width, height }. */
function loadPng(path, tag) {
  const raw = `${build}${tag}.rgba`
  python('import sys\nfrom PIL import Image\nim = Image.open(sys.argv[1]).convert("RGBA")\nim.save(sys.argv[2].replace(".rgba", ".png"))\nopen(sys.argv[2], "wb").write(im.tobytes())\nprint(im.width, im.height)', path, raw)
  const [width, height] = readFileSync(`${build}${tag}.png`).length ? python('import sys\nfrom PIL import Image\nim = Image.open(sys.argv[1])\nprint(im.width, im.height)', `${build}${tag}.png`).split(' ').map(Number) : [0, 0]
  return { rgba: new Uint8ClampedArray(readFileSync(raw)), width, height }
}
const alpha = (plan, x, y) => plan.rgba[(y * plan.width + x) * 4 + 3]

console.log('1. A made-up sheet: a building with rooms, a porch drawn with dashed lines, and outside it a table, a key plan and text')
{
  const w = 600
  const h = 400
  const sheet = new Uint8ClampedArray(w * h * 4).fill(255)
  const paint = (x, y, r = 0, g = 0, b = 0) => { const i = (y * w + x) * 4; sheet[i] = r; sheet[i + 1] = g; sheet[i + 2] = b }
  // the building: walls 4 px thick around x 60..300, y 60..240, a wall in the middle, two room fills
  for (let x = 60; x <= 300; x++) for (let k = 0; k < 4; k++) { paint(x, 60 + k); paint(x, 236 + k) }
  for (let y = 60; y <= 240; y++) for (let k = 0; k < 4; k++) { paint(60 + k, y); paint(297 + k, y) }
  for (let y = 64; y <= 236; y++) for (let k = 0; k < 3; k++) paint(180 + k, y)
  for (let y = 70; y <= 230; y++) for (let x = 70; x <= 175; x++) paint(x, y, 252, 247, 215) // a cream room
  // a window in the top wall: a gap of 12 px filled with thin lines
  for (let x = 120; x <= 132; x++) for (let y = 60; y <= 63; y++) paint(x, y, 255, 255, 255)
  for (let x = 120; x <= 132; x++) paint(x, 61, 120, 120, 120)
  // a porch on the right: dashed lines (2 px drawn, 1 px gap) around x 305..400, y 100..200. The gaps are as
  // wide, compared with the sheet, as the dashes on real sheets, which are two to four times larger.
  for (let x = 305; x <= 400; x += 3) { paint(x, 100); paint(x + 1, 100); paint(x, 200); paint(x + 1, 200) }
  for (let y = 100; y <= 200; y += 3) { paint(400, y); paint(400, y + 1) }
  // outside: a table (lines and "text") at x 450..560, y 60..150, a key plan (a small rectangle with a line) at
  // x 330..430, y 280..340, and a line of "text" at y 30
  for (let x = 450; x <= 560; x++) { paint(x, 60); paint(x, 150) }
  for (let y = 60; y <= 150; y++) { paint(450, y); paint(560, y) }
  for (let y = 80; y <= 140; y += 20) for (let x = 460; x <= 540; x += 4) paint(x, y)
  for (let x = 330; x <= 430; x++) { paint(x, 280); paint(x, 340) }
  for (let y = 280; y <= 340; y++) { paint(330, y); paint(430, y); if (y % 6 === 0) paint(380, y) }
  for (let x = 60; x <= 200; x += 3) paint(x, 30)

  const plan = knockoutPlan(sheet, w, h)
  const bx = plan.bbox.x
  const by = plan.bbox.y // the cut-out starts here on the sheet
  const at = (x, y) => (x < bx || y < by || x >= bx + plan.width || y >= by + plan.height) ? 0 : alpha(plan, x - bx, y - by) // outside the cut-out: transparent
  check('the plan is found and cut out: smaller than the sheet', plan.width < w && plan.height < h, `${plan.width}x${plan.height} of ${w}x${h}`)
  check('the walls, the cream room and the paper of the other room are all opaque', at(100, 150) === 255 && at(150, 62) === 255 && at(250, 150) === 255 && at(124, 61) === 255)
  check('the porch drawn with dashed lines is kept whole, paper included', at(350, 150) === 255 && at(400, 150) === 255)
  check('the table, the key plan and the text outside are gone', at(500, 100) === 0 && at(505, 80) === 0 && at(380, 310) === 0 && at(100, 30) === 0)
  check('nothing inside the plan is transparent (the inside check counts 0)', plan.stats.holes === 0)
  check('the mask for the preview has the size of the sheet here (it is small enough)', plan.footprint.length === w * h && plan.footprintWidth === w && plan.footprintHeight === h)
  let holes = 0
  for (let y = 64; y < 236; y++) for (let x = 64; x < 297; x++) if (at(x, y) !== 255 && !(x >= 180 && x <= 182)) holes++
  check('every pixel between the walls is opaque', holes === 0, `${holes} transparent pixels between the walls`)
  check('the usual settings are in the middle of their ranges', JSON.stringify(knockoutDefaults()) === JSON.stringify({ gap: 4, edge: 12, soft: 2, walls: 2, stripes: 1 }))
  const noSpace = knockoutPlan(sheet, w, h, { edge: 0 })
  check('"Space around plan" 0 leaves only the 8 px the module always keeps', noSpace.bbox.width <= plan.bbox.width && Math.abs(noSpace.bbox.width - (plan.bbox.width - 2 * (Math.round(w * 0.012) - 8))) <= 2, `${noSpace.bbox.width} against ${plan.bbox.width}`)
  const hard = knockoutPlan(sheet, w, h, { soft: 0 })
  let soft = 0
  for (let i = 3; i < hard.rgba.length; i += 4) if (hard.rgba[i] > 0 && hard.rgba[i] < 255) soft++
  check('"Edge softness" 0 gives a hard edge: no half-transparent pixel, apart from the plan\'s own', soft === 0, `${soft} half-transparent pixels`)
  check('a blank sheet is refused with a plain message', (() => { try { knockoutPlan(new Uint8ClampedArray(w * h * 4).fill(255), w, h); return false } catch (error) { return /No floor plan was found/.test(error.message) } })())
}

console.log('2. Real sheets against the Python reference (the same steps in numpy): the transparency is the same pixel for pixel')
{
  const sheets = [
    ['michael sheet, white paper', `${workspace}tmp/michael-sheet.png`, 'michael'],
    ['apex sheet, stripes outside the plan', `${workspace}tmp/apex-sheet.png`, 'apex'],
  ]
  // the catalog page has a frame and a grey drawing area; it is 2700 px wide, so a copy 2200 px wide is used
  python('import sys\nfrom PIL import Image\nim = Image.open(sys.argv[1]).convert("RGB")\nim.resize((2200, round(im.height * 2200 / im.width)), Image.LANCZOS).save(sys.argv[2])', `${workspace}concept-card/rt-cutout-test/sheets/deubner.png`, `${build}deubner-2200.png`)
  sheets.push(['catalog page with a frame, a grey drawing area and a title block', `${build}deubner-2200.png`, 'catalog'])
  // A catalog page at its own size (2700 px, so it is not made smaller). When the page made its small copy of
  // single picked pixels (until v1.2.13.22), thin porch lines were lost on the way and this page came out
  // 1992 px wide instead of 2413 px.
  sheets.push(['catalog page at its own size, 2700 px wide', `${workspace}concept-card/rt-cutout-test/sheets/kitchen_l1.png`, 'kitchen'])
  for (const [label, path, tag] of sheets) {
    if (!existsSync(path)) {
      check(`${label}: the sheet is in ${path}`, false, 'file missing')
      continue
    }
    const { rgba, width, height } = loadPng(path, `${tag}-in`)
    const started = Date.now()
    const plan = knockoutPlan(rgba, width, height)
    const ms = Date.now() - started
    const reference = loadPng(python('import sys\nsys.path.insert(0, sys.argv[3])\nimport plan_knockout_ref as k\nfrom PIL import Image\nplan, info = k.knockout_plan(Image.open(sys.argv[1]).convert("RGB"))\nplan.save(sys.argv[2])\nprint(sys.argv[2])', path, `${build}${tag}-reference.png`, here), `${tag}-reference`)
    check(`${label}: same size as the reference (${plan.width}x${plan.height}), ${ms} ms`, plan.width === reference.width && plan.height === reference.height, `${plan.width}x${plan.height} against ${reference.width}x${reference.height}`)
    let alphaDiffers = 0
    let colourDiffers = 0
    let clear = 0
    for (let i = 0; i < plan.rgba.length; i += 4) {
      const a = plan.rgba[i + 3]
      if (a !== reference.rgba[i + 3]) alphaDiffers++
      else if (a > 0 && (plan.rgba[i] !== reference.rgba[i] || plan.rgba[i + 1] !== reference.rgba[i + 1] || plan.rgba[i + 2] !== reference.rgba[i + 2])) colourDiffers++
      if (a < 16) clear++
    }
    const pixels = plan.width * plan.height
    check('   the transparency is the same in every pixel', alphaDiffers === 0, `${alphaDiffers} of ${pixels} pixels differ`)
    check('   the colours are the same except for a rounding case at the edge', colourDiffers <= pixels * 0.001, `${colourDiffers} of ${pixels} pixels differ`)
    check('   the paper around the plan is transparent and the plan is opaque', clear / pixels > 0.15 && clear / pixels < 0.95, `${(clear / pixels * 100).toFixed(1)}% transparent`)
  }
}

console.log('3. A large sheet (5400 px wide): it is made smaller first, and the plan still comes out whole')
{
  const path = `${workspace}concept-card/rt-cutout-test/sheets/deubner_5400.png`
  if (!existsSync(path)) {
    check('the large sheet is in the test folder', false, 'file missing')
  } else {
    const { rgba, width, height } = loadPng(path, 'large-in')
    const started = Date.now()
    const plan = knockoutPlan(rgba, width, height)
    const ms = Date.now() - started
    let clear = 0
    for (let i = 3; i < plan.rgba.length; i += 4) if (plan.rgba[i] < 16) clear++
    const share = clear / (plan.width * plan.height)
    check('the cut-out is about 52% of the sheet wide and 91% tall (the plan without the title block, as the same page at 2700 px gives it)', Math.abs(plan.width / width - 0.52) < 0.04 && Math.abs(plan.height / height - 0.91) < 0.05, `${plan.width}x${plan.height} of ${width}x${height}`)
    check('about a third of the cut-out is transparent (the same page at 2700 px gives 36%)', share > 0.24 && share < 0.40, `${(share * 100).toFixed(1)}% transparent`)
    check('it takes under 12 seconds', ms < 12000, `${ms} ms`)
    check('the mask for the preview is the small copy: at most 2800 px on its longest side', Math.max(plan.footprintWidth, plan.footprintHeight) <= 2800, `${plan.footprintWidth}x${plan.footprintHeight}`)
    // The same page at 2700 px (not made smaller): the plan must come out the same, whatever size the sheet has
    const page = loadPng(`${workspace}concept-card/rt-cutout-test/sheets/deubner.png`, 'page-in')
    const small = knockoutPlan(page.rgba, page.width, page.height)
    let same = 0
    let total = 0
    for (let y = 0; y < small.height; y++) {
      const y0 = Math.floor(y * plan.height / small.height)
      const y1 = Math.max(y0 + 1, Math.floor((y + 1) * plan.height / small.height))
      for (let x = 0; x < small.width; x++) {
        const x0 = Math.floor(x * plan.width / small.width)
        const x1 = Math.max(x0 + 1, Math.floor((x + 1) * plan.width / small.width))
        let kept = 0
        let count = 0
        for (let by = y0; by < y1; by++) for (let bx = x0; bx < x1; bx++) { if (plan.rgba[(by * plan.width + bx) * 4 + 3] > 127) kept++; count++ }
        total++
        if (kept * 2 > count === small.rgba[(y * small.width + x) * 4 + 3] > 127) same++
      }
    }
    check('the plan is the same as on the 2700 px copy of the page (99% or more of the pixels kept the same way)', same / total >= 0.99, `${(same / total * 100).toFixed(2)}%`)
  }
}

console.log('4. A sheet that is already cut out: the background is transparent, as a browser hands a PNG over (black under the transparency) — v1.2.13.29')
{
  const w = 600
  const h = 400
  const sheet = new Uint8ClampedArray(w * h * 4).fill(255)
  const paint = (x, y, r = 0, g = 0, b = 0) => { const i = (y * w + x) * 4; sheet[i] = r; sheet[i + 1] = g; sheet[i + 2] = b }
  // a building with walls 4 px thick around x 60..300, y 60..240, a wall in the middle, a cream room on the
  // left and a light grey room (a garage) on the right
  for (let x = 60; x <= 300; x++) for (let k = 0; k < 4; k++) { paint(x, 60 + k); paint(x, 236 + k) }
  for (let y = 60; y <= 240; y++) for (let k = 0; k < 4; k++) { paint(60 + k, y); paint(297 + k, y) }
  for (let y = 64; y <= 236; y++) for (let k = 0; k < 3; k++) paint(180 + k, y)
  for (let y = 70; y <= 230; y++) for (let x = 70; x <= 175; x++) paint(x, y, 252, 247, 215)
  for (let y = 70; y <= 230; y++) for (let x = 186; x <= 293; x++) paint(x, y, 240, 240, 240)
  // a porch on the right: dashed lines around x 305..400, y 100..200
  for (let x = 305; x <= 400; x += 3) { paint(x, 100); paint(x + 1, 100); paint(x, 200); paint(x + 1, 200) }
  for (let y = 100; y <= 200; y += 3) { paint(400, y); paint(400, y + 1) }
  // a table outside the plan, at x 450..560, y 60..150
  for (let x = 450; x <= 560; x++) { paint(x, 60); paint(x, 150) }
  for (let y = 60; y <= 150; y++) { paint(450, y); paint(560, y) }

  const onPaper = knockoutPlan(sheet, w, h)
  // The same sheet as a cut-out picture: everything outside x 50..410, y 50..250 is transparent, with black
  // stored under the transparency, as a browser hands a PNG over. The line drawing has the grey room transparent too.
  const cut = sheet.slice()
  const lineDrawing = sheet.slice()
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      if (x < 50 || x > 410 || y < 50 || y > 250) { cut.fill(0, i, i + 4); lineDrawing.fill(0, i, i + 4) }
      if (x >= 186 && x <= 293 && y >= 70 && y <= 230) lineDrawing.fill(0, i, i + 4)
    }
  }
  const plan = knockoutPlan(cut, w, h)
  const lines = knockoutPlan(lineDrawing, w, h)
  const at = (result, x, y) => {
    if (x < result.bbox.x || y < result.bbox.y || x >= result.bbox.x + result.width || y >= result.bbox.y + result.height) return { a: 0, r: 0, g: 0, b: 0 }
    const o = ((y - result.bbox.y) * result.width + (x - result.bbox.x)) * 4
    return { a: result.rgba[o + 3], r: result.rgba[o], g: result.rgba[o + 1], b: result.rgba[o + 2] }
  }
  check('the cut-out has the size of the cut-out of the same sheet on white paper (not the whole picture)', Math.abs(plan.width - onPaper.width) <= 3 && Math.abs(plan.height - onPaper.height) <= 3, `${plan.width}x${plan.height} against ${onPaper.width}x${onPaper.height}`)
  const grey = at(plan, 240, 150)
  check('the light grey room is kept and stays light (before v1.2.13.29 it came out black)', grey.a === 255 && grey.r >= 236 && grey.g >= 236 && grey.b >= 236, `${grey.r},${grey.g},${grey.b} alpha ${grey.a}`)
  const cream = at(plan, 120, 150)
  check('the cream room is kept with its colour', cream.a === 255 && cream.r === 252 && cream.g === 247, `${cream.r},${cream.g},${cream.b} alpha ${cream.a}`)
  check('the porch drawn with dashed lines is kept', at(plan, 350, 150).a === 255 && at(plan, 400, 150).a === 255)
  check('the table outside the plan is gone', at(plan, 500, 100).a === 0 && at(plan, 505, 80).a === 0)
  let holes = 0
  for (let y = 64; y < 236; y++) for (let x = 64; x < 297; x++) if (at(plan, x, y).a !== 255 && !(x >= 180 && x <= 182)) holes++
  check('nothing inside the plan is transparent', holes === 0 && plan.stats.holes === 0, `${holes} transparent pixels between the walls`)
  let dark = 0
  for (let y = 70; y <= 230; y++) for (let x = 186; x <= 293; x++) if (at(plan, x, y).r < 60) dark++
  check('no black pixel in the grey room', dark === 0, `${dark} black pixels`)
  const white = at(lines, 240, 150)
  check('a room that is transparent on the sheet (a line drawing) comes out white, not black', white.a === 255 && white.r === 255 && white.g === 255 && white.b === 255, `${white.r},${white.g},${white.b} alpha ${white.a}`)

  // The Python reference on the same picture
  writeFileSync(`${build}cut-sheet-in.rgba`, Buffer.from(cut))
  python('import sys\nfrom PIL import Image\nImage.frombytes("RGBA", (int(sys.argv[3]), int(sys.argv[4])), open(sys.argv[2], "rb").read()).save(sys.argv[1])', `${build}cut-sheet-in.png`, `${build}cut-sheet-in.rgba`, String(w), String(h))
  execFileSync('python3', [`${here}plan_knockout_ref.py`, `${build}cut-sheet-in.png`, `${build}cut-sheet-reference.png`])
  const reference = loadPng(`${build}cut-sheet-reference.png`, 'cut-sheet-reference')
  let differs = 0
  for (let i = 3; i < plan.rgba.length; i += 4) if (plan.rgba[i] !== reference.rgba[i]) differs++
  check('the same cut-out as the Python reference (size and transparency in every pixel)', plan.width === reference.width && plan.height === reference.height && differs === 0, `${plan.width}x${plan.height} against ${reference.width}x${reference.height}, ${differs} pixels differ`)
}

console.log('')
console.log(failures === 0 ? 'Every check of the background removal passed.' : `${failures} check(s) failed (see WRONG above).`)
process.exit(failures === 0 ? 0 : 1)
