// Layout test for the Concept Card page.
//
//   node layout.test.mjs
//
// It imports the layout maths straight from the repo and prints the real numbers,
// next to the numbers expected in the task.
import { computeLayout, findRoofRow, defaultPlanWidth, DEFAULT_PLAN_WIDTH, DEFAULT_TITLE_SHIFT_X, DEFAULT_TITLE_SHIFT_Y, FADE_STOPS, DEFAULT_GLOW_BLUR, DEFAULT_GLOW_STRENGTH, DEFAULT_FADE_START, DEFAULT_DARKNESS } from '../../repos/render-tool/src/lib/conceptCardLayout.js'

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
check('title baseline', big.title.baseline, 1.6 * 141.4)
check('title x', big.title.x, 1.6 * 72)
check('title outline', big.title.outlineWidth, 1.6 * 1.9)
check('title shadow blur', big.title.shadow.blur, 1.6 * 18.1)
check('title shadow left', big.title.shadow.offsetX, -1.6 * 7.6)
check('title shadow down', big.title.shadow.offsetY, 1.6 * 7.6)
check('glow blur (1.6 x 34)', big.glowBlur, 1.6 * 34)
check('logo width', big.logo.width, 1.6 * 128)
check('logo x', big.logo.x, 1.6 * 32)
check('logo bottom edge above the card bottom', 2048 - (big.logo.y + big.logo.height), 1.6 * 12)
printBox('logo', big.logo)
console.log(`  title font: ${big.title.font}`)
console.log(`  fade stops: ${big.fade.map((stop) => `${stop.at} -> ${stop.opacity}`).join(', ')}`)
check('house picture width', big.house.width, 1.6 * two.house.width)

console.log('6. The title numbers on the 1280 card')
check('title font size', two.title.fontSize, 122)
check('title baseline (56 + 122 x 0.7)', two.title.baseline, 141.4)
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
const logo = { width: 1031, height: 500 }
const titleBefore = computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans, logo }) // no title shift given
const titleRight = computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans, logo, titleShiftX: 0.05 })
check('titleShiftX 0.05 puts the title x at 72 + 0.05 x 1280 = 136 (64 px to the right)', titleRight.title.x, 72 + 0.05 * 1280)
check('   and leaves the baseline where it was', titleRight.title.baseline - titleBefore.title.baseline, 0)
const titleDown = computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans, logo, titleShiftY: 0.03 })
check('titleShiftY 0.03 puts the baseline 0.03 x 1280 = 38.4 px lower than before (141.4 + 38.4 = 149.8)', titleDown.title.baseline, titleBefore.title.baseline + 0.03 * 1280)
check('   and leaves x where it was', titleDown.title.x - titleBefore.title.x, 0)
const titleLeftUp = computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans, logo, titleShiftX: -0.1, titleShiftY: -0.02 })
check('a negative titleShiftX moves the title to the left (-0.1 = 128 px: x is 72 - 128 = -56)', titleLeftUp.title.x, 72 - 128)
check('a negative titleShiftY moves the title up (-0.02 = 25.6 px: baseline is 141.4 - 25.6 = 85.8)', titleLeftUp.title.baseline, 141.4 - 25.6)
// Everything about the title except its place, and everything else on the card, compared as text
const restOfTitle = (title) => JSON.stringify({ fontSize: title.fontSize, outlineWidth: title.outlineWidth, font: title.font, shadow: title.shadow })
const restOfCard = (layout) => JSON.stringify({ house: layout.house, plans: layout.plans, glowBlur: layout.glowBlur, logo: layout.logo })
check('nothing else about the title changes: size, outline, shadow and font stay as they are',
  [titleRight, titleDown, titleLeftUp].every((layout) => restOfTitle(layout.title) === restOfTitle(titleBefore.title)) ? 1 : 0, 1)
check('nothing else on the card moves: house picture, floor plans and logo stay where they are',
  [titleRight, titleDown, titleLeftUp].every((layout) => restOfCard(layout) === restOfCard(titleBefore)) ? 1 : 0, 1)

console.log('   Without a title shift the title is where it was before the sliders existed')
check('title x with no shift given', titleBefore.title.x, 72)
check('title baseline with no shift given', titleBefore.title.baseline, 141.4)
const titleZero = computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans, logo, titleShiftX: 0, titleShiftY: 0 })
check('a shift of 0 gives the same x as no shift', titleZero.title.x - titleBefore.title.x, 0)
check('   and the same baseline', titleZero.title.baseline - titleBefore.title.baseline, 0)
check('the two default shifts are 0', DEFAULT_TITLE_SHIFT_X + DEFAULT_TITLE_SHIFT_Y, 0)

