// Layout test for the Concept Card page.
//
//   node layout.test.mjs
//
// It imports the layout maths straight from the repo and prints the real numbers,
// next to the numbers expected in the task.
import * as layoutMaths from '../../repos/render-tool/src/lib/conceptCardLayout.js'
import { computeLayout, findRoofRow, defaultPlanWidth, DEFAULT_PLAN_WIDTH, DEFAULT_TITLE_SHIFT_X, DEFAULT_TITLE_SHIFT_Y, FADE_STOPS, DEFAULT_GLOW_BLUR, DEFAULT_GLOW_STRENGTH, DEFAULT_FADE_START, DEFAULT_DARKNESS, TITLE_TOP, REFERENCE_CARD_SIZE, DEFAULT_TITLE_ALIGN, TITLE_ALIGNS, DEFAULT_ZOOM, fittedZoom, FITTED_ROOF_WIDTH } from '../../repos/render-tool/src/lib/conceptCardLayout.js'

let failures = 0

// Compare one number with the expected one and print both
function check(name, real, expected, tolerance = 1e-6) {
  const ok = Math.abs(real - expected) <= tolerance
  if (!ok) failures++
  console.log(`  ${ok ? 'ok      ' : 'DIFFERENT'}  ${name}: ${round(real)}${ok ? '' : `   (expected ${round(expected)})`}`)
}

function round(value) {
  return Number(value.toFixed(4))
}

function printBox(name, box) {
  console.log(`  ${name}: x ${round(box.x)}, y ${round(box.y)}, width ${round(box.width)}, height ${round(box.height)}`)
}

/* ---------- 1. The numbers from the task ---------- */
console.log('1. House picture 2048x3640 with roof row 1019, zoom 1.18, roof line at 18%, card 1280')
const house = { width: 2048, height: 3640, roofRow: 1019 }
const plans = [{ width: 1622, height: 886 }, { width: 1622, height: 886 }]
const two = computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans })
printBox('house picture', two.house)

console.log('  Two floor plans of 1622x886 px each')
const [left, right] = two.plans
check('plan width', left.width, 563.2)
check('plan height (width x 886 / 1622)', left.height, 563.2 * 886 / 1622)
check('gap between the plans', right.x - (left.x + left.width), 38.4)
check('left plan x', left.x, 57.6)
check('right plan x', right.x, 659.2)
check('plan bottom (y + height)', left.y + left.height, 1126.4) // the default plan bottom, 0.88 x 1280
check('plan top (y) = bottom minus the plan height', left.y, 1126.4 - 563.2 * 886 / 1622)
// The first version of this test expected 278.8 here. That number is the old plan bottom 1164.8 minus 886,
// the plan height in its own pixels. A plan keeps its shape on the card, so its height there is 886 scaled
// down with its width, and its top is the plan bottom minus that height.
console.log('    The number in the first version of the task, 278.8, took the plan height in its own pixels (886).')
console.log('    A plan keeps its shape on the card, so its height there is 886 scaled down with its width.')
check('plan top (y) against the number in the task', left.y, 1126.4 - 563.2 * 886 / 1622)

console.log('  One floor plan of 1622x886 px')
// Since v1.2.13.16 a card with one plan shows it larger than each of two plans: 55% of the card (70% from v1.2.13.7 to v1.2.13.15)
// instead of 46% (588.8 px), as on the approved catalog cards. Two plans stay at 44% each.
const [single] = computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans: [plans[0]] }).plans
check('plan width', single.width, 704)
check('plan x (centred: (1280 - 704) / 2)', single.x, 288)
check('plan bottom (y + height)', single.y + single.height, 1126.4)
check('one plan is 55% of the card wide', single.width / 1280, 0.55)
check('the default width of one plan is 0.55', defaultPlanWidth(1), 0.55)
check('the default width of one of two plans stays 0.44', defaultPlanWidth(2), 0.44)
check('both plans on a two-plan card are still 44% wide (563.2 px)', left.width / 1280, 0.44)
check('   and the right plan is as wide as the left one', right.width - left.width, 0)

/* ---------- 2. A square house picture must cover the card ---------- */
console.log('2. Square house picture 1280x1280, zoom 1.0, roof line at 18%')
const square = computeLayout({ house: { width: 1280, height: 1280, roofRow: null }, zoom: 1.0, roofAt: 0.18 })
printBox('house picture', square.house)
check('picture is wider than before enlarging (1280)', square.house.width, (1280 * 0.82) / 0.72, 1e-9)
check('picture bottom is at or below the card bottom (no gap)', Math.max(0, 1280 - (square.house.y + square.house.height)), 0)
check('picture top is at or above the card top (no gap)', Math.max(0, square.house.y), 0)
check('roof line of the picture sits at 18% of the card', square.house.y + 0.28 * square.house.height, 230.4)
check('picture is centred', square.house.x, (1280 - square.house.width) / 2)

console.log('3. The same square picture when its roof is found at row 300')
const found = computeLayout({ house: { width: 1280, height: 1280, roofRow: 300 }, zoom: 1.0, roofAt: 0.18 })
printBox('house picture', found.house)
check('roof line sits at 18% of the card', found.house.y + 300 * (found.house.width / 1280), 230.4)
check('no gap at the bottom', Math.max(0, 1280 - (found.house.y + found.house.height)), 0)

/* ---------- 4. Finding the roof row in pixels ---------- */
console.log('4. Finding the roof row in a made-up picture, 100 x 50 pixels')
const width = 100
const height = 50
const rgba = new Uint8ClampedArray(width * height * 4).fill(255) // white picture
const darkRow = (row, columns) => {
  for (let column = columns[0]; column < columns[1]; column++) {
    const offset = (row * width + column) * 4
    rgba[offset] = rgba[offset + 1] = rgba[offset + 2] = 20 // nearly black
  }
}
darkRow(20, [0, 5]) // a few dark pixels at the left: too small to be a roof
check('a few dark pixels on row 20 are ignored (null = no roof)', findRoofRow(rgba, width, height) ?? -1, -1)
darkRow(31, [20, 32]) // 12 of the 60 middle columns = 20%: more than 10%
check('a wide dark row is the roof', findRoofRow(rgba, width, height), 31)

/* ---------- 5. A 2048 card is the 1280 card times 1.6 ---------- */
console.log('5. The same card at 2048 px: every fixed size is 1.6 times as big')
const big = computeLayout({
  cardSize: 2048, house, zoom: 1.18, roofAt: 0.18, plans, planBottom: 0.88, logo: { width: 1031, height: 500 },
})
check('plan width', big.plans[0].width, 1.6 * two.plans[0].width)
check('plan top', big.plans[0].y, 1.6 * two.plans[0].y)
check('plan bottom', big.plans[0].y + big.plans[0].height, 1.6 * 1126.4)
check('title font size', big.title.fontSize, 195.2)
check('title baseline (1.6 x 179.8: the title sits at its usual place, 3% down, see section 13)', big.title.baseline, 1.6 * 179.8)
check('title x', big.title.x, 1.6 * 72)
check('title outline', big.title.outlineWidth, 1.6 * 1.9)
check('title shadow blur', big.title.shadow.blur, 1.6 * 18.1)
check('title shadow left', big.title.shadow.offsetX, -1.6 * 7.6)
check('title shadow down', big.title.shadow.offsetY, 1.6 * 7.6)
check('glow blur (1.6 x 19)', big.glowBlur, 1.6 * 19)
check('logo width', big.logo.width, 1.6 * 128)
check('logo x', big.logo.x, 1.6 * 32)
check('logo bottom edge above the card bottom', 2048 - (big.logo.y + big.logo.height), 1.6 * 12)
printBox('logo', big.logo)
console.log(`  title font: ${big.title.font}`)
console.log(`  fade stops: ${big.fade.map((stop) => `${stop.at} -> ${stop.opacity}`).join(', ')}`)
check('house picture width', big.house.width, 1.6 * two.house.width)

console.log('6. The title numbers on the 1280 card')
check('title font size', two.title.fontSize, 122)
// The capitals of the title start 56 px (4.4% of the card) below the top edge, as before v1.2.13.26, and the usual shift down
// of the "Title up/down" slider adds 3% (38.4 px): the baseline is 56 + 122 x 0.7 + 38.4 = 179.8 px (section 13).
check('title baseline (56 + 122 x 0.7 + 0.03 x 1280)', two.title.baseline, 179.8)
check('title x', two.title.x, 72)

/* ---------- 7. Sky above the house picture when the roof line is set low ---------- */
// The picture is no longer enlarged to reach the roof line. It keeps the size given by the zoom,
// and the space that appears above it is filled with sky (drawSky in conceptCardPaint.js).
console.log('7. A 720x720 picture with its roof at 25% of its height, zoom 1.0, roof line at 30%, card 720')
const squarePicture = { width: 720, height: 720, roofRow: 180 }
const lowRoof = computeLayout({ cardSize: 720, house: squarePicture, zoom: 1.0, roofAt: 0.3 })
printBox('house picture', lowRoof.house)
console.log(`  sky above the picture: ${round(lowRoof.house.skyTop)} px`)
check('picture width is 720 px: the zoom alone sets it (before, it was enlarged to 864 px to reach the roof line)', lowRoof.house.width, 720)
check('picture height is 720 px', lowRoof.house.height, 720)
check('picture top is 36 px below the card top (roof line 216 minus the 180 px of sky in the picture)', lowRoof.house.y, 36)
check('skyTop is the gap above the picture', lowRoof.house.skyTop, 36)
check('roof line sits at 30% of the card', lowRoof.house.y + 180 * (lowRoof.house.width / 720), 0.3 * 720)

console.log('   The same picture with the roof line at 26% (the default)')
const defaultRoof = computeLayout({ cardSize: 720, house: squarePicture, zoom: 1.0, roofAt: 0.26 })
check('picture top is 7.2 px below the card top', defaultRoof.house.y, 7.2)
check('skyTop is 7.2 px', defaultRoof.house.skyTop, 7.2)

console.log('   The same picture with the roof line at 20%: the picture reaches the top of the card')
const highRoof = computeLayout({ cardSize: 720, house: squarePicture, zoom: 1.0, roofAt: 0.2 })
printBox('house picture', highRoof.house)
check('to reach the bottom the picture is enlarged to 768 px', highRoof.house.width, 768)
check('picture top is 48 px above the card top', highRoof.house.y, -48)
check('skyTop is 0 when the picture already reaches the card top', highRoof.house.skyTop, 0)

console.log('   The same picture with the roof line at 12%: the bottom of the card needs more picture')
const lowestRoof = computeLayout({ cardSize: 720, house: squarePicture, zoom: 1.0, roofAt: 0.12 })
printBox('house picture', lowestRoof.house)
check('the picture is still enlarged to reach the bottom of the card (844.8 px wide)', lowestRoof.house.width, 844.8)
check('picture bottom is at the card bottom', lowestRoof.house.y + lowestRoof.house.height, 720)
check('skyTop is 0', lowestRoof.house.skyTop, 0)

/* ---------- 8. The "left/right" sliders ---------- */
console.log('8. The "left/right" sliders: a shift of 0.1 of the card width moves things 128 px right on a 1280 card')
const unshifted = computeLayout({ house: squarePicture, zoom: 1.0, roofAt: 0.26, plans })
const shifted = computeLayout({ house: squarePicture, zoom: 1.0, roofAt: 0.26, plans, houseShiftX: 0.1, planShiftX: 0.1 })
printBox('house picture, shifted', shifted.house)
check('house picture x without a shift (centred)', unshifted.house.x, 0)
check('houseShiftX 0.1 moves the house box 128 px right', shifted.house.x - unshifted.house.x, 128)
check('   and nothing else about the house box changes', shifted.house.y - unshifted.house.y, 0)
check('   same width', shifted.house.width - unshifted.house.width, 0)
check('   same skyTop', shifted.house.skyTop - unshifted.house.skyTop, 0)
check('planShiftX 0.1 moves the left plan box 128 px right', shifted.plans[0].x - unshifted.plans[0].x, 128)
check('   and the right plan box 128 px right', shifted.plans[1].x - unshifted.plans[1].x, 128)
check('   the plans keep their size', shifted.plans[0].width - unshifted.plans[0].width, 0)
check('   and their height on the card', shifted.plans[0].y - unshifted.plans[0].y, 0)
const shiftedLeft = computeLayout({ house: squarePicture, zoom: 1.0, roofAt: 0.26, plans, houseShiftX: -0.2, planShiftX: -0.05 })
check('a negative houseShiftX moves the house to the left (-0.2 = 256 px)', shiftedLeft.house.x - unshifted.house.x, -256)
check('a negative planShiftX moves the plans to the left (-0.05 = 64 px)', shiftedLeft.plans[0].x - unshifted.plans[0].x, -64)

/* ---------- 9. The title position sliders ---------- */
// The two sliders at the end of the Positioning group move the title. "Title left/right" moves it sideways by a
// share of the card width (titleShiftX). "Title up/down" moves it up or down by a share of the card height
// (titleShiftY). The numbers of the title that are not its place stay as they are.
console.log('9. The title position sliders: the title moves by a share of the card width and of the card height')
// A titleShiftY of s puts the baseline at (56 + 122 x 0.7) + s x 1280 px. Without a shift given, the slider sits at its usual
// value, 3% down (DEFAULT_TITLE_SHIFT_Y), so the baseline is then 141.4 + 38.4 = 179.8 px (section 13).
const logo = { width: 1031, height: 500 }
const titleBefore = computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans, logo }) // no title shift given: the usual place
const titleRight = computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans, logo, titleShiftX: 0.05 })
check('titleShiftX 0.05 puts the title x at 72 + 0.05 x 1280 = 136 (64 px to the right)', titleRight.title.x, 72 + 0.05 * 1280)
check('   and leaves the baseline where it was', titleRight.title.baseline - titleBefore.title.baseline, 0)
const titleDown = computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans, logo, titleShiftY: 0.06 })
check('titleShiftY 0.06 puts the baseline at 141.4 + 0.06 x 1280 = 218.2 px, 3% (38.4 px) lower than the usual place', titleDown.title.baseline, 141.4 + 0.06 * 1280)
check('   and leaves x where it was', titleDown.title.x - titleBefore.title.x, 0)
const titleLeftUp = computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans, logo, titleShiftX: -0.1, titleShiftY: -0.02 })
check('a negative titleShiftX moves the title to the left (-0.1 = 128 px: x is 72 - 128 = -56)', titleLeftUp.title.x, 72 - 128)
check('a negative titleShiftY moves the title up (-0.02 = 25.6 px: baseline is 141.4 - 25.6 = 115.8)', titleLeftUp.title.baseline, 141.4 - 25.6)
// Everything about the title except its place, and everything else on the card, compared as text
const restOfTitle = (title) => JSON.stringify({ fontSize: title.fontSize, outlineWidth: title.outlineWidth, font: title.font, shadow: title.shadow })
const restOfCard = (layout) => JSON.stringify({ house: layout.house, plans: layout.plans, glowBlur: layout.glowBlur, logo: layout.logo })
check('nothing else about the title changes: size, outline, shadow and font stay as they are',
  [titleRight, titleDown, titleLeftUp].every((layout) => restOfTitle(layout.title) === restOfTitle(titleBefore.title)) ? 1 : 0, 1)
check('nothing else on the card moves: house picture, floor plans and logo stay where they are',
  [titleRight, titleDown, titleLeftUp].every((layout) => restOfCard(layout) === restOfCard(titleBefore)) ? 1 : 0, 1)

