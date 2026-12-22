// Layout check test for the Concept Card page.
//
//   node qa.test.mjs        (run.sh does this, step "qa")
//
// It imports the layout maths and the layout check straight from the repo and
// runs the five checks on made-up cards: layouts from computeLayout with chosen
// settings, and for the roof a made-up picture (a dark bar standing for the roof,
// as raw RGBA).
import { computeLayout, computeSpacing, SPACING_MINIMUMS, fittedZoom } from '../../repos/render-tool/src/lib/conceptCardLayout.js'
import { checkLayout, findRoof, roofSides, isRoofDark, ASSUMED_HOUSE_BASE } from '../../repos/render-tool/src/lib/conceptCardQa.js'
// The two numbers that changed in v1.2.13.27 are read from the module itself, so that this test also runs on a copy of the
// page from before that version (where they are missing, and their checks fail instead of stopping the test)
import * as qaModule from '../../repos/render-tool/src/lib/conceptCardQa.js'
const LEVEL_TOLERANCE = qaModule.LEVEL_TOLERANCE
const ROOF_GAP_SHARE = qaModule.ROOF_GAP_SHARE

let failures = 0
let passes = 0
function check(name, condition, detail = '') {
  if (condition) passes++
  else failures++
  console.log(`  ${condition ? 'ok      ' : 'WRONG   '}  ${name}${condition || detail === '' ? '' : `   ${detail}`}`)
}

const NAMES = [
  'Floor plans start below the house base line',
  'Floor plans end at about 88% and stay clear of the logo',
  'Title stays clear of the roof and the chimney',
  'Nothing runs off the card: house, plans and title',
  'Two floor plans sit level with an even gap',
]
const IDS = ['plans-below-house', 'plans-end-and-logo', 'title-clear-of-roof', 'nothing-off-card', 'two-plans-level']

/** The checks of a card: the layout is made from `settings`, and `info` says what the layout does not hold. */
function checks(settings, info = {}) {
  return checkLayout(computeLayout(settings), info)
}
/** One check of the results, by its id. */
const one = (results, id) => results.find((entry) => entry.id === id)
/** The ids of the results, in order. */
const ids = (results) => results.map((entry) => entry.id)
/** The ids of the results that fail. */
const failing = (results) => results.filter((entry) => !entry.ok).map((entry) => entry.id)
/** The text of every warning of the results. */
const warningsOf = (results) => results.filter((entry) => !entry.ok).map((entry) => entry.note).join(' | ')

/* The parts of a finished card: a square house picture with its roof line a fifth of the way down, two wide floor plans,
   the logo, a one-line title, and the roof of the picture (the left and the right end of its roof line, as shares of the picture). */
const HOUSE = { width: 1280, height: 1280, roofRow: 256 }
const WIDE_PLANS = [{ width: 1622, height: 886 }, { width: 1622, height: 886 }]
const TALL_PLANS = [{ width: 165, height: 175 }, { width: 165, height: 175 }] // two plans that are taller than they are wide
const LOGO = { width: 1031, height: 500 }
const INFO = { hasTitle: true, titleLines: 1, houseBase: 0.52, houseRoof: { row: 0.2, left: 0.075, right: 0.925 } }
const finished = (settings = {}) => ({ house: HOUSE, plans: WIDE_PLANS, logo: LOGO, ...settings })

/* ---------- 1. A good card passes every check ---------- */
console.log('1. A good card: five checks, all passed')
const good = checks(finished(), INFO)
check('the five checks are there, in the order of the list', JSON.stringify(ids(good)) === JSON.stringify(IDS), JSON.stringify(ids(good)))
check('each has the name of the list', JSON.stringify(good.map((entry) => entry.name)) === JSON.stringify(NAMES), JSON.stringify(good.map((entry) => entry.name)))
check('all five pass', good.length === 5 && good.every((entry) => entry.ok === true), warningsOf(good))
check('each check says what it found', good.every((entry) => typeof entry.note === 'string' && entry.note.length > 20), JSON.stringify(good.map((entry) => entry.note)))
check('the floor plans start 12% below the house base line at 52%', one(good, 'plans-below-house').note === 'The floor plans start at 64% of the card, 12% below the house base line at 52%.', one(good, 'plans-below-house').note)
check('the floor plans end at 88% and stay clear of the logo', one(good, 'plans-end-and-logo').note === 'The floor plans end at 88% of the card and stay clear of the logo.', one(good, 'plans-end-and-logo').note)
// Since the title's usual place is 3% lower than before (the capitals start at 7.4% of the card), the one-line title ends at 16.1% of the card
// (16% rounded): 10% above the usual roof line at 26%.
const usualTitleBottom = computeLayout(finished()).title.baseline + 0.22 * 122 // the lowest ink of the one-line title, in px
check('with the usual values the capitals of the title start 94.4 px below the top edge (7.4% of the card)', usualTitleBottom - 0.22 * 122 - 0.7 * 122, 94.4)
check('the title ends at 16% of the card, 10% above the roof line at 26% (the usual place of the title is 3% lower than before)', one(good, 'title-clear-of-roof').note === 'The title ends at 16% of the card, 10% above the roof line at 26%.', one(good, 'title-clear-of-roof').note)
check('nothing runs off the card', one(good, 'nothing-off-card').note === 'The floor plans, the title and the house picture are inside the card.', one(good, 'nothing-off-card').note)
check('the two floor plans have 3% of the card between them', one(good, 'two-plans-level').note === 'The two floor plans start level, with 3% of the card between them.', one(good, 'two-plans-level').note)
check('a passed check has no extra line when there is nothing to add', good.every((entry) => entry.hint === undefined), JSON.stringify(good.map((entry) => entry.hint)))
const goodNotPlaced = checks(finished(), { ...INFO, houseBase: null })
check('with the house base line not placed, the check works from 52% and says so in its note',
  one(goodNotPlaced, 'plans-below-house').ok === true && one(goodNotPlaced, 'plans-below-house').note === 'The floor plans start at 64% of the card, 12% below the house base line at 52%. The house base line is not placed yet, so 52% of the card is assumed.',
  one(goodNotPlaced, 'plans-below-house').note)
check('   and shows a short extra line under its name', one(goodNotPlaced, 'plans-below-house').hint === 'The house base line is not placed yet, so 52% of the card is assumed.', one(goodNotPlaced, 'plans-below-house').hint)
check('52% is the value the page assumes for the base until it is placed', ASSUMED_HOUSE_BASE === 0.52 ? 1 : 0, 1)

console.log('   A check that cannot be made yet is left out')
check('an empty card has no checks at all', checkLayout(computeLayout({ logo: LOGO }), {}).length === 0, JSON.stringify(checkLayout(computeLayout({ logo: LOGO }), {})))
const titleAlone = checks({ logo: LOGO }, { hasTitle: true, titleLines: 1 })
check('a card with a title but no house picture and no floor plans has only the check of the card (the title check needs a roof)',
  JSON.stringify(ids(titleAlone)) === JSON.stringify(['nothing-off-card']) && titleAlone[0].ok === true && titleAlone[0].note === 'The title is inside the card.', JSON.stringify(titleAlone))
check('   and a title that starts off the card is caught there too', one(checks({ logo: LOGO, titleShiftX: -0.1 }, { hasTitle: true, titleLines: 1 }), 'nothing-off-card').note === "The title runs off the card. Move 'Title left/right'.")
const houseOnly = checks({ house: HOUSE }, {})
check('a house picture alone gives the check of the house picture, and nothing else', JSON.stringify(ids(houseOnly)) === JSON.stringify(['nothing-off-card']) && houseOnly[0].ok === true && houseOnly[0].note === 'The house picture is inside the card.', JSON.stringify(houseOnly))
const titleOnly = checks({ house: HOUSE }, { hasTitle: true, titleLines: 1 })
check('a house picture and a title give the title check and the check of the card, and no floor plan check',
  JSON.stringify(ids(titleOnly)) === JSON.stringify(['title-clear-of-roof', 'nothing-off-card']) && titleOnly.every((entry) => entry.ok) && titleOnly[1].note === 'The title and the house picture are inside the card.',
  JSON.stringify(titleOnly))
const onePlan = checks({ house: HOUSE, plans: [WIDE_PLANS[0]], logo: LOGO, planWidth: 0.55 }, INFO)
check('one floor plan gives four checks: the check of two floor plans is left out', JSON.stringify(ids(onePlan)) === JSON.stringify(IDS.slice(0, 4)) && onePlan.every((entry) => entry.ok), warningsOf(onePlan))
const noLogo = checks({ house: HOUSE, plans: WIDE_PLANS }, INFO)
check('without a logo the floor plans still pass the check of the logo (that part is skipped)', one(noLogo, 'plans-end-and-logo').ok === true && one(noLogo, 'plans-end-and-logo').note === 'The floor plans end at 88% of the card.', one(noLogo, 'plans-end-and-logo').note)
const noRoof = checks(finished(), { ...INFO, houseRoof: null })
check('a house picture that shows no roof line still passes: the roof part is skipped', noRoof.length === 5 && noRoof.every((entry) => entry.ok), warningsOf(noRoof))
const noTitle = checks(finished(), { ...INFO, hasTitle: false })
check('without a title the title check is left out, and the title is not looked for at the edge of the card', JSON.stringify(ids(noTitle)) === JSON.stringify(IDS.filter((id) => id !== 'title-clear-of-roof')) && noTitle.every((entry) => entry.ok) && one(noTitle, 'nothing-off-card').note === 'The floor plans and the house picture are inside the card.', JSON.stringify(noTitle))

/* ---------- 2. Floor plans start below the house base line ---------- */
console.log('2. Floor plans start below the house base line')
check(`the least room is the one of the Spacing numbers: ${SPACING_MINIMUMS.houseToPlans * 100}%`, SPACING_MINIMUMS.houseToPlans === 0.02 ? 1 : 0, 1)
const above = checks({ house: HOUSE, plans: TALL_PLANS, logo: LOGO }, { ...INFO, houseBase: null })
check('two tall floor plans start above the base line: the check fails, and only that check',
  one(above, 'plans-below-house').ok === false && failing(above).join() === 'plans-below-house', warningsOf(above))
check("   the warning says where the plans start, where the base line is, and names the slider to move (the base line is not placed yet)",
  one(above, 'plans-below-house').note === "The floor plans start at 41% of the card, above the house base line at 52%. The house base line is not placed yet, so 52% of the card is assumed. Move 'Floor plan height' down or make the plans smaller.",
  one(above, 'plans-below-house').note)
const abovePlaced = checks({ house: HOUSE, plans: TALL_PLANS, logo: LOGO }, { ...INFO, houseBase: 0.6 })
check('with the base line placed at 60%, the warning works from that line and no longer speaks of an assumed value',
  one(abovePlaced, 'plans-below-house').note === "The floor plans start at 41% of the card, above the house base line at 60%. Move 'Floor plan height' down or make the plans smaller.",
  one(abovePlaced, 'plans-below-house').note)
const underBase = checks({ house: HOUSE, plans: TALL_PLANS, logo: LOGO }, { ...INFO, houseBase: 0.4 })
check('a base line placed just under the floor plans leaves too little room: a warning',
  one(underBase, 'plans-below-house').ok === false && one(underBase, 'plans-below-house').note === "The floor plans start at 41% of the card, only 1% below the house base line at 40%. Move 'Floor plan height' down or make the plans smaller.",
  one(underBase, 'plans-below-house').note)
const almost = checks({ house: HOUSE, plans: TALL_PLANS, logo: LOGO }, { ...INFO, houseBase: 0.395 })
check('just under the least room the warning does not call the room "2%"',
  one(almost, 'plans-below-house').ok === false && one(almost, 'plans-below-house').note === "The floor plans start at 41% of the card, not quite 2% below the house base line at 40%. Move 'Floor plan height' down or make the plans smaller.",
  one(almost, 'plans-below-house').note)
const roomy = checks({ house: HOUSE, plans: TALL_PLANS, logo: LOGO }, { ...INFO, houseBase: 0.39 })
check('with the least room of 2% the check passes', one(roomy, 'plans-below-house').ok === true && one(roomy, 'plans-below-house').note === 'The floor plans start at 41% of the card, 2% below the house base line at 39%.', one(roomy, 'plans-below-house').note)
// "Floor plan height" moves the floor plans: 84% is the bottom of the slider and 97% its top
const TALL_PLAN = { width: 1000, height: 631 } // as tall as the plan of the page test (its height is 63% of its width)
const at88 = checks({ house: HOUSE, plans: [TALL_PLAN], logo: LOGO, planWidth: 0.5 }, { ...INFO, houseBase: null })
check('one plan half the card wide ends at 88%: it starts 4% below the base line and passes', one(at88, 'plans-below-house').ok === true && one(at88, 'plans-below-house').note.startsWith('The floor plans start at 56% of the card, 4% below the house base line at 52%.'), one(at88, 'plans-below-house').note)
const at84 = checks({ house: HOUSE, plans: [TALL_PLAN], logo: LOGO, planWidth: 0.5, planBottom: 0.84 }, { ...INFO, houseBase: null })
check('the same plan with "Floor plan height" at 84%: it starts right under the base line, and the check fails',
  one(at84, 'plans-below-house').ok === false && one(at84, 'plans-below-house').note === "The floor plans start at 52% of the card, less than 1% below the house base line at 52%. The house base line is not placed yet, so 52% of the card is assumed. Move 'Floor plan height' down or make the plans smaller.",
  one(at84, 'plans-below-house').note)
const at97 = checks({ house: HOUSE, plans: [TALL_PLAN], logo: LOGO, planWidth: 0.5, planBottom: 0.97 }, { ...INFO, houseBase: null })
check('the same plan with "Floor plan height" at 97%: it starts further down and passes', one(at97, 'plans-below-house').ok === true && one(at97, 'plans-below-house').note.startsWith('The floor plans start at 65% of the card, 13% below the house base line at 52%.'), one(at97, 'plans-below-house').note)

console.log('   Until the line is placed, the check works from the same first guess as the Spacing numbers (v1.2.13.26)')
// The Spacing block shows a first guess of the line while it is not placed: halfway between the roof line and the top of the
// floor plans. The page hands that guess to the check, so the card cannot show a warning here and "No gap is too tight" there.
const guessInfo = (houseBaseGuess) => ({ ...INFO, houseBase: null, houseBaseGuess })
// Two tall plans start at 41% of the card. With 52% assumed they lie above the line (a warning); with a guess of 33% they lie below it.
const guessed = checks({ house: HOUSE, plans: TALL_PLANS, logo: LOGO }, guessInfo(0.33))
check('with the first guess of the Spacing numbers (33%), the check works from 33% and passes where 52% gave a warning',
  one(guessed, 'plans-below-house').ok === true && one(guessed, 'plans-below-house').note === 'The floor plans start at 41% of the card, 8% below the house base line at 33%. The house base line is not placed yet, so its first guess at 33% is used.',
  one(guessed, 'plans-below-house').note)
check('   the short line under the name says so too', one(guessed, 'plans-below-house').hint === 'The house base line is not placed yet, so its first guess at 33% is used.', one(guessed, 'plans-below-house').hint)
const guessLayout = computeLayout({ house: HOUSE, plans: TALL_PLANS, logo: LOGO })
const guessSpacing = computeSpacing(guessLayout, { hasTitle: true, titleLines: 1, houseBase: 0.33 })
check('   and the Spacing numbers agree: 8% from the line, not too tight', guessSpacing.houseToPlans > SPACING_MINIMUMS.houseToPlans && guessSpacing.tooTight.length === 0, JSON.stringify(guessSpacing))
const guessedTight = checks({ house: HOUSE, plans: TALL_PLANS, logo: LOGO }, guessInfo(0.41))
check('a guess just under the floor plans (41%) leaves too little room: a warning that names the guess and the slider',
  one(guessedTight, 'plans-below-house').ok === false && one(guessedTight, 'plans-below-house').note === "The floor plans start at 41% of the card, less than 1% below the house base line at 41%. The house base line is not placed yet, so its first guess at 41% is used. Move 'Floor plan height' down or make the plans smaller.",
  one(guessedTight, 'plans-below-house').note)
