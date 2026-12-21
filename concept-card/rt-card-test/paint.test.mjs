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
function fakeContext(withFilter = true, gradientLabel = 'fade gradient') {
  const calls = []
  const settings = {
    fillStyle: '#000000', strokeStyle: '#000000', lineWidth: 1, lineJoin: 'miter', font: '10px sans-serif',
    textBaseline: 'alphabetic', textAlign: 'start',
    shadowColor: 'transparent', shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0, imageSmoothingQuality: 'low',
    globalCompositeOperation: 'source-over', globalAlpha: 1,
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
    fillStyle: settings.fillStyle === gradient ? gradientLabel : settings.fillStyle,
    strokeStyle: settings.strokeStyle, lineWidth: settings.lineWidth, font: settings.font,
    shadowColor: settings.shadowColor, shadowBlur: settings.shadowBlur, shadowOffsetX: settings.shadowOffsetX, shadowOffsetY: settings.shadowOffsetY,
    globalCompositeOperation: settings.globalCompositeOperation,
    globalAlpha: settings.globalAlpha, // the opacity of a draw; 1 = fully opaque
    textAlign: settings.textAlign, // where a line of text sits in relation to its x: 'left', 'center' or 'right'
    ...(withFilter ? { filter: settings.filter } : {}),
  })
  const gradient = {
    stops: [],
    addColorStop(at, color) { this.stops.push([at, color]) },
  }
  context.fillRect = (x, y, width, height) => calls.push(['fillRect', x, y, width, height, active()])
  // With five numbers: ['drawImage', name, x, y, width, height]. With nine, a source rectangle comes first:
  // ['drawImage', name, sx, sy, sw, sh, x, y, width, height]. The settings active at that moment come last.
  context.drawImage = (image, ...args) => calls.push(['drawImage', image.name, ...args.map(r), active()])
  context.createLinearGradient = (x0, y0, x1, y1) => { calls.push(['gradient', x0, y0, x1, y1]); return gradient }
  // Every letter is taken to be 0.6 times the font size wide
  context.measureText = (text) => ({ width: text.length * Number(/([\d.]+)px/.exec(settings.font)[1]) * 0.6 })
  context.fillText = (text, x, y) => calls.push(['fillText', text, r(x), r(y), active()])
  context.strokeText = (text, x, y) => calls.push(['strokeText', text, r(x), r(y), active()])
  const saved = []
  context.save = () => { calls.push(['save']); saved.push({ ...settings }) }
  context.restore = () => { calls.push(['restore']); Object.assign(settings, saved.pop()) }
  context.leftBehind = () => ({ filter: settings.filter, shadowColor: settings.shadowColor, shadowBlur: settings.shadowBlur, globalAlpha: settings.globalAlpha })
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
/** The full card of section 1 with other glow or fade settings: the layout is worked out with them. */
const cardWith = (glow) => computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans: [planSize, planSize], logo: logoSize, ...glow })
/** The draws of the floor plans on a pretend card, in order: each with its opacity and its filter. */
const planDrawsOf = (aContext) => aContext.calls.filter((call) => call[0] === 'drawImage' && call[1].startsWith('plan'))
const opacities = (draws) => draws.map((call) => call[6].globalAlpha)
const filters = (draws) => draws.map((call) => call[6].filter)
/** A drawing of the card with a second canvas at hand, as in a browser. `run` draws; every second canvas handed out is kept in `made`. */
function withSecondCanvas(run) {
  const made = [] // { canvas, inside }: the pretend canvas and its pretend context
  globalThis.document = {
    createElement: () => {
      const inside = fakeContext()
      const canvas = { name: `glow canvas ${made.length + 1}`, width: 0, height: 0, getContext: () => inside }
      made.push({ canvas, inside })
      return canvas
    },
  }
  try {
    run()
  } finally {
    delete globalThis.document
  }
  return made
}
const CLEAN = { filter: 'none', shadowColor: 'transparent', shadowBlur: 0, globalAlpha: 1 } // the settings left behind by a tidy drawing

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
// The usual fade begins at 40% (as before v1.2.13.26: the start does not follow the house base line) and the bottom of the card is 75% dark
same('   fade colour stops', context.gradientStops.map(([at, color]) => [at, color]), [
  [0.4, 'rgba(0, 0, 0, 0)'], [0.6, 'rgba(0, 0, 0, 0.5722)'], [0.85, 'rgba(0, 0, 0, 0.7191)'], [1, 'rgba(0, 0, 0, 0.75)'],
])
same('   fade covers the whole card', fade.slice(1, 5), [0, 0, 1280, 1280])
check('   drawn with the fade gradient', fade[5].fillStyle === 'fade gradient', fade[5].fillStyle)
same('4. plan 1 blurred copy (the glow) at x, y, width, height', blur1.slice(1, 6), ['plan 1', 57.6, 818.7581, 563.2, 307.6419])
check('   blur is 19 px (the usual glow since v1.2.13.26, the blur of the template\'s own glow; it was 34 px from v1.2.13.7)', blur1[6].filter === 'blur(19px)', blur1[6].filter)
same('   plan 1 sharp copy in the same place', sharp1.slice(1, 6), ['plan 1', 57.6, 818.7581, 563.2, 307.6419])
check('   sharp copy has no blur', sharp1[6].filter === 'none', sharp1[6].filter)
same('   plan 2 blurred copy', blur2.slice(1, 6), ['plan 2', 659.2, 818.7581, 563.2, 307.6419])
same('   plan 2 sharp copy', sharp2.slice(1, 6), ['plan 2', 659.2, 818.7581, 563.2, 307.6419])
// The title sits at its usual place, 3% lower than before: the capitals start at 94.4 px (7.4% of the card), the baseline at 179.8 px
same('5. title shadow drawn at x, baseline', shadow.slice(1, 4), ['The Spur', 72, 179.8])
check('   the title starts at x (text align left, its usual place)', shadow[4].textAlign === 'left', shadow[4].textAlign)
check('   shadow colour rgb(16, 17, 29) at 79%', shadow[4].shadowColor === 'rgba(16, 17, 29, 0.79)', shadow[4].shadowColor)
check('   shadow blur 18.1', shadow[4].shadowBlur === 18.1, shadow[4].shadowBlur)
check('   shadow 7.6 px to the left and 7.6 px down', shadow[4].shadowOffsetX === -7.6 && shadow[4].shadowOffsetY === 7.6)
check('   letters for the shadow are white', shadow[4].fillStyle === '#ffffff', shadow[4].fillStyle)
check('   title font', shadow[4].font === 'italic bold 122px Rockwell, "Bitter", serif', shadow[4].font)
check('   the outline is drawn with the same text align', outline[4].textAlign === 'left', outline[4].textAlign)
same('   outline drawn at x, baseline', outline.slice(1, 4), ['The Spur', 72, 179.8])
check('   outline is 1.9 px white', outline[4].lineWidth === 1.9 && outline[4].strokeStyle === '#ffffff')
check('   outline has no shadow', outline[4].shadowColor === 'transparent')
check('   and the letters too', letters[4].textAlign === 'left', letters[4].textAlign)
same('   letters drawn at x, baseline', letters.slice(1, 4), ['The Spur', 72, 179.8])
check('   letters are white', letters[4].fillStyle === '#ffffff')
check('   letters have no shadow', letters[4].shadowColor === 'transparent')
same('6. logo at x, y, width, height (128 wide, 128 x 500 / 1031 tall)', logoDraw.slice(1, 6), ['logo', 32, r(1280 - 12 - 128 * 500 / 1031), 128, r(128 * 500 / 1031)])
same('   nothing left switched on for the next card', context.leftBehind(), { filter: 'none', shadowColor: 'transparent', shadowBlur: 0, globalAlpha: 1 })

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
same('   baselines: first line 179.8 (the usual place of the title), second line 179.8 + 122 x 1.1', textCalls.map((call) => call[3]).filter((y, i, all) => all.indexOf(y) === i), [179.8, 314])

