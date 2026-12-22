// Defaults test for the Concept Card page (v1.2.13.26): the job for Inkscape and the Inkscape drawing.
//
//   node defaults.test.mjs        (run.sh does this, step "defaults")
//
// The changes of 2026-12-21 keep the preview and the Inkscape download the same
// drawing. The maths of the layout is tested by layout.test.mjs and the preview
// by paint.test.mjs. This file checks the two steps after them, with real
// numbers from the page's own code and nothing made up in between:
//   1. the job the page hands to the Inkscape worker (renderJob in
//      src/lib/conceptCardRender.js): the place of the title (align and x) and
//      the usual numbers of a fresh card (the title 3% lower than before, the
//      dark fade from 40%);
//   2. what the Inkscape drawing makes of that job (build_svg in
//      concept-card/card_recipe.py), run through python3 by recipe_title.py on
//      made-up pictures: the text anchor and the place of every line of the
//      title, the stops of the dark fade and the blur of the glow.
//
// The modules are loaded as a whole, so that on a copy of the page from before
// these changes every check below reports by itself instead of the file stopping.
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import * as layoutMaths from '../../repos/render-tool/src/lib/conceptCardLayout.js'
import * as jobMaths from '../../repos/render-tool/src/lib/conceptCardRender.js'
import * as drawing from '../../repos/render-tool/src/lib/conceptCardPaint.js'

const HERE = fileURLToPath(new URL('.', import.meta.url)) // this folder, for recipe_title.py

let failures = 0
let passes = 0
function check(name, condition, detail = '') {
  if (condition) passes++
  else failures++
  console.log(`  ${condition ? 'ok      ' : 'WRONG   '}  ${name}${condition || detail === '' ? '' : `   ${detail}`}`)
}
function same(name, real, expected) {
  check(name, JSON.stringify(real) === JSON.stringify(expected), `got ${JSON.stringify(real)}, expected ${JSON.stringify(expected)}`)
}
const r = (value) => Number(value.toFixed(4))

/* The parts of a card: a square house picture whose roof line is a quarter of the way down and whose roof takes
   85% of its width, two floor plans, the logo and a title of two lines. */
const HOUSE = { width: 400, height: 400, roofRow: 100 }
const ROOF = { left: 0.075, right: 0.925 }
const PLANS = [{ width: 400, height: 300 }, { width: 400, height: 300 }]
const LOGO = { width: 1031, height: 500 }
const TITLE = 'The Spur Barndominium'
const PICTURES = { hero: 'https://example.com/house.png', plans: ['https://example.com/level-1-plan.png', 'https://example.com/level-2-plan.png'] }

/** A measuring canvas like the one of paint.test.mjs: every letter is 73.2 px wide. */
const measure = { font: '', measureText: (text) => ({ width: text.length * 73.2 }) }

/** The job for Inkscape of a card with these settings: the layout, the title broken into lines as the page breaks it, and renderJob(). */
function jobOf(settings = {}, { title = TITLE, size = 2048 } = {}) {
  const layout = layoutMaths.computeLayout({ house: HOUSE, plans: PLANS, logo: LOGO, ...settings })
  measure.font = layout.title.font
  const lines = drawing.wrapLines(measure, title, layout.title.maxWidth)
  return { layout, lines, job: jobMaths.renderJob(layout, lines, size, { ...PICTURES, title }) }
}