const guessedAbove = checks({ house: HOUSE, plans: TALL_PLANS, logo: LOGO }, guessInfo(0.45))
check('a guess above the floor plans (45%) gives the warning that the plans start above the line',
  one(guessedAbove, 'plans-below-house').ok === false && one(guessedAbove, 'plans-below-house').note === "The floor plans start at 41% of the card, above the house base line at 45%. The house base line is not placed yet, so its first guess at 45% is used. Move 'Floor plan height' down or make the plans smaller.",
  one(guessedAbove, 'plans-below-house').note)
const guessTightSpacing = computeSpacing(guessLayout, { hasTitle: true, titleLines: 1, houseBase: 0.41 })
check('   and the Spacing numbers call that gap too tight as well (0.33%: less than 2%)', guessTightSpacing.tooTight.includes('houseToPlans') === true, JSON.stringify(guessTightSpacing))
const placedOverGuess = checks({ house: HOUSE, plans: TALL_PLANS, logo: LOGO }, { ...INFO, houseBase: 0.6, houseBaseGuess: 0.33 })
check('once the line is placed, the placed line is used and the guess is ignored (no word of a first guess)',
  one(placedOverGuess, 'plans-below-house').note === "The floor plans start at 41% of the card, above the house base line at 60%. Move 'Floor plan height' down or make the plans smaller." && one(placedOverGuess, 'plans-below-house').hint === undefined,
  one(placedOverGuess, 'plans-below-house').note)
check('without a guess (a card with floor plans but no house picture) 52% of the card is assumed, as before',
  one(checks({ house: HOUSE, plans: TALL_PLANS, logo: LOGO }, { ...INFO, houseBase: null }), 'plans-below-house').note === "The floor plans start at 41% of the card, above the house base line at 52%. The house base line is not placed yet, so 52% of the card is assumed. Move 'Floor plan height' down or make the plans smaller.")
const guessed720 = one(checkLayout(computeLayout({ cardSize: 720, house: HOUSE, plans: TALL_PLANS, logo: LOGO }), guessInfo(0.33)), 'plans-below-house')
check('on the 720 px preview the check gives the same answer from the guess', guessed720.ok === true && guessed720.note === one(guessed, 'plans-below-house').note, guessed720.note)

console.log('   The check and the Spacing numbers measure the same gap, once the base line is placed')
for (const [label, planList, base] of [
  ['plans below the line', WIDE_PLANS, 0.52],
  ['plans above the line', TALL_PLANS, 0.52],
  ['plans right under the line', TALL_PLANS, 0.4],
  ['just under the least room', TALL_PLANS, 0.395],
  ['the least room', TALL_PLANS, 0.39],
]) {
  const layout = computeLayout({ house: HOUSE, plans: planList, logo: LOGO })
  const info = { ...INFO, houseBase: base }
  const spacing = computeSpacing(layout, info)
  const result = one(checkLayout(layout, info), 'plans-below-house')
  const gap = (Math.min(...layout.plans.map((box) => box.y)) - base * layout.cardSize) / layout.cardSize
  check(`${label} (${Math.round(gap * 1000) / 10}%): the Spacing numbers ${spacing.tooTight.includes('houseToPlans') ? 'call it' : 'do not call it'} too tight, and the check ${result.ok ? 'passes' : 'fails'}`,
    spacing.tooTight.includes('houseToPlans') === !result.ok && Math.abs(spacing.houseToPlans - gap) < 1e-12, `${spacing.houseToPlans} and ${result.ok}`)
}

/* ---------- 3. Floor plans end at about 88% and stay clear of the logo ---------- */
console.log('3. Floor plans end at about 88% and stay clear of the logo')
const tooLow = checks(finished({ planBottom: 0.97 }), INFO)
check('floor plans that end at 97% are too low: the check fails, and only that check', one(tooLow, 'plans-end-and-logo').ok === false && failing(tooLow).join() === 'plans-end-and-logo', warningsOf(tooLow))
check('   the warning gives the rule, names the slider to move, and says that a plan is now too close to the logo',
  one(tooLow, 'plans-end-and-logo').note === "The floor plans end at 97%. The rule is 88%. Move 'Floor plan height' up. A floor plan comes too close to the logo.",
  one(tooLow, 'plans-end-and-logo').note)
const tooHigh = checks(finished({ planBottom: 0.8 }), INFO)
check('floor plans that end at 80% are too high: the warning names the slider and the other direction',
  one(tooHigh, 'plans-end-and-logo').ok === false && one(tooHigh, 'plans-end-and-logo').note === "The floor plans end at 80%. The rule is 88%. Move 'Floor plan height' down.",
  one(tooHigh, 'plans-end-and-logo').note)
for (const bottom of [0.84, 0.88, 0.92]) {
  const result = one(checks(finished({ planBottom: bottom }), INFO), 'plans-end-and-logo')
  check(`floor plans that end at ${Math.round(bottom * 100)}% are within 84% to 92%: the check passes`, result.ok === true && result.note === `The floor plans end at ${Math.round(bottom * 100)}% of the card and stay clear of the logo.`, result.note)
}
const TALL_LOGO = { width: 128, height: 500 } // a logo as tall as its box is wide: its top reaches up to 60% of the card
const besideLogo = checks({ house: HOUSE, plans: [WIDE_PLANS[0]], logo: TALL_LOGO, planWidth: 0.55, planShiftX: -0.1 }, INFO)
const besideLogoLayout = computeLayout({ house: HOUSE, plans: [WIDE_PLANS[0]], logo: TALL_LOGO, planWidth: 0.55, planShiftX: -0.1 })
check('a floor plan moved next to the logo (its left edge at the right edge of the logo) is warned about also when the plans end at 88%',
  one(besideLogo, 'plans-end-and-logo').ok === false && one(besideLogo, 'plans-end-and-logo').note === "A floor plan comes too close to the logo. Move 'Floor plan height' up.",
  `plan x ${besideLogoLayout.plans[0].x}, logo ${JSON.stringify(besideLogoLayout.logo)}; ${one(besideLogo, 'plans-end-and-logo').note}`)
const besideLogoAway = checks({ house: HOUSE, plans: [WIDE_PLANS[0]], logo: TALL_LOGO, planWidth: 0.55, planShiftX: -0.09 }, INFO)
check('one percent further from the logo the check passes (the least distance is 1% of the card)', one(besideLogoAway, 'plans-end-and-logo').ok === true, one(besideLogoAway, 'plans-end-and-logo').note)

/* ---------- 4. Title stays clear of the roof and the chimney ---------- */
console.log('4. Title stays clear of the roof and the chimney')
check(`the least room is the one of the Spacing numbers: ${SPACING_MINIMUMS.titleToRoof * 100}% (it stands for a chimney)`, SPACING_MINIMUMS.titleToRoof === 0.02 ? 1 : 0, 1)
const titleDown = checks(finished({ titleShiftY: 0.15 }), INFO)
check('a title moved 15% down lies over the roof line: the check fails, and only that check', one(titleDown, 'title-clear-of-roof').ok === false && failing(titleDown).join() === 'title-clear-of-roof', warningsOf(titleDown))
// With "Title up/down" at 15% the baseline is at 141.4 + 0.15 x 1280 = 333.4 px, so the title's lowest ink is at 333.4 + 0.22 x 122 = 360.24 px
// (28.14% of the card): over the roof line at 26%
check('   the warning says where the title ends, where the roof line is, and names the two sliders',
  one(titleDown, 'title-clear-of-roof').note === "The title reaches down to 28% of the card and the roof line is at 26%. Move 'Title up/down' up or 'House height' down.",
  one(titleDown, 'title-clear-of-roof').note)
const titleTwoLines = checks(finished({ titleShiftY: 0.15 }), { ...INFO, titleLines: 2 })
check('a title of two lines is measured to its last line (one line lower: 28.14% + 10.48% = 38.63%)', one(titleTwoLines, 'title-clear-of-roof').ok === false && one(titleTwoLines, 'title-clear-of-roof').note.startsWith('The title reaches down to 39% of the card and the roof line is at 26%.'), one(titleTwoLines, 'title-clear-of-roof').note)
// With the usual values the lowest ink of the one-line title is at 16.14% of the card (its usual place is 7.4% below the top edge).
// So a roof line at 12% (the bottom of the "House height" slider) now lies under the title, where it used to come too close.
const houseLow = checks(finished({ roofAt: 0.1 }), INFO)
check('a house moved down so far that its roof line (10%) lies under the title brings the same warning, from the other slider',
  one(houseLow, 'title-clear-of-roof').ok === false && one(houseLow, 'title-clear-of-roof').note === "The title reaches down to 16% of the card and the roof line is at 10%. Move 'Title up/down' up or 'House height' down.",
  one(houseLow, 'title-clear-of-roof').note)
const roofBottom = checks(finished({ roofAt: 0.12 }), INFO)
check('the roof line at 12%, the bottom of the "House height" slider, lies under the title too (the title sits 3% lower than before): the same warning',
  one(roofBottom, 'title-clear-of-roof').ok === false && one(roofBottom, 'title-clear-of-roof').note === "The title reaches down to 16% of the card and the roof line is at 12%. Move 'Title up/down' up or 'House height' down.",
  one(roofBottom, 'title-clear-of-roof').note)
// A roof line that comes too close, but does not lie under the title. Each roof line lies 4.875% (62.4 px) lower than in the
// earlier version of these checks, exactly as far as the title moved down (2.5% -> 7.4% below the top edge), so the rooms are the same.
const roofClose = checks(finished({ roofAt: 0.16875 }), INFO)
check('a roof line just under the title (16.875%) comes too close: the warning says how little room is left',
  one(roofClose, 'title-clear-of-roof').ok === false && one(roofClose, 'title-clear-of-roof').note === "The title reaches down to 16% of the card, only 1% above the roof line at 17%. Move 'Title up/down' up or 'House height' down.",
  one(roofClose, 'title-clear-of-roof').note)
const roofCloser = checks(finished({ roofAt: 0.16575 }), INFO)
check('   with less than 1% of room (0.43%) it says so',
  one(roofCloser, 'title-clear-of-roof').ok === false && one(roofCloser, 'title-clear-of-roof').note === "The title reaches down to 16% of the card, less than 1% above the roof line at 17%. Move 'Title up/down' up or 'House height' down.",
  one(roofCloser, 'title-clear-of-roof').note)
const roofAlmost = checks(finished({ roofAt: 0.17875 }), INFO)
check('   with a little under 2% of room (1.73%) it is still a warning, and the room is not called "2%"',
  one(roofAlmost, 'title-clear-of-roof').ok === false && one(roofAlmost, 'title-clear-of-roof').note === "The title reaches down to 16% of the card, not quite 2% above the roof line at 18%. Move 'Title up/down' up or 'House height' down.",
  one(roofAlmost, 'title-clear-of-roof').note)
const roofJustShort = checks(finished({ roofAt: 0.181 }), INFO)
check('   1.96% of room is still a warning (only a gap within half a pixel of the 2% counts as kept)',
  one(roofJustShort, 'title-clear-of-roof').ok === false && one(roofJustShort, 'title-clear-of-roof').note === "The title reaches down to 16% of the card, not quite 2% above the roof line at 18%. Move 'Title up/down' up or 'House height' down.",
  one(roofJustShort, 'title-clear-of-roof').note)
const roofLeast = checks(finished({ roofAt: 0.18145 }), INFO)
check('with 2% of room (the roof line at 18.145%) the check passes', one(roofLeast, 'title-clear-of-roof').ok === true && one(roofLeast, 'title-clear-of-roof').note === 'The title ends at 16% of the card, 2% above the roof line at 18%.', one(roofLeast, 'title-clear-of-roof').note)

console.log('   The check and the Spacing numbers measure the same gap')
for (const [label, settings, lines] of [
  ['the title high', {}, 1],
  ['the title moved down', { titleShiftY: 0.15 }, 1],
  ['the house moved down (its roof line under the title)', { roofAt: 0.12 }, 1],
  ['two lines', { titleShiftY: 0.02 }, 2],
  // The lowest ink of the one-line title is at 206.64 px; 2% of room puts the roof line at 232.24 px (18.144% of the card)
  ['the title just clear', { roofAt: 0.18144 }, 1],
  ['the title a hair too low (within half a pixel of the least room, so it passes)', { roofAt: 0.18143 }, 1],
]) {
  const layout = computeLayout(finished(settings))
  const info = { ...INFO, titleLines: lines }
  const spacing = computeSpacing(layout, info)
  const result = one(checkLayout(layout, info), 'title-clear-of-roof')
  check(`${label}: the Spacing numbers ${spacing.tooTight.includes('titleToRoof') ? 'call it' : 'do not call it'} too tight, and the check ${result.ok ? 'passes' : 'fails'}`,
    spacing.tooTight.includes('titleToRoof') === !result.ok, `${spacing.titleToRoof} and ${result.ok}`)
}

/* ---------- 5. Nothing runs off the card ---------- */
console.log('5. Nothing runs off the card, in its four parts')
const planOff = checks(finished({ planShiftX: 0.1 }), INFO)
check('a. two floor plans moved 10% to the right: the right one runs off the card', one(planOff, 'nothing-off-card').ok === false && failing(planOff).join() === 'nothing-off-card', warningsOf(planOff))
check('   the warning names the two ways to fix it',
  one(planOff, 'nothing-off-card').note === "A floor plan runs off the card. Move 'Floor plans left/right' or make the plans smaller.",
  one(planOff, 'nothing-off-card').note)
const planOffLeft = checks({ house: HOUSE, plans: [WIDE_PLANS[0]], logo: LOGO, planWidth: 0.85, planShiftX: -0.1 }, INFO)
check('   a single wide plan moved to the left runs off the card too', one(planOffLeft, 'nothing-off-card').note === "A floor plan runs off the card. Move 'Floor plans left/right' or make the plans smaller.", one(planOffLeft, 'nothing-off-card').note)
const titleOff = checks(finished({ titleShiftX: -0.1 }), INFO)
check('b. a title moved 10% to the left starts off the card (at -56 px on a 1280 px card)', computeLayout(finished({ titleShiftX: -0.1 })).title.x === -56 && one(titleOff, 'nothing-off-card').ok === false, String(computeLayout(finished({ titleShiftX: -0.1 })).title.x))
check('   the warning names the slider to move', one(titleOff, 'nothing-off-card').note === "The title runs off the card. Move 'Title left/right'.", one(titleOff, 'nothing-off-card').note)
const titleRight = checks(finished({ titleShiftX: 0.2 }), INFO)
check('   a title moved 20% to the right (the top of the slider) still has room: it passes', one(titleRight, 'nothing-off-card').ok === true, one(titleRight, 'nothing-off-card').note)
const titleUp = checks(finished({ titleShiftY: -0.02 }), INFO)
check('   a title moved 2% up (the top of the slider) is still below the top edge of the card', one(titleUp, 'nothing-off-card').ok === true, one(titleUp, 'nothing-off-card').note)
const band = checks({ house: HOUSE, plans: WIDE_PLANS, logo: LOGO, houseShiftX: 0.1 }, { ...INFO, houseRoof: null })
check('c. the house picture moved 10% sideways at zoom 1.00 no longer reaches the left edge of the card', computeLayout({ house: HOUSE, houseShiftX: 0.1 }).house.x === 128 && one(band, 'nothing-off-card').ok === false && failing(band).join() === 'nothing-off-card', warningsOf(band))
check('   the warning names the two ways to fix it',
  one(band, 'nothing-off-card').note === "The house picture leaves an empty band at the side of the card. Move 'House left/right' back to the middle or raise 'House zoom'.",
  one(band, 'nothing-off-card').note)