console.log('5. The preview at 720 px uses the same layout scaled down (720 / 1280)')
const small = computeLayout({ cardSize: 720, house, zoom: 1.18, roofAt: 0.18, plans: [planSize, planSize], logo: logoSize })
const preview = fakeContext()
paintCard(preview, small, everything)
const scale = 720 / 1280
const previewPlans = preview.calls.filter((call) => call[0] === 'drawImage' && call[1] === 'plan 1')
same('   plan width', previewPlans[0][4], r(563.2 * scale))
check('   glow blur scaled (19 x 720 / 1280 = 10.6875 px)', previewPlans[0][6].filter === `blur(${r(19 * scale)}px)`, previewPlans[0][6].filter)
const previewTitle = preview.calls.find((call) => call[0] === 'strokeText')
same('   title x and baseline', previewTitle.slice(2, 4), [r(72 * scale), r(179.8 * scale)])
check('   title font scaled', previewTitle[4].font.startsWith('italic bold 68.63px Rockwell'), previewTitle[4].font)

console.log('6. Sky above the house picture, in Node (no second canvas can be made: one straight draw, no fade)')
// The roof line at 30% is lower than the sky of this picture allows, so the picture starts 36 px below the top of the card.
const skyLayout = computeLayout({ cardSize: 720, house: { width: 720, height: 720, roofRow: 180 }, zoom: 1.0, roofAt: 0.3 })
const skyHouse = { name: 'house picture', width: 720, height: 720 } // a pretend picture; its top 5% is rows 0 to 36
const straight = fakeContext()
paintCard(straight, skyLayout, { house: skyHouse })
same('   calls, back to front', straight.calls.map((call) => call[0]), ['fillRect', 'drawImage', 'drawImage', 'gradient', 'fillRect'])
same('1. black under everything', straight.calls[0].slice(1, 5), [0, 0, 720, 720])
const [, straightSky, straightHouse] = straight.calls
same('2. sky, straight onto the card: the top 5% of the picture (0, 0, 720, 36) stretched over the gap and the overlap (0, 0, 720, 36 + 36)',
  straightSky.slice(1, 10), ['house picture', 0, 0, 720, 36, 0, 0, 720, 72])