console.log('   Without a title shift the title is at its usual place')
check('title x with no shift given', titleBefore.title.x, 72)
check('title baseline with no shift given: the usual 3% down (141.4 + 38.4 = 179.8)', titleBefore.title.baseline, 179.8)
const titleZero = computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans, logo, titleShiftX: 0, titleShiftY: 0 })
check('a shift of 0 gives the same x as no shift', titleZero.title.x - titleBefore.title.x, 0)
check('   but with titleShiftY 0 the title is 3% (38.4 px) higher than its usual place: the baseline is 141.4', titleZero.title.baseline - titleBefore.title.baseline, -0.03 * 1280)
const titleUsual = computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans, logo, titleShiftX: 0, titleShiftY: DEFAULT_TITLE_SHIFT_Y })
check('   and the usual shift given as a number gives the same baseline as no shift', titleUsual.title.baseline - titleBefore.title.baseline, 0)
check('the usual shifts are 0 to the side and 0.03 (3%) down', DEFAULT_TITLE_SHIFT_X === 0 && DEFAULT_TITLE_SHIFT_Y === 0.03 ? 1 : 0, 1)

console.log('   The same shifts on other card sizes: the shift is a share of this card, so it grows with the card')
const bigShifted = computeLayout({ cardSize: 2048, house, zoom: 1.18, roofAt: 0.18, plans, logo, titleShiftX: 0.05, titleShiftY: 0.03 })
check('on a 2048 card, titleShiftX 0.05 puts x at 1.6 x 72 + 0.05 x 2048 = 217.6', bigShifted.title.x, 1.6 * 72 + 0.05 * 2048)
check('   and titleShiftY 0.03 puts the baseline at 1.6 x 141.4 + 0.03 x 2048 = 287.68 (1.6 x 179.8)', bigShifted.title.baseline, 1.6 * 141.4 + 0.03 * 2048)
const previewShifted = computeLayout({ cardSize: 720, house: squarePicture, zoom: 1.0, roofAt: 0.26, titleShiftX: 0.1, titleShiftY: 0.05 })
check('on the 720 px preview, a shift of 0.1 puts x at 72 x 720 / 1280 + 0.1 x 720 = 112.5', previewShifted.title.x, 72 * (720 / 1280) + 0.1 * 720)
check('   and a shift of 0.05 puts the baseline at 141.4 x 720 / 1280 + 0.05 x 720 = 115.5375', previewShifted.title.baseline, 141.4 * (720 / 1280) + 0.05 * 720)

/* ---------- 10. The "Dark and glow" sliders ---------- */
// The four sliders of the "Dark and glow" group set the size and the strength of the glow around each floor
// plan, where the dark fade begins, and how dark the bottom of the card gets. The layout is given the size in
// pixels on a 1280 card, the strength as a number from 0 upwards (1 = the usual glow), and the two fade values
// as shares from 0 to 1.
const stopsText = (fade) => fade.map((stop) => `${stop.at} -> ${stop.opacity}`).join(', ')
const withGlow = (glow) => computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans, logo, ...glow }) // the card of section 9, with glow settings
/** Compare the places and the opacities of the four fade stops with the expected ones. */
function checkStops(name, fade, places, opacities) {
  const right = fade.length === 4
    && fade.every((stop, index) => Math.abs(stop.at - places[index]) <= 1e-6 && Math.abs(stop.opacity - opacities[index]) <= 1e-6)
  check(`${name}: ${stopsText(fade)}`, right ? 1 : 0, 1)
  if (!right) console.log(`             expected ${places.join(', ')} and ${opacities.join(', ')}`)
}

console.log('10. The "Dark and glow" sliders: glow size, glow strength, where the fade starts and how dark it gets')
console.log('   Glow size: in pixels on a 1280 card, and it grows with the card')
check('glowBlur 38 gives a blur of 38 px on a 1280 card', withGlow({ glowBlur: 38 }).glowBlur, 38)
check('   and 38 x 1.6 = 60.8 px on a 2048 card', computeLayout({ cardSize: 2048, house, zoom: 1.18, roofAt: 0.18, plans, logo, glowBlur: 38 }).glowBlur, 60.8)
check('   exactly 60.8, with no long decimal tail (the number ends up in the blur filter)', computeLayout({ cardSize: 2048, house, zoom: 1.18, roofAt: 0.18, plans, logo, glowBlur: 38 }).glowBlur === 60.8 ? 1 : 0, 1)
check('glowBlur 0 gives no blur (the glow is switched off)', withGlow({ glowBlur: 0 }).glowBlur, 0)
check('glowStrength 0.5 is passed on unchanged', withGlow({ glowStrength: 0.5 }).glowStrength, 0.5)
check('   and is not stretched with a 2048 card', computeLayout({ cardSize: 2048, house, zoom: 1.18, roofAt: 0.18, plans, logo, glowStrength: 1.5 }).glowStrength, 1.5)

console.log('   Dark starts at 20%: the first stop moves up to 0.2; the other three keep their places in proportion')
const earlyFade = withGlow({ fadeStart: 0.2 })
console.log(`    stops: ${stopsText(earlyFade.fade)}`)
checkStops('fadeStart 0.2 gives the places 0.2, 0.4667, 0.8, 1 with the usual opacities', earlyFade.fade, [0.2, 0.4667, 0.8, 1], [0, 0.5722, 0.7191, 0.75])
checkStops('fadeStart 0.6 (the top of the slider) gives the places 0.6, 0.7333, 0.9, 1', withGlow({ fadeStart: 0.6 }).fade, [0.6, 0.7333, 0.9, 1], [0, 0.5722, 0.7191, 0.75])

console.log('   Darkness 100%: every opacity grows in proportion, the places stay')
const fullDark = withGlow({ darkness: 1 })
console.log(`    stops: ${stopsText(fullDark.fade)}`)
checkStops('darkness 1 gives the opacities 0, 0.7629, 0.9588, 1 at the usual places', fullDark.fade, [0.4, 0.6, 0.85, 1], [0, 0.7629, 0.9588, 1])
checkStops('darkness 0.5 (the bottom of the slider) gives the opacities 0, 0.3815, 0.4794, 0.5', withGlow({ darkness: 0.5 }).fade, [0.4, 0.6, 0.85, 1], [0, 0.3815, 0.4794, 0.5])
checkStops('fadeStart 0.2 and darkness 1 together give 0.2, 0.4667, 0.8, 1 and 0, 0.7629, 0.9588, 1', withGlow({ fadeStart: 0.2, darkness: 1 }).fade, [0.2, 0.4667, 0.8, 1], [0, 0.7629, 0.9588, 1])
check('no long decimal tails: every stop number is its own value rounded to 4 decimals',
  [earlyFade, fullDark].every((layout) => layout.fade.every((stop) => stop.at === Number(stop.at.toFixed(4)) && stop.opacity === Number(stop.opacity.toFixed(4)))) ? 1 : 0, 1)

console.log('   The default values')
// Since v1.2.13.26 the usual glow is 19 px, the blur of the template's own glow (Michael, 2026-12-21: "the glow
// size u put in should be around 15 to 20 px"). From v1.2.13.7 to v1.2.13.25 it was 34 px, and 19 px before that.
check('the default glow blur is 19 px on a 1280 card', withGlow({}).glowBlur, 19)
check('   and 30.4 px on a 2048 card', computeLayout({ cardSize: 2048, house, zoom: 1.18, roofAt: 0.18, plans, logo }).glowBlur, 30.4)
check('   exactly 30.4, with no long decimal tail', computeLayout({ cardSize: 2048, house, zoom: 1.18, roofAt: 0.18, plans, logo }).glowBlur === 30.4 ? 1 : 0, 1)
check('the default glow strength is 1', withGlow({}).glowStrength, 1)
// The dark fade begins at 40% of the card, a fixed number (as before v1.2.13.26; Michael, 2026-12-21: "keep dark default what u
// have is good"), and the bottom of the card is 75% dark (since v1.2.13.26; it was 97% before). The three lower stops keep
// their share of the way down the card.
checkStops('the default fade is the usual shape', withGlow({}).fade, [0.4, 0.6, 0.85, 1], [0, 0.5722, 0.7191, 0.75])
check('   the same as FADE_STOPS, place by place and opacity by opacity', JSON.stringify(withGlow({}).fade) === JSON.stringify(FADE_STOPS) ? 1 : 0, 1)
check('a glow size, a strength, a start and a darkness given as the defaults give the same as none given',
  JSON.stringify(withGlow({ glowBlur: DEFAULT_GLOW_BLUR, glowStrength: DEFAULT_GLOW_STRENGTH, fadeStart: DEFAULT_FADE_START, darkness: DEFAULT_DARKNESS })) === JSON.stringify(withGlow({})) ? 1 : 0, 1)
check('the four defaults are 19, 1, 0.4 and 0.75', DEFAULT_GLOW_BLUR === 19 && DEFAULT_GLOW_STRENGTH === 1 && DEFAULT_FADE_START === 0.4 && DEFAULT_DARKNESS === 0.75 ? 1 : 0, 1)
check('the default plan widths are 0.55 with one plan and 0.44 with two', DEFAULT_PLAN_WIDTH[1] === 0.55 && DEFAULT_PLAN_WIDTH[2] === 0.44 ? 1 : 0, 1)

console.log('   Nothing else on the card moves when the glow or the fade is changed')
// Everything except the glow and the fade, compared as text
const restWithoutGlow = (layout) => JSON.stringify({ house: layout.house, plans: layout.plans, title: layout.title, logo: layout.logo })
const changed = [withGlow({ glowBlur: 38 }), withGlow({ glowStrength: 0 }), withGlow({ fadeStart: 0.2 }), withGlow({ darkness: 1 }), withGlow({ glowBlur: 60, glowStrength: 2, fadeStart: 0.6, darkness: 0.5 })]
check('house picture, floor plans, title and logo stay exactly where they are', changed.every((layout) => restWithoutGlow(layout) === restWithoutGlow(withGlow({}))) ? 1 : 0, 1)

/* ---------- 11. The setting that follows the card until its slider is moved (v1.2.13.26): the house zoom ---------- */
// Michael, 2026-12-21: "using house zoom to get it taking up 90% left to right too is important". The page keeps null for "it
// follows" and calls fittedZoom for the number. Once the slider is moved the page passes the number of the slider instead.
// The first build of v1.2.13.26 also made the start of the dark fade follow the house base line; Michael then said "keep dark
// default what u have is good", so that was taken out again: the start is the fixed number 40% (section 11b).
console.log('11. One setting follows the card until its slider is moved: the zoom of the house picture')
console.log('   The zoom that fits the roof: 0.90 divided by the width of the roof as a share of the picture, kept between 1.00 and 1.60')
check('the roof is fitted to 90% of the card', FITTED_ROOF_WIDTH === 0.9 ? 1 : 0, 1)
check('a roof from 7.5% to 92.5% of the picture (85% wide): 0.90 / 0.85 = 1.0588, so 1.06', fittedZoom({ left: 0.075, right: 0.925 }), 1.06)
check('a roof from 20% to 80% (60% wide): 0.90 / 0.60 = 1.50', fittedZoom({ left: 0.2, right: 0.8 }), 1.5)
check('a narrow roof, half of the picture wide: 0.90 / 0.50 = 1.80, kept at the top of the slider: 1.60', fittedZoom({ left: 0.25, right: 0.75 }), 1.6)
check('a roof as wide as the picture: 0.90 / 1 = 0.90, kept at the bottom of the slider: 1.00 (the picture is never made smaller)', fittedZoom({ left: 0, right: 1 }), 1)
check('a roof from column 81 to column 319 of a picture 400 px wide (the pretend house of the page test): 0.90 / 0.595 = 1.5126, so 1.51', fittedZoom({ left: 81 / 400, right: 319 / 400 }), 1.51)
check('the zoom is always a number with two decimals, as the slider moves', [0.075, 0.1, 0.123, 0.333, 0.4999].every((edge) => { const value = fittedZoom({ left: edge, right: 1 - edge }); return value === Number(value.toFixed(2)) }) ? 1 : 0, 1)
check('without a roof line the zoom is 1.00', fittedZoom(null), DEFAULT_ZOOM)
check('a roof line without ends (a dark sky at the top of the picture) gives 1.00 too', fittedZoom({ left: null, right: null }), 1)
check('and so does a roof whose two ends do not make a width', fittedZoom({ left: 0.6, right: 0.4 }) === 1 && fittedZoom({ left: 0.5, right: 0.5 }) === 1 ? 1 : 0, 1)
console.log('   The picture is drawn with that zoom, and the roof then fills about 90% of the card')
const roofHouse = { width: 400, height: 400, roofRow: 100 } // a square picture with its roof line a quarter of the way down
const fitted = computeLayout({ house: roofHouse, zoom: fittedZoom({ left: 0.075, right: 0.925 }) })
check('a picture whose roof is 85% of it, at the zoom that fits: the picture is 1.06 x 1280 = 1356.8 px wide', fitted.house.width, 1356.8)
check('   so its roof is 85% of that, 1153.28 px: 90.1% of the card', 0.85 * fitted.house.width, 1153.28)
const fittedNarrow = computeLayout({ house: roofHouse, zoom: fittedZoom({ left: 0.2, right: 0.8 }) })
check('a picture whose roof is 60% of it: the picture is 1920 px wide and the roof 1152 px, 90% of the card', fittedNarrow.house.width === 1920 && 0.6 * fittedNarrow.house.width === 1152 ? 1 : 0, 1)
console.log('   Once the "House zoom" slider is moved, the zoom is the number of the slider')
const movedZoom = computeLayout({ house: roofHouse, zoom: 1.3 })
check('the slider at 1.30: the picture is 1.30 x 1280 = 1664 px wide, whatever its roof', movedZoom.house.width, 1664)
check('   and the roof line still sits at its usual place (26% of the card)', movedZoom.house.roofY, 0.26 * 1280)

/* ---------- 11b. The start of the dark fade is a fixed number: 40% (it does not follow the house base line) ---------- */
// The first build of v1.2.13.26 had the start follow the house base line (3% below it) until the "Dark starts at" slider
// was moved. Michael, 2026-12-21: "keep dark default what u have is good". The fade now begins at 40% until the slider is
// moved, as before, and nothing of the following is left in the layout.
console.log('11b. The start of the dark fade is a fixed number: 40% by default, and nothing follows the house base line')
check('the usual start of the fade is 0.4 (40% of the card)', DEFAULT_FADE_START, 0.4)
check('the layout has no function that works out a start following the house base line (followedFadeStart is gone)', typeof layoutMaths.followedFadeStart === 'undefined' ? 1 : 0, 1)
check('   and no constant for a fade below the base line or a range keeping that start on the slider (FADE_BELOW_BASE and FADE_START_RANGE are gone)',
  !('FADE_BELOW_BASE' in layoutMaths) && !('FADE_START_RANGE' in layoutMaths) ? 1 : 0, 1)
check('the first stop of the usual fade is at 0.4', FADE_STOPS[0].at, 0.4)
checkStops('a card with no start given begins its fade at 0.4; the other stops are at 0.6, 0.85 and 1', computeLayout({}).fade, [0.4, 0.6, 0.85, 1], [0, 0.5722, 0.7191, 0.75])
checkStops('once the "Dark starts at" slider is moved to 30%, the fade begins at 0.3 and stays there (the other stops at 0.5333, 0.825 and 1)', computeLayout({ fadeStart: 0.3 }).fade, [0.3, 0.5333, 0.825, 1], [0, 0.5722, 0.7191, 0.75])
check('a start given as the usual 0.4 gives the same fade as none given',
  JSON.stringify(computeLayout({ fadeStart: DEFAULT_FADE_START }).fade) === JSON.stringify(computeLayout({}).fade) ? 1 : 0, 1)
check('the zoom that follows the roof is still there (the other setting of the first build stayed)', typeof layoutMaths.fittedZoom === 'function' ? 1 : 0, 1)