const bandZoomed = checks({ house: HOUSE, plans: WIDE_PLANS, logo: LOGO, houseShiftX: 0.1, zoom: 1.2 }, { ...INFO, houseRoof: null })
check('   the same shift with "House zoom" at 1.20: the picture is wide enough to reach both edges again, and the check passes', one(bandZoomed, 'nothing-off-card').ok === true, one(bandZoomed, 'nothing-off-card').note)

console.log('   b (since v1.2.13.26). The title can also sit in the middle or at the right edge of the card: Left, Center or Right')
const centre = (more = {}) => checks(finished({ titleAlign: 'center', ...more }), INFO)
const right = (more = {}) => checks(finished({ titleAlign: 'right', ...more }), INFO)
check('a title in the middle of the card does not run off it, nor does one at the right edge',
  one(centre(), 'nothing-off-card').ok === true && one(right(), 'nothing-off-card').ok === true && one(centre(), 'nothing-off-card').note === 'The floor plans, the title and the house picture are inside the card.',
  `${one(centre(), 'nothing-off-card').note} | ${one(right(), 'nothing-off-card').note}`)
check('   shifted 10% to either side with "Title left/right", the title in the middle still passes',
  [centre({ titleShiftX: 0.1 }), centre({ titleShiftX: -0.1 })].every((results) => one(results, 'nothing-off-card').ok === true))
check('   the title at the right edge passes when it is shifted 10% to the left, or a little to the right (5%: it then ends 8 px inside the card)',
  [right({ titleShiftX: -0.1 }), right({ titleShiftX: 0.05 })].every((results) => one(results, 'nothing-off-card').ok === true))
check('   but shifted 10% to the right it ends 56 px beyond the right edge of the card, and is caught',
  one(right({ titleShiftX: 0.1 }), 'nothing-off-card').ok === false && one(right({ titleShiftX: 0.1 }), 'nothing-off-card').note === "The title runs off the card. Move 'Title left/right'.",
  one(right({ titleShiftX: 0.1 }), 'nothing-off-card').note)
check('   at the ends of the slider: 20% to the right or 10% to the left the title in the middle still passes',
  [centre({ titleShiftX: 0.2 }), centre({ titleShiftX: -0.1 })].every((results) => one(results, 'nothing-off-card').ok === true))
check('a title in the middle whose middle is shifted off the card (60% to the right, or to the left) is caught',
  one(centre({ titleShiftX: 0.6 }), 'nothing-off-card').ok === false && one(centre({ titleShiftX: -0.6 }), 'nothing-off-card').ok === false
  && one(centre({ titleShiftX: -0.6 }), 'nothing-off-card').note === "The title runs off the card. Move 'Title left/right'.",
  `${one(centre({ titleShiftX: 0.6 }), 'nothing-off-card').note} | ${one(centre({ titleShiftX: -0.6 }), 'nothing-off-card').note}`)
check('   the warning names the slider to move', one(centre({ titleShiftX: 0.6 }), 'nothing-off-card').note === "The title runs off the card. Move 'Title left/right'.", one(centre({ titleShiftX: 0.6 }), 'nothing-off-card').note)
check('a title at the right edge that is shifted far to the left (60%, past the middle of the card) is caught too',
  one(right({ titleShiftX: -0.6 }), 'nothing-off-card').ok === false && one(right({ titleShiftX: -0.6 }), 'nothing-off-card').note === "The title runs off the card. Move 'Title left/right'.",
  one(right({ titleShiftX: -0.6 }), 'nothing-off-card').note)
check('a title moved 2% up is still on the card in every place (the capitals start 7.4% below the top edge, and 2.4% after 2% up)',
  [centre({ titleShiftY: -0.02 }), right({ titleShiftY: -0.02 })].every((results) => one(results, 'nothing-off-card').ok === true))
check('only the check of the card looks at the place of the title: the other four checks give the same answers wherever it sits',
  ['center', 'right'].every((titleAlign) => JSON.stringify(checks(finished({ titleAlign }), INFO).map((entry) => [entry.id, entry.ok])) === JSON.stringify(good.map((entry) => [entry.id, entry.ok]))))

console.log('   d. The roof is not cut off by a side of the card (a made-up picture: 400 x 400 px, white, with a dark bar from 7.5% to 92.5% of its width as the roof)')
const PICTURE_WIDTH = 400
const PICTURE_HEIGHT = 400
const picture = new Uint8ClampedArray(PICTURE_WIDTH * PICTURE_HEIGHT * 4).fill(255)
const ROOF_LEFT = 30 // 7.5% of 400
const ROOF_RIGHT = 369 // the last dark column: 92.5% of 400
for (let row = 100; row < 200; row++) {
  for (let column = ROOF_LEFT; column <= ROOF_RIGHT; column++) {
    const offset = (row * PICTURE_WIDTH + column) * 4
    picture[offset] = picture[offset + 1] = picture[offset + 2] = 20 // nearly black
  }
}
const roof = findRoof(picture, PICTURE_WIDTH, PICTURE_HEIGHT)
check('the roof line of the picture is the first dark row (100), found with the rule of findRoofRow', roof && roof.row === 100, JSON.stringify(roof))
check('the ends of the roof on that row are its first and its last dark pixel (30 and 369)', roof && roof.left === ROOF_LEFT && roof.right === ROOF_RIGHT, JSON.stringify(roof))
check('the pixels at both ends are dark by the rule of findRoofRow, and the ones just outside are not',
  isRoofDark(picture, (100 * PICTURE_WIDTH + ROOF_LEFT) * 4) && isRoofDark(picture, (100 * PICTURE_WIDTH + ROOF_RIGHT) * 4) && !isRoofDark(picture, (100 * PICTURE_WIDTH + ROOF_LEFT - 1) * 4) && !isRoofDark(picture, (100 * PICTURE_WIDTH + ROOF_RIGHT + 1) * 4))
check('   a see-through pixel is never dark, and grey 75 is not dark either',
  isRoofDark(new Uint8ClampedArray([0, 0, 0, 127]), 0) === false && isRoofDark(new Uint8ClampedArray([74, 74, 74, 255]), 0) === true && isRoofDark(new Uint8ClampedArray([75, 75, 75, 255]), 0) === false && isRoofDark(new Uint8ClampedArray([76, 76, 76, 255]), 0) === false)
check('roofSides gives the same ends for a row it is given, and null for a row without dark pixels', JSON.stringify(roofSides(picture, PICTURE_WIDTH, 150)) === JSON.stringify({ left: ROOF_LEFT, right: ROOF_RIGHT }) && roofSides(picture, PICTURE_WIDTH, 250) === null)
const roofPicture = { width: PICTURE_WIDTH, height: PICTURE_HEIGHT, roofRow: roof.row }
console.log('   The ends of the roof are those of the roof itself, not of dark trees at the sides of the house (v1.2.13.27)')
// Michael, 2026-12-21: on real house pictures (Stonebridge front entry, Silverton) dark trees or bushes stand at the sides
// of the house on the roof row. The leftmost and the rightmost dark pixel of the row then lay far outside the roof, so the
// layout check said "The roof reaches both edges of the card" and the zoom that follows the roof was useless. Since
// v1.2.13.27 the roof is the longest dark run of the row, and a gap of light pixels up to 1% of the width of the picture
// does not break a run.
/** A copy of the picture with a dark mark standing at each side named: 15 columns wide (3.75% of the picture), from the top of the picture down to the bottom of the roof. */
const withMarks = (...sides) => {
  const copy = new Uint8ClampedArray(picture)
  for (const [from, to] of sides.map((side) => (side === 'left' ? [0, 15] : [385, 400]))) {
    for (let row = 0; row < 200; row++) {
      for (let column = from; column < to; column++) {
        const offset = (row * PICTURE_WIDTH + column) * 4
        copy[offset] = copy[offset + 1] = copy[offset + 2] = 20
      }
    }
  }
  return copy
}
const bothMarks = findRoof(withMarks('left', 'right'), PICTURE_WIDTH, PICTURE_HEIGHT)
check('a dark roof block in the middle of the roof row and separate dark marks at both ends of that row: the ends of the roof are those of the block (30 and 369), not those of the marks (0 and 399)',
  JSON.stringify(bothMarks) === JSON.stringify({ row: 100, left: ROOF_LEFT, right: ROOF_RIGHT }), JSON.stringify(bothMarks))
check('   the roof line is still the first dark row of the middle of the picture (100)', bothMarks && bothMarks.row === 100, String(bothMarks?.row))
check('a mark at the left end only, or at the right end only, is left out the same way',
  ['left', 'right'].every((side) => JSON.stringify(findRoof(withMarks(side), PICTURE_WIDTH, PICTURE_HEIGHT)) === JSON.stringify({ row: 100, left: ROOF_LEFT, right: ROOF_RIGHT })))
check('roofSides gives the ends of the roof for the row on its own too, with the marks present', JSON.stringify(roofSides(withMarks('left', 'right'), PICTURE_WIDTH, 150)) === JSON.stringify({ left: ROOF_LEFT, right: ROOF_RIGHT }))
// What the old rule made of this picture: the ends were the marks (columns 0 and 399), so the roof was 99.75% of the picture wide.
check('the zoom that follows the roof uses these ends: 0.90 / 0.8475 = 1.06 for the roof, where the ends of the marks gave 1.00 (the smallest zoom)',
  fittedZoom({ left: bothMarks.left / PICTURE_WIDTH, right: bothMarks.right / PICTURE_WIDTH }) === 1.06 && fittedZoom({ left: 0, right: 399 / PICTURE_WIDTH }) === 1)
const markedInfo = { ...INFO, houseRoof: { row: bothMarks.row / PICTURE_HEIGHT, left: bothMarks.left / PICTURE_WIDTH, right: bothMarks.right / PICTURE_WIDTH } }
const marksAsRoof = { ...INFO, houseRoof: { row: bothMarks.row / PICTURE_HEIGHT, left: 0, right: 399 / PICTURE_WIDTH } }
check('the layout check uses these ends too: at zoom 1.00 the roof keeps 7.5% of the card from each side and nothing is warned about',
  checks({ house: roofPicture, plans: WIDE_PLANS, logo: LOGO, zoom: 1 }, markedInfo).every((entry) => entry.ok), warningsOf(checks({ house: roofPicture, plans: WIDE_PLANS, logo: LOGO, zoom: 1 }, markedInfo)))
check('   with the ends of the marks instead (the rule until v1.2.13.26) the same card was warned about: "The roof reaches both edges of the card"',
  one(checks({ house: roofPicture, plans: WIDE_PLANS, logo: LOGO, zoom: 1 }, marksAsRoof), 'nothing-off-card').note === "The roof reaches both edges of the card, so the house is cut off on both sides. Lower 'House zoom'.",
  one(checks({ house: roofPicture, plans: WIDE_PLANS, logo: LOGO, zoom: 1 }, marksAsRoof), 'nothing-off-card').note)
check('a gap of light pixels up to 1% of the width of the picture counts as part of the roof (ROOF_GAP_SHARE is 1%)', ROOF_GAP_SHARE === 0.01 ? 1 : 0, 1)
/** A copy of the picture with a stretch of light pixels inside the roof, on the roof row only: from column `from` up to (not including) column `to`. */
const withGapInRoof = (from, to) => {
  const copy = new Uint8ClampedArray(picture)
  for (let column = from; column < to; column++) {
    const offset = (100 * PICTURE_WIDTH + column) * 4
    copy[offset] = copy[offset + 1] = copy[offset + 2] = 255
  }
  return copy
}
check('a gap of 4 px in the roof (exactly 1% of 400 px), a skylight say, does not break it: the ends stay 30 and 369',
  JSON.stringify(roofSides(withGapInRoof(100, 104), PICTURE_WIDTH, 100)) === JSON.stringify({ left: ROOF_LEFT, right: ROOF_RIGHT }), JSON.stringify(roofSides(withGapInRoof(100, 104), PICTURE_WIDTH, 100)))
const split = roofSides(withGapInRoof(100, 105), PICTURE_WIDTH, 100)
check('a gap of 5 px (1.25%) breaks the roof in two: the roof is the longer part, from 105 to 369 here', JSON.stringify(split) === JSON.stringify({ left: 105, right: ROOF_RIGHT }), JSON.stringify(split))
const splitLeft = roofSides(withGapInRoof(300, 305), PICTURE_WIDTH, 100)
check('   and from 30 to 299 when the left part is the longer one', JSON.stringify(splitLeft) === JSON.stringify({ left: ROOF_LEFT, right: 299 }), JSON.stringify(splitLeft))
// Two runs of the same length: columns 10 to 59 and 300 to 349 on an empty row
const tie = new Uint8ClampedArray(PICTURE_WIDTH * 4).fill(255)
for (const [from, to] of [[10, 60], [300, 350]]) for (let column = from; column < to; column++) { const offset = column * 4; tie[offset] = tie[offset + 1] = tie[offset + 2] = 20 }
check('when two runs are equally long, the one on the left is the roof', JSON.stringify(roofSides(tie, PICTURE_WIDTH, 0)) === JSON.stringify({ left: 10, right: 59 }), JSON.stringify(roofSides(tie, PICTURE_WIDTH, 0)))
const singles = new Uint8ClampedArray(PICTURE_WIDTH * 4).fill(255)
for (const column of [5, 200, 380]) { const offset = column * 4; singles[offset] = singles[offset + 1] = singles[offset + 2] = 20 }
check('a row with only single dark pixels far apart still has an end: the first pixel (nothing is null while there is a dark pixel)', JSON.stringify(roofSides(singles, PICTURE_WIDTH, 0)) === JSON.stringify({ left: 5, right: 5 }), JSON.stringify(roofSides(singles, PICTURE_WIDTH, 0)))
check('a dark mark that is 4 px (1%) from the roof belongs to the roof, since such a gap does not break a run',
  (() => {
    const joined = new Uint8ClampedArray(PICTURE_WIDTH * 4).fill(255)
    for (const [from, to] of [[30, 370], [374, 400]]) for (let column = from; column < to; column++) { const offset = column * 4; joined[offset] = joined[offset + 1] = joined[offset + 2] = 20 }
    return JSON.stringify(roofSides(joined, PICTURE_WIDTH, 0)) === JSON.stringify({ left: 30, right: 399 })
  })())

const roofInfo = { ...INFO, houseRoof: { row: roof.row / PICTURE_HEIGHT, left: roof.left / PICTURE_WIDTH, right: roof.right / PICTURE_WIDTH } }
const roofAt = (zoom, settings = {}, info = roofInfo) => checks({ house: roofPicture, plans: WIDE_PLANS, logo: LOGO, zoom, ...settings }, info)
check('at zoom 1.00 the roof keeps 7.5% of the card from each side: it is not cut off, and all five checks pass', roofAt(1).length === 5 && roofAt(1).every((entry) => entry.ok), warningsOf(roofAt(1)))
check('at zoom 1.10 it still keeps more than 1% from each side: not cut off', roofAt(1.1).every((entry) => entry.ok), warningsOf(roofAt(1.1)))
const cut = roofAt(1.3)
check('at zoom 1.30 the roof reaches both sides of the card: the check fails with the warning for the roof, and only that check',
  one(cut, 'nothing-off-card').ok === false && failing(cut).join() === 'nothing-off-card' && one(cut, 'nothing-off-card').note === "The roof reaches both edges of the card, so the house is cut off on both sides. Lower 'House zoom'.",
  warningsOf(cut))