check('   blurred by 0.012 x 720 = 8.64 px', straightSky[10].filter === 'blur(8.64px)', straightSky[10].filter)
same('3. house picture in its box, 36 px below the top of the card', straightHouse.slice(1, 6), ['house picture', 0, 36, 720, 720])
check('   drawn without blur', straightHouse[6].filter === 'none', straightHouse[6].filter)

console.log('7. The same sky when a second canvas can be made (as in a browser): blurred on that canvas, then faded out over the overlap')
const skyInside = fakeContext(true, 'sky gradient')
const skyCanvas = { name: 'sky canvas', width: 0, height: 0, getContext: () => skyInside }
globalThis.document = { createElement: () => skyCanvas } // a stand-in for document.createElement('canvas') of a browser
const faded = fakeContext()
try {
  paintCard(faded, skyLayout, { house: skyHouse })
} finally {
  delete globalThis.document
}
same('   calls on the card, back to front', faded.calls.map((call) => call[0]), ['fillRect', 'drawImage', 'drawImage', 'gradient', 'fillRect'])
same('2. the finished sky is drawn onto the card over the gap and the overlap', faded.calls[1].slice(1, 6), ['sky canvas', 0, 0, 720, 72])
check('   with no blur of its own on the card', faded.calls[1][6].filter === 'none', faded.calls[1][6].filter)
same('   the second canvas is as large as the sky', [skyCanvas.width, skyCanvas.height], [720, 72])
same('   on it, 1: the top 5% of the picture, blurred and drawn larger than the canvas on every side (3 x 8.64 px, so the soft edges of the blur fall outside)',
  skyInside.calls[0].slice(1, 10), ['house picture', 0, 0, 720, 36, -25.92, -25.92, 771.84, 123.84])