/* ---------- 12. The place of the title from left to right (v1.2.13.26) ---------- */
// Michael, 2026-12-21: "with title u have "centered" as on the left, go ahead and do center as middle, right as right
// and left as left but it defaults to where u have it "centered" now". Left is the place the title always had.
console.log('12. The place of the title from left to right: Left, Center or Right')
check('the usual place is left, and there are three places', DEFAULT_TITLE_ALIGN === 'left' && TITLE_ALIGNS.join() === 'left,center,right' ? 1 : 0, 1)
const placed = (titleAlign, more = {}) => computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans, logo, titleAlign, ...more })
check('left: every line starts 72 px from the left edge, exactly where the title was before', placed('left').title.x, 72)
check('center: every line has its middle at 640 px, the middle of the card', placed('center').title.x, 640)
check('right: every line ends 72 px from the right edge, at 1208 px', placed('right').title.x, 1208)
check('the layout says which place the title has', [placed('left'), placed('center'), placed('right')].map((layout) => layout.title.align).join() === 'left,center,right' ? 1 : 0, 1)
check('with no place given the title is at the left', placed(undefined).title.align === 'left' && placed(undefined).title.x === 72 ? 1 : 0, 1)
check('and with a word that is not one of the three', placed('middle').title.align === 'left' && placed('middle').title.x === 72 ? 1 : 0, 1)
console.log('   The "Title left/right" slider then shifts the title from its place')
check('center, shifted 5% to the right: 640 + 64 = 704', placed('center', { titleShiftX: 0.05 }).title.x, 704)
check('right, shifted 5% to the right: 1208 + 64 = 1272', placed('right', { titleShiftX: 0.05 }).title.x, 1272)
check('right, shifted 10% to the left: 1208 - 128 = 1080', placed('right', { titleShiftX: -0.1 }).title.x, 1080)
check('left, shifted 10% to the left: 72 - 128 = -56, as before', placed('left', { titleShiftX: -0.1 }).title.x, -56)
console.log('   On other card sizes every place grows with the card')
check('on a 2048 px card: left 115.2, center 1024, right 1932.8', [computeLayout({ cardSize: 2048, titleAlign: 'left' }).title.x, computeLayout({ cardSize: 2048, titleAlign: 'center' }).title.x, computeLayout({ cardSize: 2048, titleAlign: 'right' }).title.x].join() === '115.2,1024,1932.8' ? 1 : 0, 1)
check('on the 720 px preview: left 40.5, center 360, right 679.5', [computeLayout({ cardSize: 720, titleAlign: 'left' }).title.x, computeLayout({ cardSize: 720, titleAlign: 'center' }).title.x, computeLayout({ cardSize: 720, titleAlign: 'right' }).title.x].join() === '40.5,360,679.5' ? 1 : 0, 1)
console.log('   The lines of the title keep the same room in every place: the card minus 72 px on each side')
check('1136 px on a 1280 card, in all three places', ['left', 'center', 'right'].every((titleAlign) => placed(titleAlign).title.maxWidth === 1136) ? 1 : 0, 1)
check('1817.6 px on a 2048 card', computeLayout({ cardSize: 2048, titleAlign: 'center' }).title.maxWidth, 1817.6)
check('639 px on the 720 px preview', computeLayout({ cardSize: 720, titleAlign: 'right' }).title.maxWidth, 639)
check('the room does not change when the title is shifted', placed('left', { titleShiftX: 0.2 }).title.maxWidth === 1136 && placed('center', { titleShiftX: -0.1 }).title.maxWidth === 1136 ? 1 : 0, 1)
console.log('   Nothing else about the title, and nothing else on the card, changes with the place')
const titleExceptPlace = (title) => JSON.stringify({ baseline: title.baseline, fontSize: title.fontSize, outlineWidth: title.outlineWidth, font: title.font, shadow: title.shadow, maxWidth: title.maxWidth })
check('the baseline, the size, the outline, the shadow, the font and the room of the lines are the same', ['center', 'right'].every((titleAlign) => titleExceptPlace(placed(titleAlign).title) === titleExceptPlace(placed('left').title)) ? 1 : 0, 1)
const cardExceptTitle = (layout) => JSON.stringify({ house: layout.house, fade: layout.fade, glowBlur: layout.glowBlur, plans: layout.plans, logo: layout.logo })
check('house picture, fade, glow, floor plans and logo stay where they are', ['center', 'right'].every((titleAlign) => cardExceptTitle(placed(titleAlign)) === cardExceptTitle(placed('left'))) ? 1 : 0, 1)

/* ---------- 13. The usual place of the title: 3% lower than before, the capitals at 7.4% of the card ---------- */
// Michael, 2026-12-21: "i would default the title to 2-3% down"; his own saved card has the "Title up/down" slider at 3.
// So TITLE_TOP is 56 px again (4.4% of the card, as before v1.2.13.26; the first build of v1.2.13.26 had 32 px, 2.5%),
// and the usual value of the "Title up/down" slider is 3% down. Together the capital letters start 94.4 px (7.4%) below
// the top edge of a 1280 px card.
console.log('13. The usual place of the title: 3% lower than the place before, so the capitals start at 7.4% of the card')
check('56 px of space above the capital letters on the 1280 px card, before the slider', TITLE_TOP, 56)
check('   which is 4.375% of the card: about 4.4%', TITLE_TOP / REFERENCE_CARD_SIZE, 0.04375)
check('the usual value of the "Title up/down" slider is 0.03 (3% of the card down)', DEFAULT_TITLE_SHIFT_Y, 0.03)
const usualTitle = computeLayout({}).title
check('so the baseline is 56 + 0.7 x 122 + 0.03 x 1280 = 179.8 px', usualTitle.baseline, 179.8)
check('the capitals of the title start at 179.8 - 0.7 x 122 = 94.4 px below the top edge', usualTitle.baseline - 0.7 * 122, 94.4)
check('   which is 7.375% of the card: about 7.4%', (usualTitle.baseline - 0.7 * 122) / REFERENCE_CARD_SIZE, 0.07375)
check('   3% (38.4 px) lower than the place before, 56 px', (usualTitle.baseline - 0.7 * 122) - TITLE_TOP, 0.03 * REFERENCE_CARD_SIZE)
check('a shift of 0 given by hand leaves the title at 56 px: the capitals start at 4.4% of the card', computeLayout({ titleShiftY: 0 }).title.baseline - 0.7 * 122, 56)
check('on a 2048 px card the capitals start 94.4 x 1.6 = 151.04 px below the top edge', computeLayout({ cardSize: 2048 }).title.baseline - 0.7 * 195.2, 151.04)
check('   and on the 720 px preview 53.1 px', computeLayout({ cardSize: 720 }).title.baseline - 0.7 * 68.63, 53.1, 0.01)
check('with "Title up/down" at its top (-2%) the capitals still start on the card, 30.4 px below its top edge', computeLayout({ titleShiftY: -0.02 }).title.baseline - 0.7 * 122, 30.4)
check('with the usual values the title clears the roof at 26%: the title ends at 16.1% of the card, almost 10% above the roof line',
  computeLayout({ house, roofAt: 0.26 }).title.baseline + 0.22 * 122 < 0.26 * 1280 - 0.02 * 1280 ? 1 : 0, 1)

/* ---------- 14. Two floor plans stacked: Level 1 above Level 2 (v1.2.13.28) ---------- */
// Michael, 2026-12-21: "this a rare case and maybe we can check mark it.... Where floorplans can kinda stack can you do
// that and see how that would be". Two very wide floor plans (Silverton: about 3:1) are tiny when they sit side by side, 44%
// of the card wide each. So Step 3 has a check mark, "Stack the floor plans", and with it on the layout is given planStack: true.
// Level 1 then lies above Level 2. BOTH PLANS GET THE SAME WIDTH and keep their own shape (the card Michael approved,
// 2026-12-21; the first build of v1.2.13.28 gave them the same height, which made a 3:1 plan and a 2.7:1 plan 48% and 43%
// wide), so each is centred, with 2% of the card between them. Level 2 ends where planBottom says (88% by default). The stack
// fills the room from there up to 2% BELOW THE HOUSE BASE LINE: the line placed with "House base" (houseBase), or 52% of the
// card (assumed) until it is placed. So the top of the stack is at 54% until the line is placed, and also with the line placed
// at 52%. (In the first build a placed line made the stack start right at the line, so the first check and the Spacing numbers
// always warned.) The common width is the room without the gap, divided by the height the two plans together have for one
// pixel of width (1 / shape of each plan, shape = width / height). The width is never more than 80% of the card, and never
// less than what keeps the flatter plan 4% of the card tall. When the 80% cap stops the plans from filling the room, the stack
// still ends where planBottom says and starts lower. "Floor plan size" (planWidth) has no effect while the plans are stacked.
// The numbers of the module are read from the module itself, so that this section also runs on a copy of the page from
// before v1.2.13.28 (there its checks fail, instead of the test stopping).
console.log('14. Two floor plans stacked: Level 1 above Level 2 (v1.2.13.28)')
const STACK_GAP = layoutMaths.STACK_PLAN_GAP // the room between two stacked plans, as a share of the card
const STACK_MAX_WIDTH = layoutMaths.STACK_PLAN_MAX_WIDTH // the most both stacked plans are wide, as a share of the card
const STACK_MIN_HEIGHT = layoutMaths.STACK_PLAN_MIN_HEIGHT // the least each stacked plan is tall, as a share of the card
const STACK_BELOW_BASE = layoutMaths.STACK_ROOM_BELOW_BASE // how far the stack starts below the house base line, as a share of the card
const PLAN3 = { width: 3000, height: 1000 } // a plan about 3:1, as wide as the Silverton plans
const PLAN27 = { width: 2700, height: 1000 } // a plan about 2.7:1
const WIDE_TWO = [PLAN3, PLAN27]
const PER_WIDTH = 1 / 3 + 1 / 2.7 // how tall the two plans are together for one pixel of their common width: 0.7037
const stackLayout = (more = {}) => computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans: WIDE_TWO, logo, planStack: true, ...more })
const sideLayout = (more = {}) => computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans: WIDE_TWO, logo, ...more })
const sameBoxes = (a, b) => JSON.stringify(a) === JSON.stringify(b)

console.log('   Two plans of 3:1 and 2.7:1 on a 1280 px card, the base line of the house not placed, plans ending at 88%')
const stacked = stackLayout()
const [top, bottom] = stacked.plans // Level 1 lies above Level 2
printBox('Level 1 (3:1), on top', top)
printBox('Level 2 (2.7:1), below', bottom)
check('the layout says that the plans are stacked (planStack), and says so only with two plans',
  stacked.planStack === true && sideLayout().planStack === false && computeLayout({ plans: [PLAN3], planStack: true }).planStack === false ? 1 : 0, 1)
check('Level 1, the first plan, lies above Level 2', top.y + top.height <= bottom.y ? 1 : 0, 1)
check('both plans are as wide as each other', top.width - bottom.width, 0)
// The room runs from 54% (52%, the assumed base of the house, plus 2%) down to 88%: 34% of the card, 32% without the 2% gap.
// For one pixel of their width the 3:1 plan is 1/3 px tall and the 2.7:1 plan 1/2.7 px, 0.7037 px together.
check('that width is 45.5% of the card (582.06 px): the room from 54% to 88% without the gap, 32% of the card, divided by 1/3 + 1/2.7', top.width, 0.32 * 1280 / PER_WIDTH)
check('Level 1 keeps its own shape (3:1): 582.06 / 3 = 194.02 px tall (15.2% of the card)', top.height, 0.32 * 1280 / PER_WIDTH / 3)
check('Level 2 keeps its own shape (2.7:1): 582.06 / 2.7 = 215.58 px tall (16.8% of the card)', bottom.height, 0.32 * 1280 / PER_WIDTH / 2.7)
check('   so the two plans are not as tall as each other: the 2.7:1 plan is the taller one, as on the approved card', bottom.height - top.height, 0.32 * 1280 / PER_WIDTH / 2.7 - 0.32 * 1280 / PER_WIDTH / 3)
check('Level 1 is centred: x 348.97, so its middle is at 640', top.x, (1280 - 0.32 * 1280 / PER_WIDTH) / 2)
check('Level 2 has the same x, so its middle is at 640 too', bottom.x - top.x, 0)
check('the gap between the two plans is 2% of the card (25.6 px)', bottom.y - (top.y + top.height), 25.6)
check('Level 2 ends at 88% of the card (1126.4 px), where "Floor plan height" says', bottom.y + bottom.height, 1126.4)
check('the stack starts at 54% of the card (691.2 px): 52%, the assumed base of the house, plus 2%', top.y, 691.2)
check('so the top of the stack is not above the base line plus 2%', Math.max(0, top.y - 0.54 * 1280), 0)
check('Level 2 starts at 71.2% of the card (910.82 px)', bottom.y, 691.2 + 0.32 * 1280 / PER_WIDTH / 3 + 25.6)

console.log("   Michael's approved stacked card: the same plans, the base line not placed, plans ending at 95% ('Floor plan height' at 95)")
const approved = stackLayout({ planBottom: 0.95 }).plans
printBox('Level 1 (3:1), on top', approved[0])
printBox('Level 2 (2.7:1), below', approved[1])
// The room runs from 54% down to 95%: 41% of the card, 39% without the gap.
check('both plans are 55.4% of the card wide (709.39 px): the room from 54% to 95% without the gap, 39% of the card, divided by 1/3 + 1/2.7', approved[0].width, 0.39 * 1280 / PER_WIDTH)
check('   about 708 px, as measured on the approved card', Math.abs(approved[0].width - 708) <= 3 ? 1 : 0, 1)
check('   and both plans are as wide as each other', approved[1].width - approved[0].width, 0)
check('Level 1 starts at 54% of the card (691.2 px)', approved[0].y, 691.2)
check('   and is 236.46 px tall (709.39 / 3)', approved[0].height, 0.39 * 1280 / PER_WIDTH / 3)
check('   about 237 px, as measured on the approved card', Math.abs(approved[0].height - 237) <= 2 ? 1 : 0, 1)
check('   so it ends at 72.5% of the card (927.66 px)', approved[0].y + approved[0].height, 691.2 + 0.39 * 1280 / PER_WIDTH / 3)
check('Level 2 is 262.74 px tall (709.39 / 2.7)', approved[1].height, 0.39 * 1280 / PER_WIDTH / 2.7)
check('   about 263 px, as measured on the approved card', Math.abs(approved[1].height - 263) <= 2 ? 1 : 0, 1)
check('   and ends at 95% of the card (1216 px), where "Floor plan height" says', approved[1].y + approved[1].height, 1216)
check('   with the 2% gap between the two plans (25.6 px)', approved[1].y - (approved[0].y + approved[0].height), 25.6)
check('   and both plans centred: the same x, their middles at 640', approved[1].x - approved[0].x === 0 && Math.abs(approved[0].x + approved[0].width / 2 - 640) <= 1e-6 ? 1 : 0, 1)

console.log('   "Floor plan size" has no effect while the plans are stacked')
check('30%, 44% and 85% give the same stacked boxes (the slider is not used)',
  [0.3, 0.44, 0.85].every((planWidth) => sameBoxes(stackLayout({ planWidth }).plans, stacked.plans)) ? 1 : 0, 1)
check('   without the check mark the same plans are 44% of the card wide each, side by side',
  sideLayout().plans.every((box) => box.width === 563.2) && sideLayout().plans[0].x + sideLayout().plans[0].width <= sideLayout().plans[1].x ? 1 : 0, 1)

console.log('   "Floor plans left/right" still moves both plans sideways')
const stackRight = stackLayout({ planShiftX: 0.05 }).plans
const stackLeft = stackLayout({ planShiftX: -0.05 }).plans
check('5% to the right moves Level 1 64 px right', stackRight[0].x - top.x, 64)
check('   and Level 2 the same 64 px right, so the two stay one above the other', stackRight[1].x - bottom.x, 64)
check('   with the same sizes and heights', stackRight[0].width - top.width === 0 && stackRight[0].height - top.height === 0 && stackRight[1].y - bottom.y === 0 ? 1 : 0, 1)
check('   and its middle moves with it: both plans stay one above the other',
  Math.abs((stackRight[0].x + stackRight[0].width / 2) - (stackRight[1].x + stackRight[1].width / 2)), 0)
check('5% to the left moves Level 1 64 px left', stackLeft[0].x - top.x, -64)
check('   and Level 2 the same 64 px left', stackLeft[1].x - bottom.x, -64)