/* ---------- 1. The job for Inkscape carries the place of the title ---------- */
console.log('1. The job for Inkscape (renderJob) carries the place of the title: left, center or right, with the x of the preview')
const hasNewCode = typeof layoutMaths.fittedZoom === 'function' && typeof jobMaths.renderJob === 'function'
check('this copy of the page has the code of v1.2.13.26 (fittedZoom in the layout, renderJob)', hasNewCode)
// The first build of v1.2.13.26 made the start of the dark fade follow the house base line (followedFadeStart). Michael then said
// "keep dark default what u have is good", so it was taken out: the start is the fixed number 40% again.
check('nothing in the layout works out a start of the fade that follows the house base line any more (followedFadeStart is gone)', typeof layoutMaths.followedFadeStart === 'undefined' ? 1 : 0, 1)
check('the usual start of the dark fade is 40% of the card', layoutMaths.DEFAULT_FADE_START === 0.4 ? 1 : 0, 1)
if (hasNewCode) {
  for (const [align, x, word] of [['left', 72, 'starts at'], ['center', 640, 'has its middle at'], ['right', 1208, 'ends at']]) {
    const { layout, job } = jobOf({ titleAlign: align })
    check(`the layout says the title is "${align}"`, layout.title.align === align, String(layout.title.align))
    check(`   the job says the same: align "${align}"`, job.card.title.align === align, String(job.card.title.align))
    check(`   and gives the x of the preview, where every line ${word} ${x} px`, job.card.title.x === x && layout.title.x === x, `${job.card.title.x} and ${layout.title.x}`)
  }
  const shifted = jobOf({ titleAlign: 'center', titleShiftX: 0.05 })
  check('with "Title left/right" at 5% the job gives the shifted x of the preview (640 + 64 = 704) and keeps align "center"',
    shifted.job.card.title.x === 704 && shifted.job.card.title.align === 'center', JSON.stringify(shifted.job.card.title))
  const shiftedRight = jobOf({ titleAlign: 'right', titleShiftX: -0.1 })
  check('   a title at the right edge, shifted 10% to the left: x 1080, align "right"', shiftedRight.job.card.title.x === 1080 && shiftedRight.job.card.title.align === 'right', JSON.stringify(shiftedRight.job.card.title))
  same('the lines of the job are the lines of the preview (broken with the room of the layout), the same in every place',
    ['left', 'center', 'right'].map((titleAlign) => jobOf({ titleAlign }).lines), [['The Spur', 'Barndominium'], ['The Spur', 'Barndominium'], ['The Spur', 'Barndominium']])
  const oldLayout = jobOf({ titleAlign: 'center' }).layout
  delete oldLayout.title.align // a layout from a page before v1.2.13.26, which had no place of the title
  const oldJob = jobMaths.renderJob(oldLayout, ['The Spur'], 1280, { ...PICTURES, title: 'The Spur' })
  check('a layout without the place of the title gives a job that starts its title at x, as older saved cards were drawn', oldJob.card.title.align === 'left', String(oldJob.card.title.align))
  let refused = null
  try {
    jobMaths.renderJob(layoutMaths.computeLayout({ cardSize: 720 }), ['The Spur'], 1280, { ...PICTURES, title: 'The Spur' })
  } catch (error) {
    refused = error.message
  }
  check('a job is still refused when the numbers are not worked out for the 1280 px card', typeof refused === 'string', String(refused))

  console.log('   The usual numbers of a fresh card, as the page sends them when nobody has moved a slider')
  // The page sends the zoom that fits the roof while the "House zoom" slider was not moved; every other setting is its usual number.
  const fresh = jobOf({ zoom: layoutMaths.fittedZoom(ROOF) })
  const card = fresh.job.card
  same('the dark fade begins at 40% (a fixed number: it does not follow the house base line) and ends at 75% dark', card.fade, [{ at: 0.4, opacity: 0 }, { at: 0.6, opacity: 0.5722 }, { at: 0.85, opacity: 0.7191 }, { at: 1, opacity: 0.75 }])
  check('the glow is 19 px on the 1280 px card', card.glowBlur === 19, String(card.glowBlur))
  // The capitals of the title start 56 px (4.4%) below the top edge plus the usual 3% of the card (38.4 px): 94.4 px, 7.375% of the card.
  // The baseline is 0.7 x 122 = 85.4 px lower: 179.8 px.
  const capitalsTop = card.title.baseline - 0.7 * card.title.fontSize
  check('the title sits at its usual place, 3% lower than before: its capital letters start at 94.4 px, 7.375% of the card (about 7.4%)', Math.abs(capitalsTop - 94.4) < 1e-9 && Math.abs(capitalsTop / 1280 - 0.07375) < 1e-12, `${capitalsTop} px and ${(capitalsTop / 1280 * 100).toFixed(3)}%`)
  check('   so its baseline is at 179.8 px (56 + 0.7 x 122 + 0.03 x 1280)', Math.abs(card.title.baseline - 179.8) < 1e-9, String(card.title.baseline))
  check('   3% (38.4 px) lower than the place the title had before this change', Math.abs(capitalsTop - layoutMaths.TITLE_TOP - 0.03 * 1280) < 1e-9, String(capitalsTop - layoutMaths.TITLE_TOP))
  check('   at the left, as before: x 72 and align "left"', card.title.x === 72 && card.title.align === 'left', `${card.title.x} and ${card.title.align}`)
  check('the house picture is zoomed so that its roof is about 90% of the card wide: 1.06 x 1280 = 1356.8 px wide', Math.abs(card.house.width - 1356.8) < 1e-9, String(card.house.width))
  check('   so the roof, 85% of the picture, is 1153.28 px wide: 90.1% of the card', Math.abs(0.85 * card.house.width - 1153.28) < 1e-9, String(0.85 * card.house.width))
}