check('   the blur is 8.64 px on the second canvas', skyInside.calls[0][10].filter === 'blur(8.64px)', skyInside.calls[0][10].filter)
same('   on it, 2: a gradient from the top of the sky to its bottom edge', skyInside.calls[1], ['gradient', 0, 0, 0, 72])
same('   opaque down to the top of the picture (36 of 72 px), then clear', skyInside.gradientStops, [[0, 'rgba(0, 0, 0, 1)'], [0.5, 'rgba(0, 0, 0, 1)'], [1, 'rgba(0, 0, 0, 0)']])
same('   on it, 3: a fill with that gradient over the whole canvas', skyInside.calls[2].slice(0, 5), ['fillRect', 0, 0, 720, 72])
check('   drawn with destination-in, so it only decides where the sky stays',
  skyInside.calls[2][5].globalCompositeOperation === 'destination-in' && skyInside.calls[2][5].fillStyle === 'sky gradient', JSON.stringify(skyInside.calls[2][5]))
same('   nothing else is drawn on the second canvas', skyInside.calls.length, 3)
same('3. house picture in its box', faded.calls[2].slice(1, 6), ['house picture', 0, 36, 720, 720])

console.log('8. No sky when the picture reaches the top of the card, or when there is no picture')
const noGap = computeLayout({ cardSize: 720, house: { width: 720, height: 720, roofRow: 180 }, zoom: 1.0, roofAt: 0.12 })
const reaching = fakeContext()
paintCard(reaching, noGap, { house: skyHouse })
same('   calls, back to front', reaching.calls.map((call) => call[0]), ['fillRect', 'drawImage', 'gradient', 'fillRect'])
const noPicture = fakeContext()
paintCard(noPicture, skyLayout, {})
same('   calls without a picture', noPicture.calls.map((call) => call[0]), ['fillRect', 'gradient', 'fillRect'])
console.log('9. Glow size and glow strength, without a second canvas (the plan is drawn straight onto the card with the blur filter)')
console.log('   Glow size 0: no glow, only the sharp plan')
const noGlow = fakeContext()
paintCard(noGlow, cardWith({ glowBlur: 0 }), everything)
same('   plan draws', planDrawsOf(noGlow).map((call) => call[1]), ['plan 1', 'plan 2'])
check('   no plan is blurred', filters(planDrawsOf(noGlow)).every((filter) => filter === 'none'), filters(planDrawsOf(noGlow)).join(', '))
same('   nothing left switched on', noGlow.leftBehind(), CLEAN)

console.log('   Glow strength 0: the same, no glow')
const noStrength = fakeContext()
paintCard(noStrength, cardWith({ glowStrength: 0 }), everything)
same('   plan draws', planDrawsOf(noStrength).map((call) => call[1]), ['plan 1', 'plan 2'])

console.log('   Glow strength 0.5 (50%): one blurred copy per plan, drawn at half opacity, then the sharp plan')
const half = fakeContext()
paintCard(half, cardWith({ glowStrength: 0.5 }), everything)
same('   plan draws, in order', planDrawsOf(half).map((call) => call[1]), ['plan 1', 'plan 1', 'plan 2', 'plan 2'])
same('   opacity of each draw', opacities(planDrawsOf(half)), [0.5, 1, 0.5, 1])
same('   filter of each draw', filters(planDrawsOf(half)), ['blur(19px)', 'none', 'blur(19px)', 'none'])
same('   the blurred copy is in the plan box, like the sharp copy', planDrawsOf(half)[0].slice(2, 6), [57.6, 818.7581, 563.2, 307.6419])
same('   nothing left switched on', half.leftBehind(), CLEAN)