check('   the house picture itself still reaches both edges (it is wider than the card), so only the roof is warned about', computeLayout({ house: roofPicture, zoom: 1.3 }).house.x < 0, JSON.stringify(computeLayout({ house: roofPicture, zoom: 1.3 }).house))
const cutRight = roofAt(1, { houseShiftX: 0.07 })
check('a house picture moved 7% to the right at zoom 1.00 brings its roof to the right edge of the card: the warning names both sliders',
  one(cutRight, 'nothing-off-card').ok === false && one(cutRight, 'nothing-off-card').note === "The house picture leaves an empty band at the side of the card. Move 'House left/right' back to the middle or raise 'House zoom'. The roof reaches the right edge of the card, so the house is cut off there. Lower 'House zoom' or move 'House left/right' back to the middle.",
  warningsOf(cutRight))
const bandOnly = roofAt(1, { houseShiftX: 0.07 }, { ...INFO, houseRoof: null })
check('without the ends of the roof (a picture that shows no roof line) the roof is not looked for: the same card only warns about the empty band',
  one(bandOnly, 'nothing-off-card').note === "The house picture leaves an empty band at the side of the card. Move 'House left/right' back to the middle or raise 'House zoom'.",
  one(bandOnly, 'nothing-off-card').note)

console.log('   A picture with a dark sky, or without any dark row')
const darkSky = new Uint8ClampedArray(200 * 200 * 4).fill(255)
for (let row = 0; row < 20; row++) for (let column = 0; column < 200; column++) { const offset = (row * 200 + column) * 4; darkSky[offset] = darkSky[offset + 1] = darkSky[offset + 2] = 10 }
const skyRoof = findRoof(darkSky, 200, 200)
check('a dark row right at the top of the picture is not taken as a roof: its row is given, but no ends', JSON.stringify(skyRoof) === JSON.stringify({ row: 0, left: null, right: null }), JSON.stringify(skyRoof))
check('so the card of such a picture has no roof to look at, and the roof part is skipped', checks({ house: { width: 200, height: 200, roofRow: skyRoof.row }, plans: WIDE_PLANS, logo: LOGO }, { ...INFO, houseRoof: { row: 0, left: skyRoof.left, right: skyRoof.right } }).every((entry) => entry.ok))
check('a picture without a dark row has no roof at all', findRoof(new Uint8ClampedArray(200 * 200 * 4).fill(255), 200, 200) === null)

console.log('   A broken roof line is not trusted (real pictures: gables, skylights and trees split the roof row into short pieces)')
// The same picture with the dark bar cut into pieces of 10 px, 30 px apart: the row is still found, but no piece is long
const brokenRoof = new Uint8ClampedArray(picture)
for (let column = ROOF_LEFT; column <= ROOF_RIGHT; column++) {
  if ((column - ROOF_LEFT) % 40 < 10) continue
  for (let row = 100; row < 200; row++) { const offset = (row * PICTURE_WIDTH + column) * 4; brokenRoof[offset] = brokenRoof[offset + 1] = brokenRoof[offset + 2] = 255 }
}
const broken = findRoof(brokenRoof, PICTURE_WIDTH, PICTURE_HEIGHT)
check('a roof row of short pieces gives its row but no ends, so nothing is zoomed to a piece of the roof', JSON.stringify(broken) === JSON.stringify({ row: 100, left: null, right: null }), JSON.stringify(broken))
// Pieces of 4 dark and 4 light px: the gaps are small enough to count as one run, but only half of it is dark
const sparseRoof = new Uint8ClampedArray(picture)
for (let column = ROOF_LEFT; column <= ROOF_RIGHT; column++) {
  if ((column - ROOF_LEFT) % 8 < 4) continue
  for (let row = 100; row < 200; row++) { const offset = (row * PICTURE_WIDTH + column) * 4; sparseRoof[offset] = sparseRoof[offset + 1] = sparseRoof[offset + 2] = 255 }
}
const sparse = findRoof(sparseRoof, PICTURE_WIDTH, PICTURE_HEIGHT)
check('a long run in which little is dark (4 dark px, 4 light px) gives no ends either', JSON.stringify(sparse) === JSON.stringify({ row: 100, left: null, right: null }), JSON.stringify(sparse))

/* ---------- 6. Two floor plans sit level with an even gap ---------- */
console.log('6. Two floor plans sit level with an even gap')
// Since v1.2.13.27 the check says something only when the tops of the two plans are more than 4% of the card apart
// (LEVEL_TOLERANCE; until v1.2.13.26 it was 1.5%). Michael, 2026-12-21: two floor plans of different shapes end level at
// the bottom but start at different heights; his Live Oak card starts them 3% apart and he accepted it. So the warning is
// worded as a fact, not as a mistake.
check('tops up to 4% of the card apart count as level (LEVEL_TOLERANCE is 4%; it was 1.5% until v1.2.13.26)', LEVEL_TOLERANCE === 0.04 ? 1 : 0, 1)
const uneven = checks({ house: HOUSE, plans: [WIDE_PLANS[0], TALL_PLANS[0]], logo: LOGO }, INFO)
check('two floor plans of very different heights (tops 23% apart): the check says so',
  one(uneven, 'two-plans-level').ok === false && one(uneven, 'two-plans-level').note === 'The two floor plans start 23% apart because they have different heights. That is normal.',
  one(uneven, 'two-plans-level').note)
const levelText = (note) => note.startsWith('The two floor plans start ') && note.endsWith(' because they have different heights. That is normal.')
check('   the warning does not call it a mistake: it gives the reason (the plans have different heights) and what to do if level tops are wanted', levelText(one(uneven, 'two-plans-level').note) && !/not level|wrong|error/i.test(one(uneven, 'two-plans-level').note), one(uneven, 'two-plans-level').note)
const nearlyLevel = checks({ house: HOUSE, plans: [WIDE_PLANS[0], { width: 1622, height: 900 }], logo: LOGO }, INFO)
check('two plans whose tops are 0.4% apart start level', one(nearlyLevel, 'two-plans-level').ok === true && one(nearlyLevel, 'two-plans-level').note === 'The two floor plans start level, with 3% of the card between them.', one(nearlyLevel, 'two-plans-level').note)
const justLevel = checks({ house: HOUSE, plans: [WIDE_PLANS[0], { width: 1622, height: 920 }], logo: LOGO }, INFO)
check('two plans whose tops are 0.9% apart are level', one(justLevel, 'two-plans-level').ok === true, one(justLevel, 'two-plans-level').note)
const justOffLevel = checks({ house: HOUSE, plans: [WIDE_PLANS[0], { width: 1622, height: 956 }], logo: LOGO }, INFO)
check('two plans whose tops are 1.9% apart pass too (this was a warning until v1.2.13.26): the note says "about level"',
  one(justOffLevel, 'two-plans-level').ok === true && one(justOffLevel, 'two-plans-level').note === 'The two floor plans start about level, with 3% of the card between them.', one(justOffLevel, 'two-plans-level').note)
const offLevel = checks({ house: HOUSE, plans: [WIDE_PLANS[0], { width: 1622, height: 1020 }], logo: LOGO }, INFO)
check('two plans whose tops are 3.6% apart pass as well (a warning until v1.2.13.26)',
  one(offLevel, 'two-plans-level').ok === true && one(offLevel, 'two-plans-level').note === 'The two floor plans start about level, with 3% of the card between them.', one(offLevel, 'two-plans-level').note)

console.log('   The tops of two plans may lie 4% of the card apart (v1.2.13.27)')
// The same two wide plans as on the card, with the right one made taller by a chosen share of the card: the layout gives both
// the same width and the same bottom edge, so the taller one starts that much higher.
const tallerBy = (share) => {
  const width = 0.44 * 1280 // both plans are 44% of the card wide
  const height = (width * WIDE_PLANS[0].height) / WIDE_PLANS[0].width // the height of the left plan, in pixels
  return checks({ house: HOUSE, plans: [WIDE_PLANS[0], { width: WIDE_PLANS[0].width, height: ((height + share * 1280) * WIDE_PLANS[0].width) / width }], logo: LOGO }, INFO)
}
const liveOak = tallerBy(0.03)
check("Michael's Live Oak card: two plans whose tops are 3% apart pass the check, and nothing else is warned about",
  liveOak.length === 5 && liveOak.every((entry) => entry.ok) && one(liveOak, 'two-plans-level').note === 'The two floor plans start about level, with 3% of the card between them.',
  `${warningsOf(liveOak)} and ${one(liveOak, 'two-plans-level').note}`)
const four = tallerBy(0.04)
check('with the tops 4% apart, the most that is allowed, the check still passes', one(four, 'two-plans-level').ok === true, one(four, 'two-plans-level').note)
const justOver = tallerBy(0.046)
check('with the tops 4.6% apart the check says so, with the gap rounded as every number on the page is: "start 5% apart"',
  one(justOver, 'two-plans-level').ok === false && one(justOver, 'two-plans-level').note === 'The two floor plans start 5% apart because they have different heights. That is normal.',
  one(justOver, 'two-plans-level').note)
const fourPointFour = tallerBy(0.044)
check('   anything over 4% is said (4.4% here); its rounded gap then reads "4%", like a plan that ends at 92.4% reads 92%',
  one(fourPointFour, 'two-plans-level').ok === false && one(fourPointFour, 'two-plans-level').note === 'The two floor plans start 4% apart because they have different heights. That is normal.',
  one(fourPointFour, 'two-plans-level').note)
const five = tallerBy(0.05)
check('with the tops 5% apart the warning gives the gap: "The two floor plans start 5% apart because they have different heights. That is normal."',
  one(five, 'two-plans-level').ok === false && one(five, 'two-plans-level').note === 'The two floor plans start 5% apart because they have different heights. That is normal.',
  one(five, 'two-plans-level').note)
const six = tallerBy(0.06)
check('   the same wording with 6%: "The two floor plans start 6% apart because they have different heights. That is normal."',
  one(six, 'two-plans-level').note === 'The two floor plans start 6% apart because they have different heights. That is normal.', one(six, 'two-plans-level').note)
// The plan on the left can be the taller one as well: the warning is the same
const tallerLeft = checks({ house: HOUSE, plans: [{ width: 1622, height: 1020 }, WIDE_PLANS[0]], logo: LOGO }, INFO)
check('which plan is the taller one does not matter for the check', one(tallerLeft, 'two-plans-level').ok === true && one(tallerLeft, 'two-plans-level').note === one(offLevel, 'two-plans-level').note)
check('a single floor plan has no check of two plans', one(onePlan, 'two-plans-level') === undefined)

console.log('   The room between the two plans')
const wide = checks(finished({ planWidth: 0.55 }), INFO)
check('two plans 55% of the card wide each do not overlap: the layout keeps its 3% between them and pushes both off the card instead',
  one(wide, 'two-plans-level').ok === true && one(wide, 'nothing-off-card').ok === false && one(wide, 'nothing-off-card').note === "A floor plan runs off the card. Move 'Floor plans left/right' or make the plans smaller.",
  warningsOf(wide))
// computeLayout always keeps 3% between two plans, so a layout with touching plans is made by hand here, in the shape of its result
const touching = computeLayout(finished())
touching.plans[1].x = touching.plans[0].x + touching.plans[0].width // the right plan starts where the left one ends
const touchResult = one(checkLayout(touching, INFO), 'two-plans-level')
check('two plans that touch (a layout made by hand) are warned about', touchResult.ok === false && touchResult.note === 'The two floor plans touch or overlap. Make them smaller.', touchResult.note)
const gapOf = (share) => {
  const layout = computeLayout(finished())
  layout.plans[1].x = layout.plans[0].x + layout.plans[0].width + share * layout.cardSize
  return one(checkLayout(layout, INFO), 'two-plans-level')
}
check('with 2% of the card between them (the least) the check passes', gapOf(0.02).ok === true && gapOf(0.02).note === 'The two floor plans start level, with 2% of the card between them.', gapOf(0.02).note)
check('with 1.9% between them it fails', gapOf(0.019).ok === false && gapOf(0.019).note === 'The two floor plans touch or overlap. Make them smaller.', gapOf(0.019).note)
const overlapping = computeLayout(finished())
overlapping.plans[1].x = overlapping.plans[0].x + overlapping.plans[0].width - 20
check('two plans that overlap are warned about', one(checkLayout(overlapping, INFO), 'two-plans-level').note === 'The two floor plans touch or overlap. Make them smaller.')

/* ---------- 7. The same on another card size, and on the preview ---------- */
console.log('7. The same card at 720 px (the size of the preview): the checks give the same answers')
const at720 = (settings, info) => checkLayout(computeLayout({ cardSize: 720, ...settings }), info)
check('the good card passes every check', at720(finished(), INFO).length === 5 && at720(finished(), INFO).every((entry) => entry.ok), warningsOf(at720(finished(), INFO)))
check('   with the same notes as on the 1280 px card', JSON.stringify(at720(finished(), INFO).map((entry) => [entry.ok, entry.note])) === JSON.stringify(good.map((entry) => [entry.ok, entry.note])))
check('floor plans too low: the same warning', one(at720(finished({ planBottom: 0.97 }), INFO), 'plans-end-and-logo').note === one(tooLow, 'plans-end-and-logo').note)
check('title over the roof: the same warning', one(at720(finished({ titleShiftY: 0.15 }), INFO), 'title-clear-of-roof').note === one(titleDown, 'title-clear-of-roof').note)
check('plans above the base line: the same warning', one(at720({ house: HOUSE, plans: TALL_PLANS, logo: LOGO }, { ...INFO, houseBase: null }), 'plans-below-house').note === one(above, 'plans-below-house').note)
const roof720 = { ...roofInfo, houseRoof: { ...roofInfo.houseRoof } }
check('the roof at zoom 1.30: the same warning', one(at720({ house: roofPicture, plans: WIDE_PLANS, logo: LOGO, zoom: 1.3 }, roof720), 'nothing-off-card').note === one(cut, 'nothing-off-card').note)
check('the roof at zoom 1.00: not cut off', at720({ house: roofPicture, plans: WIDE_PLANS, logo: LOGO, zoom: 1 }, roof720).every((entry) => entry.ok))