/* ---------- 2. What the Inkscape drawing makes of the job ---------- */
console.log('2. The Inkscape drawing (card_recipe.py, through python3): the same title, the same fade and the same glow as the preview')
/** What build_svg writes for each job: { texts, fade, glowBlur } per job (see recipe_title.py). */
function inkscapeWrites(jobs) {
  const script = HERE + 'recipe_title.py'
  const output = execFileSync('python3', [script], { input: JSON.stringify(jobs), encoding: 'utf8' })
  return JSON.parse(output)
}
let written = null
let pythonError = null
try {
  if (hasNewCode) {
    const left = jobOf({ titleAlign: 'left' }).job
    const noPlace = JSON.parse(JSON.stringify(left))
    delete noPlace.card.title.align // a job from a page before v1.2.13.26
    const strangePlace = JSON.parse(JSON.stringify(left))
    strangePlace.card.title.align = 'middle' // a word that is not one of the three
    const moved = jobOf({ fadeStart: 0.3, glowBlur: 0 }).job
    written = inkscapeWrites([jobOf({ titleAlign: 'left' }).job, jobOf({ titleAlign: 'center' }).job, jobOf({ titleAlign: 'right' }).job, noPlace, strangePlace, moved])
  }
} catch (error) {
  pythonError = error.message + (error.stderr ? `: ${String(error.stderr).slice(0, 300)}` : '')
}
check('python3 ran the Inkscape drawing on six made-up cards', Array.isArray(written) && written.length === 6, pythonError || String(written && written.length))
if (Array.isArray(written) && written.length === 6) {
  const [left, centre, right, noPlace, strangePlace, moved] = written
  // Each line is placed at x and anchored there: the first line has its baseline at 179.8 (the usual place of the title), the second
  // 122 x 1.1 = 134.2 px lower
  same('left: every line starts at x 72 (text-anchor "start"), the first at y 179.8 and the second at y 314', left.texts,
    [{ x: 72, y: 179.8, anchor: 'start', text: 'The Spur' }, { x: 72, y: 314, anchor: 'start', text: 'Barndominium' }])
  same('center: every line has its middle at x 640 (text-anchor "middle")', centre.texts,
    [{ x: 640, y: 179.8, anchor: 'middle', text: 'The Spur' }, { x: 640, y: 314, anchor: 'middle', text: 'Barndominium' }])
  same('right: every line ends at x 1208 (text-anchor "end")', right.texts,
    [{ x: 1208, y: 179.8, anchor: 'end', text: 'The Spur' }, { x: 1208, y: 314, anchor: 'end', text: 'Barndominium' }])
  check('the x of the Inkscape card is the x of the preview in every place', [left, centre, right].map((answer) => answer.texts[0].x).join() === '72,640,1208', [left, centre, right].map((answer) => answer.texts[0].x).join())
  same('a job without the place of the title (an older saved card) still starts its title at x: text-anchor "start" at 72', noPlace.texts.map((text) => [text.x, text.anchor]), [[72, 'start'], [72, 'start']])
  same('and a job with a word that is not one of the three places too', strangePlace.texts.map((text) => [text.x, text.anchor]), [[72, 'start'], [72, 'start']])
  same('the fade of a fresh card: transparent down to 40%, 57% black at 60%, 72% at 85% and 75% at the bottom', left.fade, [[0.4, 0], [0.6, 0.5722], [0.85, 0.7191], [1, 0.75]])
  same('the fade of a card whose "Dark starts at" slider was moved to 30% begins at 30%', moved.fade.map(([place]) => place), [0.3, 0.5333, 0.825, 1])
  check('the glow filter of the floor plans blurs by 19 px (the usual glow size)', left.glowBlur === 19, String(left.glowBlur))
  check('   and there is no glow filter at all when the glow size is 0', moved.glowBlur === null, String(moved.glowBlur))
}

/* ---------- 3. Stacked floor plans: the job carries the stacked boxes as they are (v1.2.13.28) ---------- */
console.log('3. The job for Inkscape carries stacked floor plans as they are (v1.2.13.28)')
// Michael, 2026-12-21: "this a rare case and maybe we can check mark it.... Where floorplans can kinda stack can you do that and
// see how that would be". With the check mark "Stack the floor plans" on, Level 1 lies above Level 2 (layout.test.mjs, section 14).
// renderJob sends the plan boxes of the layout as they are, rounded, so nothing in the job changes: the Inkscape worker draws
// each plan picture in its box, wherever it lies. This section makes sure of it with a stacked layout, through the job and on
// into the SVG of the Inkscape drawing. On a copy of the page from before v1.2.13.28 the plans come out side by side, and
// every check here fails instead of the file stopping.
const STACK_PLANS = [{ width: 3000, height: 1000 }, { width: 2700, height: 1000 }] // two plans of about 3:1 and 2.7:1
const roundedBox = (box) => Object.fromEntries(['x', 'y', 'width', 'height'].map((side) => [side, r(box[side])]))
const stackedLayout = layoutMaths.computeLayout({ house: HOUSE, plans: STACK_PLANS, logo: LOGO, planStack: true })
measure.font = stackedLayout.title.font
const stackedLines = drawing.wrapLines(measure, TITLE, stackedLayout.title.maxWidth)
const stackedJob = jobMaths.renderJob(stackedLayout, stackedLines, 2048, { ...PICTURES, title: TITLE })
const sideLayout = layoutMaths.computeLayout({ house: HOUSE, plans: STACK_PLANS, logo: LOGO })
const sideJob = jobMaths.renderJob(sideLayout, stackedLines, 2048, { ...PICTURES, title: TITLE })
const [jobTop, jobBottom] = stackedJob.card.plans
const near = (a, b) => Math.abs(a - b) < 1e-9
check('the layout is stacked (planStack), and the job holds its two plan boxes as they are, rounded to 4 decimals',
  stackedLayout.planStack === true && stackedJob.card.plans.length === 2 && JSON.stringify(stackedJob.card.plans) === JSON.stringify(stackedLayout.plans.map(roundedBox)), JSON.stringify(stackedJob.card.plans))