console.log('   Glow strength 1.5 (150%): two blurred copies per plan, the first at full opacity and the second at 0.5, then the sharp plan')
const strong = fakeContext()
paintCard(strong, cardWith({ glowStrength: 1.5 }), everything)
same('   plan draws, in order', planDrawsOf(strong).map((call) => call[1]), ['plan 1', 'plan 1', 'plan 1', 'plan 2', 'plan 2', 'plan 2'])
same('   opacity of each draw', opacities(planDrawsOf(strong)), [1, 0.5, 1, 1, 0.5, 1])
same('   filter of each draw', filters(planDrawsOf(strong)), ['blur(19px)', 'blur(19px)', 'none', 'blur(19px)', 'blur(19px)', 'none'])
same('   nothing left switched on: the opacity is 1 again afterwards', strong.leftBehind(), CLEAN)
check('   the sharp copy that follows is at full opacity and not blurred', opacities(planDrawsOf(strong))[2] === 1 && filters(planDrawsOf(strong))[2] === 'none')

console.log('   Glow strength 1 (the usual glow): one blurred copy at full opacity, as in section 1')
const usual = fakeContext()
paintCard(usual, cardWith({ glowStrength: 1 }), everything)
same('   opacity of each draw', opacities(planDrawsOf(usual)), [1, 1, 1, 1])

console.log('   Glow size 38: the blur follows the size (38 px on a 1280 card)')
const wide = fakeContext()
paintCard(wide, cardWith({ glowBlur: 38 }), everything)
same('   filter of each draw', filters(planDrawsOf(wide)), ['blur(38px)', 'none', 'blur(38px)', 'none'])

console.log('   A browser without canvas filters: no glow at any strength, only the sharp plans')
const plainStrong = fakeContext(false)
paintCard(plainStrong, cardWith({ glowStrength: 1.5 }), everything)
same('   plan draws', planDrawsOf(plainStrong).map((call) => call[1]), ['plan 1', 'plan 2'])

console.log('   The fade uses the stops from the layout: dark from 20% down, full darkness at the bottom')
const dark = fakeContext()
paintCard(dark, cardWith({ fadeStart: 0.2, darkness: 1 }), everything)
same('   fade colour stops: the dark begins at 0.2 and the bottom is fully black', dark.gradientStops.map(([at, color]) => [at, color]), [
  [0.2, 'rgba(0, 0, 0, 0)'], [0.4667, 'rgba(0, 0, 0, 0.7629)'], [0.8, 'rgba(0, 0, 0, 0.9588)'], [1, 'rgba(0, 0, 0, 1)'],
])
const movedFade = fakeContext()
paintCard(movedFade, cardWith({ fadeStart: 0.2 }), everything)
same('   with only the start moved, the places change and the colours stay', movedFade.gradientStops.map(([at, color]) => [at, color]), [
  [0.2, 'rgba(0, 0, 0, 0)'], [0.4667, 'rgba(0, 0, 0, 0.5722)'], [0.8, 'rgba(0, 0, 0, 0.7191)'], [1, 'rgba(0, 0, 0, 0.75)'],
])
const lighter = fakeContext()
paintCard(lighter, cardWith({ darkness: 0.5 }), everything)
same('   and with darkness 0.5: the usual places, lighter colours', lighter.gradientStops.map(([at, color]) => [at, color]), [
  [0.4, 'rgba(0, 0, 0, 0)'], [0.6, 'rgba(0, 0, 0, 0.3815)'], [0.85, 'rgba(0, 0, 0, 0.4794)'], [1, 'rgba(0, 0, 0, 0.5)'],
])