/* ---------- 8. Two stacked floor plans (v1.2.13.28): the fifth check with the check mark on ---------- */
// Michael, 2026-12-21: "this a rare case and maybe we can check mark it.... Where floorplans can kinda stack can you do that
// and see how that would be". With the check mark "Stack the floor plans" on, Level 1 lies above Level 2 (the layout is given
// planStack: true, see layout.test.mjs). The tops of the two plans are then apart on purpose, so the fifth check no longer
// looks for level tops. It is named "Two stacked floor plans sit centred with room between them" and checks that the two plans
// are centred (the middle of each within 1% of the card's middle, or within 1% of each other once "Floor plans left/right" was
// moved) and that they keep at least 2% of the card between them. The first check works from the top plan, as before: the stack
// starts 2% below the base line (placed or assumed), the room the first check asks for, so it passes with a placed line too
// (in the first build the stack started right at a placed line, and the first check and the Spacing numbers always warned).
// The second check accepts a lower end for stacked plans, anywhere from 84% to 96%: they are centred, so the logo is not in their
// way, and Michael had them end at 95% on the card he approved (layout.test.mjs, section 14).
console.log('8. Two stacked floor plans: the fifth check with the check mark on (v1.2.13.28)')
const STACKED_NAME = 'Two stacked floor plans sit centred with room between them'
const STACK_PLANS = [{ width: 3000, height: 1000 }, { width: 2700, height: 1000 }] // two plans of about 3:1 and 2.7:1
const NOT_PLACED = { ...INFO, houseBase: null } // the base line of the house is not placed: 52% of the card is assumed
const stackedCard = (settings = {}, info = NOT_PLACED) => checks({ house: HOUSE, plans: STACK_PLANS, logo: LOGO, planStack: true, ...settings }, info)
const stackedNote = 'The two stacked floor plans sit one above the other in the middle of the card, with 2% of the card between them.'
const stacked = stackedCard()
check('a card with two stacked plans has the five checks, in the order of the list', JSON.stringify(ids(stacked)) === JSON.stringify(IDS), JSON.stringify(ids(stacked)))
check('the fifth is the check for stacked plans: its name says so', one(stacked, 'two-plans-level').name === STACKED_NAME, String(one(stacked, 'two-plans-level').name))
check('   the name of the check for plans side by side is not used for stacked plans', one(stacked, 'two-plans-level').name !== NAMES[4])
check('it passes, and says that the plans sit one above the other in the middle of the card, with 2% of the card between them',
  one(stacked, 'two-plans-level').ok === true && one(stacked, 'two-plans-level').note === stackedNote, one(stacked, 'two-plans-level').note)
check('all five checks pass: the stack starts at 54%, so there is 2% of room below the assumed base line at 52%', stacked.every((entry) => entry.ok === true), warningsOf(stacked))
check('the first check measures from the top plan, as before',
  one(stacked, 'plans-below-house').note === 'The floor plans start at 54% of the card, 2% below the house base line at 52%. The house base line is not placed yet, so 52% of the card is assumed.',
  one(stacked, 'plans-below-house').note)
const guessedStack = stackedCard({}, { ...INFO, houseBase: null, houseBaseGuess: 0.4 })
check('   and from the first guess of the line while it is not placed, as the Spacing numbers do',
  one(guessedStack, 'plans-below-house').ok === true && one(guessedStack, 'plans-below-house').note === 'The floor plans start at 54% of the card, 14% below the house base line at 40%. The house base line is not placed yet, so its first guess at 40% is used.',
  one(guessedStack, 'plans-below-house').note)
check('the checks of the end of the plans, of the title and of the card say the same as for plans side by side',
  ['plans-end-and-logo', 'title-clear-of-roof', 'nothing-off-card'].every((id) => one(stacked, id).ok === one(good, id).ok && one(stacked, id).note === one(good, id).note),
  ['plans-end-and-logo', 'title-clear-of-roof', 'nothing-off-card'].map((id) => one(stacked, id).note).join(' | '))

console.log('   The base line of the house, placed: the stack starts 2% below the line, so the first check passes')
const onTheLine = stackedCard({ houseBase: 0.52 }, INFO) // the line placed at 52%: the stack starts at 54%
check('with the line placed at 52%, the stack starts 2% below it (at 54%): every check passes', onTheLine.every((entry) => entry.ok === true), warningsOf(onTheLine))
check('   the first check says so: 2% below the placed line, with no word of an assumed value',
  one(onTheLine, 'plans-below-house').note === 'The floor plans start at 54% of the card, 2% below the house base line at 52%.' && one(onTheLine, 'plans-below-house').hint === undefined,
  one(onTheLine, 'plans-below-house').note)
check('   the plans are the same as with the line not placed (the stack starts at 54% in both cases)',
  JSON.stringify(computeLayout({ house: HOUSE, plans: STACK_PLANS, logo: LOGO, planStack: true, houseBase: 0.52 }).plans) === JSON.stringify(computeLayout({ house: HOUSE, plans: STACK_PLANS, logo: LOGO, planStack: true }).plans))
const at50 = stackedCard({ houseBase: 0.5 }, { ...INFO, houseBase: 0.5 }) // placed at 50%: the stack starts at 52%
check('with the line placed at 50%, the stack starts at 52% and the first check passes',
  failing(at50).length === 0 && one(at50, 'plans-below-house').note === 'The floor plans start at 52% of the card, 2% below the house base line at 50%.', one(at50, 'plans-below-house').note)
// The Spacing numbers take the line from the top of the plans without room for rounding, so the layout makes sure the top lies
// 2% below the line to the last digit: wherever the slider places the line and the plans fill their room, the Spacing numbers
// do not call the gap too tight.
let spacingLines = 0
for (const percent of [30, 46, 50, 52, 60, 75]) {
  const layout = computeLayout({ house: HOUSE, plans: STACK_PLANS, logo: LOGO, planStack: true, houseBase: percent / 100 })
  const spacing = computeSpacing(layout, { hasTitle: true, titleLines: 1, houseBase: percent / 100 })
  const result = one(checkLayout(layout, { ...INFO, houseBase: percent / 100 }), 'plans-below-house')
  if (spacing.houseToPlans >= SPACING_MINIMUMS.houseToPlans && !spacing.tooTight.includes('houseToPlans') && result.ok === true) spacingLines++
}
check('wherever the "House base" slider places the line, the Spacing numbers and the first check agree: the room from the line to the plans is 2%, and not too tight', spacingLines === 6, spacingLines)
const highLine = stackedCard({ houseBase: 0.3 }, { ...INFO, houseBase: 0.3 }) // placed at 30%: the room is larger, so the plans are larger
check('with the line placed higher (30%) the plans are larger, and the fifth check passes in the same words',
  one(highLine, 'two-plans-level').ok === true && one(highLine, 'two-plans-level').note === stackedNote, one(highLine, 'two-plans-level').note)
check('   and the plans are larger: both 76.7% of the card wide (the room from 32% to 88% without the gap, 54% of the card, divided by 1/3 + 1/2.7)',
  Math.abs(computeLayout({ house: HOUSE, plans: STACK_PLANS, logo: LOGO, planStack: true, houseBase: 0.3 }).plans[0].width - (0.54 * 1280) / (1 / 3 + 1 / 2.7)) < 1e-9 ? 1 : 0, 1)
const noRoom = stackedCard({ houseBase: 0.8 }, { ...INFO, houseBase: 0.8 }) // placed at 80%: 4% of the card is left without the gap
check('with the line placed so low that the plans cannot fill the room and stay 4% tall (80%), the stack starts above the line plus 2%, and the first check says so',
  one(noRoom, 'plans-below-house').ok === false && one(noRoom, 'plans-below-house').note === "The floor plans start at 78% of the card, above the house base line at 80%. Move 'Floor plan height' down or make the plans smaller.",
  warningsOf(noRoom))

console.log('   "Floor plans left/right" moves both stacked plans together')
const movedStack = stackedCard({ planShiftX: 0.1 })
check('moved 10% to the right: both plans move together and stay one above the other, so the fifth check passes',
  one(movedStack, 'two-plans-level').ok === true && warningsOf(movedStack).length === 0, warningsOf(movedStack))
check('   its note no longer says that the plans are in the middle of the card',
  one(movedStack, 'two-plans-level').note === 'The two stacked floor plans sit one above the other, with 2% of the card between them.', one(movedStack, 'two-plans-level').note)
check('the narrow stacked plans stay on the card at 10%: the check of the card passes too', one(movedStack, 'nothing-off-card').ok === true, one(movedStack, 'nothing-off-card').note)
const nearlyStack = stackedCard({ planShiftX: 0.01 })
check('moved 1% only: the plans still count as in the middle of the card', one(nearlyStack, 'two-plans-level').ok === true && one(nearlyStack, 'two-plans-level').note === stackedNote, one(nearlyStack, 'two-plans-level').note)

console.log('   What the fifth check warns about with stacked plans (layouts made by hand: the page always stacks the plans centred)')
const stackBeside = computeLayout({ house: HOUSE, plans: STACK_PLANS, logo: LOGO, planStack: true })
stackBeside.plans[1].x += 0.03 * stackBeside.cardSize // Level 2 moved 3% to the right
const besideResult = one(checkLayout(stackBeside, NOT_PLACED), 'two-plans-level')
check('a stacked plan that does not sit above the other (Level 2 moved 3% sideways) is warned about, and the warning names the slider to move',
  besideResult.ok === false && besideResult.note === "The two stacked floor plans do not sit one above the other. Move 'Floor plans left/right' back to the middle.", besideResult.note)
check('   and it is the only warning', failing(checkLayout(stackBeside, NOT_PLACED)).join() === 'two-plans-level', warningsOf(checkLayout(stackBeside, NOT_PLACED)))
const stackTouching = computeLayout({ house: HOUSE, plans: STACK_PLANS, logo: LOGO, planStack: true })
stackTouching.plans[1].y = stackTouching.plans[0].y + stackTouching.plans[0].height + 0.01 * stackTouching.cardSize // Level 2 moved up by hand: 1% left between them
const stackTouchResult = one(checkLayout(stackTouching, NOT_PLACED), 'two-plans-level')
check('two stacked plans with less than 2% of the card between them (1% here) are warned about',
  stackTouchResult.ok === false && stackTouchResult.note === 'The two stacked floor plans touch or overlap.', stackTouchResult.note)
const stackBoth = computeLayout({ house: HOUSE, plans: STACK_PLANS, logo: LOGO, planStack: true })
stackBoth.plans[1].x += 0.03 * stackBoth.cardSize
stackBoth.plans[1].y = stackBoth.plans[0].y + stackBoth.plans[0].height // touching
check('both at once: both warnings, and only the fifth check fails',
  one(checkLayout(stackBoth, NOT_PLACED), 'two-plans-level').note === "The two stacked floor plans do not sit one above the other. Move 'Floor plans left/right' back to the middle. The two stacked floor plans touch or overlap."
  && failing(checkLayout(stackBoth, NOT_PLACED)).join() === 'two-plans-level', warningsOf(checkLayout(stackBoth, NOT_PLACED)))
check('a stacked plan moved 2% down by hand leaves no gap and is warned about too',
  (() => {
    const layout = computeLayout({ house: HOUSE, plans: STACK_PLANS, logo: LOGO, planStack: true })
    layout.plans[0].y += 0.04 * layout.cardSize // the top plan moved down over the gap
    return one(checkLayout(layout, NOT_PLACED), 'two-plans-level').ok === false
  })())

console.log('   The second check accepts a lower end for stacked plans: anywhere from 84% to 96% (the plans are centred, so the logo is not in their way)')
check('the rule for plans side by side stays 84% to 92% (PLAN_END_RANGE), and stacked plans may end between 84% and 96% (STACK_PLAN_END_RANGE)',
  JSON.stringify(qaModule.PLAN_END_RANGE) === JSON.stringify([0.84, 0.92]) && JSON.stringify(qaModule.STACK_PLAN_END_RANGE) === JSON.stringify([0.84, 0.96]),
  `${JSON.stringify(qaModule.PLAN_END_RANGE)} and ${JSON.stringify(qaModule.STACK_PLAN_END_RANGE)}`)
const approved = stackedCard({ planBottom: 0.95 })
check("Michael's approved stacked card, with the plans ending at 95%: the second check passes, and says where they end",
  one(approved, 'plans-end-and-logo').ok === true && one(approved, 'plans-end-and-logo').note === 'The floor plans end at 95% of the card and stay clear of the logo.', one(approved, 'plans-end-and-logo').note)
check('   the check keeps its name, and all five checks pass on this card',
  one(approved, 'plans-end-and-logo').name === NAMES[1] && approved.length === 5 && approved.every((entry) => entry.ok === true), warningsOf(approved))
for (const bottom of [0.84, 0.88, 0.92, 0.96]) {
  const result = one(stackedCard({ planBottom: bottom }), 'plans-end-and-logo')
  check(`stacked plans that end at ${Math.round(bottom * 100)}% are within 84% to 96%: the check passes`, result.ok === true && result.note === `The floor plans end at ${Math.round(bottom * 100)}% of the card and stay clear of the logo.`, result.note)
}
const stackedTooLow = stackedCard({ planBottom: 0.97 })
check('stacked plans that end at 97% are too low: the check fails with the usual warning, and only that check',
  one(stackedTooLow, 'plans-end-and-logo').ok === false && failing(stackedTooLow).join() === 'plans-end-and-logo'
  && one(stackedTooLow, 'plans-end-and-logo').note === "The floor plans end at 97%. The rule is 88%. Move 'Floor plan height' up.",
  warningsOf(stackedTooLow))
const stackedTooHigh = stackedCard({ planBottom: 0.83 })
check('stacked plans that end at 83% are too high, as for plans side by side',
  one(stackedTooHigh, 'plans-end-and-logo').ok === false && one(stackedTooHigh, 'plans-end-and-logo').note === "The floor plans end at 83%. The rule is 88%. Move 'Floor plan height' down.",
  one(stackedTooHigh, 'plans-end-and-logo').note)
const sideTooLow = checks({ house: HOUSE, plans: STACK_PLANS, logo: LOGO, planBottom: 0.95 }, NOT_PLACED)
check('plans side by side that end at 95% still get the warning: the lower end is for stacked plans only',
  one(sideTooLow, 'plans-end-and-logo').ok === false && one(sideTooLow, 'plans-end-and-logo').note === "The floor plans end at 95%. The rule is 88%. Move 'Floor plan height' up. A floor plan comes too close to the logo.",
  one(sideTooLow, 'plans-end-and-logo').note)
const sideAt92 = checks({ house: HOUSE, plans: STACK_PLANS, logo: LOGO, planBottom: 0.92 }, NOT_PLACED)
check('   and side by side, 92% is still the most that passes', one(sideAt92, 'plans-end-and-logo').ok === true, one(sideAt92, 'plans-end-and-logo').note)
const sideAt93 = checks({ house: HOUSE, plans: STACK_PLANS, logo: LOGO, planBottom: 0.93 }, NOT_PLACED)
check('   93% is warned about', one(sideAt93, 'plans-end-and-logo').ok === false && one(sideAt93, 'plans-end-and-logo').note.startsWith('The floor plans end at 93%. The rule is 88%.'), one(sideAt93, 'plans-end-and-logo').note)
// Stacked plans keep clear of the logo: they are centred and at most 80% of the card wide, so only a wide stack that ends low comes near it.
// With the line at 15% and the plans ending at 96% both plans are 80% of the card wide (the cap), from 10% to 90% of the card,
// and Level 2 ends below the top of the logo (at about 94% of the card): its left part is right over the logo.
const overLogo = stackedCard({ houseBase: 0.15, planBottom: 0.96 }, { ...INFO, houseBase: 0.15 })
check('stacked plans keep clear of the logo as before: a wide stack (80% of the card, the cap) ending at 96% comes too close to it, and the check warns about that alone',
  one(overLogo, 'plans-end-and-logo').ok === false && one(overLogo, 'plans-end-and-logo').note === "A floor plan comes too close to the logo. Move 'Floor plan height' up.",
  one(overLogo, 'plans-end-and-logo').note)