// Both plans get the same width (the card Michael approved): the room from 54% to 88% without the 2% gap, 32% of the card, divided by 1/3 + 1/2.7
const COMMON_WIDTH = (0.32 * 1280) / (1 / 3 + 1 / 2.7) // 582.06 px
check('Level 1, the first plan, lies above Level 2, and both are as wide as each other (582.06 px)', jobTop.y + jobTop.height <= jobBottom.y && near(jobTop.width, r(COMMON_WIDTH)) && near(jobTop.width, jobBottom.width), JSON.stringify([jobTop, jobBottom]))
check('with 25.6 px between them (2% of the card)', near(jobBottom.y - (jobTop.y + jobTop.height), 25.6), String(jobBottom.y - (jobTop.y + jobTop.height)))
check('both are centred (the same x, 348.97): Level 1 keeps its shape (194.02 px tall) and Level 2 its own (215.58 px tall)',
  near(jobTop.x, r((1280 - COMMON_WIDTH) / 2)) && near(jobBottom.x, jobTop.x) && near(jobTop.height, r(COMMON_WIDTH / 3)) && near(jobBottom.height, r(COMMON_WIDTH / 2.7)), `${jobTop.x} and ${jobBottom.x}; ${jobTop.height} and ${jobBottom.height}`)
check('the stack runs from 54% of the card (691.2 px) down to 88% (1126.4 px), where Level 2 ends', near(jobTop.y, 691.2) && near(jobBottom.y + jobBottom.height, 1126.4), `${jobTop.y} and ${jobBottom.y + jobBottom.height}`)
const withoutPlans = (card) => JSON.stringify({ ...card, plans: null })
check('the job says nothing about stacking itself: its card holds the boxes, as before, and everything else in it is the job of the same card without the check mark',
  !('planStack' in stackedJob.card) && !('planStack' in stackedJob) && withoutPlans(stackedJob.card) === withoutPlans(sideJob.card), JSON.stringify(Object.keys(stackedJob.card)))
check('   while the plan boxes are not: side by side, the same plans lie next to each other, 563.2 px wide each',
  sideJob.card.plans[0].x + sideJob.card.plans[0].width <= sideJob.card.plans[1].x && sideJob.card.plans.every((box) => box.width === 563.2), JSON.stringify(sideJob.card.plans))

// What the Inkscape drawing makes of the stacked job: each plan picture lies in the box of the job (recipe_title.py reports the boxes too)
let stackedSvg = null
let stackedSvgError = null
try {
  stackedSvg = inkscapeWrites([stackedJob])[0].plans
} catch (error) {
  stackedSvgError = error.message + (error.stderr ? `: ${String(error.stderr).slice(0, 300)}` : '')
}
const twoDecimals = (box) => Object.fromEntries(['x', 'y', 'width', 'height'].map((side) => [side, Number(box[side].toFixed(2))]))
check('the Inkscape drawing places the two plan pictures in the boxes of the job: Level 1 above Level 2, both centred and as wide as each other',
  Array.isArray(stackedSvg) && stackedSvg.length === 2 && JSON.stringify(stackedSvg) === JSON.stringify(stackedJob.card.plans.map(twoDecimals)),
  stackedSvgError || JSON.stringify(stackedSvg))
check('   so Inkscape draws the stacked card with the same plan boxes as the preview', Array.isArray(stackedSvg) && stackedSvg.length === 2 && stackedSvg[0].y + stackedSvg[0].height <= stackedSvg[1].y, JSON.stringify(stackedSvg))