console.log('   The base line of the house, placed with "House base": the stack starts 2% below the line')
const onTheLine = stackLayout({ houseBase: 0.52 }).plans
printBox('Level 1, base line placed at 52%', onTheLine[0])
check('with the line placed at 52%, the stack starts 2% below the line, at 54% (691.2 px)', onTheLine[0].y, 691.2)
check('   so the card is the same as with the line not placed', sameBoxes(onTheLine, stacked.plans) ? 1 : 0, 1)
const at50 = stackLayout({ houseBase: 0.5 }).plans
printBox('Level 1, base line placed at 50%', at50[0])
// The room runs from 52% (the line at 50% plus 2%) down to 88%: 36% of the card, 34% without the gap.
check('with the line placed at 50%, the stack starts at 52% (665.6 px): 2% below the line', at50[0].y, 665.6)
check('   and fills the room down to 88%: both plans 48.3% of the card wide (618.44 px)', at50[0].width, 0.34 * 1280 / PER_WIDTH)
check('   both as wide as each other', at50[1].width - at50[0].width, 0)
check('   Level 1 206.15 px tall and Level 2 229.05 px tall', at50[0].height, 0.34 * 1280 / PER_WIDTH / 3)
check('   ', at50[1].height, 0.34 * 1280 / PER_WIDTH / 2.7)
check('   with the 2% gap (25.6 px)', at50[1].y - (at50[0].y + at50[0].height), 25.6)
check('   and Level 2 ends at 88% (1126.4 px)', at50[1].y + at50[1].height, 1126.4)
// The top of the stack lies 2% below the line to the last digit: the Spacing numbers (computeSpacing) compare the two without
// room for rounding, so a top that was a hundred-billionth of a pixel higher would make them call the gap too tight.
const spacingBelowLine = [30, 46, 50, 52, 60, 75].map((percent) => {
  const layout = stackLayout({ houseBase: percent / 100 })
  const gap = (Math.min(...layout.plans.map((box) => box.y)) - (percent / 100) * layout.cardSize) / layout.cardSize
  return [percent, gap]
})
check('for every placed line the room from the line to the top of the stack is 2% of the card, and never a hair less',
  spacingBelowLine.every(([, gap]) => gap >= 0.02 && gap < 0.02 + 1e-12) ? 1 : 0, 1)
const spacingBelowLine720 = [30, 34, 40, 50, 58].map((percent) => {
  const layout = computeLayout({ cardSize: 720, plans: WIDE_TWO, planStack: true, houseBase: percent / 100 })
  return (Math.min(...layout.plans.map((box) => box.y)) - (percent / 100) * layout.cardSize) / layout.cardSize
})
check('   also on the 720 px preview, where the Spacing numbers are worked out', spacingBelowLine720.every((gap) => gap >= 0.02 && gap < 0.02 + 1e-12) ? 1 : 0, 1)
check('the stack starts this far below the base line (STACK_ROOM_BELOW_BASE)', STACK_BELOW_BASE ?? NaN, 0.02)
check('a card without a house picture cannot have the line placed: the stack starts at 54%, as assumed',
  sameBoxes(computeLayout({ plans: WIDE_TWO, planStack: true }).plans, computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans: WIDE_TWO, logo, planStack: true, houseBase: undefined }).plans) ? 1 : 0, 1)

console.log('   The width is never more than 80% of the card')
const capped = stackLayout({ houseBase: 0.15, planBottom: 0.97 }).plans
printBox('Level 1, base line placed at 15%, plans ending at 97%', capped[0])
// The room runs from 17% (the line at 15% plus 2%) down to 97%: 80% of the card, 78% without the gap. The width that would
// fill it is 0.78 x 1280 / 0.7037 = 1419 px, more than the card.
check('a base line at 15% and plans ending at 97% leave 78% of the card without the gap: the width that would fill it is 1419 px, so it stops at 80% of the card (1024 px)', capped[0].width, 1024)
check('   for both plans', capped[1].width, 1024)
check('   Level 1 is 341.33 px tall (1024 / 3) and Level 2 379.26 px tall (1024 / 2.7)', capped[0].height, 1024 / 3)
check('   ', capped[1].height, 1024 / 2.7)
check('   the stack still ends at 97% (1241.6 px)', capped[1].y + capped[1].height, 1241.6)
check('   and starts lower than the top of its room: at 38.7% (495.41 px) instead of 17%', capped[0].y, 1241.6 - (1024 / 3 + 1024 / 2.7 + 25.6))
check('   with its 2% gap (25.6 px)', capped[1].y - (capped[0].y + capped[0].height), 25.6)
check('   and both plans centred', Math.abs(capped[0].x - 128) <= 1e-9 && capped[1].x === capped[0].x ? 1 : 0, 1)
const fills = stackLayout({ houseBase: 0.37, planBottom: 0.97 }).plans // the room from 39% down to 97%: 56% without the gap
check('with a little less room (the line at 37%) the plans fill it: both 1018.6 px wide, just under the cap', fills[0].width, 0.56 * 1280 / PER_WIDTH)
check('   and the stack starts at the top of its room, 39% (499.2 px)', fills[0].y, 499.2)
check('   a line 1% higher (36%) makes the room 1% larger: the width would be 1036.8 px, so it stops at 1024 px', stackLayout({ houseBase: 0.36, planBottom: 0.97 }).plans[0].width, 1024)
check('the most both stacked plans are wide is 80% of the card (STACK_PLAN_MAX_WIDTH)', STACK_MAX_WIDTH ?? NaN, 0.8)
// The first build stopped every plan at 40% of the card tall. Since the width is the limit now, a plan that is not very wide
// can be taller: with the room from 17% to 97% (78% without the gap) a square plan and a 4:1 plan fill it, both 798.72 px wide.
const squarePair = computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans: [{ width: 1000, height: 1000 }, { width: 4000, height: 1000 }], logo, planStack: true, houseBase: 0.15, planBottom: 0.97 }).plans
check('a square plan and a 4:1 plan with that room are both 798.72 px wide (62.4% of the card): the square one is then 62.4% of the card tall (the first build stopped every plan at 40%)',
  squarePair[0].width, 0.78 * 1280 / (1 + 1 / 4))
check('   the square plan is 798.72 px tall and the 4:1 plan 199.68 px tall', squarePair[0].height, 0.78 * 1280 / (1 + 1 / 4))
check('   ', squarePair[1].height, 0.78 * 1280 / (1 + 1 / 4) / 4)

console.log('   Each plan stays at least 4% of the card tall')
const tight = stackLayout({ houseBase: 0.8 }).plans // the line at 80%: the stack may start at 82%, 6% above the plans' end at 88%
printBox('Level 1, base line placed at 80%', tight[0])
// The room without the gap is 4% of the card. The width that fills it, 72.75 px, makes the 3:1 plan 24.25 px tall: 1.9% of the card.
check('a base line at 80% leaves 4% of the card without the gap: the width that fills it is 72.76 px, and the 3:1 plan would be 1.9% of the card tall', 0.04 * 1280 / PER_WIDTH, 72.7579, 1e-4)
check('   so the width is raised to what keeps the flatter plan 4% tall: 4% x 3 = 12% of the card (153.6 px), for both plans', tight[0].width, 153.6)
check('   both plans as wide as each other', tight[1].width - tight[0].width, 0)
check('   Level 1 is 4% of the card tall (51.2 px)', tight[0].height, 51.2)
check('   and Level 2, the taller plan, a little more (56.89 px)', tight[1].height, 153.6 / 2.7)
check('   Level 2 still ends at 88% (1126.4 px)', tight[1].y + tight[1].height, 1126.4)
check('   so the stack starts at 77.6% (992.71 px), above the top of its room at 82%: there was no room, and the first check of the layout check warns about it (qa.test.mjs)', tight[0].y, 1126.4 - (51.2 + 153.6 / 2.7 + 25.6))
const roomy = stackLayout({ houseBase: 0.7 }).plans // the line at 70%: the room without the gap is 14% of the card
check('with a little more room (the line at 70%) the plans fill it and are taller than 4%: both 254.66 px wide, Level 1 84.89 px tall (6.6%)', roomy[0].width, 0.14 * 1280 / PER_WIDTH)
check('   ', roomy[0].height, 0.14 * 1280 / PER_WIDTH / 3)
check('the least each stacked plan is tall is 4% of the card (STACK_PLAN_MIN_HEIGHT)', STACK_MIN_HEIGHT ?? NaN, 0.04)
const strip = computeLayout({ plans: [PLAN3, { width: 30000, height: 1000 }], logo, planStack: true }).plans // a 3:1 plan and a plan 30:1
check('a plan flatter than 20:1 cannot be 80% wide and 4% tall at once: the width stays at the cap of 80% (1024 px)',
  strip[0].width === 1024 && strip[1].width === 1024 ? 1 : 0, 1)
check('   the 3:1 plan is 341.33 px tall and the 30:1 plan 34.13 px tall (2.7% of the card)', strip[0].height, 1024 / 3)
check('   ', strip[1].height, 1024 / 30)

console.log('   "Floor plan height" and the size of the card')
const lower = stackLayout({ planBottom: 0.9 }).plans
check('with "Floor plan height" at 90%, the stack fills the room from 54% to 90%: 34% of the card without the gap, so both plans are 618.44 px wide', lower[0].width, 0.34 * 1280 / PER_WIDTH)
check('   Level 2 ends at 90% (1152 px)', lower[1].y + lower[1].height, 1152)
check('   and the stack still starts at 54% (691.2 px)', lower[0].y, 691.2)
const bigStacked = computeLayout({ cardSize: 2048, house, zoom: 1.18, roofAt: 0.18, plans: WIDE_TWO, logo, planStack: true }).plans
check('on a 2048 px card every number of the stacked boxes is 1.6 times as big',
  bigStacked.every((box, index) => ['x', 'y', 'width', 'height'].every((side) => Math.abs(box[side] - 1.6 * stacked.plans[index][side]) <= 1e-9)) ? 1 : 0, 1)

console.log('   Without the check mark nothing changes')
check('planStack false gives the side-by-side boxes of a card without planStack',
  sameBoxes(computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans: WIDE_TWO, logo, planStack: false }).plans, sideLayout().plans) ? 1 : 0, 1)
check('with one plan there is nothing to stack: the plan is placed as without the check mark',
  sameBoxes(computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans: [PLAN3], logo, planStack: true }).plans, computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans: [PLAN3], logo }).plans) ? 1 : 0, 1)
const rest = (layout) => JSON.stringify({ house: layout.house, title: layout.title, logo: layout.logo, fade: layout.fade, glowBlur: layout.glowBlur, glowStrength: layout.glowStrength })
check('nothing else on the card changes when the plans are stacked: house picture, title, logo, dark fade and glow stay as they are', rest(stacked) === rest(sideLayout()) ? 1 : 0, 1)

/* ---------- 15. "Level 2 size": Level 2 is drawn smaller than Level 1, in proportion (v1.2.13.30) ---------- */
// Michael, 2026-12-22: "is there a way to make level 1 and level 2 floorplan proportional cuz typically level 2 is smaller than
// level 1". Until v1.2.13.29 both plans always got the same width, so a small upper floor looked as large as the main floor. Step 3
// now has a slider, "Level 2 size", from 20 to 100 (the usual value), shown only while two plans are loaded; the layout is given
// plan2Scale (0.2 to 1), the size of Level 2 as a share of the size of Level 1.
//   Side by side: Level 1 is planWidth of the card wide, as before, and Level 2 plan2Scale times that. Each keeps its own shape.
//   Since v1.2.13.31 both START at the same line (Michael, 2026-12-22: "can u make same palisades basically but flip bottom and top
//   and then make second bit smaller"; until v1.2.13.30 both ended at planBottom): the top of the taller plan. The taller plan ends
//   at planBottom, as both plans did, and the other one ends higher. The pair (Level 1, the gap of 3%, Level 2) is centred as one
//   group and then moved by planShiftX. Until "Floor plan size" is moved, the pair stays as wide as it always was (44% + 3% + 44%
//   = 91% of the card): Level 1 is then 0.88 / (1 + plan2Scale) of the card wide, which is exactly 0.44 at 1. The wider Level 1 is
//   also taller, so below 1 it is never wider than what lets it start 2% below the base line of the house (54% with the base at
//   52%), as one plan is; at 1 nothing changes. "Floor plan size" keeps its range of 30 to 85 at every size of Level 2.
//   Stacked: one scale for both plans. Level 1 is W wide and Level 2 W x plan2Scale, and W fills the room as before, divided by
//   (1 / shape of Level 1 + plan2Scale / shape of Level 2). The caps stay: W at most 80% of the card, Level 1 at least 4% of the
//   card tall, and Level 2 at least 2% of the card tall.
// With plan2Scale left out, or given as 1 or as 100, every box is exactly what v1.2.13.29 gives: the first part of this section
// compares with numbers written out here, which that version printed. The numbers of the module are read from the module itself, so
// that this section also runs on a copy of the page from before v1.2.13.30 (there its checks fail, instead of the test stopping).
//   "Level 2 on the left" (v1.2.13.31; Michael, 2026-12-22: "floorplans flip locations basically left to right"): the layout is given
//   plan2Left: true, and the two plans swap places side by side. Only the x places change; the boxes stay Level 1 first, Level 2 second.
console.log('15. "Level 2 size": Level 2 is drawn smaller than Level 1, in proportion (v1.2.13.30)')
const SCALE_RANGE = layoutMaths.PLAN2_SCALE_RANGE // how far the "Level 2 size" slider goes
const USUAL_SCALE = layoutMaths.DEFAULT_PLAN2_SCALE // the usual size of Level 2: the size of Level 1
const PLAN2_MIN_HEIGHT = layoutMaths.STACK_PLAN2_MIN_HEIGHT // the least Level 2 is tall while the plans are stacked
const SIZE_RANGE = layoutMaths.PLAN_WIDTH_RANGE // how far the "Floor plan size" slider goes
const TALL = { width: 165, height: 175 } // a plan that is taller than it is wide
const SQUARE = { width: 1000, height: 1000 }
const scaledLayout = (more = {}) => computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans, logo, ...more }) // two plans of 1622 x 886 px
const boxesText = (boxes) => JSON.stringify(boxes) // compares every number to the last digit