const clearOfLogo = stackedCard({ houseBase: 0.15, planBottom: 0.93 }, { ...INFO, houseBase: 0.15 })
check('   the same wide stack ending at 93% passes: it ends above the logo', one(clearOfLogo, 'plans-end-and-logo').ok === true && one(clearOfLogo, 'plans-end-and-logo').note === 'The floor plans end at 93% of the card and stay clear of the logo.', one(clearOfLogo, 'plans-end-and-logo').note)
const usualStacked = stackedCard()
check('the usual end of 88% is still the usual value: a fresh stacked card ends there, as a card with plans side by side does',
  Math.max(...computeLayout({ house: HOUSE, plans: STACK_PLANS, logo: LOGO, planStack: true }).plans.map((box) => box.y + box.height)) === 0.88 * 1280
  && one(usualStacked, 'plans-end-and-logo').note === one(good, 'plans-end-and-logo').note, one(usualStacked, 'plans-end-and-logo').note)

console.log('   The name of the fifth check follows the check mark')
const sideBySide = checks({ house: HOUSE, plans: STACK_PLANS, logo: LOGO }, NOT_PLACED)
check('with the check mark off, the fifth check is the one for plans side by side', one(sideBySide, 'two-plans-level').name === NAMES[4] && one(sideBySide, 'two-plans-level').name !== STACKED_NAME, one(sideBySide, 'two-plans-level').name)
check('   with planStack false as well', one(checks({ house: HOUSE, plans: STACK_PLANS, logo: LOGO, planStack: false }, NOT_PLACED), 'two-plans-level').name === NAMES[4])
check('   and it passes there: the two plans are as tall as each other, as before', one(sideBySide, 'two-plans-level').ok === true, one(sideBySide, 'two-plans-level').note)
check('with one plan there is no fifth check, with or without the check mark',
  ids(checks({ house: HOUSE, plans: STACK_PLANS.slice(0, 1), logo: LOGO, planStack: true }, NOT_PLACED)).join() === IDS.slice(0, 4).join()
  && ids(checks({ house: HOUSE, plans: STACK_PLANS.slice(0, 1), logo: LOGO }, NOT_PLACED)).join() === IDS.slice(0, 4).join())
check('the middles may lie 1% of the card from the middle of the card, or from each other (STACK_CENTRE_TOLERANCE)', qaModule.STACK_CENTRE_TOLERANCE === 0.01 ? 1 : 0, 1)
const stacked720 = checkLayout(computeLayout({ cardSize: 720, house: HOUSE, plans: STACK_PLANS, logo: LOGO, planStack: true }), NOT_PLACED)
check('on the 720 px preview the checks give the same answers as on the 1280 px card',
  JSON.stringify(stacked720.map((entry) => [entry.ok, entry.note])) === JSON.stringify(stacked.map((entry) => [entry.ok, entry.note])), JSON.stringify(stacked720.map((entry) => entry.note)))

/* ---------- 9. A smaller Level 2 (v1.2.13.30): the fifth check compares the starts of the plans ---------- */
// Michael, 2026-12-22: "is there a way to make level 1 and level 2 floorplan proportional cuz typically level 2 is smaller than
// level 1". With "Level 2 size" below 100 the layout draws Level 2 at a share of the size of Level 1 (plan2Scale, see layout.test.mjs,
// section 15). The two plans are then not the same height, so they end at different heights on purpose. Since v1.2.13.31 (Michael,
// 2026-12-22: "can u make same palisades basically but flip bottom and top and then make second bit smaller") both plans start at the
// same line; until v1.2.13.30 they ended at the same line and the check compared their ends. The fifth check is now "Two floor plans
// start level with an even gap": the top edges of the two plans lie within PLAN_STARTS_TOLERANCE (1%) of the card of each other, and
// there is at least 2% of the card between the plans, as before. The room is measured between whichever plan lies on the left and the
// other one, so it is right with the check mark "Level 2 on the left" (v1.2.13.31). When the ends are apart, the note says so as a
// fact, with the size of Level 2. With "Level 2 size" at 100, and on a layout from a page before v1.2.13.30 (which has no plan2Scale),
// the check is exactly the one for two plans of the same width. Stacked plans keep their own check, whatever the size of Level 2. The
// numbers of the module are read from the module itself, so that this section also runs on a copy of the page from before v1.2.13.30
// (there its checks fail, instead of the test stopping).
console.log('9. A smaller Level 2 (v1.2.13.30): the fifth check compares the starts of the plans')
const SMALLER_NAME = 'Two floor plans start level with an even gap'
const LEVEL_NAME = NAMES[4]
const STARTS_TOLERANCE = qaModule.PLAN_STARTS_TOLERANCE
const smaller = (settings = {}, info = INFO) => checks(finished({ plan2Scale: 0.4, ...settings }), info)

console.log('   Side by side, Level 2 at 40% of the size of Level 1')
// Two wide plans, "Floor plan size" at 45%: Level 1 is 576 px wide and Level 2 230.4 px, with the usual 38.4 px between them. Level 1 is
// 314.63 px tall and Level 2 125.85 px tall. Both start at 63.4% of the card (811.77 px); Level 1 ends at 88% and Level 2 at 73.3%:
// the ends lie 14.7% apart.
const inProportion = smaller({ planWidth: 0.45 })
const sameWidth = checks(finished({ planWidth: 0.45 }), INFO) // the same card with Level 2 as large as Level 1
check('the card has the five checks, in the order of the list', JSON.stringify(ids(inProportion)) === JSON.stringify(IDS), JSON.stringify(ids(inProportion)))
check('the fifth check has its own name for a smaller Level 2: "Two floor plans start level with an even gap"', one(inProportion, 'two-plans-level').name === SMALLER_NAME, String(one(inProportion, 'two-plans-level').name))
check('   and not the name for two plans of the same width', one(inProportion, 'two-plans-level').name !== LEVEL_NAME)
check('it passes, although the ends of the plans are 15% apart, and says why: "Level 2 is drawn at 40% of the size of Level 1, so the two plans end 15% apart. That is normal. They start level, with 3% of the card between them."',
  one(inProportion, 'two-plans-level').ok === true && one(inProportion, 'two-plans-level').note === 'Level 2 is drawn at 40% of the size of Level 1, so the two plans end 15% apart. That is normal. They start level, with 3% of the card between them.',
  one(inProportion, 'two-plans-level').note)
check('the words say it is normal, as the warning about tops of different heights does, and do not call it a mistake',
  /That is normal\./.test(one(inProportion, 'two-plans-level').note) && !/not level|wrong|error|touch|overlap/i.test(one(inProportion, 'two-plans-level').note), one(inProportion, 'two-plans-level').note)
check('all five checks pass on this card (the plans start at 63%, 11% below the house base line at 52%)', inProportion.every((entry) => entry.ok === true), warningsOf(inProportion))
check('the other four checks say the same as for two plans of the same width at that size ("Floor plan size" at 45% for both)',
  IDS.slice(0, 4).every((id) => one(inProportion, id).ok === one(sameWidth, id).ok && one(inProportion, id).note === one(sameWidth, id).note),
  IDS.slice(0, 4).map((id) => one(inProportion, id).note).join(' | '))
const levelStarts = computeLayout(finished({ plan2Scale: 0.4, planWidth: 0.45 })).plans
check('the tops of the two plans lie at 63.4% of the card (811.77 px), as the layout lines them up, and Level 1 ends at 88% of the card',
  Math.abs(levelStarts[0].y - 811.7662145499385) < 1e-9 && Math.abs(levelStarts[1].y - 811.7662145499385) < 1e-9 && Math.abs(levelStarts[0].y + levelStarts[0].height - 0.88 * 1280) < 1e-9 ? 1 : 0, 1)
const biggerLevel1 = smaller()
check('with the usual size of the plans ("Floor plan size" not moved) the ends are 20% apart: the fifth check still passes and states that',
  one(biggerLevel1, 'two-plans-level').ok === true && one(biggerLevel1, 'two-plans-level').note === 'Level 2 is drawn at 40% of the size of Level 1, so the two plans end 20% apart. That is normal. They start level, with 3% of the card between them.',
  one(biggerLevel1, 'two-plans-level').note)
check('   and the first check has nothing to say: by default Level 1 is only as wide as lets it start 2% below the house base line (at 54%), and Level 2 starts there with it, so all five checks pass without moving a slider',
  biggerLevel1.every((entry) => entry.ok === true), warningsOf(biggerLevel1))
// A wide Level 1 (4:1) and a Level 2 of 1.6:1 at 40%: Level 2 is then 40% / 1.6 = 25% as tall as Level 1 is for its width, the same
// as a 4:1 plan: both plans are as tall as each other, so they start level and end level.
const topsLevel = checks({ house: HOUSE, plans: [{ width: 4000, height: 1000 }, { width: 1600, height: 1000 }], logo: LOGO, plan2Scale: 0.4 }, INFO)
check('when the smaller Level 2 is as tall as Level 1 (a 4:1 plan and a 1.6:1 plan at 40%), both plans start and end level: "Level 2 is drawn at 40% of the size of Level 1. The two floor plans start level and end level, with 3% of the card between them."',
  one(topsLevel, 'two-plans-level').ok === true && one(topsLevel, 'two-plans-level').note === 'Level 2 is drawn at 40% of the size of Level 1. The two floor plans start level and end level, with 3% of the card between them.',
  one(topsLevel, 'two-plans-level').note)
// A 3:1 Level 1 and a tall Level 2 (165 x 175 px) at 40%: Level 2 is then the taller plan (341 px against 268 px). It ends at 88%, as
// the taller plan always does, and Level 1 ends at 82.3% of the card, so the ends lie 6% apart; both start at 61.3% of the card.
const tallerLevel2 = checks({ house: HOUSE, plans: [STACK_PLANS[0], TALL_PLANS[0]], logo: LOGO, plan2Scale: 0.4 }, INFO)
check('when Level 2 is the taller plan (a 3:1 Level 1 and a tall Level 2 at 40%) the check passes in the same words: the ends are 6% apart and both plans start level',
  one(tallerLevel2, 'two-plans-level').ok === true && one(tallerLevel2, 'two-plans-level').note === 'Level 2 is drawn at 40% of the size of Level 1, so the two plans end 6% apart. That is normal. They start level, with 3% of the card between them.',
  one(tallerLevel2, 'two-plans-level').note)
check('   and all five checks pass there too: the plans start at 61%, 9% below the house base line', tallerLevel2.every((entry) => entry.ok === true), warningsOf(tallerLevel2))
const otherSize = smaller({ plan2Scale: 0.25, planWidth: 0.5 })
check('at another size of Level 2 (25%) the note gives that size',
  one(otherSize, 'two-plans-level').note.startsWith('Level 2 is drawn at 25% of the size of Level 1, so the two plans end ') && one(otherSize, 'two-plans-level').note.endsWith(' apart. That is normal. They start level, with 3% of the card between them.'), one(otherSize, 'two-plans-level').note)

console.log('   What the fifth check warns about with a smaller Level 2 (layouts made by hand: the page always lines up the tops of the plans)')
const movedDown = computeLayout(finished({ plan2Scale: 0.4, planWidth: 0.5 }))
movedDown.plans[1].y += 0.03 * movedDown.cardSize // Level 2 moved down by hand: its top edge lies 3% lower than that of Level 1
const movedResult = one(checkLayout(movedDown, INFO), 'two-plans-level')
check('two plans whose top edges lie 3% of the card apart are warned about, and only that check',
  movedResult.ok === false && movedResult.note === 'The two floor plans do not start level: their top edges lie 3% apart.' && failing(checkLayout(movedDown, INFO)).join() === 'two-plans-level', warningsOf(checkLayout(movedDown, INFO)))
const nearlyMoved = computeLayout(finished({ plan2Scale: 0.4, planWidth: 0.5 }))
nearlyMoved.plans[1].y += 0.005 * nearlyMoved.cardSize // 0.5% apart: within the 1%
check('top edges 0.5% of the card apart still count as starting level (the tolerance is 1%, PLAN_STARTS_TOLERANCE)',
  one(checkLayout(nearlyMoved, INFO), 'two-plans-level').ok === true && STARTS_TOLERANCE === 0.01 ? 1 : 0, 1)
const touchingSmall = computeLayout(finished({ plan2Scale: 0.4, planWidth: 0.5 }))
touchingSmall.plans[1].x = touchingSmall.plans[0].x + touchingSmall.plans[0].width // the right plan starts where the left one ends
const touchingResult = one(checkLayout(touchingSmall, INFO), 'two-plans-level')
check('two plans that touch (a layout made by hand) are warned about, as for plans of the same width',
  touchingResult.ok === false && touchingResult.note === 'The two floor plans touch or overlap. Make them smaller.', touchingResult.note)
const both = computeLayout(finished({ plan2Scale: 0.4, planWidth: 0.5 }))
both.plans[1].x = both.plans[0].x + both.plans[0].width
both.plans[1].y += 0.02 * both.cardSize
check('both at once: both warnings in one line',
  one(checkLayout(both, INFO), 'two-plans-level').note === 'The two floor plans do not start level: their top edges lie 2% apart. The two floor plans touch or overlap. Make them smaller.', one(checkLayout(both, INFO), 'two-plans-level').note)

console.log('   With "Level 2 on the left" (v1.2.13.31) the room between the plans is measured between whichever plan lies on the left')
const swappedSmall = checks(finished({ plan2Scale: 0.4, planWidth: 0.5, plan2Left: true }), INFO)
check('with Level 2 on the left the fifth check keeps the name for a smaller Level 2 and passes: the 3% between the plans is found to the left of Level 1 as well',
  one(swappedSmall, 'two-plans-level').name === SMALLER_NAME && one(swappedSmall, 'two-plans-level').ok === true
  && one(swappedSmall, 'two-plans-level').note === 'Level 2 is drawn at 40% of the size of Level 1, so the two plans end 16% apart. That is normal. They start level, with 3% of the card between them.',
  one(swappedSmall, 'two-plans-level').note)
check('   and all five checks pass', swappedSmall.every((entry) => entry.ok === true), warningsOf(swappedSmall))
const swappedTouching = computeLayout(finished({ plan2Scale: 0.4, planWidth: 0.5, plan2Left: true }))
swappedTouching.plans[1].x = swappedTouching.plans[0].x - swappedTouching.plans[1].width // Level 2, on the left, moved right by hand until it touches Level 1
check('two plans that touch are warned about there too (a layout made by hand)',
  one(checkLayout(swappedTouching, INFO), 'two-plans-level').ok === false && one(checkLayout(swappedTouching, INFO), 'two-plans-level').note === 'The two floor plans touch or overlap. Make them smaller.', one(checkLayout(swappedTouching, INFO), 'two-plans-level').note)
const swappedFull = checks(finished({ plan2Left: true }), INFO)
check('at 100 the usual fifth check measures the room the same way: with Level 2 on the left it passes in the usual words',
  one(swappedFull, 'two-plans-level').name === LEVEL_NAME && one(swappedFull, 'two-plans-level').ok === true && one(swappedFull, 'two-plans-level').note === 'The two floor plans start level, with 3% of the card between them.',
  `${one(swappedFull, 'two-plans-level').name}: ${one(swappedFull, 'two-plans-level').note}`)

console.log('   With Level 2 as large as Level 1 the check is exactly the one for two plans of the same width')
const fullSize = [checks(finished({ plan2Scale: 1 }), INFO), checks(finished({ plan2Scale: 100 }), INFO)]
check('with plan2Scale 1 and with 100 the fifth check has the name of the list', fullSize.every((result) => one(result, 'two-plans-level').name === LEVEL_NAME), String(fullSize.map((result) => one(result, 'two-plans-level').name)))
check('   and gives exactly the notes of a card without the setting', fullSize.every((result) => JSON.stringify(result.map((entry) => [entry.ok, entry.note])) === JSON.stringify(good.map((entry) => [entry.ok, entry.note]))))
const unevenScaled = checks({ house: HOUSE, plans: [WIDE_PLANS[0], TALL_PLANS[0]], logo: LOGO, plan2Scale: 1 }, INFO)
check('the usual warning about tops that lie far apart is given as before (two plans of very different heights, 23% apart)',
  one(unevenScaled, 'two-plans-level').ok === false && one(unevenScaled, 'two-plans-level').note === one(uneven, 'two-plans-level').note, one(unevenScaled, 'two-plans-level').note)