console.log('10. The same glow when a second canvas can be made (as in a browser): the plan is blurred on that canvas, which is larger than its box, and the canvas is drawn onto the card with no filter')
const PAD = 3 * 19 // the margin around the plan on its glow canvas: three times the blur (19 px since v1.2.13.26)
const box = layout.plans[0] // the box of plan 1 on the 1280 card: x 57.6, y 818.7581, 563.2 x 307.6419
const paddedPlace = (aBox, pad) => [aBox.x - pad, aBox.y - pad, aBox.width + 2 * pad, aBox.height + 2 * pad].map(r) // where the glow canvas goes on the card
const paddedSize = (aBox, pad) => [Math.ceil(aBox.width + 2 * pad), Math.ceil(aBox.height + 2 * pad)] // the size of the glow canvas
let made = []
const padded = fakeContext()
made = withSecondCanvas(() => paintCard(padded, layout, everything))
same('   calls on the card, back to front', padded.calls.map((call) => call[0]), [
  'fillRect', 'drawImage', 'gradient', 'fillRect', // black, house picture, fade
  'drawImage', 'drawImage', 'drawImage', 'drawImage', // plan 1 glow and sharp, plan 2 glow and sharp
  'save', 'fillText', 'restore', 'strokeText', 'fillText', // title
  'drawImage', // logo
])
same('   plan 1: first the glow canvas, drawn onto the card over the plan box and 57 px around it, at full opacity and with no filter of its own',
  [padded.calls[4].slice(1, 6), opacities([padded.calls[4]]), filters([padded.calls[4]])], [['glow canvas 1', 0.6, 761.7581, 677.2, 421.6419], [1], ['none']])
same('   that is the plan box grown by 3 x 19 = 57 px on every side', padded.calls[4].slice(2, 6), paddedPlace(box, PAD))
same('   then the sharp plan, in its box, at full opacity and with no blur', [padded.calls[5].slice(1, 6), filters([padded.calls[5]])], [['plan 1', 57.6, 818.7581, 563.2, 307.6419], ['none']])
same('   plan 2: first its glow canvas at the padded place', padded.calls[6].slice(1, 6), ['glow canvas 2', ...paddedPlace(layout.plans[1], PAD)])
same('   then the sharp plan', padded.calls[7].slice(1, 6), ['plan 2', ...[layout.plans[1].x, layout.plans[1].y, layout.plans[1].width, layout.plans[1].height].map(r)])
check('   two glow canvases were made, one for each plan', made.length === 2, String(made.length))
same('   the glow canvas of plan 1 is larger than its box by 57 px on every side: 678 x 422 px', [made[0].canvas.width, made[0].canvas.height], paddedSize(box, PAD))
check('   (that is the box plus twice the margin, rounded up: 563.2 + 114 = 677.2 and 307.6419 + 114 = 421.6419)', made[0].canvas.width === 678 && made[0].canvas.height === 422, `${made[0].canvas.width} x ${made[0].canvas.height}`)
same('   on it: the plan once, blurred by 19 px, its box 57 px from every edge', made[0].inside.calls.map((call) => call.slice(0, 6)), [['drawImage', 'plan 1', 57, 57, 563.2, 307.6419]])
check('   with the blur filter, switched off again afterwards', made[0].inside.calls[0][6].filter === 'blur(19px)' && made[0].inside.leftBehind().filter === 'none', made[0].inside.calls[0][6].filter)
check('   the glow canvas of plan 2 has plan 2 drawn on it, blurred the same way', made[1].inside.calls.length === 1 && made[1].inside.calls[0][1] === 'plan 2' && made[1].inside.calls[0][6].filter === 'blur(19px)')
same('   nothing left switched on on the card', padded.leftBehind(), CLEAN)

console.log('   Glow strength 1.5 with a second canvas: the same glow canvas is drawn twice, at 1 and then 0.5, before the sharp plan')
const paddedStrong = fakeContext()
made = withSecondCanvas(() => paintCard(paddedStrong, cardWith({ glowStrength: 1.5 }), everything))
const strongPlans = paddedStrong.calls.filter((call) => call[0] === 'drawImage' && call[1] !== 'house picture' && call[1] !== 'logo')
same('   draws after the fade, in order', strongPlans.map((call) => call[1]), ['glow canvas 1', 'glow canvas 1', 'plan 1', 'glow canvas 2', 'glow canvas 2', 'plan 2'])
same('   opacity of each draw', opacities(strongPlans), [1, 0.5, 1, 1, 0.5, 1])
check('   no filter on the card', filters(strongPlans).every((filter) => filter === 'none'))
check('   only two glow canvases were made: the second draw reuses the first one', made.length === 2, String(made.length))
same('   nothing left switched on', paddedStrong.leftBehind(), CLEAN)