console.log('   Without the setting nothing changes: the boxes are exactly those of v1.2.13.29')
// The plan boxes v1.2.13.29 (commit 37e2e3f) gives for these cards, every digit as that version printed them: [x, y, width, height] per plan.
// Several cards, several shapes of plans, side by side and stacked, shifted and not, on cards of 1280, 2048 and 720 px.
const BEFORE = [
  ['two wide plans of 1622 x 886 px, side by side, not shifted', { house, zoom: 1.18, roofAt: 0.18, plans },
    [[57.59999999999991, 818.7580764488287, 563.2, 307.6419235511714], [659.1999999999999, 818.7580764488287, 563.2, 307.6419235511714]]],
  ['a wide plan and a tall plan, side by side, moved 5% to the right', { house, zoom: 1.18, roofAt: 0.18, plans: [plans[0], TALL], planShiftX: 0.05 },
    [[121.59999999999991, 818.7580764488287, 563.2, 307.6419235511714], [723.1999999999999, 529.0666666666667, 563.2, 597.3333333333334]]],
  ['plans of 3:1 and 2.7:1, 55% of the card wide each, ending at 90%, moved 8% to the left, on a 2048 px card',
    { cardSize: 2048, house, zoom: 1.18, roofAt: 0.18, plans: [PLAN3, PLAN27], logo, planWidth: 0.55, planBottom: 0.9, planShiftX: -0.08 },
    [[-296.96000000000015, 1467.7333333333333, 1126.4, 375.46666666666664], [890.88, 1426.0148148148148, 1126.4, 417.18518518518516]]],
  ['a tall plan and a wide plan, 30% of the card wide each, ending at 97%, without a house picture', { plans: [{ width: 900, height: 1200 }, TALL], planWidth: 0.3, planBottom: 0.97 },
    [[236.8, 729.5999999999999, 384, 512], [659.2, 834.3272727272727, 384, 407.27272727272725]]],
  ['plans of 3:1 and 2.7:1, stacked, the base line not placed', { house, zoom: 1.18, roofAt: 0.18, plans: WIDE_TWO, logo, planStack: true },
    [[348.9684210526316, 691.2, 582.0631578947368, 194.02105263157895], [348.9684210526316, 910.821052631579, 582.0631578947368, 215.57894736842104]]],
  ['the same plans stacked with little room (the line at 80%), moved 5% to the right', { house, zoom: 1.18, roofAt: 0.18, plans: WIDE_TWO, logo, planStack: true, houseBase: 0.8, planShiftX: 0.05 },
    [[627.2, 992.7111111111111, 153.60000000000002, 51.20000000000001], [627.2, 1069.5111111111112, 153.60000000000002, 56.88888888888889]]],
  ['a 3:1 plan and a 30:1 plan, stacked with much room (the line at 15%, plans ending at 97%): both at the cap of 80%',
    { plans: [PLAN3, { width: 30000, height: 1000 }], logo, planStack: true, houseBase: 0.15, planBottom: 0.97 },
    [[128, 840.5333333333332, 1024, 341.3333333333333], [128, 1207.4666666666665, 1024, 34.13333333333333]]],
  ['a square plan and a 4:1 plan, stacked with the line at 50% and plans ending at 95%, on the 720 px preview',
    { cardSize: 720, house, zoom: 1.18, roofAt: 0.18, plans: [SQUARE, { width: 4000, height: 1000 }], logo, planStack: true, houseBase: 0.5, planBottom: 0.95 },
    [[241.92000000000002, 374.40000000000003, 236.16, 236.16], [241.92000000000002, 624.96, 236.16, 59.04]]],
  ['a tall plan above a wide plan, stacked with the line at 37% and plans ending at 97%', { plans: [TALL, plans[0]], planStack: true, houseBase: 0.37, planBottom: 0.97 },
    [[416.9542554181007, 499.20000000000005, 446.09148916379866, 473.12733699190767], [416.9542554181007, 997.9273369919077, 446.09148916379866, 243.67266300809223]]],
]
const sides = ['x', 'y', 'width', 'height']
const asBoxes = (rows) => rows.map((row) => Object.fromEntries(sides.map((side, index) => [side, row[index]])))
let unchanged = 0
BEFORE.forEach(([name, input, expected]) => {
  // The setting left out; given as 1; given as 100 (the layout keeps it within the range of its slider). Also with the setting left
  // out on purpose as null, as a page without the setting sends it.
  const same = [{}, { plan2Scale: 1 }, { plan2Scale: 100 }, { plan2Scale: null }].every((more) => boxesText(computeLayout({ ...input, ...more }).plans) === boxesText(asBoxes(expected)))
  if (same) unchanged++
  else console.log(`          ${name}: ${boxesText(computeLayout(input).plans)}`)
})
check(`all ${BEFORE.length} cards give exactly the boxes of v1.2.13.29 with plan2Scale left out, 1, 100 or null`, unchanged, BEFORE.length)
const [beforeLeft, beforeRight] = asBoxes(BEFORE[0][2])
check('   for example the two wide plans side by side: 563.2 px wide each (44% of the card), 38.4 px between them, from 57.6 px to 1222.4 px, ending at 1126.4 px',
  beforeLeft.width === 563.2 && Math.abs((beforeRight.x - (beforeLeft.x + beforeLeft.width)) - 38.4) < 1e-9 && Math.abs(beforeLeft.x - 57.6) < 1e-9 && Math.abs(beforeRight.x + beforeRight.width - 1222.4) < 1e-9 && Math.abs(beforeLeft.y + beforeLeft.height - 1126.4) < 1e-9 ? 1 : 0, 1)
check('the usual size of Level 2 is 1 (the size of Level 1), and the slider goes from 20 to 100', USUAL_SCALE === 1 && JSON.stringify(SCALE_RANGE) === JSON.stringify([0.2, 1]) ? 1 : 0, 1)
check('   so the layout says plan2Scale is 1 on a card without the setting', scaledLayout().plan2Scale === 1 ? 1 : 0, 1)
check('a number outside the range of the slider is kept within it: 100 is 1, as is anything larger; 0.05 is the 0.2 of the slider',
  boxesText(scaledLayout({ plan2Scale: 1.5 }).plans) === boxesText(scaledLayout().plans) && boxesText(scaledLayout({ plan2Scale: 0.05 }).plans) === boxesText(scaledLayout({ plan2Scale: 0.2 }).plans) ? 1 : 0, 1)
check('a value that is no number is the usual 1', [undefined, null, '40', NaN].every((value) => boxesText(scaledLayout({ plan2Scale: value }).plans) === boxesText(scaledLayout().plans)) ? 1 : 0, 1)

console.log('   Side by side, Level 2 at 40% of the size of Level 1, "Floor plan size" not moved: the pair stays as wide as it was while Level 1 stays clear of the house')
// Two wide plans (about 3:1 and 2.7:1, as the Silverton plans): they are flat, so the rule for the width of the pair alone decides.
const [wideBig40, wideSmall40] = scaledLayout({ plans: WIDE_TWO, plan2Scale: 0.4 }).plans
printBox('Level 1 (3000 x 1000 px)', wideBig40)
printBox('Level 2 (2700 x 1000 px)', wideSmall40)
// The pair stays 91% of the card wide, as before: 44% + 3% + 44%. Without the 3% of the gap that is 88%, of which Level 1 has
// 1 / 1.4 and Level 2 0.4 / 1.4.
check('a wide Level 1 (3:1) is 804.57 px wide (62.9% of the card): 88% / 1.4', wideBig40.width, 0.88 * 1280 / 1.4)
check('and Level 2 (2.7:1) is 321.83 px wide (25.1% of the card): 40% of the width of Level 1', wideSmall40.width, 0.4 * 0.88 * 1280 / 1.4)
check('   so Level 2 is drawn at 40% of the size of Level 1', wideSmall40.width / wideBig40.width, 0.4)
const gap40 = wideSmall40.x - (wideBig40.x + wideBig40.width)
check('with the usual 3% of the card (38.4 px) between them', gap40, 38.4)
check('the pair is as wide as the pair of v1.2.13.29: 91% of the card (1164.8 px) = 44% + 3% + 44%', wideBig40.width + gap40 + wideSmall40.width, 0.44 * 2 * 1280 + 0.03 * 1280)
check('and centred on the card: it starts at 57.6 px and ends at 1222.4 px, as the pair of v1.2.13.29 does',
  Math.abs(wideBig40.x - beforeLeft.x) < 1e-9 && Math.abs(wideSmall40.x + wideSmall40.width - (beforeRight.x + beforeRight.width)) < 1e-9 ? 1 : 0, 1)
check('Level 1 is on the left, Level 2 on the right', wideBig40.x < wideSmall40.x ? 1 : 0, 1)
check('both plans start at 858.21 px (67.0% of the card): their top edges are level', Math.abs(wideBig40.y - (1126.4 - 0.88 * 1280 / 1.4 / 3)) < 1e-6 && wideSmall40.y === wideBig40.y ? 1 : 0, 1)
check('   and the taller plan, Level 1, ends at 88% of the card (1126.4 px)', wideBig40.y + wideBig40.height, 1126.4)
check('each keeps its own shape: Level 1 is 268.19 px tall (804.57 / 3) and Level 2 119.2 px (321.83 / 2.7)', wideBig40.height, 0.88 * 1280 / 1.4 / 3)
check('   ', wideSmall40.height, 0.4 * 0.88 * 1280 / 1.4 / 2.7)
check('so the smaller Level 2 ends higher, at 977.41 px (76.4% of the card): the two plans end 11.6% of the card apart', wideSmall40.y + wideSmall40.height, 1126.4 - 0.88 * 1280 / 1.4 / 3 + 0.4 * 0.88 * 1280 / 1.4 / 2.7)
check('   ', Math.round(((wideBig40.y + wideBig40.height) - (wideSmall40.y + wideSmall40.height)) / 1280 * 1000) / 10, 11.6)
const pair40 = scaledLayout({ plan2Scale: 0.4 }).plans // two plans of 1622 x 886 px
const [big40, small40] = pair40
printBox('Level 1 (1622 x 886 px)', big40)
printBox('Level 2 (1622 x 886 px)', small40)
// At 62.9% of the card wide, a plan of 1622 x 886 would be 34.4% of the card tall and would start at 53.6%: above the line 2% below
// the house base line, which is at 54% while the base is taken to be at 52%. So Level 1 is only as wide as that room allows:
// 34% of the card divided by its shape (886 / 1622) = 62.2%.
check('a Level 1 of 1622 x 886 px is 796.67 px wide (62.2% of the card), not 804.57 px: the width at which it starts 2% below the house base line', big40.width, 0.6224 * 1280)
check('   it starts at 54.0% of the card (691.2 px), so the first check of the layout check passes without moving a slider', Math.abs(big40.y - 691.2) < 0.05 ? 1 : 0, 1)
check('Level 2 is 318.67 px wide: 40% of the width of Level 1', small40.width, 0.4 * 0.6224 * 1280)
check('   and 174.07 px tall (318.67 x 886 / 1622), so it ends at 67.6% of the card', Math.round((small40.y + small40.height) / 1280 * 1000) / 10, 67.6)
check('with the usual 3% of the card (38.4 px) between them, and the pair centred on the card',
  Math.abs(small40.x - (big40.x + big40.width) - 38.4) < 1e-9 && Math.abs(big40.x - (1280 - (small40.x + small40.width))) < 1e-9 ? 1 : 0, 1)
check('both plans start at 54.0% of the card (691.23 px): their top edges are level, and Level 1 ends at 88% of the card (1126.4 px)',
  Math.abs(big40.y - small40.y) < 1e-9 && Math.abs(big40.y + big40.height - 1126.4) < 1e-9 ? 1 : 0, 1)
check('   so the two plans end 20.4% of the card apart', Math.round(((big40.y + big40.height) - (small40.y + small40.height)) / 1280 * 1000) / 10, 20.4)
check('the same limit at 20 leaves Level 1 at 796.67 px and makes Level 2 159.33 px wide', (() => {
    const [first, second] = scaledLayout({ plan2Scale: 0.2 }).plans
    return Math.abs(first.width - 0.6224 * 1280) < 1e-6 && Math.abs(second.width - 0.2 * 0.6224 * 1280) < 1e-6 ? 1 : 0
  })(), 1)
check('the limit follows the placed line and the end of the plans, as for one plan: with the base at 60% Level 1 is 47.6% of the card wide; with the plans ending at 95% the rule of the pair decides again (62.9%)',
  layoutMaths.defaultPlanWidth(plans, 0.6, 0.88, 0.4) === 0.476 && layoutMaths.defaultPlanWidth(plans, 0.52, 0.95, 0.4) === 0.88 / 1.4 ? 1 : 0, 1)
check('at 100 nothing of this applies: a tall Level 1 still gets the usual 44% and may reach up into the house, exactly as in v1.2.13.29', (() => {
    const [first] = scaledLayout({ plans: [TALL, plans[0]] }).plans
    return Math.abs(first.width - 563.2) < 1e-9 && Math.abs(first.y - 529.0666666666667) < 1e-9 ? 1 : 0
  })(), 1)
check('the layout says that Level 2 is drawn at 40% of the size of Level 1 (plan2Scale 0.4)', scaledLayout({ plan2Scale: 0.4 }).plan2Scale, 0.4)

console.log('   "Floor plan size" sets the width of Level 1 while Level 2 is smaller')
const [set60, set40] = scaledLayout({ plan2Scale: 0.4, planWidth: 0.6 }).plans
printBox('Level 1, "Floor plan size" at 60%', set60)
printBox('Level 2, "Floor plan size" at 60%', set40)
check('with "Floor plan size" at 60%, Level 1 is 768 px wide (60% of the card)', set60.width, 768)
check('   and Level 2 is 307.2 px wide: 40% of that', set40.width, 0.4 * 768)
check('   with 38.4 px between them', set40.x - (set60.x + set60.width), 38.4)
check('   and the pair centred: 1113.6 px wide, from 83.2 px to 1196.8 px', set60.x, (1280 - (768 + 38.4 + 0.4 * 768)) / 2)
check('   ', set40.x + set40.width, 1280 - 83.2)
check('   both starting at the same line (706.89 px, 55.2% of the card), and Level 1 ending at 88% of the card (1126.4 px)',
  Math.abs(set60.y - set40.y) < 1e-9 && Math.abs(set60.y + set60.height - 1126.4) < 1e-9 ? 1 : 0, 1)
check('the "Floor plan size" slider keeps its range of 30 to 85 at every size of Level 2 (PLAN_WIDTH_RANGE): the share it sets is still a share of the card', JSON.stringify(SIZE_RANGE) === JSON.stringify([0.3, 0.85]) ? 1 : 0, 1)
check('   at its top, 85%, Level 1 is 1088 px wide and Level 2, at 40%, 435.2 px', (() => {
    const [first, second] = scaledLayout({ plan2Scale: 0.4, planWidth: 0.85 }).plans
    return Math.abs(first.width - 1088) < 1e-9 && Math.abs(second.width - 435.2) < 1e-9 ? 1 : 0
  })(), 1)
check('the layout maths itself does not stop a plan there, as it never did: the page keeps its slider and its page address within the range',
  scaledLayout({ planWidth: 1.2 }).plans[0].width, 1.2 * 1280)

console.log('   "Floor plans left/right" moves both plans, and their shapes are kept')
const [shiftBig, shiftSmall] = scaledLayout({ plan2Scale: 0.4, planShiftX: 0.05 }).plans
check('5% to the right moves Level 1 64 px right', shiftBig.x - big40.x, 64)
check('   and Level 2 the same 64 px right, with the same sizes and heights',
  shiftSmall.x - small40.x === 64 && shiftSmall.y === small40.y && shiftSmall.width === small40.width && shiftBig.height === big40.height ? 1 : 0, 1)
const [wideLeft, tallRight] = scaledLayout({ plans: [plans[0], TALL], plan2Scale: 0.4 }).plans
printBox('Level 2, a tall plan (165 x 175 px) at 40%', tallRight)
check('a tall Level 2 keeps its own shape: 40% of Level 1 (796.67 px here) is 318.67 px wide, and so 338.04 px tall (318.67 x 175 / 165)',
  tallRight.width, 0.4 * 0.6224 * 1280)
check('   ', tallRight.height, 0.4 * 0.6224 * 1280 * 175 / 165)
check('   and it starts where Level 1 starts, at 54.0% of the card (691.23 px)', tallRight.y, wideLeft.y)
check('   it is taller than the wide Level 2 of the card above (338 px against 174 px), but still shorter than Level 1 (435 px), so it ends higher than Level 1, at 80.4% of the card',
  tallRight.y + tallRight.height < wideLeft.y + wideLeft.height && Math.round((tallRight.y + tallRight.height) / 1280 * 1000) / 10 === 80.4 ? 1 : 0, 1)

console.log('   A tall Level 2 can be the taller plan: it ends at 88% of the card, and Level 1 ends higher')
const [flatLevel1, tallLevel2] = scaledLayout({ plans: [PLAN3, TALL], plan2Scale: 0.4 }).plans // a 3:1 plan and a plan 165 x 175 px
printBox('Level 1 (3:1)', flatLevel1)
printBox('Level 2 (165 x 175 px) at 40%', tallLevel2)
check('a wide Level 1 (3:1) is 804.57 px wide and 268.19 px tall; the tall Level 2 at 40% is 321.83 px wide and 341.33 px tall (321.83 x 175 / 165), so it is the taller plan',
  flatLevel1.width, 0.88 * 1280 / 1.4)
check('   ', tallLevel2.height, 0.4 * 0.88 * 1280 / 1.4 * 175 / 165)
check('Level 2 ends at 88% of the card (1126.4 px)', tallLevel2.y + tallLevel2.height, 1126.4)
check('   and Level 1 ends higher, at 82.3% of the card (1053.26 px)', flatLevel1.y + flatLevel1.height, 1126.4 - 0.4 * 0.88 * 1280 / 1.4 * 175 / 165 + 0.88 * 1280 / 1.4 / 3)
check('and both start at the same line, 61.3% of the card (785.07 px)', Math.abs(flatLevel1.y - tallLevel2.y) < 1e-9 && Math.abs(flatLevel1.y - 785.0666666666667) < 1e-6 ? 1 : 0, 1)