const olderLayout = computeLayout(finished({ plan2Scale: 0.4, planWidth: 0.5 }))
delete olderLayout.plan2Scale // a layout from a page before v1.2.13.30, which has no plan2Scale
// Its plans start level, so the usual check passes them as they are. With the tops apart (here Level 2 is moved down by hand, to where
// it lay while both plans ended at the same line) the usual check says so, as it did on those pages.
const olderLevel = checkLayout(olderLayout, INFO)
check('a layout without plan2Scale (from a page before v1.2.13.30) gets the usual check, which compares the tops: its plans start level, so it passes',
  one(olderLevel, 'two-plans-level').name === LEVEL_NAME && one(olderLevel, 'two-plans-level').ok === true && one(olderLevel, 'two-plans-level').note === 'The two floor plans start level, with 3% of the card between them.',
  `${one(olderLevel, 'two-plans-level').name}: ${one(olderLevel, 'two-plans-level').note}`)
olderLayout.plans[1].y = 0.88 * 1280 - olderLayout.plans[1].height
check('   and with the tops 16% apart it says so',
  one(checkLayout(olderLayout, INFO), 'two-plans-level').name === LEVEL_NAME && one(checkLayout(olderLayout, INFO), 'two-plans-level').ok === false && /start 16% apart because they have different heights\. That is normal\./.test(one(checkLayout(olderLayout, INFO), 'two-plans-level').note),
  one(checkLayout(olderLayout, INFO), 'two-plans-level').note)
check('with one plan there is no fifth check, whatever the size of Level 2',
  ids(checks({ house: HOUSE, plans: [WIDE_PLANS[0]], logo: LOGO, plan2Scale: 0.4 }, INFO)).join() === IDS.slice(0, 4).join())

console.log('   Stacked plans keep the check for stacked plans, whatever the size of Level 2')
const stackedSmall = stackedCard({ plan2Scale: 0.4 })
check('with "Level 2 size" at 40% and the plans stacked, the fifth check is the one for stacked plans, with its name',
  one(stackedSmall, 'two-plans-level').name === STACKED_NAME && one(stackedSmall, 'two-plans-level').name !== SMALLER_NAME, String(one(stackedSmall, 'two-plans-level').name))
check('   it passes and says the same as with plans of the same width: centred, 2% between them',
  one(stackedSmall, 'two-plans-level').ok === true && one(stackedSmall, 'two-plans-level').note === stackedNote, one(stackedSmall, 'two-plans-level').note)
check('   and all five checks pass: the stack still starts at 54% and ends at 88%', stackedSmall.every((entry) => entry.ok === true), warningsOf(stackedSmall))
check('   the plans are not the same width there: Level 2 is 40% as wide as Level 1 (340.28 px and 850.71 px)',
  (() => {
    const [first, second] = computeLayout({ house: HOUSE, plans: STACK_PLANS, logo: LOGO, planStack: true, plan2Scale: 0.4 }).plans
    return Math.abs(first.width - 850.7077) < 1e-4 && Math.abs(second.width - 340.2831) < 1e-4
  })() ? 1 : 0, 1)
const stackMovedSmall = stackedCard({ plan2Scale: 0.4, planShiftX: 0.1 })
check('the warnings of the stacked check are the same with a smaller Level 2: moved 10% to the right, the note no longer says the plans are in the middle',
  one(stackMovedSmall, 'two-plans-level').ok === true && one(stackMovedSmall, 'two-plans-level').note === 'The two stacked floor plans sit one above the other, with 2% of the card between them.', one(stackMovedSmall, 'two-plans-level').note)
const stackTouchSmall = computeLayout({ house: HOUSE, plans: STACK_PLANS, logo: LOGO, planStack: true, plan2Scale: 0.4 })
stackTouchSmall.plans[1].y = stackTouchSmall.plans[0].y + stackTouchSmall.plans[0].height + 0.01 * stackTouchSmall.cardSize
check('   and two stacked plans with 1% between them are warned about in the same words',
  one(checkLayout(stackTouchSmall, NOT_PLACED), 'two-plans-level').note === 'The two stacked floor plans touch or overlap.', one(checkLayout(stackTouchSmall, NOT_PLACED), 'two-plans-level').note)

console.log('   The same on the 720 px preview')
const smaller720 = checkLayout(computeLayout({ cardSize: 720, ...finished({ plan2Scale: 0.4, planWidth: 0.45 }) }), INFO)
check('the checks give the same answers as on the 1280 px card',
  JSON.stringify(smaller720.map((entry) => [entry.ok, entry.note])) === JSON.stringify(inProportion.map((entry) => [entry.ok, entry.note])), JSON.stringify(smaller720.map((entry) => entry.note)))

/* ---------- 10. "Floor plan spacing" and "Floor plans up/down" (v1.2.13.32): the fifth check with a moved offset or a smaller room ---------- */
// Michael, 2026-12-22: "can u also make a floorplan spacing slider sometimes nice to push away or get closer and an offset slider for up / down
// of both of them (one would go up other goes down) both default to 50% where it is now". Step 3 has two sliders for two floor plans, both at
// 50 until they are moved (layout.test.mjs, section 16; flow.test.mjs, section 27). The layout is given planOffset, how far Level 2 was moved
// up and Level 1 down, and says it back together with planGap, the room it left between the plans.
//   With "Floor plans up/down" moved (planOffset not 0) the tops of the plans are apart on purpose, and the fifth check is "Two floor plans
//   sit at the heights of 'Floor plans up/down'": the tops lie apart by what the layout makes of it (twice the offset, within 1% of the
//   card), and there is room between the plans.
//   "Floor plan spacing" may set less than the usual 3% of the card between the plans (2% stacked). A room under 2% is then no warning:
//   the check accepts the room the slider sets, and the plans must not overlap. The note says the room.
// With both sliders at 50 (planOffset 0 and planGap 0.03, or neither given) every check is exactly the one of v1.2.13.31: sections 1 to 9
// still give their notes to the letter, and the first part of this section compares a card with the usual values given as numbers with
// the same card without them. The first and the second check keep their rules; while "Floor plans up/down" has moved the plan a
// warning is about, the warning names that slider too. The numbers of the module are read from the module itself, so that this section also
// runs on a copy of the page from before v1.2.13.32 (there its checks fail, instead of the test stopping).
console.log('10. "Floor plan spacing" and "Floor plans up/down" (v1.2.13.32): the fifth check with a moved offset or a smaller room')
const MOVED_NAME = "Two floor plans sit at the heights of 'Floor plans up/down'"
const UP = "Move 'Floor plans up/down' towards 50, 'Floor plan height' down or make the plans smaller."
const UP_END = "Move 'Floor plans up/down' towards 50 or 'Floor plan height' up."
const DOWN_END = "Move 'Floor plans up/down' towards 50 or 'Floor plan height' down."
const TOLERANCE = qaModule.PLAN_STARTS_TOLERANCE
const asText = (results) => JSON.stringify(results.map((entry) => [entry.id, entry.name, entry.ok, entry.note, entry.hint === undefined]))

console.log('   With both sliders at 50 every check is exactly the one of v1.2.13.31')
const sameAsBefore = [
  ['two wide plans', finished()],
  ['two plans of very different heights', { house: HOUSE, plans: [WIDE_PLANS[0], TALL_PLANS[0]], logo: LOGO }],
  ['a smaller Level 2', finished({ plan2Scale: 0.4, planWidth: 0.45 })],
  ['Level 2 on the left', finished({ plan2Scale: 0.4, plan2Left: true })],
  ['plans moved 10% to the right', finished({ planShiftX: 0.1 })],
]
check('with planGap 0.03 and planOffset 0 given as numbers, five cards give exactly the checks of the same cards without the settings (names, passed or not, notes and extra lines)',
  sameAsBefore.every(([, settings]) => asText(checks({ ...settings, planGap: 0.03, planOffset: 0 }, INFO)) === asText(checks(settings, INFO))) ? 1 : 0, 1)
check('   and with both given as null, as a page without the settings sends them',
  sameAsBefore.every(([, settings]) => asText(checks({ ...settings, planGap: null, planOffset: null }, INFO)) === asText(checks(settings, INFO))) ? 1 : 0, 1)
const stackedUsual = { house: HOUSE, plans: STACK_PLANS, logo: LOGO, planStack: true }
check('   and a stacked card as well (with planGap 0.03, the layout leaves 2% between stacked plans)',
  asText(checkLayout(computeLayout({ ...stackedUsual, planGap: 0.03, planOffset: 0 }), NOT_PLACED)) === asText(checkLayout(computeLayout(stackedUsual), NOT_PLACED)) ? 1 : 0, 1)
const noNewSettings = computeLayout(finished({ planOffset: 0.03 }))
delete noNewSettings.planOffset // a layout from a page before v1.2.13.32, which has neither planOffset nor planGap
delete noNewSettings.planGap
check('a layout without planOffset and planGap (from a page before v1.2.13.32) gets the usual checks, whatever its boxes: here the usual fifth check says that the plans start 6% apart',
  one(checkLayout(noNewSettings, INFO), 'two-plans-level').name === LEVEL_NAME && one(checkLayout(noNewSettings, INFO), 'two-plans-level').ok === false
  && one(checkLayout(noNewSettings, INFO), 'two-plans-level').note === 'The two floor plans start 6% apart because they have different heights. That is normal.', one(checkLayout(noNewSettings, INFO), 'two-plans-level').note)

console.log('   "Floor plans up/down" moved: the fifth check is the one for the heights of the slider')
const OFFSET = 0.03 // the slider at 75: Level 2 up by 3% of the card, Level 1 down by 3%
const movedCard = (settings = {}, info = INFO) => checks(finished({ planOffset: OFFSET, ...settings }), info)
const moved = movedCard()
check('the card has the five checks, in the order of the list', JSON.stringify(ids(moved)) === JSON.stringify(IDS), JSON.stringify(ids(moved)))
check('the fifth check has its own name while the slider is moved: "Two floor plans sit at the heights of \'Floor plans up/down\'"', one(moved, 'two-plans-level').name === MOVED_NAME, String(one(moved, 'two-plans-level').name))
check('   and not the names of v1.2.13.31', one(moved, 'two-plans-level').name !== LEVEL_NAME && one(moved, 'two-plans-level').name !== SMALLER_NAME)
check('it passes, although the tops of the plans lie 6% apart, and says what the slider did: "\'Floor plans up/down\' moves Level 2 up by 3% of the card and Level 1 down by as much. Their top edges lie 6% apart, with 3% of the card between them."',
  one(moved, 'two-plans-level').ok === true && one(moved, 'two-plans-level').note === "'Floor plans up/down' moves Level 2 up by 3% of the card and Level 1 down by as much. Their top edges lie 6% apart, with 3% of the card between them.",
  one(moved, 'two-plans-level').note)
check('all five checks pass on this card (Level 2 starts 9% below the house base line, Level 1 ends at 91%, within 84% to 92%)', moved.every((entry) => entry.ok === true), warningsOf(moved))
check('   the first check reads the top of the plan that lies highest, Level 2 here, and the second check the end of the plan that lies lowest, Level 1',
  one(moved, 'plans-below-house').note === 'The floor plans start at 61% of the card, 9% below the house base line at 52%.' && one(moved, 'plans-end-and-logo').note === 'The floor plans end at 91% of the card and stay clear of the logo.',
  `${one(moved, 'plans-below-house').note} | ${one(moved, 'plans-end-and-logo').note}`)
const movedBelow = checks(finished({ planOffset: -OFFSET }), INFO) // the slider at 25: the other way round
check('below 50 the plans move the other way round, and the note says so: "\'Floor plans up/down\' moves Level 2 down by 3% of the card and Level 1 up by as much. Their top edges lie 6% apart, with 3% of the card between them."',
  one(movedBelow, 'two-plans-level').name === MOVED_NAME && one(movedBelow, 'two-plans-level').ok === true && one(movedBelow, 'two-plans-level').note === "'Floor plans up/down' moves Level 2 down by 3% of the card and Level 1 up by as much. Their top edges lie 6% apart, with 3% of the card between them.",
  one(movedBelow, 'two-plans-level').note)
const movedSmall = checks(finished({ plan2Scale: 0.65, planOffset: OFFSET }), INFO) // the card Michael chose (layout.test.mjs, section 15)
check('with a smaller Level 2 the check keeps the name for the moved slider, passes, and also says how large Level 2 is drawn',
  one(movedSmall, 'two-plans-level').name === MOVED_NAME && one(movedSmall, 'two-plans-level').ok === true
  && one(movedSmall, 'two-plans-level').note === "'Floor plans up/down' moves Level 2 up by 3% of the card and Level 1 down by as much. Level 2 is drawn at 65% of the size of Level 1. Their top edges lie 6% apart, with 3% of the card between them.",
  one(movedSmall, 'two-plans-level').note)
const movedUneven = checks({ house: HOUSE, plans: [WIDE_PLANS[0], TALL_PLANS[0]], logo: LOGO, planOffset: OFFSET }, INFO)
check('two plans of the same width and different heights start apart even without the slider; the note says so, as the usual check does: "Their top edges lie 29% apart (the plans have different heights), with 3% of the card between them."',
  one(movedUneven, 'two-plans-level').ok === true && one(movedUneven, 'two-plans-level').note === "'Floor plans up/down' moves Level 2 up by 3% of the card and Level 1 down by as much. Their top edges lie 29% apart (the plans have different heights), with 3% of the card between them.",
  one(movedUneven, 'two-plans-level').note)
const movedLeft = checks(finished({ planOffset: OFFSET, plan2Left: true }), INFO)
check('with "Level 2 on the left" the check passes in the same words: Level 2 is moved up wherever it lies',
  one(movedLeft, 'two-plans-level').ok === true && one(movedLeft, 'two-plans-level').note === one(moved, 'two-plans-level').note, one(movedLeft, 'two-plans-level').note)
const moved720 = checkLayout(computeLayout({ cardSize: 720, ...finished({ planOffset: OFFSET }) }), INFO)
check('on the 720 px preview the checks give the same answers as on the 1280 px card', asText(moved720) === asText(moved), JSON.stringify(moved720.map((entry) => entry.note)))

console.log('   What the fifth check warns about with a moved slider (layouts made by hand: the page always moves both plans by the same amount)')
const byHand = (change) => {
  const layout = computeLayout(finished({ planOffset: OFFSET }))
  change(layout)
  return checkLayout(layout, INFO)
}
const closer = byHand((layout) => { layout.plans[1].y += 0.03 * layout.cardSize }) // Level 2 moved down by hand: the tops lie 3% apart
check('tops 3% apart where the slider sets 6%: the check fails, and only that check',
  one(closer, 'two-plans-level').ok === false && one(closer, 'two-plans-level').note === "The two floor plans do not sit at the heights of 'Floor plans up/down': their top edges lie 3% apart instead of 6%." && failing(closer).join() === 'two-plans-level',
  warningsOf(closer))
