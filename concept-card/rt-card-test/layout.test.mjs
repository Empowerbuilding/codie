// Layout test for the Concept Card page.
//
//   node layout.test.mjs
//
// It imports the layout maths straight from the repo and prints the real numbers,
// next to the numbers expected in the task.
import { computeLayout, findRoofRow } from '../../repos/render-tool/src/lib/conceptCardLayout.js'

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
check('plan bottom (y + height)', left.y + left.height, 1164.8)
check('plan top (y) = bottom minus the plan height', left.y, 1164.8 - 563.2 * 886 / 1622)
check('plan top (y) against the number in the task', left.y, 278.8)
console.log('    The task expects 278.8, which is 1164.8 minus 886: the plan height in its own pixels.')
console.log('    A plan keeps its shape on the card, so its height there is 886 scaled down with its width.')

console.log('  One floor plan of 1622x886 px')
const [single] = computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans: [plans[0]] }).plans
check('plan width', single.width, 588.8)
check('plan x', single.x, 345.6)
check('plan bottom (y + height)', single.y + single.height, 1164.8)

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
  cardSize: 2048, house, zoom: 1.18, roofAt: 0.18, plans, planBottom: 0.91, logo: { width: 1031, height: 500 },
})
check('plan width', big.plans[0].width, 1.6 * two.plans[0].width)
check('plan top', big.plans[0].y, 1.6 * two.plans[0].y)
check('plan bottom', big.plans[0].y + big.plans[0].height, 1.6 * 1164.8)
check('title font size', big.title.fontSize, 195.2)
check('title baseline', big.title.baseline, 1.6 * 167)
check('title x', big.title.x, 1.6 * 72)
check('title outline', big.title.outlineWidth, 1.6 * 1.9)
check('title shadow blur', big.title.shadow.blur, 1.6 * 18.1)
check('title shadow left', big.title.shadow.offsetX, -1.6 * 7.6)
check('title shadow down', big.title.shadow.offsetY, 1.6 * 7.6)
check('glow blur', big.glowBlur, 1.6 * 19)
check('logo width', big.logo.width, 1.6 * 128)
check('logo x', big.logo.x, 1.6 * 32)
check('logo bottom edge above the card bottom', 2048 - (big.logo.y + big.logo.height), 1.6 * 12)
printBox('logo', big.logo)
console.log(`  title font: ${big.title.font}`)
console.log(`  fade stops: ${big.fade.map((stop) => `${stop.at} -> ${stop.opacity}`).join(', ')}`)
check('house picture width', big.house.width, 1.6 * two.house.width)

console.log('6. The title numbers on the 1280 card')
check('title font size', two.title.fontSize, 122)
check('title baseline (45 + 122)', two.title.baseline, 167)
check('title x', two.title.x, 72)

console.log('')
console.log(failures === 0 ? 'All numbers match.' : `${failures} number(s) differ from the expected value (see DIFFERENT above).`)
process.exit(failures === 0 ? 0 : 1)