console.log('   "Level 2 on the left": the two plans swap places (v1.2.13.31)')
// The boxes stay Level 1 first, Level 2 second: the plan pictures are matched to the boxes by their place in the list.
const swapped = scaledLayout({ plan2Scale: 0.4, plan2Left: true })
const [level1Swapped, level2Swapped] = swapped.plans
printBox('Level 1 (1622 x 886 px), now on the right', level1Swapped)
printBox('Level 2, now on the left', level2Swapped)
check('with plan2Left Level 2 takes the left place, where Level 1 was: x 63.13 px', level2Swapped.x, big40.x)
check('   and Level 1 the right place: x 420.2 px, after Level 2 and the gap', level1Swapped.x, big40.x + 0.4 * 0.6224 * 1280 + 38.4)
check('sizes, heights and the top line stay as they are: Level 1 is 796.67 x 435.17 px and Level 2 318.67 x 174.07 px, both at y 691.23 px',
  level1Swapped.width === big40.width && level1Swapped.height === big40.height && level2Swapped.width === small40.width && level2Swapped.height === small40.height
  && level1Swapped.y === big40.y && level2Swapped.y === big40.y ? 1 : 0, 1)
check('the pair is still centred: it starts at 63.13 px and ends at 1216.87 px, and there is still 38.4 px between the plans',
  Math.abs(level2Swapped.x - big40.x) < 1e-9 && Math.abs(level1Swapped.x + level1Swapped.width - (small40.x + small40.width)) < 1e-9 && Math.abs(level1Swapped.x - (level2Swapped.x + level2Swapped.width) - 38.4) < 1e-9 ? 1 : 0, 1)
check('the boxes stay in the order Level 1 first, Level 2 second (the plan pictures are matched to the boxes by their place in the list)',
  swapped.plans[0].width === big40.width && swapped.plans[1].width === small40.width ? 1 : 0, 1)
check('the layout says plan2Left is true there', swapped.plan2Left === true ? 1 : 0, 1)
check('   and false without the setting, with one plan and while the plans are stacked',
  scaledLayout({ plan2Scale: 0.4 }).plan2Left === false && computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans: [plans[0]], logo, plan2Scale: 0.4, plan2Left: true }).plan2Left === false
  && stackLayout({ plan2Scale: 0.4, plan2Left: true }).plan2Left === false ? 1 : 0, 1)
check('with one plan the check mark does nothing: the plan is placed as without it',
  boxesText(computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans: [plans[0]], logo, plan2Left: true }).plans) === boxesText(computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans: [plans[0]], logo }).plans) ? 1 : 0, 1)
check('while the plans are stacked it does nothing: the stacked boxes are the same, with Level 2 at 40% and at 100',
  boxesText(stackLayout({ plan2Scale: 0.4, plan2Left: true }).plans) === boxesText(stackLayout({ plan2Scale: 0.4 }).plans) && boxesText(stackLayout({ plan2Left: true }).plans) === boxesText(stacked.plans) ? 1 : 0, 1)
const [wideFirst, tallSecond] = computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans: [plans[0], TALL], logo }).plans
const [wideSwapped, tallSwapped] = computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans: [plans[0], TALL], logo, plan2Left: true }).plans
check('at 100 the check mark swaps the places too: the tall Level 2 is then on the left, in the place of Level 1, and both plans keep their size and their own top (both end at 88%, as at 100 always)',
  tallSwapped.x === wideFirst.x && wideSwapped.x === tallSecond.x
  && [wideSwapped, tallSwapped].every((box, index) => ['y', 'width', 'height'].every((side) => box[side] === [wideFirst, tallSecond][index][side])) ? 1 : 0, 1)
const [shifted1, shifted2] = scaledLayout({ plan2Scale: 0.4, plan2Left: true, planShiftX: 0.05 }).plans
check('"Floor plans left/right" still moves the pair: 5% to the right is 64 px for each plan', shifted1.x - level1Swapped.x === 64 && shifted2.x - level2Swapped.x === 64 ? 1 : 0, 1)
check('nothing else on the card changes with the check mark: house picture, title, logo, dark fade and glow stay as they are', rest(swapped) === rest(scaledLayout({ plan2Scale: 0.4 })) ? 1 : 0, 1)

console.log('   The card Michael chose on 2026-12-22: plans of 1393 x 1011 px and 843 x 578 px, Level 2 at 65% of the size of Level 1')
const CHOSEN = [{ width: 1393, height: 1011 }, { width: 843, height: 578 }]
const [chosen1, chosen2] = computeLayout({ plans: CHOSEN, plan2Scale: 0.65 }).plans
const [chosenLeft1, chosenLeft2] = computeLayout({ plans: CHOSEN, plan2Scale: 0.65, plan2Left: true }).plans
printBox('Level 1 (1393 x 1011 px)', chosen1)
printBox('Level 2 (843 x 578 px) at 65%', chosen2)
check('Level 1 is 599.68 px wide (46.85%, the width at which it starts 2% below the house base line) and 435.2308 px tall', chosen1.width, 599.68)
check('   ', chosen1.height, 435.2308, 1e-4)
check('Level 2 is 389.792 px wide (65% of Level 1) and 267.2595 px tall', chosen2.width, 389.792)
check('   ', chosen2.height, 267.2595, 1e-4)
check('both start at y 691.1692 px, and Level 1 ends at 88% of the card (1126.4 px)', Math.abs(chosen1.y - 691.1692) < 1e-4 && Math.abs(chosen2.y - 691.1692) < 1e-4 && Math.abs(chosen1.y + chosen1.height - 1126.4) < 1e-4 ? 1 : 0, 1)
check('the pair is centred, so Level 1 is at x 126.064 and Level 2 at x 764.144', chosen1.x, 126.064)
check('   ', chosen2.x, 764.144)
check('with the check mark on Level 1 is at x 554.256 and Level 2 at x 126.064, both still at y 691.1692',
  Math.abs(chosenLeft1.x - 554.256) < 1e-6 && Math.abs(chosenLeft2.x - 126.064) < 1e-6 && chosenLeft1.y === chosen1.y && chosenLeft2.y === chosen2.y
  && chosenLeft1.width === chosen1.width && chosenLeft2.width === chosen2.width ? 1 : 0, 1)

console.log('   With one plan the setting does nothing')
const alone = computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans: [plans[0]], logo })
check('one plan with plan2Scale 0.4 is placed exactly as a plan without the setting',
  boxesText(computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans: [plans[0]], logo, plan2Scale: 0.4 }).plans) === boxesText(alone.plans) ? 1 : 0, 1)
check('   55% of the card wide (704 px), centred', alone.plans[0].width, 704)
check('   and the layout says plan2Scale is 1 there', computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans: [plans[0]], logo, plan2Scale: 0.4 }).plan2Scale, 1)
check('the usual width of one plan does not follow the size of Level 2 either (0.55)', layoutMaths.defaultPlanWidth(1, 0.52, 0.88, 0.4), 0.55)
check('the usual width of Level 1 with two plans keeps the pair as wide as before: 88% / (1 + the size of Level 2)',
  layoutMaths.defaultPlanWidth(2, 0.52, 0.88, 0.4), 0.88 / 1.4)
check('   which is exactly the usual 0.44 at 1, the value the function always gave',
  Object.is(layoutMaths.defaultPlanWidth(2, 0.52, 0.88, 1), 0.44) && layoutMaths.defaultPlanWidth(2) === 0.44 ? 1 : 0, 1)

console.log('   Stacked, Level 2 at 40% of the size of Level 1')
const PER_WIDTH40 = 1 / 3 + 0.4 / 2.7 // how tall the two plans are together for one pixel of the width of Level 1: 0.4815
const stack40 = stackLayout({ plan2Scale: 0.4 }).plans
const [stackBig40, stackSmall40] = stack40
printBox('Level 1 (3:1)', stackBig40)
printBox('Level 2 (2.7:1)', stackSmall40)
check('one scale for both plans: Level 1 is W wide and Level 2 40% of W', stackSmall40.width, 0.4 * stackBig40.width)
// The room runs from 54% down to 88%: 34% of the card, 32% without the gap. For one pixel of the width of Level 1 the 3:1 plan is
// 1/3 px tall and the 2.7:1 plan, 40% as wide, 0.4/2.7 px: 0.4815 px together.
check('W fills the room as before: 850.72 px (66.5% of the card), the room from 54% to 88% without the gap (32% of the card) divided by 1/3 + 0.4/2.7', stackBig40.width, 0.32 * 1280 / PER_WIDTH40)
check('   so Level 1 is 283.57 px tall (W / 3) and Level 2 is 340.29 px wide and 126.03 px tall (40% of W, and that / 2.7)', stackBig40.height, 0.32 * 1280 / PER_WIDTH40 / 3)
check('   ', stackSmall40.height, 0.4 * 0.32 * 1280 / PER_WIDTH40 / 2.7)
check('   both larger than side by side at 40%, where Level 1 is 804.57 px wide', stackBig40.width - wideBig40.width, 0.32 * 1280 / PER_WIDTH40 - 0.88 * 1280 / 1.4)
check('both are centred on their own: Level 1 at x 214.64 and Level 2 at x 469.86, their middles at 640',
  Math.abs(stackBig40.x - (1280 - 0.32 * 1280 / PER_WIDTH40) / 2) < 1e-9 && Math.abs(stackSmall40.x - (1280 - 0.4 * 0.32 * 1280 / PER_WIDTH40) / 2) < 1e-9 ? 1 : 0, 1)
check('   so they no longer have the same left edge', stackSmall40.x - stackBig40.x, ((1280 - 0.4 * 0.32 * 1280 / PER_WIDTH40) - (1280 - 0.32 * 1280 / PER_WIDTH40)) / 2)
check('with 2% of the card between them (25.6 px)', stackSmall40.y - (stackBig40.y + stackBig40.height), 25.6)
check('Level 2 ends at 88% of the card (1126.4 px)', stackSmall40.y + stackSmall40.height, 1126.4)
check('and the stack starts at the top of its room, 54% of the card (691.2 px), as before', stackBig40.y, 691.2)
check('stacked at 100 the plans are exactly those of v1.2.13.29 (both 582.06 px wide)',
  boxesText(stackLayout({ plan2Scale: 1 }).plans) === boxesText(stackLayout().plans) && stackLayout({ plan2Scale: 100 }).plans[0].width === 582.0631578947368 ? 1 : 0, 1)
check('nothing else on the card changes with the size of Level 2, side by side or stacked: house picture, title, logo, dark fade and glow stay as they are',
  rest(scaledLayout({ plan2Scale: 0.4 })) === rest(scaledLayout()) && rest(stackLayout({ plan2Scale: 0.4 })) === rest(stackLayout()) ? 1 : 0, 1)

console.log('   Stacked: the caps stay (80% of the card wide, Level 1 at least 4% of the card tall), and Level 2 stays at least 2% of the card tall')
const wideRoom40 = stackLayout({ plan2Scale: 0.4, houseBase: 0.15, planBottom: 0.97 }).plans // the room from 17% to 97%: 78% without the gap
check('with much room Level 1 stops at the cap of 80% of the card (1024 px), as before', wideRoom40[0].width, 1024)
check('   and Level 2 at 40% of that: 409.6 px wide and 151.7 px tall', wideRoom40[1].width, 0.4 * 1024)
check('   ', wideRoom40[1].height, 0.4 * 1024 / 2.7)
check('   with the stack ending at 97% (1241.6 px) and starting lower than the top of its room', wideRoom40[1].y + wideRoom40[1].height, 1241.6)
const tight40 = stackLayout({ plan2Scale: 0.4, houseBase: 0.8 }).plans // the line at 80%: 4% of the card without the gap
printBox('Level 1, the line at 80%', tight40[0])
printBox('Level 2, the line at 80%', tight40[1])
check('with little room (the line at 80%) the width that fills it would make Level 2 1.2% of the card tall: 0.04 x 1280 / (1/3 + 0.4/2.7) = 106.34 px wide, so Level 2 would be 42.54 px wide and 15.75 px tall',
  0.04 * 1280 / PER_WIDTH40, 106.3385, 1e-4)
check('   instead Level 2 is kept 2% of the card tall (25.6 px): it is 2.7 times as wide as tall and 40% as wide as Level 1, so Level 1 is 2% x 1280 x 2.7 / 0.4 = 172.8 px wide',
  tight40[0].width, 172.8)
check('   Level 2 is 69.12 px wide', tight40[1].width, 0.4 * 172.8)
check('   and 25.6 px tall (2% of the card)', tight40[1].height, 25.6)
check('   Level 1 is then 57.6 px tall (4.5% of the card): more than the 4% it is kept at, more than the 51.2 px of the stack at 100%', tight40[0].height, 57.6)
check('   Level 2 still ends at 88% (1126.4 px) and the stack starts higher than the top of its room (82%), as with the least height at 100%',
  Math.abs(tight40[1].y + tight40[1].height - 1126.4) < 1e-9 && Math.abs(tight40[0].y - (1126.4 - 25.6 - 25.6 - 57.6)) < 1e-9 && tight40[0].y < 0.82 * 1280 ? 1 : 0, 1)
check('the least Level 2 is tall while it is smaller than Level 1 is 2% of the card (STACK_PLAN2_MIN_HEIGHT)', PLAN2_MIN_HEIGHT ?? NaN, 0.02)
check('when the 4% of Level 1 asks for more, that rules: a 3:1 plan above a square plan with the line at 80% makes Level 1 153.6 px wide, the 4% of the card tall (51.2 px)',
  (() => {
    const [first, second] = computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans: [PLAN3, SQUARE], logo, planStack: true, plan2Scale: 0.4, houseBase: 0.8 }).plans
    return Math.abs(first.width - 153.6) < 1e-9 && Math.abs(first.height - 51.2) < 1e-9 && Math.abs(second.width - 61.44) < 1e-9 && Math.abs(second.height - 61.44) < 1e-9
  })() ? 1 : 0, 1)
// From half size up Level 2 keeps its share of the 4% of Level 1 (4% x its size), under that it is the flat 2%. So at 100 it is exactly the 4% of before.
const leastHeight = (scale, shape) => {
  const layout = computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans: [SQUARE, { width: 4000, height: 1000 }], logo, planStack: true, plan2Scale: scale, houseBase: 0.86 }).plans
  return layout[1].height / 1280
}
check('at 100 Level 2 is kept at 4% of the card tall, exactly as before (its share of the 4% of Level 1 is 4% at full size)',
  Math.abs(leastHeight(1) - 0.04) < 1e-9 ? 1 : 0, 1)
check('   at 60 it is kept at 2.4% tall (4% x 60%)', leastHeight(0.6), 0.024, 1e-6)
check('   at 50 and at 20 it is kept at 2% tall, the least', Math.abs(leastHeight(0.5) - 0.02) < 1e-6 && Math.abs(leastHeight(0.2) - 0.02) < 1e-6 ? 1 : 0, 1)

console.log('   "Floor plans left/right", "Floor plan height" and the size of the card')
const [stackRight40, stackRightSmall40] = stackLayout({ plan2Scale: 0.4, planShiftX: 0.05 }).plans
check('5% to the right moves both stacked plans 64 px right', stackRight40.x - stackBig40.x === 64 && stackRightSmall40.x - stackSmall40.x === 64 ? 1 : 0, 1)
const lower40 = stackLayout({ plan2Scale: 0.4, planBottom: 0.9 }).plans
check('with "Floor plan height" at 90% the stack fills the room from 54% to 90%: Level 1 is 903.88 px wide (34% of the card without the gap, divided by 1/3 + 0.4/2.7) and Level 2 ends at 90% (1152 px)',
  lower40[0].width, 0.34 * 1280 / PER_WIDTH40)