console.log('   Glow size 0 and glow strength 0 with a second canvas: no glow and no glow canvas is made')
const paddedNone = fakeContext()
made = withSecondCanvas(() => {
  paintCard(paddedNone, cardWith({ glowBlur: 0 }), everything)
  paintCard(paddedNone, cardWith({ glowStrength: 0 }), everything)
})
same('   only the sharp plans are drawn after each fade', paddedNone.calls.filter((call) => call[0] === 'drawImage' && call[1].startsWith('plan')).map((call) => call[1]), ['plan 1', 'plan 2', 'plan 1', 'plan 2'])
check('   no second canvas was asked for', made.length === 0, String(made.length))

console.log('   Glow size 38 with a second canvas: the blur is 38 px and the margin 3 x 38 = 114 px')
const paddedWide = fakeContext()
made = withSecondCanvas(() => paintCard(paddedWide, cardWith({ glowBlur: 38 }), everything))
check('   the plan is blurred by 38 px on the glow canvas', made[0].inside.calls[0][6].filter === 'blur(38px)', made[0].inside.calls[0][6].filter)
same('   the glow canvas is larger than the box by 114 px on every side', [made[0].canvas.width, made[0].canvas.height], paddedSize(box, 3 * 38))
same('   and is drawn onto the card over the box and 114 px around it', paddedWide.calls[4].slice(2, 6), paddedPlace(box, 3 * 38))