/* ---------- 4. A smaller Level 2 (v1.2.13.30): the job carries the two different boxes of the plans as they are ---------- */
console.log('4. The job for Inkscape carries a smaller Level 2 as it is: two plan boxes of different sizes (v1.2.13.30)')
// Michael, 2026-12-22: "is there a way to make level 1 and level 2 floorplan proportional cuz typically level 2 is smaller than level 1".
// With "Level 2 size" below 100 the layout draws Level 2 at a share of the size of Level 1 (plan2Scale; layout.test.mjs, section 15),
// side by side and stacked. The 2048 px download has to follow that layout. renderJob sends the plan boxes of the layout as they are,
// rounded, one box per plan picture, and card_recipe.py draws each plan picture in its own box: so nothing in the job and nothing in
// card_recipe.py had to change. This section makes sure of it with the two boxes of different sizes, through the job and on into the SVG
// of the Inkscape drawing, since v1.2.13.31 with their tops level and, with the check mark "Level 2 on the left", with the places
// swapped. On a copy of the page from before v1.2.13.30 the two plans come out as wide as each other, and every check
// here fails instead of the file stopping.
const SCALE = 0.4 // "Level 2 size" at 40
const scaled = jobOf({ plan2Scale: SCALE }) // two plans of 400 x 300 px, "Floor plan size" not moved
// A plan of 400 x 300 at 62.9% of the card wide (the usual pair, 88% / 1.4) would start above the line 2% below the house base
// line. So Level 1 is 45.33% of the card wide (34% / (300 / 400), rounded to 4 decimals), the width at which it starts at 54%
// (defaultPlanWidth; layout.test.mjs, section 15).
const SIDE_W = 0.4533 * 1280 // 580.22 px
const scaledJob = scaled.job
const [jobBig, jobSmall] = scaledJob.card.plans
const sameCard = jobOf().job // the same card with Level 2 as large as Level 1
check('the layout draws Level 2 at 40% of the size of Level 1: Level 1 is 580.22 px wide (the width at which it starts 2% below the house base line) and Level 2 232.09 px',
  scaled.layout.plan2Scale === SCALE && near(r(jobSmall.width), r(SIDE_W * SCALE)) && near(r(jobBig.width), r(SIDE_W)), `${jobBig.width} and ${jobSmall.width}`)
check('   so the job holds two plan boxes of different sizes', jobBig.width !== jobSmall.width && jobBig.width > jobSmall.width, `${jobBig.width} and ${jobSmall.width}`)
check('the job holds the two plan boxes of the layout as they are, rounded to 4 decimals, Level 1 first',
  JSON.stringify(scaledJob.card.plans) === JSON.stringify(scaled.layout.plans.map(roundedBox)) && scaledJob.plans.length === 2, JSON.stringify(scaledJob.card.plans))
check('both plans start at the same line, 54% of the card (691.23 px; since v1.2.13.31), and keep their own shape (both 4:3): Level 1 is 435.17 px tall (34% of the card) and Level 2 174.07 px tall',
  near(jobBig.y, 691.232) && near(jobSmall.y, 691.232) && near(r(jobBig.height), r(SIDE_W * 0.75)) && near(r(jobSmall.height), r(SIDE_W * SCALE * 0.75)),
  `${jobBig.y} and ${jobSmall.y}`)
check('   so Level 1 ends at 88% of the card (1126.4 px), where both plans ended until v1.2.13.30, and the smaller Level 2 ends higher, at 865.3 px',
  near(jobBig.y + jobBig.height, 1126.4) && near(jobSmall.y + jobSmall.height, 865.2992), `${jobBig.y + jobBig.height} and ${jobSmall.y + jobSmall.height}`)
check('with the usual 3% of the card between them (38.4 px), and the pair centred: Level 1 starts at 214.64 px and Level 2 ends at 1065.36 px',
  near(jobSmall.x - (jobBig.x + jobBig.width), 38.4) && near(jobBig.x, 214.6432) && near(jobSmall.x + jobSmall.width, 1065.3568), `${jobBig.x} and ${jobSmall.x + jobSmall.width}`)
check('the job says nothing about the size of Level 2 itself: its card holds the boxes, as before, and everything else in it is the job of the same card with Level 2 as large as Level 1',
  !('plan2Scale' in scaledJob) && !('plan2Scale' in scaledJob.card) && withoutPlans(scaledJob.card) === withoutPlans(sameCard.card), JSON.stringify(Object.keys(scaledJob.card)))
check('   while the plan boxes are not: with Level 2 as large as Level 1 the same plans lie side by side, 563.2 px wide each',
  sameCard.card.plans.every((box) => box.width === 563.2) && sameCard.card.plans[0].x === 57.6, JSON.stringify(sameCard.card.plans))

// What the Inkscape drawing makes of the job: each plan picture lies in the box of the job (recipe_title.py reports the boxes too)
let scaledSvg = null
let scaledSvgError = null
try {
  scaledSvg = inkscapeWrites([scaledJob])[0].plans
} catch (error) {
  scaledSvgError = error.message + (error.stderr ? `: ${String(error.stderr).slice(0, 300)}` : '')
}
check('the Inkscape drawing places the two plan pictures in the boxes of the job: Level 1 580.22 px wide on the left, Level 2 232.09 px wide on the right, both starting at 691.23 px',
  Array.isArray(scaledSvg) && scaledSvg.length === 2 && JSON.stringify(scaledSvg) === JSON.stringify(scaledJob.card.plans.map(twoDecimals)),
  scaledSvgError || JSON.stringify(scaledSvg))
check('   so the 2048 px download is drawn with the same plan boxes as the preview: the smaller Level 2 is smaller in the Inkscape card too, both plans start at the same line and Level 2 ends higher',
  // The numbers of the SVG are rounded to 2 decimals, so the boxes are compared with room for that
  Array.isArray(scaledSvg) && scaledSvg.length === 2 && scaledSvg[0].width > scaledSvg[1].width && Math.abs(scaledSvg[0].width / scaledSvg[1].width - 1 / SCALE) < 1e-4
  && Math.abs(scaledSvg[1].y - scaledSvg[0].y) < 1e-6 && scaledSvg[1].y + scaledSvg[1].height < scaledSvg[0].y + scaledSvg[0].height,
  JSON.stringify(scaledSvg))