check('tops 0.5% of the card from the set distance still pass (the room allowed is 1%, PLAN_STARTS_TOLERANCE)', one(byHand((layout) => { layout.plans[1].y += 0.005 * layout.cardSize }), 'two-plans-level').ok === true && TOLERANCE === 0.01 ? 1 : 0, 1)
check('   1.5% from it is a warning', one(byHand((layout) => { layout.plans[1].y -= 0.015 * layout.cardSize }), 'two-plans-level').ok === false && one(byHand((layout) => { layout.plans[1].y -= 0.015 * layout.cardSize }), 'two-plans-level').note === "The two floor plans do not sit at the heights of 'Floor plans up/down': their top edges lie 8% apart instead of 6%.")
const swappedHeights = byHand((layout) => { layout.plans[0].y -= 0.06 * layout.cardSize }) // Level 1 moved up by hand, over Level 2's place
check('the plans moved the other way round than the slider says are warned about too: their tops lie 0% apart instead of 6%',
  one(swappedHeights, 'two-plans-level').ok === false && one(swappedHeights, 'two-plans-level').note === "The two floor plans do not sit at the heights of 'Floor plans up/down': their top edges lie 0% apart instead of 6%.", one(swappedHeights, 'two-plans-level').note)
const touchingMoved = byHand((layout) => { layout.plans[1].x = layout.plans[0].x + layout.plans[0].width })
check('two plans that touch while "Floor plan spacing" is at 50 are warned about, as before',
  one(touchingMoved, 'two-plans-level').ok === false && one(touchingMoved, 'two-plans-level').note === 'The two floor plans touch or overlap. Make them smaller.', one(touchingMoved, 'two-plans-level').note)
const bothWrong = byHand((layout) => {
  layout.plans[1].x = layout.plans[0].x + layout.plans[0].width
  layout.plans[1].y += 0.03 * layout.cardSize
})
check('both at once: both warnings in one line',
  one(bothWrong, 'two-plans-level').note === "The two floor plans do not sit at the heights of 'Floor plans up/down': their top edges lie 3% apart instead of 6%. The two floor plans touch or overlap. Make them smaller.", one(bothWrong, 'two-plans-level').note)

console.log('   "Floor plan spacing": a smaller room between the plans is no warning, and the note says the room')
const tight = checks(finished({ planGap: 0.015 }), INFO) // the slider at 25: 1.5% of the card
check('with 1.5% of the card between the plans the fifth check keeps its usual name and passes: the usual note says the room ("with 2% of the card between them", 1.5% rounded)',
  one(tight, 'two-plans-level').name === LEVEL_NAME && one(tight, 'two-plans-level').ok === true && one(tight, 'two-plans-level').note === 'The two floor plans start level, with 2% of the card between them.', one(tight, 'two-plans-level').note)
const touchingRoom = checks(finished({ planGap: 0 }), INFO) // the slider at 0: the plans touch
check('at 0 the plans touch, and that is no warning either: "The two floor plans start level, with 0% of the card between them."',
  one(touchingRoom, 'two-plans-level').ok === true && one(touchingRoom, 'two-plans-level').note === 'The two floor plans start level, with 0% of the card between them.', one(touchingRoom, 'two-plans-level').note)
check('   and all five checks pass', touchingRoom.every((entry) => entry.ok === true), warningsOf(touchingRoom))
const wideRoom = checks(finished({ planGap: 0.06 }), INFO)
check('a larger room (6%, the slider at 100) is said the same way: "with 6% of the card between them"', one(wideRoom, 'two-plans-level').note === 'The two floor plans start level, with 6% of the card between them.', one(wideRoom, 'two-plans-level').note)
const tightSmall = checks(finished({ planGap: 0, plan2Scale: 0.4, plan2Left: true }), INFO)
check('with a smaller Level 2 on the left and no room, the check for a smaller Level 2 passes and says the room',
  one(tightSmall, 'two-plans-level').name === SMALLER_NAME && one(tightSmall, 'two-plans-level').ok === true && one(tightSmall, 'two-plans-level').note === 'Level 2 is drawn at 40% of the size of Level 1, so the two plans end 20% apart. That is normal. They start level, with 0% of the card between them.',
  one(tightSmall, 'two-plans-level').note)
check('while "Floor plan spacing" is at 50 a room under 2% is still a warning, as before (a layout made by hand with 1.5%)',
  (() => {
    const layout = computeLayout(finished())
    layout.plans[1].x = layout.plans[0].x + layout.plans[0].width + 0.015 * layout.cardSize
    return one(checkLayout(layout, INFO), 'two-plans-level').ok === false && one(checkLayout(layout, INFO), 'two-plans-level').note === 'The two floor plans touch or overlap. Make them smaller.'
  })() ? 1 : 0, 1)
check('and the check accepts the room the slider sets, not less: with the slider at 25 (1.5%) a layout made by hand with 1% between the plans is warned about',
  (() => {
    const layout = computeLayout(finished({ planGap: 0.015 }))
    layout.plans[1].x = layout.plans[0].x + layout.plans[0].width + 0.01 * layout.cardSize
    return one(checkLayout(layout, INFO), 'two-plans-level').ok === false && one(checkLayout(layout, INFO), 'two-plans-level').note === 'The two floor plans touch or overlap. Make them smaller.'
  })() ? 1 : 0, 1)
check('   and one with the 1.5% the slider sets is not',
  (() => {
    const layout = computeLayout(finished({ planGap: 0.015 }))
    layout.plans[1].x = layout.plans[0].x + layout.plans[0].width + 0.015 * layout.cardSize
    return one(checkLayout(layout, INFO), 'two-plans-level').ok === true
  })() ? 1 : 0, 1)

console.log('   Stacked: the fifth stacked check accepts the room "Floor plan spacing" sets')
const stackedTouching = stackedCard({ planGap: 0 }, NOT_PLACED)
check('stacked with no room between the plans (the slider at 0): the fifth check keeps its name and passes, and says the room',
  one(stackedTouching, 'two-plans-level').name === STACKED_NAME && one(stackedTouching, 'two-plans-level').ok === true && one(stackedTouching, 'two-plans-level').note === 'The two stacked floor plans sit one above the other in the middle of the card, with 0% of the card between them.',
  one(stackedTouching, 'two-plans-level').note)
check('   and all five checks pass', stackedTouching.every((entry) => entry.ok === true), warningsOf(stackedTouching))
check('with more room (the slider at 100: 4% of the card between stacked plans) the note says 4%',
  one(stackedCard({ planGap: 0.06 }, NOT_PLACED), 'two-plans-level').note === 'The two stacked floor plans sit one above the other in the middle of the card, with 4% of the card between them.', one(stackedCard({ planGap: 0.06 }, NOT_PLACED), 'two-plans-level').note)
check('two stacked plans that overlap are warned about, with the usual words',
  (() => {
    const layout = computeLayout({ ...stackedUsual, planGap: 0 })
    layout.plans[1].y = layout.plans[0].y + layout.plans[0].height - 5
    return one(checkLayout(layout, NOT_PLACED), 'two-plans-level').ok === false && one(checkLayout(layout, NOT_PLACED), 'two-plans-level').note === 'The two stacked floor plans touch or overlap.'
  })() ? 1 : 0, 1)
check('with the slider at 25 (1% between stacked plans) a layout made by hand with 0.5% is warned about, and the 1% the slider sets is not',
  (() => {
    const made = (room) => {
      const layout = computeLayout({ ...stackedUsual, planGap: 0.015 })
      layout.plans[1].y = layout.plans[0].y + layout.plans[0].height + room * layout.cardSize
      return one(checkLayout(layout, NOT_PLACED), 'two-plans-level').ok
    }
    return made(0.005) === false && made(0.01) === true
  })() ? 1 : 0, 1)
check('while "Floor plan spacing" is at 50, 1% between stacked plans is still a warning, as before (section 8)',
  stackTouchResult.ok === false && stackTouchResult.note === 'The two stacked floor plans touch or overlap.')
check('"Floor plans up/down" does nothing while the plans are stacked: given as moved, the stacked card gets exactly the checks of the usual stacked card',
  asText(stackedCard({ planOffset: OFFSET }, NOT_PLACED)) === asText(stackedCard({}, NOT_PLACED)) && one(stackedCard({ planOffset: OFFSET }, NOT_PLACED), 'two-plans-level').name === STACKED_NAME ? 1 : 0, 1)

console.log('   A gap within half a pixel of its least room counts as kept (v1.2.13.33): the Spacing numbers and the checks agree')
const barelyKept = computeLayout({ house: HOUSE, plans: [{ width: 1393, height: 1011 }, { width: 843, height: 578 }], logo: LOGO, plan2Scale: 0.65, plan2Left: true }) // Michael's Palisades card with nothing moved
const barelyKeptChecks = checkLayout(barelyKept, { ...INFO, houseBase: null, houseBaseGuess: 0.52 })
check('on the Palisades card with both sliders at 50 the plans start a few hundredths of a pixel above the line of 2%: no warning, as on no other card of his',
  one(barelyKeptChecks, 'plans-below-house').ok === true && computeSpacing(barelyKept, { ...INFO, houseBase: null }).tooTight.length === 0, one(barelyKeptChecks, 'plans-below-house').note)
console.log('   The first and the second check keep their rules and name "Floor plans up/down" when it moved the plan the warning is about')
const startedTooHigh = checks(finished({ plan2Scale: 0.4, planOffset: 0.06 }), INFO) // Level 2, the smaller plan, moved up 6%: it starts above the base line
check('Level 2 moved up above the house base line: the first check fails and names the slider to move back',
  one(startedTooHigh, 'plans-below-house').ok === false && one(startedTooHigh, 'plans-below-house').note === "The floor plans start at 48% of the card, above the house base line at 52%. Move 'Floor plans up/down' towards 50, 'Floor plan height' down or make the plans smaller.",
  one(startedTooHigh, 'plans-below-house').note)
const tooClose = checks(finished({ planOffset: 0.06, planBottom: 0.83 }), INFO) // Level 2 starts 1% below the line (a shortfall within half a pixel of the least room would pass, v1.2.13.33)
check('with too little room the warning names the slider in the same way: "The floor plans start at 53% of the card, only 1% below the house base line at 52%. Move \'Floor plans up/down\' towards 50, \'Floor plan height\' down or make the plans smaller."',
  one(tooClose, 'plans-below-house').ok === false && one(tooClose, 'plans-below-house').note === "The floor plans start at 53% of the card, only 1% below the house base line at 52%. Move 'Floor plans up/down' towards 50, 'Floor plan height' down or make the plans smaller.",
  one(tooClose, 'plans-below-house').note)
const tooLowMoved = checks(finished({ planOffset: 0.06, planBottom: 0.97 }), INFO) // Level 1, moved down 6%, ends at 103% of the card
check('Level 1 moved down below 92%: the second check fails, names the slider, and says that a plan comes too close to the logo',
  one(tooLowMoved, 'plans-end-and-logo').ok === false && one(tooLowMoved, 'plans-end-and-logo').note === "The floor plans end at 103%. The rule is 88%. Move 'Floor plans up/down' towards 50 or 'Floor plan height' up. A floor plan comes too close to the logo.",
  one(tooLowMoved, 'plans-end-and-logo').note)
const logoMoved = checks(finished({ planOffset: 0.06 }), INFO) // Level 1 ends at 94%: past 92%, and too close to the logo
check('   with the plans ending at 94% the same two warnings', one(logoMoved, 'plans-end-and-logo').note === "The floor plans end at 94%. The rule is 88%. Move 'Floor plans up/down' towards 50 or 'Floor plan height' up. A floor plan comes too close to the logo.", one(logoMoved, 'plans-end-and-logo').note)
const tooHighEnd = checks(finished({ plan2Scale: 0.4, planOffset: -0.06, planBottom: 0.84 }), INFO) // Level 1, moved up 6%, ends at 78%
check('a plan moved up so that the plans end above 84%: the second check fails and names the slider with the other direction: "The floor plans end at 78%. The rule is 88%. Move \'Floor plans up/down\' towards 50 or \'Floor plan height\' down."',
  one(tooHighEnd, 'plans-end-and-logo').ok === false && one(tooHighEnd, 'plans-end-and-logo').note === "The floor plans end at 78%. The rule is 88%. Move 'Floor plans up/down' towards 50 or 'Floor plan height' down.",
  one(tooHighEnd, 'plans-end-and-logo').note)
const notTheCause = checks({ house: HOUSE, plans: [TALL_PLANS[0], WIDE_PLANS[0]], logo: LOGO, planOffset: OFFSET }, INFO) // the tall Level 1 lies above the line, and was moved down
check('when the slider did not cause the warning it is not named: a tall Level 1 that lies above the house base line although the slider moved it down gets the usual advice',
  one(notTheCause, 'plans-below-house').ok === false && one(notTheCause, 'plans-below-house').note === "The floor plans start at 44% of the card, above the house base line at 52%. Move 'Floor plan height' down or make the plans smaller.",
  one(notTheCause, 'plans-below-house').note)
check('   the same for the second check: a plan that ends too low although the slider moved it up gets the usual advice alone. (A tall Level 2 at 40% is the taller plan and ends lowest; with the slider at 60 it is moved up 1.2%, and still ends at 96%.)',
  (() => {
    const results = checks({ house: HOUSE, plans: [STACK_PLANS[0], TALL_PLANS[0]], logo: LOGO, plan2Scale: 0.4, planOffset: 0.012, planBottom: 0.97 }, INFO)
    return one(results, 'plans-end-and-logo').ok === false && one(results, 'plans-end-and-logo').note === "The floor plans end at 96%. The rule is 88%. Move 'Floor plan height' up."
  })() ? 1 : 0, 1)
const allPass = moved.every((entry) => entry.ok)
check('when nothing is wrong the first and the second check say what they found, without naming any slider (the card with the slider at 75 passes all five)',
  allPass && !moved.slice(0, 2).some((entry) => /Floor plans up\/down/.test(entry.note)) ? 1 : 0, 1)
console.log('   An overlap made by "Floor plan spacing" (below 25) is not a warning; an overlap nobody asked for still is (Michael, 2026-12-22: "0 would be like 50% overlap")')
const overlapped = checkLayout(computeLayout({ ...finished({ planGap: -0.1 }) }), INFO)
check('with a negative room the plans overlap and the fifth check passes, saying the overlap',
  one(overlapped, 'two-plans-level').ok === true && /start (about )?level, overlapping by 10% of the card, as 'Floor plan spacing' says\.$/.test(one(overlapped, 'two-plans-level').note), one(overlapped, 'two-plans-level').note)
check('   and no other check has anything to say', overlapped.every((entry) => entry.ok === true), warningsOf(overlapped))
const tooMuch = computeLayout({ ...finished({ planGap: -0.1 }) })
tooMuch.plans = tooMuch.plans.map((box, index) => (index === 1 ? { ...box, x: box.x - 0.1 * 1280 } : box)) // a tenth of the card more overlap than the slider set
const tooMuchChecks = checkLayout(tooMuch, INFO)
check('plans that overlap further than the slider says get a warning that names the slider',
  one(tooMuchChecks, 'two-plans-level').ok === false && one(tooMuchChecks, 'two-plans-level').note === "The two floor plans overlap more than 'Floor plan spacing' says.", one(tooMuchChecks, 'two-plans-level').note)
const stackedOverlap = stackedCard({ planGap: -0.04 }, NOT_PLACED)
check('the same with stacked plans: a room of minus 4% passes and is said',
  one(stackedOverlap, 'two-plans-level').ok === true && /overlapping by 4% of the card, as 'Floor plan spacing' says\.$/.test(one(stackedOverlap, 'two-plans-level').note), one(stackedOverlap, 'two-plans-level').note)
console.log('')
console.log(failures === 0 ? `Every layout check passed (${passes} checks).` : `${failures} layout check(s) failed (see WRONG above).`)
process.exit(failures === 0 ? 0 : 1)