console.log('   The same shifts on other card sizes: the shift is a share of this card, so it grows with the card')
const bigShifted = computeLayout({ cardSize: 2048, house, zoom: 1.18, roofAt: 0.18, plans, logo, titleShiftX: 0.05, titleShiftY: 0.03 })
check('on a 2048 card, titleShiftX 0.05 puts x at 1.6 x 72 + 0.05 x 2048 = 217.6', bigShifted.title.x, 1.6 * 72 + 0.05 * 2048)
check('   and titleShiftY 0.03 puts the baseline at 1.6 x 141.4 + 0.03 x 2048 = 239.68', bigShifted.title.baseline, 1.6 * 141.4 + 0.03 * 2048)
const previewShifted = computeLayout({ cardSize: 720, house: squarePicture, zoom: 1.0, roofAt: 0.26, titleShiftX: 0.1, titleShiftY: 0.05 })
check('on the 720 px preview, a shift of 0.1 puts x at 72 x 720 / 1280 + 0.1 x 720 = 112.5', previewShifted.title.x, 72 * (720 / 1280) + 0.1 * 720)
check('   and a shift of 0.05 puts the baseline at 141.4 x 720 / 1280 + 0.05 x 720 = 98.6625', previewShifted.title.baseline, 141.4 * (720 / 1280) + 0.05 * 720)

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
checkStops('fadeStart 0.2 gives the places 0.2, 0.4667, 0.8, 1 with the usual opacities', earlyFade.fade, [0.2, 0.4667, 0.8, 1], [0, 0.74, 0.93, 0.97])
checkStops('fadeStart 0.6 (the top of the slider) gives the places 0.6, 0.7333, 0.9, 1', withGlow({ fadeStart: 0.6 }).fade, [0.6, 0.7333, 0.9, 1], [0, 0.74, 0.93, 0.97])

console.log('   Darkness 100%: every opacity grows in proportion, the places stay')
const fullDark = withGlow({ darkness: 1 })
console.log(`    stops: ${stopsText(fullDark.fade)}`)
checkStops('darkness 1 gives the opacities 0, 0.7629, 0.9588, 1 at the usual places', fullDark.fade, [0.4, 0.6, 0.85, 1], [0, 0.7629, 0.9588, 1])
checkStops('darkness 0.5 (the bottom of the slider) gives the opacities 0, 0.3814, 0.4794, 0.5', withGlow({ darkness: 0.5 }).fade, [0.4, 0.6, 0.85, 1], [0, 0.3814, 0.4794, 0.5])
checkStops('fadeStart 0.2 and darkness 1 together give 0.2, 0.4667, 0.8, 1 and 0, 0.7629, 0.9588, 1', withGlow({ fadeStart: 0.2, darkness: 1 }).fade, [0.2, 0.4667, 0.8, 1], [0, 0.7629, 0.9588, 1])
check('no long decimal tails: every stop number is its own value rounded to 4 decimals',
  [earlyFade, fullDark].every((layout) => layout.fade.every((stop) => stop.at === Number(stop.at.toFixed(4)) && stop.opacity === Number(stop.opacity.toFixed(4)))) ? 1 : 0, 1)

console.log('   The default values give exactly the numbers from before the sliders existed')
// Since v1.2.13.7 the usual glow is about twice as wide as before (19 px): the glow of the approved catalog
// cards reaches about 65 to 68 px from the plan on a 1280 px card, which a blur of 32 to 36 gives.
check('the default glow blur is 34 px on a 1280 card', withGlow({}).glowBlur, 34)
check('   and 54.4 px on a 2048 card', computeLayout({ cardSize: 2048, house, zoom: 1.18, roofAt: 0.18, plans, logo }).glowBlur, 54.4)
check('   exactly 54.4, with no long decimal tail', computeLayout({ cardSize: 2048, house, zoom: 1.18, roofAt: 0.18, plans, logo }).glowBlur === 54.4 ? 1 : 0, 1)
check('the default glow strength is 1', withGlow({}).glowStrength, 1)
checkStops('the default fade is the usual shape', withGlow({}).fade, [0.4, 0.6, 0.85, 1], [0, 0.74, 0.93, 0.97])
check('   the same as FADE_STOPS, place by place and opacity by opacity', JSON.stringify(withGlow({}).fade) === JSON.stringify(FADE_STOPS) ? 1 : 0, 1)
check('a glow size, a strength, a start and a darkness given as the defaults give the same as none given',
  JSON.stringify(withGlow({ glowBlur: DEFAULT_GLOW_BLUR, glowStrength: DEFAULT_GLOW_STRENGTH, fadeStart: DEFAULT_FADE_START, darkness: DEFAULT_DARKNESS })) === JSON.stringify(withGlow({})) ? 1 : 0, 1)
check('the four defaults are 34, 1, 0.4 and 0.97', DEFAULT_GLOW_BLUR === 34 && DEFAULT_GLOW_STRENGTH === 1 && DEFAULT_FADE_START === 0.4 && DEFAULT_DARKNESS === 0.97 ? 1 : 0, 1)
check('the default plan widths are 0.55 with one plan and 0.44 with two', DEFAULT_PLAN_WIDTH[1] === 0.55 && DEFAULT_PLAN_WIDTH[2] === 0.44 ? 1 : 0, 1)

console.log('   Nothing else on the card moves when the glow or the fade is changed')
// Everything except the glow and the fade, compared as text
const restWithoutGlow = (layout) => JSON.stringify({ house: layout.house, plans: layout.plans, title: layout.title, logo: layout.logo })
const changed = [withGlow({ glowBlur: 38 }), withGlow({ glowStrength: 0 }), withGlow({ fadeStart: 0.2 }), withGlow({ darkness: 1 }), withGlow({ glowBlur: 60, glowStrength: 2, fadeStart: 0.6, darkness: 0.5 })]
check('house picture, floor plans, title and logo stay exactly where they are', changed.every((layout) => restWithoutGlow(layout) === restWithoutGlow(withGlow({}))) ? 1 : 0, 1)

console.log('')
console.log(failures === 0 ? 'All numbers match.' : `${failures} number(s) differ from the expected value (see DIFFERENT above).`)
process.exit(failures === 0 ? 0 : 1)