console.log('   The same with the check mark "Level 2 on the left" (v1.2.13.31): the two plan boxes swap places')
const swapped = jobOf({ plan2Scale: SCALE, plan2Left: true })
const [jobRight, jobLeft] = swapped.job.card.plans // still Level 1 first, Level 2 second: the plan pictures are matched to the boxes in that order
check('the layout puts Level 2 on the left and Level 1 on the right, and the job holds those boxes as they are, Level 1 first',
  swapped.layout.plan2Left === true && JSON.stringify(swapped.job.card.plans) === JSON.stringify(swapped.layout.plans.map(roundedBox))
  && near(jobLeft.x, 214.6432) && near(jobRight.x, 485.1328), JSON.stringify(swapped.job.card.plans))
check('   with the sizes and the top line as without the check mark (Level 1 580.22 px wide, Level 2 232.09 px, both starting at 691.23 px) and the usual 38.4 px between them',
  near(jobLeft.width, r(SIDE_W * SCALE)) && near(jobRight.width, r(SIDE_W)) && near(jobLeft.y, 691.232) && near(jobRight.y, 691.232) && near(jobRight.x - (jobLeft.x + jobLeft.width), 38.4),
  JSON.stringify(swapped.job.card.plans))
check('the job says nothing about the check mark itself: its card holds the boxes, as before, and everything else in it is the job of the same card without the check mark',
  !('plan2Left' in swapped.job) && !('plan2Left' in swapped.job.card) && withoutPlans(swapped.job.card) === withoutPlans(scaledJob.card), JSON.stringify(Object.keys(swapped.job.card)))
let swappedSvg = null
let swappedSvgError = null
try {
  swappedSvg = inkscapeWrites([swapped.job])[0].plans
} catch (error) {
  swappedSvgError = error.message + (error.stderr ? `: ${String(error.stderr).slice(0, 300)}` : '')
}
check('and the Inkscape drawing places the two plan pictures in those boxes: Level 2 on the left, Level 1 on the right, both starting at the same line',
  Array.isArray(swappedSvg) && swappedSvg.length === 2 && JSON.stringify(swappedSvg) === JSON.stringify(swapped.job.card.plans.map(twoDecimals))
  && swappedSvg[1].x < swappedSvg[0].x && Math.abs(swappedSvg[0].y - swappedSvg[1].y) < 1e-6,
  swappedSvgError || JSON.stringify(swappedSvg))

console.log('   The same with the plans stacked')
const stackedScaled = jobOf({ planStack: true, plan2Scale: SCALE })
const [stackJobBig, stackJobSmall] = stackedScaled.job.card.plans
// Level 1 is W wide and Level 2 40% of W. Both plans are 4:3 (3 px tall for every 4 px wide), so the stack is
// W x 3 / 4 tall and Level 2 W x 0.4 x 3 / 4: together W x 1.4 x 3 / 4. That fills the room from 54% to 88% without
// the gap (32% of the card): W = 32% x 1280 / (1.4 x 3 / 4) = 390.1 px.
const STACK_W = (0.32 * 1280) / ((1 + SCALE) / (4 / 3))
check('the job holds the stacked boxes as they are: Level 1 390.1 px wide and Level 2 40% of that (156.04 px), one above the other, both centred',
  JSON.stringify(stackedScaled.job.card.plans) === JSON.stringify(stackedScaled.layout.plans.map(roundedBox)) && near(r(stackJobBig.width), r(STACK_W)) && near(r(stackJobSmall.width), r(STACK_W * SCALE))
  && Math.abs(stackJobBig.x + stackJobBig.width / 2 - 640) < 1e-3 && Math.abs(stackJobSmall.x + stackJobSmall.width / 2 - 640) < 1e-3, // the numbers of the job are rounded to 4 decimals
  JSON.stringify(stackedScaled.job.card.plans))
let stackedScaledSvg = null
let stackedScaledSvgError = null
try {
  stackedScaledSvg = inkscapeWrites([stackedScaled.job])[0].plans
} catch (error) {
  stackedScaledSvgError = error.message + (error.stderr ? `: ${String(error.stderr).slice(0, 300)}` : '')
}
check('and the Inkscape drawing places them in those boxes',
  Array.isArray(stackedScaledSvg) && stackedScaledSvg.length === 2 && JSON.stringify(stackedScaledSvg) === JSON.stringify(stackedScaled.job.card.plans.map(twoDecimals)),
  stackedScaledSvgError || JSON.stringify(stackedScaledSvg))