console.log('11. The place of the title from left to right (v1.2.13.26): every line of the title starts at x, has its middle at x, or ends at x')
// Michael, 2026-12-21: "do center as middle, right as right and left as left". The place comes from the layout (title.align)
// and becomes the text align of the canvas: 'left', 'center' or 'right'. x is where the line is placed.
const titleCard = (titleAlign, more = {}) => computeLayout({ house, zoom: 1.18, roofAt: 0.18, plans: [planSize, planSize], logo: logoSize, titleAlign, ...more })
const paintTitle = (layout, text = 'The Spur') => {
  const aContext = fakeContext()
  paintCard(aContext, layout, { ...everything, title: text })
  return aContext
}
// Each line is drawn three times: the letters for the shadow, the outline, the letters. One record per draw: [text, x, baseline, text align]
const titleLines = (aContext, kind = 'fillText') => aContext.calls.filter((call) => call[0] === kind).map((call) => [call[1], call[2], call[3], call[4].textAlign])
const lettersOf = (aContext) => titleLines(aContext).filter((_, index) => index % 2 === 1) // the letters, without the shadow
const outlineOf = (aContext) => titleLines(aContext, 'strokeText')
const leftDraws = paintTitle(titleCard('left'))
same('left: the letters of the title start at x 72, drawn with the text align "left"', lettersOf(leftDraws), [['The Spur', 72, 179.8, 'left']])
same('   its outline is drawn the same way', outlineOf(leftDraws), [['The Spur', 72, 179.8, 'left']])
const centreDraws = paintTitle(titleCard('center'))
same('center: the letters have their middle at x 640 (the middle of the card), drawn with the text align "center"', lettersOf(centreDraws), [['The Spur', 640, 179.8, 'center']])
same('   its outline too', outlineOf(centreDraws), [['The Spur', 640, 179.8, 'center']])
const rightDraws = paintTitle(titleCard('right'))
same('right: the letters end at x 1208 (72 px from the right edge), drawn with the text align "right"', lettersOf(rightDraws), [['The Spur', 1208, 179.8, 'right']])
same('   its outline too', outlineOf(rightDraws), [['The Spur', 1208, 179.8, 'right']])
same('the shadow of the letters is drawn at the same x with the same text align', [leftDraws, centreDraws, rightDraws].map((aContext) => titleLines(aContext).filter((_, index) => index % 2 === 0)).map((draws) => draws[0].slice(1)).join(' | ') === '72,179.8,left | 640,179.8,center | 1208,179.8,right' ? 1 : 0, 1)
console.log('   The "Title left/right" slider shifts the title from its place, and the text align stays')
same('center, shifted 5% to the right: x 704, text align "center"', lettersOf(paintTitle(titleCard('center', { titleShiftX: 0.05 }))), [['The Spur', 704, 179.8, 'center']])
same('right, shifted 10% to the left: x 1080, text align "right"', lettersOf(paintTitle(titleCard('right', { titleShiftX: -0.1 }))), [['The Spur', 1080, 179.8, 'right']])
console.log('   On the 720 px preview')
same('center: x 360', lettersOf(paintTitle(computeLayout({ cardSize: 720, house, zoom: 1.18, roofAt: 0.18, plans: [planSize, planSize], logo: logoSize, titleAlign: 'center' }))).map((draw) => draw.slice(1)), [[360, r(179.8 * 720 / 1280), 'center']])
same('right: x 679.5', lettersOf(paintTitle(computeLayout({ cardSize: 720, house, zoom: 1.18, roofAt: 0.18, plans: [planSize, planSize], logo: logoSize, titleAlign: 'right' }))).map((draw) => draw.slice(1)), [[679.5, r(179.8 * 720 / 1280), 'right']])
console.log('   A long title wraps the same way in every place: the lines keep the room of the card minus 72 px on each side')
// In this pretend canvas every letter is 73.2 px wide, so at most 15 letters fit in 1136 px
const wraps = (layout, text) => [...new Set(titleLines(paintTitle(layout, text)).map((draw) => draw[0]))]
same('"The Spur Barndominium" breaks into the same two lines at the left, in the middle and at the right', ['left', 'center', 'right'].map((titleAlign) => wraps(titleCard(titleAlign), 'The Spur Barndominium').join('/')), ['The Spur/Barndominium', 'The Spur/Barndominium', 'The Spur/Barndominium'])
same('   and every line is placed at the x of its place', ['left', 'center', 'right'].map((titleAlign) => [...new Set(lettersOf(paintTitle(titleCard(titleAlign), 'The Spur Barndominium')).map((draw) => draw[1]))].join()), ['72', '640', '1208'])
same('the room of the lines does not shrink when "Title left/right" moves the title: 20% to the right, a title of 13 letters (951.6 px) stays on one line',
  wraps(titleCard('left', { titleShiftX: 0.2 }), 'The Spur Barn'), ['The Spur Barn'])
check('   (before v1.2.13.26 the room was measured from the moved x to the same distance from the right edge: 624 px there, so it had broken)', wraps(titleCard('left', { titleShiftX: 0.2 }), 'The Spur Barn').length === 1)
console.log('   Nothing else on the card is drawn differently for the three places')
const withoutTitle = (aContext) => JSON.stringify(aContext.calls.filter((call) => call[0] !== 'fillText' && call[0] !== 'strokeText').map((call) => call.slice(0, 6)))
check('house picture, fade, glow, floor plans and logo: the same draws', [centreDraws, rightDraws].every((aContext) => withoutTitle(aContext) === withoutTitle(leftDraws)))
check('the same number of draws in all: black, house, fade, two plans with glow, title, logo', [leftDraws, centreDraws, rightDraws].every((aContext) => aContext.calls.length === 14), [leftDraws, centreDraws, rightDraws].map((aContext) => aContext.calls.length).join())
check('nothing left switched on after any of them', [centreDraws, rightDraws].every((aContext) => JSON.stringify(aContext.leftBehind()) === JSON.stringify(CLEAN)))

console.log('')
console.log(failures === 0 ? 'Every drawing check passed.' : `${failures} drawing check(s) failed (see WRONG above).`)
process.exit(failures === 0 ? 0 : 1)
