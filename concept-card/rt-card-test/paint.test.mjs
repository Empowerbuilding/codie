// Drawing test for the Concept Card page.
//
//   node paint.test.mjs
//
// The drawing code is given a pretend canvas that writes down every call, so the
// test can check the order of the layers and the numbers used, without a browser.
import { computeLayout } from '../../repos/render-tool/src/lib/conceptCardLayout.js'
import { paintCard } from '../../repos/render-tool/src/lib/conceptCardPaint.js'

let failures = 0

function check(name, condition, detail = '') {
  if (!condition) failures++
  console.log(`  ${condition ? 'ok      ' : 'WRONG   '}  ${name}${condition ? '' : `   ${detail}`}`)
}

function same(name, real, expected) {
  check(name, JSON.stringify(real) === JSON.stringify(expected), `got ${JSON.stringify(real)}, expected ${JSON.stringify(expected)}`)
}

const r = (value) => Number(value.toFixed(4))

/** A pretend canvas context that writes down every call together with the settings active at that moment. */
function fakeContext(withFilter = true) {
  const calls = []
  const settings = {
    fillStyle: '#000000', strokeStyle: '#000000', lineWidth: 1, lineJoin: 'miter', font: '10px sans-serif',
    textBaseline: 'alphabetic', textAlign: 'start',
    shadowColor: 'transparent', shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0, imageSmoothingQuality: 'low',
  }
  if (withFilter) settings.filter = 'none'
  const context = { calls }
  for (const name of Object.keys(settings)) {
    Object.defineProperty(context, name, {
      get: () => settings[name],
      set: (value) => { settings[name] = value },
    })
  }
  const active = () => ({
    fillStyle: settings.fillStyle === gradient ? 'fade gradient' : settings.fillStyle,
    strokeStyle: settings.strokeStyle, lineWidth: settings.lineWidth, font: settings.font,
    shadowColor: settings.shadowColor, shadowBlur: settings.shadowBlur, shadowOffsetX: settings.shadowOffsetX, shadowOffsetY: settings.shadowOffsetY,
    ...(withFilter ? { filter: settings.filter } : {}),
  })
  const gradient = {
    stops: [],
    addColorStop(at, color) { this.stops.push([at, color]) },
  }
  context.fillRect = (x, y, width, height) => calls.push(['fillRect', x, y, width, height, active()])
  context.drawImage = (image, x, y, width, height) => calls.push(['drawImage', image.name, r(x), r(y), r(width), r(height), active()])
  context.createLinearGradient = (x0, y0, x1, y1) => { calls.push(['gradient', x0, y0, x1, y1]); return gradient }
  // Every letter is taken to be 0.6 times the font size wide
  context.measureText = (text) => ({ width: text.length * Number(/([\d.]+)px/.exec(settings.font)[1]) * 0.6 })
  context.fillText = (text, x, y) => calls.push(['fillText', text, r(x), r(y), active()])
  context.strokeText = (text, x, y) => calls.push(['strokeText', text, r(x), r(y), active()])
  const saved = []
  context.save = () => { calls.push(['save']); saved.push({ ...settings }) }
  context.restore = () => { calls.push(['restore']); Object.assign(settings, saved.pop()) }
  context.leftBehind = () => ({ filter: settings.filter, shadowColor: settings.shadowColor, shadowBlur: settings.shadowBlur })
  Object.defineProperty(context, 'gradientStops', { get: () => gradient.stops })
  return context
}

const house = { width: 2048, height: 3640, roofRow: 1019 }
const planSize = { width: 1622, height: 886 }
const logoSize = { width: 1031, height: 500 }
const pictures = {
  house: { name: 'house picture' },
  plans: [{ name: 'plan 1' }, { name: 'plan 2' }],
  logo: { name: 'logo' },
}
const everything = { house: pictures.house, plans: pictures.plans, title: 'The Spur', logo: pictures.logo }