check('   Level 1 above Level 2, of different widths', Array.isArray(stackedScaledSvg) && stackedScaledSvg.length === 2 && stackedScaledSvg[0].width > stackedScaledSvg[1].width && stackedScaledSvg[0].y < stackedScaledSvg[1].y, JSON.stringify(stackedScaledSvg))

/* ---------- 5. "Floor plan spacing" and "Floor plans up/down" (v1.2.13.32): the job carries the moved boxes as they are ---------- */
console.log('5. The job for Inkscape carries floor plans moved by "Floor plan spacing" and "Floor plans up/down" as they are (v1.2.13.32)')
// Michael, 2026-12-22: "can u also make a floorplan spacing slider sometimes nice to push away or get closer and an offset slider for up / down
// of both of them (one would go up other goes down) both default to 50% where it is now". The layout is given planGap (the room between the
// two plans, as a share of the card) and planOffset (how far Level 2 is moved up and Level 1 down; layout.test.mjs, section 16). As for a
// smaller Level 2, renderJob sends the plan boxes of the layout as they are, rounded, and card_recipe.py draws each plan picture in its own
// box: nothing in the job and nothing in card_recipe.py changes. This section makes sure of it with moved boxes, through the job and on into
// the SVG of the Inkscape drawing, side by side and stacked. On a copy of the page from before v1.2.13.32 the plans come out unmoved, and
// every check here fails instead of the file stopping.
const SPACING = jobOf({ planGap: 0.06, planOffset: 0.03 }) // two plans of 400 x 300 px, "Floor plan spacing" at 100 and "Floor plans up/down" at 75
// Both plans are 563.2 px wide and 422.4 px tall, as in the job of a fresh card (Level 1 at x 57.6, Level 2 at x 659.2, both at y 704).
// With 6% of the card (76.8 px) between them the pair starts at x 38.4: Level 1 there, Level 2 at 38.4 + 563.2 + 76.8 = 678.4.
// The move is 3% of the card (38.4 px) for each plan: Level 1 down to y 742.4 and Level 2 up to y 665.6.
const SPACED_BOXES = [{ x: 38.4, y: 742.4, width: 563.2, height: 422.4 }, { x: 678.4, y: 665.6, width: 563.2, height: 422.4 }]
check('the layout moved the plans: with the room at 6% of the card and each plan moved 3%, the boxes are x 38.4 / 678.4 and y 742.4 / 665.6',
  JSON.stringify(SPACING.layout.plans.map(roundedBox)) === JSON.stringify(SPACED_BOXES) ? 1 : 0, 1, JSON.stringify(SPACING.layout.plans.map(roundedBox)))
const sameJob = jobOf().job // the same card with both sliders at 50
check('the job holds the two plan boxes of the layout as they are, rounded to 4 decimals, Level 1 first',
  JSON.stringify(SPACING.job.card.plans) === JSON.stringify(SPACED_BOXES) && SPACING.job.card.plans.length === 2, JSON.stringify(SPACING.job.card.plans))
check('   so they are not the boxes of a card with both sliders at 50: there the plans lie at x 57.6 / 659.2, both at y 704',
  JSON.stringify(sameJob.card.plans) === JSON.stringify([{ x: 57.6, y: 704, width: 563.2, height: 422.4 }, { x: 659.2, y: 704, width: 563.2, height: 422.4 }])
  && JSON.stringify(SPACING.job.card.plans) !== JSON.stringify(sameJob.card.plans), JSON.stringify(sameJob.card.plans))
check('the job says nothing about the two sliders themselves: its card holds the boxes, as before, and everything else in it is the job of the card with both sliders at 50',
  !('planGap' in SPACING.job) && !('planOffset' in SPACING.job) && !('planGap' in SPACING.job.card) && !('planOffset' in SPACING.job.card) && withoutPlans(SPACING.job.card) === withoutPlans(sameJob.card), JSON.stringify(Object.keys(SPACING.job.card)))
const usualGiven = jobOf({ planGap: 0.03, planOffset: 0 }).job // both sliders at 50, given as numbers
check('with both sliders at 50 the job is exactly the job of a card without the settings (planGap 0.03 and planOffset 0 given, or neither given)',
  JSON.stringify(usualGiven) === JSON.stringify(sameJob), JSON.stringify(usualGiven.card.plans))
// What the Inkscape drawing makes of the job: each plan picture lies in the box of the job (recipe_title.py reports the boxes too)
let spacedSvg = null
let spacedSvgError = null
try {
  spacedSvg = inkscapeWrites([SPACING.job])[0].plans
} catch (error) {
  spacedSvgError = error.message + (error.stderr ? `: ${String(error.stderr).slice(0, 300)}` : '')
}
check('the Inkscape drawing places the two plan pictures in the boxes of the job: Level 1 at x 38.4 and y 742.4, Level 2 at x 678.4 and y 665.6',
  JSON.stringify(spacedSvg) === JSON.stringify(SPACING.job.card.plans.map(twoDecimals)), spacedSvgError || JSON.stringify(spacedSvg))