check('   ', lower40[1].y + lower40[1].height, 1152)
const bigScaled = computeLayout({ cardSize: 2048, house, zoom: 1.18, roofAt: 0.18, plans, logo, plan2Scale: 0.4 }).plans
const bigStackScaled = computeLayout({ cardSize: 2048, house, zoom: 1.18, roofAt: 0.18, plans: WIDE_TWO, logo, planStack: true, plan2Scale: 0.4 }).plans
check('on a 2048 px card every number is 1.6 times as big, side by side and stacked',
  bigScaled.every((box, index) => sides.every((side) => Math.abs(box[side] - 1.6 * pair40[index][side]) <= 1e-9))
  && bigStackScaled.every((box, index) => sides.every((side) => Math.abs(box[side] - 1.6 * stack40[index][side]) <= 1e-9)) ? 1 : 0, 1)

/* ---------- 16. "Floor plan spacing" and "Floor plans up/down" (v1.2.13.32) ---------- */
// Michael, 2026-12-22: "can u also make a floorplan spacing slider sometimes nice to push away or get closer and an offset slider for up / down
// of both of them (one would go up other goes down) both default to 50% where it is now". Step 3 has two sliders for two floor plans, from
// 0 to 100, both at 50 until they are moved and shown only while two plans are loaded. The page changes the value into a share of the card
// and hands it to the layout:
//   "Floor plan spacing" sets the room between the two plans, as planGap: the usual room at 50, in proportion (PLAN_GAP x the value / 50).
//   Side by side the room is that share of the card (3% at 50, 6% at 100, 0 at 0). Stacked, the layout keeps the usual proportion:
//   STACK_PLAN_GAP x the value / 50 (2% at 50, 4% at 100). The pair (Level 1, the room, Level 2) stays centred, so both plans move by
//   half of a change. Stacked, the stack still fills its room from 2% below the house base line down to where the plans end, so the
//   plans get narrower as the room grows.
//   "Floor plans up/down" sets how far Level 2 is moved up and Level 1 down, as planOffset: 0.06 x (the value - 50) / 50 of the card,
//   the other way round below 50. The move comes after the usual places are worked out (tops level with a smaller Level 2, bottoms
//   level at the same width). It does nothing with one plan and while the plans are stacked, and "Floor plan spacing" does nothing
//   with one plan.
// With both settings left out, or given as their usual values (planGap 0.03, planOffset 0), every box is exactly what v1.2.13.31 gives:
// the first part of this section compares with numbers written out here, which that version printed, side by side and stacked, with
// and without "Level 2 size" and "Level 2 on the left". The layout check is tested by qa.test.mjs (section 10), the page by
// flow.test.mjs (section 27) and the job for Inkscape by defaults.test.mjs (section 5). The numbers of the module are read from the
// module itself, so that this section also runs on a copy of the page from before v1.2.13.32 (there its checks fail, instead of the test stopping).
console.log('16. "Floor plan spacing" and "Floor plans up/down": the room between the two plans and their heights (v1.2.13.32)')
const USUAL_GAP = layoutMaths.PLAN_GAP // the usual room between two plans side by side, as a share of the card
const SLIDER_RANGE = layoutMaths.PLAN_SLIDER_RANGE // how far each of the two sliders goes
const SLIDER_USUAL = layoutMaths.PLAN_SLIDER_USUAL // the value at which each of the two sliders leaves the plans where they were
const OFFSET_MAX = layoutMaths.PLAN_OFFSET_MAX // how far each plan moves at the end of "Floor plans up/down", as a share of the card
const FLAT30 = { width: 30000, height: 1000 } // a plan 30:1
const SQUARE4 = { width: 4000, height: 1000 } // a plan 4:1
const gapOf = (value) => USUAL_GAP * (value / SLIDER_USUAL) // what the page hands the layout for "Floor plan spacing" at `value` from 25 up (below 25 it hands the room of spacingGap: 0 down to an overlap)
const offsetOf = (value) => OFFSET_MAX * ((value - SLIDER_USUAL) / SLIDER_USUAL) // the same for "Floor plans up/down"
const chosenLayout = (more = {}) => computeLayout({ plans: CHOSEN, plan2Scale: 0.65, ...more }) // the card Michael chose (section 15)
const to4 = (value) => Number(value.toFixed(4)) // a number as the page rounds the boxes it draws and sends

console.log('   Without the settings nothing changes: the boxes are exactly those of v1.2.13.31')
// The plan boxes v1.2.13.31 (commit 666e992) gives for these cards, every digit as that version printed them: [x, y, width, height] per plan.
const AS_BEFORE = [
  ['two wide plans of 1622 x 886 px, side by side', { house, zoom: 1.18, roofAt: 0.18, plans, logo },
    [[57.59999999999991, 818.7580764488287, 563.2, 307.6419235511714], [659.1999999999999, 818.7580764488287, 563.2, 307.6419235511714]]],
  ['a wide plan and a tall plan, side by side, moved 5% to the right', { house, zoom: 1.18, roofAt: 0.18, plans: [plans[0], TALL], logo, planShiftX: 0.05 },
    [[121.59999999999991, 818.7580764488287, 563.2, 307.6419235511714], [723.1999999999999, 529.0666666666667, 563.2, 597.3333333333334]]],
  ['two plans at 40% of the size of Level 1, "Floor plan size" at 60%, moved 5% to the right', { house, zoom: 1.18, roofAt: 0.18, plans, logo, plan2Scale: 0.4, planWidth: 0.6, planShiftX: 0.05 },
    [[147.19999999999993, 706.8882860665846, 768, 419.51171393341554], [953.5999999999999, 706.8882860665846, 307.20000000000005, 167.8046855733662]]],
  ['a 3:1 plan and a tall plan at 40%, Level 2 on the left', { house, zoom: 1.18, roofAt: 0.18, plans: [PLAN3, TALL], logo, plan2Scale: 0.4, plan2Left: true },
    [[417.82857142857137, 785.0666666666667, 804.5714285714287, 268.1904761904762], [57.59999999999991, 785.0666666666667, 321.8285714285715, 341.33333333333337]]],
  ['the card Michael chose: plans of 1393 x 1011 px and 843 x 578 px, Level 2 at 65', { plans: CHOSEN, plan2Scale: 0.65 },
    [[126.06399999999985, 691.1692175161522, 599.6800000000001, 435.23078248384786], [764.1439999999999, 691.1692175161522, 389.79200000000003, 267.2595207591934]]],
  ['the same card with Level 2 on the left', { plans: CHOSEN, plan2Scale: 0.65, plan2Left: true },
    [[554.2559999999999, 691.1692175161522, 599.6800000000001, 435.23078248384786], [126.06399999999985, 691.1692175161522, 389.79200000000003, 267.2595207591934]]],
  ['plans of 3:1 and 2.7:1, 55% of the card wide each, ending at 90%, moved 8% to the left, on a 2048 px card',
    { cardSize: 2048, house, zoom: 1.18, roofAt: 0.18, plans: WIDE_TWO, logo, planWidth: 0.55, planBottom: 0.9, planShiftX: -0.08 },
    [[-296.96000000000015, 1467.7333333333333, 1126.4, 375.46666666666664], [890.88, 1426.0148148148148, 1126.4, 417.18518518518516]]],
  ['plans of 3:1 and 2.7:1, stacked, the base line not placed', { house, zoom: 1.18, roofAt: 0.18, plans: WIDE_TWO, logo, planStack: true },
    [[348.9684210526316, 691.2, 582.0631578947368, 194.02105263157895], [348.9684210526316, 910.821052631579, 582.0631578947368, 215.57894736842104]]],
  ['the same plans stacked with Level 2 at 40%, moved 5% to the right', { house, zoom: 1.18, roofAt: 0.18, plans: WIDE_TWO, logo, planStack: true, plan2Scale: 0.4, planShiftX: 0.05 },
    [[278.6461538461538, 691.2, 850.7076923076924, 283.5692307692308], [533.8584615384615, 1000.3692307692309, 340.283076923077, 126.03076923076924]]],
  ['the same plans stacked with little room (the line at 80%), "Level 2 on the left" ticked (it does nothing there)', { house, zoom: 1.18, roofAt: 0.18, plans: WIDE_TWO, logo, planStack: true, houseBase: 0.8, plan2Left: true },
    [[563.2, 992.7111111111111, 153.60000000000002, 51.20000000000001], [563.2, 1069.5111111111112, 153.60000000000002, 56.88888888888889]]],
  ['a 3:1 plan and a 30:1 plan, stacked with much room (the line at 15%, plans ending at 97%): both at the cap of 80%',
    { plans: [PLAN3, FLAT30], logo, planStack: true, houseBase: 0.15, planBottom: 0.97 },
    [[128, 840.5333333333332, 1024, 341.3333333333333], [128, 1207.4666666666665, 1024, 34.13333333333333]]],
  ['a square plan and a 4:1 plan, stacked with the line at 50% and plans ending at 95%, on the 720 px preview',
    { cardSize: 720, house, zoom: 1.18, roofAt: 0.18, plans: [SQUARE, SQUARE4], logo, planStack: true, houseBase: 0.5, planBottom: 0.95 },
    [[241.92000000000002, 374.40000000000003, 236.16, 236.16], [241.92000000000002, 624.96, 236.16, 59.04]]],
  ['one wide plan of 1622 x 886 px, moved 3% to the left, on the 720 px preview', { cardSize: 720, house, zoom: 1.18, roofAt: 0.18, plans: [plans[0]], logo, planShiftX: -0.03 },
    [[140.39999999999998, 417.2892725030826, 396.00000000000006, 216.31072749691742]]],
]
let asBefore = 0
AS_BEFORE.forEach(([name, input, expected]) => {
  // Both settings left out; given as their usual values; left out on purpose as null, as a page without the settings sends them; and given
  // as what the page hands over while both sliders are at 50.
  const usual = [{}, { planGap: 0.03, planOffset: 0 }, { planGap: null, planOffset: null }, { planGap: gapOf(50), planOffset: offsetOf(50) }]
  const same = usual.every((more) => boxesText(computeLayout({ ...input, ...more }).plans) === boxesText(asBoxes(expected)))
  if (same) asBefore++
  else console.log(`          ${name}: ${boxesText(computeLayout({ ...input, planGap: 0.03, planOffset: 0 }).plans)}`)
})
check(`all ${AS_BEFORE.length} cards give exactly the boxes of v1.2.13.31 with both settings left out, at their usual values, null, or as the page hands them over at 50`,
  asBefore, AS_BEFORE.length)
check('a value that is no number is the usual one (the usual room; no move)',
  [['40', null], [NaN, null], [undefined, '25']].every(([gap, offset]) => boxesText(computeLayout({ plans: CHOSEN, plan2Scale: 0.65, planGap: gap, planOffset: offset }).plans) === boxesText(chosenLayout().plans)) ? 1 : 0, 1)

console.log('   The numbers of the two sliders')
check('the usual room between two plans side by side is 3% of the card (PLAN_GAP), and the sliders go from 0 to 100 with 50 as their usual value',
  USUAL_GAP === 0.03 && JSON.stringify(SLIDER_RANGE) === JSON.stringify([0, 100]) && SLIDER_USUAL === 50 ? 1 : 0, 1)
check('at the end of "Floor plans up/down" each plan has moved 6% of the card (PLAN_OFFSET_MAX)', OFFSET_MAX, 0.06)
const usualChosen = chosenLayout()
check('the layout says which room and which move it used: the usual room (0.03) and no move (0) when nothing is given',
  usualChosen.planGap === 0.03 && usualChosen.planOffset === 0 ? 1 : 0, 1)

console.log('   "Floor plan spacing" side by side: the room grows and shrinks in proportion, the pair stays centred')
// The card Michael chose: Level 1 is 599.68 px wide and Level 2 389.792 px. At 50 the room is 38.4 px, and the pair (1027.872 px) starts at
// (1280 - 1027.872) / 2 = 126.064 px. At 100 the room is 76.8 px: the pair is 1066.272 px wide and starts at 106.864 px, so each plan moved
// 19.2 px, half of the 38.4 px the room grew. At 0 the plans touch: the pair is 989.472 px wide and starts at 145.264 px.
const [wide100, small100] = chosenLayout({ planGap: gapOf(100) }).plans
const [touch1, touch2] = chosenLayout({ planGap: gapOf(0) }).plans
printBox('Level 1, "Floor plan spacing" at 100', wide100)
printBox('Level 2, "Floor plan spacing" at 100', small100)
check('at 100 the room between the plans is 6% of the card (76.8 px)', small100.x - (wide100.x + wide100.width), 76.8)
check('   and Level 1 starts at x 106.864 px', wide100.x, 106.864)
check('   so each plan moved 19.2 px towards its side: half of the 38.4 px the room grew', wide100.x - usualChosen.plans[0].x, -19.2)
check('   Level 2 ends at x 1173.136 px', small100.x + small100.width, 1173.136)
check('at 50 the room is 3% of the card (38.4 px) and Level 1 starts at x 126.064 px, as before the slider existed',
  usualChosen.plans[1].x - (usualChosen.plans[0].x + usualChosen.plans[0].width), 38.4)
check('   ', to4(usualChosen.plans[0].x), 126.064)
check('at 0 the plans touch: no room between them, and Level 1 starts at x 145.264 px', touch2.x - (touch1.x + touch1.width), 0)
check('   ', to4(touch1.x), 145.264)
check('   so each plan moved 19.2 px towards the middle: half of the 38.4 px the room shrank', touch1.x - usualChosen.plans[0].x, 19.2)
check('sizes and heights do not change with the room',
  [wide100, small100, touch1, touch2].every((box, index) => box.width === usualChosen.plans[index % 2].width && box.height === usualChosen.plans[index % 2].height) ? 1 : 0, 1)
check('   and neither do the tops: both plans still start at 691.1692 px', to4(wide100.y), 691.1692)
check('   ', to4(small100.y), 691.1692)
check('the layout says which room it used: 0.06 at 100, 0 at 0 and 0.03 at 50',
  chosenLayout({ planGap: gapOf(100) }).planGap === 0.06 && chosenLayout({ planGap: gapOf(0) }).planGap === 0 && chosenLayout({ planGap: gapOf(50) }).planGap === 0.03 ? 1 : 0, 1)
const roomAt = (value) => { const [first, second] = chosenLayout({ planGap: gapOf(value) }).plans; return second.x - (first.x + first.width) }
check('the room follows any value in proportion: at 25 it is 1.5% of the card (19.2 px)', roomAt(25), 19.2)
check('   and at 75 it is 4.5% (57.6 px)', roomAt(75), 57.6)
console.log('   It works together with "Level 2 on the left" and "Floor plans left/right"')
const [leftTouch, rightTouch] = chosenLayout({ planGap: gapOf(0), plan2Left: true }).plans // Level 1 first, Level 2 second, as always
printBox('Level 1, with Level 2 on the left and no room', leftTouch)
printBox('Level 2, on the left, with no room', rightTouch)
check('with Level 2 on the left and no room, Level 2 starts at x 145.264 px and Level 1 follows it at x 535.056 px: the pair is still centred',
  to4(leftTouch.x) === 535.056 && to4(rightTouch.x) === 145.264 && leftTouch.x - (rightTouch.x + rightTouch.width) === 0 ? 1 : 0, 1)
check('   with the usual room Level 2 is at x 126.064 px, as in v1.2.13.31 (section 15)', to4(chosenLayout({ plan2Left: true }).plans[1].x), 126.064)
const [shift1, shift2] = chosenLayout({ planGap: gapOf(0), planShiftX: 0.05 }).plans
check('"Floor plans left/right" still moves the pair: 5% to the right is 64 px for each plan', shift1.x - touch1.x, 64)
check('   ', shift2.x - touch2.x, 64)
const [flatRoom, tallRoom] = computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans: [plans[0], TALL], logo, planGap: gapOf(100) }).plans
check('with plans of the same width the room is 6% of the card at 100 as well', tallRoom.x - (flatRoom.x + flatRoom.width), 76.8)
check('   and both plans keep their own size and top (the wide one at y 818.7581 px, the tall one at y 529.0667 px)',
  flatRoom.width === 563.2 && tallRoom.width === 563.2 && flatRoom.y === 818.7580764488287 && tallRoom.y === 529.0666666666667 ? 1 : 0, 1)