console.log('1. A full card at 1280 px: house picture, fade, two plans with glow, title, logo')
const layout = computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans: [planSize, planSize], logo: logoSize })
const context = fakeContext()
paintCard(context, layout, everything)
const kinds = context.calls.map((call) => call[0])
same('layers in order, back to front', kinds, [
  'fillRect', 'drawImage', 'gradient', 'fillRect', // black, house picture, fade
  'drawImage', 'drawImage', 'drawImage', 'drawImage', // plan 1 blurred and sharp, plan 2 blurred and sharp
  'save', 'fillText', 'restore', 'strokeText', 'fillText', // title: shadow, outline, letters
  'drawImage', // logo
])
const [black, houseDraw, gradient, fade, blur1, sharp1, blur2, sharp2, , shadow, , outline, letters, logoDraw] = context.calls
same('1. black under everything', black.slice(1, 5), [0, 0, 1280, 1280])
check('   in black', black[5].fillStyle === '#000000', black[5].fillStyle)
same('2. house picture at x, y, width, height', houseDraw.slice(2, 6), [-115.2, -521.1125, 1510.4, 2684.5])
same('3. fade runs from the top to the bottom of the card', gradient.slice(1), [0, 0, 0, 1280])
same('   fade colour stops', context.gradientStops.map(([at, color]) => [at, color]), [
  [0.4, 'rgba(0, 0, 0, 0)'], [0.6, 'rgba(0, 0, 0, 0.74)'], [0.85, 'rgba(0, 0, 0, 0.93)'], [1, 'rgba(0, 0, 0, 0.97)'],
])
same('   fade covers the whole card', fade.slice(1, 5), [0, 0, 1280, 1280])
check('   drawn with the fade gradient', fade[5].fillStyle === 'fade gradient', fade[5].fillStyle)
same('4. plan 1 blurred copy (the glow) at x, y, width, height', blur1.slice(1, 6), ['plan 1', 57.6, 857.1581, 563.2, 307.6419])
check('   blur is 19 px', blur1[6].filter === 'blur(19px)', blur1[6].filter)
same('   plan 1 sharp copy in the same place', sharp1.slice(1, 6), ['plan 1', 57.6, 857.1581, 563.2, 307.6419])
check('   sharp copy has no blur', sharp1[6].filter === 'none', sharp1[6].filter)
same('   plan 2 blurred copy', blur2.slice(1, 6), ['plan 2', 659.2, 857.1581, 563.2, 307.6419])
same('   plan 2 sharp copy', sharp2.slice(1, 6), ['plan 2', 659.2, 857.1581, 563.2, 307.6419])
same('5. title shadow drawn at x, baseline', shadow.slice(1, 4), ['The Spur', 72, 167])
check('   shadow colour rgb(16, 17, 29) at 79%', shadow[4].shadowColor === 'rgba(16, 17, 29, 0.79)', shadow[4].shadowColor)
check('   shadow blur 18.1', shadow[4].shadowBlur === 18.1, shadow[4].shadowBlur)
check('   shadow 7.6 px to the left and 7.6 px down', shadow[4].shadowOffsetX === -7.6 && shadow[4].shadowOffsetY === 7.6)
check('   letters for the shadow are white', shadow[4].fillStyle === '#ffffff', shadow[4].fillStyle)
check('   title font', shadow[4].font === 'italic bold 122px Rockwell, "Bitter", serif', shadow[4].font)
same('   outline drawn at x, baseline', outline.slice(1, 4), ['The Spur', 72, 167])
check('   outline is 1.9 px white', outline[4].lineWidth === 1.9 && outline[4].strokeStyle === '#ffffff')
check('   outline has no shadow', outline[4].shadowColor === 'transparent')
same('   letters drawn at x, baseline', letters.slice(1, 4), ['The Spur', 72, 167])
check('   letters are white', letters[4].fillStyle === '#ffffff')
check('   letters have no shadow', letters[4].shadowColor === 'transparent')
same('6. logo at x, y, width, height (128 wide, 128 x 500 / 1031 tall)', logoDraw.slice(1, 6), ['logo', 32, r(1280 - 12 - 128 * 500 / 1031), 128, r(128 * 500 / 1031)])
same('   nothing left switched on for the next card', context.leftBehind(), { filter: 'none', shadowColor: 'transparent', shadowBlur: 0 })

console.log('2. A browser without canvas filters: only the sharp copy of each plan is drawn')
const plain = fakeContext(false)
paintCard(plain, layout, everything)
const planDraws = plain.calls.filter((call) => call[0] === 'drawImage' && call[1].startsWith('plan'))
same('   plan draws', planDraws.map((call) => call[1]), ['plan 1', 'plan 2'])

console.log('3. A card with nothing on it yet: black and fade only')
const empty = fakeContext()
paintCard(empty, layout, {})
same('   calls', empty.calls.map((call) => call[0]), ['fillRect', 'gradient', 'fillRect'])

console.log('4. A long title continues on a second line')
const longTitle = fakeContext()
// In this pretend canvas every letter is 73.2 px wide, so at most 15 letters fit on a line of the 1280 px card
paintCard(longTitle, layout, { ...everything, title: 'The Spur Barndominium' })
const textCalls = longTitle.calls.filter((call) => call[0] === 'fillText')
same('   lines', [...new Set(textCalls.map((call) => call[1]))], ['The Spur', 'Barndominium'])
same('   baselines: first line 167, second line 167 + 122 x 1.1', textCalls.map((call) => call[3]).filter((y, i, all) => all.indexOf(y) === i), [167, 301.2])

console.log('5. The preview at 720 px uses the same layout scaled down (720 / 1280)')
const small = computeLayout({ cardSize: 720, house, zoom: 1.18, roofAt: 0.18, plans: [planSize, planSize], logo: logoSize })
const preview = fakeContext()
paintCard(preview, small, everything)
const scale = 720 / 1280
const previewPlans = preview.calls.filter((call) => call[0] === 'drawImage' && call[1] === 'plan 1')
same('   plan width', previewPlans[0][4], r(563.2 * scale))
check('   glow blur scaled', previewPlans[0][6].filter === `blur(${r(19 * scale)}px)`, previewPlans[0][6].filter)
const previewTitle = preview.calls.find((call) => call[0] === 'strokeText')
same('   title x and baseline', previewTitle.slice(2, 4), [r(72 * scale), r(167 * scale)])
check('   title font scaled', previewTitle[4].font.startsWith('italic bold 68.63px Rockwell'), previewTitle[4].font)

console.log('')
console.log(failures === 0 ? 'Every drawing check passed.' : `${failures} drawing check(s) failed (see WRONG above).`)
process.exit(failures === 0 ? 0 : 1)