check('   so the 2048 px download is drawn with the same plan boxes as the preview: the plans lie further apart, and Level 2 higher than Level 1',
  Array.isArray(spacedSvg) && spacedSvg.length === 2 && spacedSvg[0].x < 57.6 && spacedSvg[1].x > 659.2 && spacedSvg[1].y < spacedSvg[0].y, JSON.stringify(spacedSvg))

console.log('   The other way round, with a smaller Level 2 on the left and no room between the plans')
const TOUCHING = jobOf({ plan2Scale: SCALE, planGap: 0, planOffset: -0.06, plan2Left: true }) // "Floor plan spacing" at 0, "Floor plans up/down" at 0
// With Level 2 at 40% and Level 1 starting 2% below the house base line, Level 1 is 580.22 px wide and Level 2 232.09 px (section 4).
// With no room the pair (812.31 px) starts at x 233.84: Level 2 there, on the left, and Level 1 right after it, at x 465.93. Both usually start at
// y 691.23; with each plan moved 6% (76.8 px) the other way round, Level 1 is at y 614.43 and Level 2 at y 768.03.
check('the layout puts Level 2 on the left, touching Level 1, and moves Level 1 up and Level 2 down by 6% of the card',
  JSON.stringify(TOUCHING.layout.plans.map(roundedBox)) === JSON.stringify([{ x: 465.9328, y: 614.432, width: 580.224, height: 435.168 }, { x: 233.8432, y: 768.032, width: 232.0896, height: 174.0672 }]),
  JSON.stringify(TOUCHING.layout.plans.map(roundedBox)))
check('   and the job holds those boxes as they are, Level 1 first', JSON.stringify(TOUCHING.job.card.plans) === JSON.stringify(TOUCHING.layout.plans.map(roundedBox)), JSON.stringify(TOUCHING.job.card.plans))
let touchingSvg = null
let touchingSvgError = null
try {
  touchingSvg = inkscapeWrites([TOUCHING.job])[0].plans
} catch (error) {
  touchingSvgError = error.message + (error.stderr ? `: ${String(error.stderr).slice(0, 300)}` : '')
}
check('and the Inkscape drawing places them there: Level 2 on the left, below, and Level 1 on the right, above',
  JSON.stringify(touchingSvg) === JSON.stringify(TOUCHING.job.card.plans.map(twoDecimals)) && touchingSvg[1].x < touchingSvg[0].x && touchingSvg[0].y < touchingSvg[1].y,
  touchingSvgError || JSON.stringify(touchingSvg))

console.log('   The same with the plans stacked: the room follows "Floor plan spacing", and "Floor plans up/down" does nothing')
const STACK_SPACED = jobOf({ planStack: true, planGap: 0.06, planOffset: 0.03 })
const [stackSpacedTop, stackSpacedBottom] = STACK_SPACED.job.card.plans
// Stacked, the room is 2% of the card at 50 and 4% at "Floor plan spacing" 100. With the line not placed the stack fills the room from 54% to
// 88% (34% of the card): without the 4% (51.2 px) that is 384 px for two plans of 4:3, so both are 256 px wide and 192 px tall.
check('the job holds the stacked boxes as they are: both plans 256 px wide and 192 px tall, centred at x 512, with 4% of the card (51.2 px) between them',
  JSON.stringify(STACK_SPACED.job.card.plans) === JSON.stringify([{ x: 512, y: 691.2, width: 256, height: 192 }, { x: 512, y: 934.4, width: 256, height: 192 }]),
  JSON.stringify(STACK_SPACED.job.card.plans))
check('   the stack still runs from 54% of the card (691.2 px) down to 88% (1126.4 px)', near(stackSpacedTop.y, 691.2) && near(stackSpacedBottom.y + stackSpacedBottom.height, 1126.4), `${stackSpacedTop.y} and ${stackSpacedBottom.y + stackSpacedBottom.height}`)
check('   and "Floor plans up/down" changes nothing there: given as 75, the stacked boxes are those of a stack with only the room moved',
  JSON.stringify(STACK_SPACED.job.card.plans) === JSON.stringify(jobOf({ planStack: true, planGap: 0.06 }).job.card.plans))
let stackSpacedSvg = null
let stackSpacedSvgError = null
try {
  stackSpacedSvg = inkscapeWrites([STACK_SPACED.job])[0].plans
} catch (error) {
  stackSpacedSvgError = error.message + (error.stderr ? `: ${String(error.stderr).slice(0, 300)}` : '')
}
check('and the Inkscape drawing places them in those boxes', JSON.stringify(stackSpacedSvg) === JSON.stringify(STACK_SPACED.job.card.plans.map(twoDecimals)),
  stackSpacedSvgError || JSON.stringify(stackSpacedSvg))

console.log('')
console.log(failures === 0 ? `Every check of the defaults passed (${passes} checks).` : `${failures} check(s) of the defaults failed (see WRONG above).`)
process.exit(failures === 0 ? 0 : 1)