console.log('   "Floor plans up/down": Level 2 moves one way and Level 1 the other')
// The same card. Above 50 Level 2 goes up and Level 1 down, each by 0.06 x (the value - 50) / 50 of the card. At 75 that is 3% (38.4 px):
// Level 1 from 691.1692 px to 729.5692 px and Level 2 to 652.7692 px. At 25 it is the other way round.
const at75 = chosenLayout({ planOffset: offsetOf(75) }).plans
printBox('Level 1, "Floor plans up/down" at 75', at75[0])
printBox('Level 2, "Floor plans up/down" at 75', at75[1])
check('at 50 Level 1 is at y 691.1692 px', to4(usualChosen.plans[0].y), 691.1692)
check('   and Level 2 at y 691.1692 px', to4(usualChosen.plans[1].y), 691.1692)
check('at 75 the amount is 3% of the card (38.4 px)', offsetOf(75), 0.03)
check('   Level 1 is at y 729.5692 px (38.4 px lower)', to4(at75[0].y), 729.5692)
check('   and Level 2 at y 652.7692 px (38.4 px higher)', to4(at75[1].y), 652.7692)
const at25 = chosenLayout({ planOffset: offsetOf(25) }).plans
check('at 25 Level 1 is at y 652.7692 px', to4(at25[0].y), 652.7692)
check('   and Level 2 at y 729.5692 px', to4(at25[1].y), 729.5692)
check('   exactly the other way round: Level 1 is as far above its usual place at 25 as it is below it at 75', (at75[0].y - usualChosen.plans[0].y) + (at25[0].y - usualChosen.plans[0].y), 0)
check('   and the same for Level 2', (at75[1].y - usualChosen.plans[1].y) + (at25[1].y - usualChosen.plans[1].y), 0)
const at100 = chosenLayout({ planOffset: offsetOf(100) }).plans
const at0 = chosenLayout({ planOffset: offsetOf(0) }).plans
check('at 100 each plan has moved 6% of the card (76.8 px): Level 1 to y 767.9692 px', to4(at100[0].y), 767.9692)
check('   and Level 2 to y 614.3692 px', to4(at100[1].y), 614.3692)
check('   at 0 the same, the other way round', to4(at0[0].y) === 614.3692 && to4(at0[1].y) === 767.9692 ? 1 : 0, 1)
check('sizes and places from left to right do not change with the move',
  [at75, at25, at100, at0].every((boxes) => boxes.every((box, index) => box.width === usualChosen.plans[index].width && box.height === usualChosen.plans[index].height && box.x === usualChosen.plans[index].x)) ? 1 : 0, 1)
check('the layout says how far it moved the plans: 0.03 at 75, -0.03 at 25, 0.06 at 100 and -0.06 at 0',
  chosenLayout({ planOffset: offsetOf(75) }).planOffset === 0.03 && chosenLayout({ planOffset: offsetOf(25) }).planOffset === -0.03
  && chosenLayout({ planOffset: offsetOf(100) }).planOffset === 0.06 && chosenLayout({ planOffset: offsetOf(0) }).planOffset === -0.06 ? 1 : 0, 1)
const [left75, right75] = chosenLayout({ planOffset: offsetOf(75), plan2Left: true }).plans
check('the move comes after the usual places: with Level 2 on the left, Level 2 (now on the left) still goes up and Level 1 down',
  to4(left75.x) === 554.256 && to4(right75.x) === 126.064 && to4(left75.y) === 729.5692 && to4(right75.y) === 652.7692 ? 1 : 0, 1)
const bothMoved = chosenLayout({ planGap: gapOf(100), planOffset: offsetOf(75) }).plans
check('both sliders together: at 100 for the room and 75 for the move the boxes are the ones each slider gives on its own',
  bothMoved.every((box, index) => box.x === [wide100, small100][index].x && box.y === at75[index].y && box.width === [wide100, small100][index].width && box.height === [wide100, small100][index].height) ? 1 : 0, 1)
// Two plans of the same width that are not as tall as each other: without the slider both end at 88% and start at different heights (the tall
// Level 2 starts 23% higher). The move comes after that, so Level 1 goes down by 38.4 px and Level 2 up by 38.4 px, and their tops lie
// 29% of the card apart.
const [flatMoved, tallMoved] = computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans: [plans[0], TALL], logo, planOffset: offsetOf(75) }).plans
check('with plans of the same width and different heights the move comes after the usual places too: Level 1 from y 818.7581 px to 857.1581 px', to4(flatMoved.y), 857.1581)
check('   and the tall Level 2 from y 529.0667 px to 490.6667 px', to4(tallMoved.y), 490.6667)
check('   both keep their width', tallMoved.width - flatMoved.width, 0)
check('   so their tops lie 29% of the card apart, where they lay 23% apart without the slider', Math.round(((flatMoved.y - tallMoved.y) / 1280) * 100), 29)

console.log('   Stacked: "Floor plan spacing" sets the room, "Floor plans up/down" does nothing')
// Plans of 3:1 and 2.7:1. At 50 the room is 2% of the card (25.6 px) and both plans are 582.06 px wide. At 100 the room is 4% (51.2 px): the
// room without it is 384 px, divided by 1/3 + 1/2.7, so both plans are 545.68 px wide. At 0 they touch and are 618.44 px wide.
const stack100 = stackLayout({ planGap: gapOf(100) })
const stack0 = stackLayout({ planGap: gapOf(0) })
printBox('Level 1 (3:1), stacked with "Floor plan spacing" at 100', stack100.plans[0])
printBox('Level 2 (2.7:1), stacked with "Floor plan spacing" at 100', stack100.plans[1])
check('at 50 the room between the stacked plans is 2% of the card (25.6 px)', stacked.plans[1].y - (stacked.plans[0].y + stacked.plans[0].height), 25.6)
check('at 100 it is 4% of the card (51.2 px)', stack100.plans[1].y - (stack100.plans[0].y + stack100.plans[0].height), 51.2)
check('   and both plans are then 545.68 px wide, so the stack still fills its room', stack100.plans[0].width, 384 / PER_WIDTH)
check('   Level 1 is 181.89 px tall', to4(stack100.plans[0].height), 181.8947)
check('   from 54% of the card (691.2 px) down to 88% (1126.4 px)', stack100.plans[0].y - 691.2, 0)
check('   ', stack100.plans[1].y + stack100.plans[1].height, 1126.4)
check('   both centred, at x 367.16 px', to4(stack100.plans[0].x), 367.1579)
check('   ', stack100.plans[1].x - stack100.plans[0].x, 0)
const stack25 = stackLayout({ planGap: gapOf(25) }).plans
check('at 25 the room is 1% of the card (12.8 px) and both plans are 600.25 px wide',
  Math.abs(stack25[1].y - (stack25[0].y + stack25[0].height) - 12.8) < 1e-9 && Math.abs(stack25[0].width - 600.2526) < 1e-4 ? 1 : 0, 1)
check('at 0 the plans touch (no room) and are 618.44 px wide', stack0.plans[1].y - (stack0.plans[0].y + stack0.plans[0].height), 0)
check('   ', to4(stack0.plans[0].width), 618.4421)
check('   Level 2 still ends at 88% of the card (1126.4 px)', stack0.plans[1].y + stack0.plans[1].height, 1126.4)
check('the layout says which room it used for the stack: 0.04 at 100, 0.02 at 50 and 0 at 0',
  stack100.planGap === 0.04 && stacked.planGap === 0.02 && stack0.planGap === 0 ? 1 : 0, 1)
const stackRoom40 = stackLayout({ planGap: gapOf(100), plan2Scale: 0.4 }).plans
check('with Level 2 at 40% the room is taken out the same way: at 100 Level 1 is 797.54 px wide and Level 2 319.02 px (the room without it, 384 px, divided by 1/3 + 0.4/2.7)',
  Math.abs(stackRoom40[0].width - 384 / PER_WIDTH40) < 1e-9 && Math.abs(stackRoom40[1].width - 0.4 * 384 / PER_WIDTH40) < 1e-9 ? 1 : 0, 1)
check('   with 4% of the card (51.2 px) between them', stackRoom40[1].y - (stackRoom40[0].y + stackRoom40[0].height), 51.2)
const tightRoom = stackLayout({ planGap: gapOf(100), houseBase: 0.8 }).plans
check('the caps stay: with little room (the line at 80%) the plans keep their least height (153.6 px wide, Level 1 51.2 px tall), so the stack starts higher than its room',
  tightRoom[0].width === 153.60000000000002 && tightRoom[0].height === 51.20000000000001 ? 1 : 0, 1)
check('   at 78% of the card (967.11 px): 25.6 px higher than with the usual room, because the room between the plans is 25.6 px larger', to4(tightRoom[0].y), 967.1111)
check('   and Level 2 still ends at 88% (1126.4 px)', tightRoom[1].y + tightRoom[1].height, 1126.4)
const cappedRoom = computeLayout({ plans: [PLAN3, FLAT30], logo, planStack: true, houseBase: 0.15, planBottom: 0.97, planGap: gapOf(100) }).plans
check('with much room (the line at 15%, plans ending at 97%) both stop at the cap of 80% (1024 px) and the stack starts lower than the top of its room',
  cappedRoom.every((box) => box.width === 1024) && to4(cappedRoom[0].y) === 814.9333 && cappedRoom[1].y + cappedRoom[1].height === 1241.6 ? 1 : 0, 1)
const stackMoved = stackLayout({ planOffset: offsetOf(100) })
check('"Floor plans up/down" does nothing while the plans are stacked: at 100 the stacked boxes are exactly the usual ones, and the layout says 0',
  sameBoxes(stackMoved.plans, stacked.plans) && stackMoved.planOffset === 0 ? 1 : 0, 1)

console.log('   With one plan, and on other card sizes')
const oneChosen = computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans: [CHOSEN[0]], logo })
const oneMoved = computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans: [CHOSEN[0]], logo, planGap: gapOf(0), planOffset: offsetOf(100) })
check('with one plan neither slider does anything: the plan is placed as without the settings, and the layout says the usual room and no move',
  sameBoxes(oneMoved.plans, oneChosen.plans) && oneMoved.planGap === 0.03 && oneMoved.planOffset === 0 ? 1 : 0, 1)
const bigMoved = computeLayout({ cardSize: 2048, plans: CHOSEN, plan2Scale: 0.65, planGap: gapOf(100), planOffset: offsetOf(75) })
const smallMoved = chosenLayout({ planGap: gapOf(100), planOffset: offsetOf(75) })
check('on a 2048 px card every number of the moved boxes is 1.6 times as big as on the 1280 px card',
  bigMoved.plans.every((box, index) => sides.every((side) => Math.abs(box[side] - 1.6 * smallMoved.plans[index][side]) <= 1e-9)) ? 1 : 0, 1)
check('   the room is 6% of that card (122.88 px)', bigMoved.plans[1].x - (bigMoved.plans[0].x + bigMoved.plans[0].width), 122.88)
check('   and each plan has moved 3% of it (61.44 px): Level 1 from y 1105.8707 px to 1167.3107 px', to4(bigMoved.plans[0].y), 1167.3107)
check('the numbers the page draws and sends are rounded to 4 decimals, as before: at 75 for the move and 0 for the room Level 1 is x 145.264, y 729.5692, 599.68 x 435.2308 and Level 2 is x 744.944, y 652.7692, 389.792 x 267.2595',
  JSON.stringify(chosenLayout({ planGap: gapOf(0), planOffset: offsetOf(75) }).plans.map((box) => sides.map((side) => to4(box[side])))) === JSON.stringify([[145.264, 729.5692, 599.68, 435.2308], [744.944, 652.7692, 389.792, 267.2595]]) ? 1 : 0, 1)
console.log('   Below 25 the two plans overlap (spacingGap; Michael, 2026-12-22: "no not touch like some u can overlap and bring over each other so 0 would be like 50% overlap")')
const spacingGap = layoutMaths.spacingGap // the value of "Floor plan spacing" as the room between the two plans
check('from 50 up the room is the usual one in proportion: 3% at 50', spacingGap(50), 0.03)
check('   4.2% at 70', spacingGap(70), 0.042)
check('   and 6% at 100', spacingGap(100), 0.06)
check('from 50 down to 25 it shrinks evenly to 0: 1.5% at 37.5 and 0 at 25', spacingGap(37.5) === 0.015 && spacingGap(25) === 0 ? 1 : 0, 1)
check('below 25 the plans overlap by more and more: with a narrower plan half the card wide, the room is minus 12.5% of the card at 12.5', spacingGap(12.5, 0.5), -0.125)
check('   and minus 25% at 0', spacingGap(0, 0.5), -0.25)
check('   without a width to go by the room stops at 0', Math.abs(spacingGap(0)), 0)
check('   a value that is no number is the usual room, and one outside the slider is kept within it', spacingGap(null) === 0.03 && spacingGap(150) === 0.06 && spacingGap(-10, 0.5) === -0.25 ? 1 : 0, 1)
const NARROWER = 0.4685 * 0.65 // Level 2 on the chosen card: Level 1 is 0.4685 of the card wide and Level 2 is 65% of it
const touching25 = chosenLayout({ planGap: spacingGap(25, NARROWER) }).plans
check('at 25 the two plans just touch: Level 1 runs from 145.264 px to 744.944 px, where Level 2 begins', to4(touching25[0].x) === 145.264 && to4(touching25[1].x) === 744.944 && to4(touching25[0].x + touching25[0].width) === 744.944 ? 1 : 0, 1)
const quarter = chosenLayout({ planGap: spacingGap(12.5, NARROWER) }).plans
check('at 12.5 Level 2 lies a quarter over Level 1: 97.408 px, a quarter of its 389.792 px', (quarter[0].x + quarter[0].width) - quarter[1].x, 97.408)
const half = chosenLayout({ planGap: spacingGap(0, NARROWER) }).plans
check('at 0 Level 2 lies half over Level 1: 194.944 px, half of its 389.792 px', (half[0].x + half[0].width) - half[1].x, 194.944)
check('   the pair stays centred: it runs from 242.736 px to 1037.264 px, the same distance from both edges of the card', to4(half[0].x) === 242.736 && to4(half[1].x + half[1].width) === 1037.264 ? 1 : 0, 1)
check('   with the sizes and the top line unchanged', sameBoxes(half.map((box) => ({ y: box.y, width: box.width, height: box.height })), usualChosen.plans.map((box) => ({ y: box.y, width: box.width, height: box.height }))) ? 1 : 0, 1)
check('   and the layout says the negative room it used: -0.1523', chosenLayout({ planGap: spacingGap(0, NARROWER) }).planGap === -0.1523 ? 1 : 0, 1)
const halfLeft = chosenLayout({ planGap: spacingGap(0, NARROWER), plan2Left: true }).plans
check('with "Level 2 on the left" it is the same overlap the other way round: Level 2 from 242.736 px and Level 1 from 437.584 px', to4(halfLeft[1].x) === 242.736 && to4(halfLeft[0].x) === 437.584 ? 1 : 0, 1)
const stackHalf = stackLayout({ plan2Scale: 0.4, planGap: spacingGap(0, 0.25) })
check('stacked, an overlap is the same share of the card (it is not scaled to the 2% of a stacked room): with the shorter plan a quarter of the card tall, at 0 the plans overlap by 12.5% of the card (160 px)',
  stackHalf.planGap === -0.125 && Math.abs((stackHalf.plans[0].y + stackHalf.plans[0].height) - stackHalf.plans[1].y - 160) < 1e-6 ? 1 : 0, 1)
check('   and Level 2 still ends at 88% of the card (1126.4 px)', Math.abs(stackHalf.plans[1].y + stackHalf.plans[1].height - 1126.4) < 1e-9 ? 1 : 0, 1)
console.log('')
console.log(failures === 0 ? 'All numbers match.' : `${failures} number(s) differ from the expected value (see DIFFERENT above).`)
process.exit(failures === 0 ? 0 : 1)
