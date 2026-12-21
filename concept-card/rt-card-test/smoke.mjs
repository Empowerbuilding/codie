// First-render check for the Concept Card page, run on the server without a browser.
//
//   node smoke.mjs
//
// The page is compiled by build_page.mjs, drawn once with React's server renderer
// and the HTML is searched for the expected texts.
// The link "node_modules" in this folder points at the one of the repo (run.sh makes it).
// This catches mistakes in the first drawing of the page. Clicks, sliders, the
// canvas and the Web Worker need a real browser and are not covered here.
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { buildPage, BUILD } from './build_page.mjs'

const ConceptCard = await buildPage()

let failures = 0
function look(html, text, shouldBeThere) {
  const there = html.includes(text)
  if (there !== shouldBeThere) failures++
  console.log(`  ${there === shouldBeThere ? 'ok      ' : 'WRONG   '}  ${shouldBeThere ? 'found    ' : 'not shown'}  ${JSON.stringify(text)}`)
}

function draw(address) {
  return renderToString(createElement(MemoryRouter, { initialEntries: [address] }, createElement(ConceptCard)))
}

/** Look for one range slider by its id and check that every attribute given here is on its tag. */
function sliderAttributes(html, id, attributes) {
  const start = html.indexOf(`<input id="${id}"`)
  const tag = start < 0 ? '' : html.slice(start, html.indexOf('/>', start))
  const wanted = Object.entries(attributes).map(([name, value]) => `${name}="${value}"`)
  const missing = wanted.filter((attribute) => !tag.includes(attribute))
  if (start < 0 || missing.length) failures++
  console.log(`  ${start >= 0 && missing.length === 0 ? 'ok      ' : 'WRONG   '}  found    slider "${id}": ${wanted.join(' ')}${start < 0 ? '   (the slider was not found)' : missing.length ? `   (not on the tag: ${missing.join(' ')})` : ''}`)
}

console.log('1. The page as it opens, with nothing sent to it')
const plain = draw('/concept-card')
for (const text of [
  
  'House picture', 'Drop a house picture here', 'Choose image',
  'Floor plans', 'Drop a plan sheet here', 'Add a Level 2 plan',
  'Card', 'Download PNG 1280', 'Download PNG 2048', '💾 Save to Library', 'Floor plan size', 'Floor plan height', '55%', '88%',
  'Positioning', 'Floor plans left/right', 'centered', // the Positioning group of Step 3
  'Title left/right', 'Title up/down', // the two title sliders at the end of the Positioning group
  'type="file"', 'accept="image/png,image/jpeg,image/webp"', 'width="720" height="720"',
]) look(plain, text, true)
// The three buttons for the place of the title (v1.2.13.26): Left, Center and Right, with Left on
look(plain, '<div class="cc-segmented" role="group" aria-labelledby="cc-title-align-name"><button type="button" class="is-on" aria-pressed="true">Left</button><button type="button" class="" aria-pressed="false">Center</button><button type="button" class="" aria-pressed="false">Right</button></div>', true)
// The two title sliders: the value shown at their usual value, and how far each one goes. Since v1.2.13.26 the title's sideways
// shift reads "no shift" at 0 (the title sits at the left, the middle or the right by the three buttons above).
look(plain, '<label for="cc-slider-title-left/right">Title left/right</label><span class="cc-slider-value">no shift</span>', true)
sliderAttributes(plain, 'cc-slider-title-left/right', { type: 'range', min: '-10', max: '20', step: '1', value: '0' })
// The usual value of "Title up/down" is 3 (3% of the card down: the capital letters of the title then start 7.4% below the top edge;
// Michael, 2026-12-21: "i would default the title to 2-3% down"). The page says "normal" at that value, and the slider sits at 3.
look(plain, '<label for="cc-slider-title-up/down">Title up/down</label><span class="cc-slider-value">normal</span>', true)
sliderAttributes(plain, 'cc-slider-title-up/down', { type: 'range', min: '-2', max: '15', step: '1', value: '3' })
// The "Dark and glow" group comes after the Positioning group. Its four sliders are always shown, like the floor plan sliders.
look(plain, '<h4 class="cc-sub-title">Dark and glow</h4>', true)
for (const text of ['Glow size', 'Glow strength', 'Dark starts at', 'Darkness']) look(plain, `<label for="cc-slider-${text.toLowerCase().replace(/\s+/g, '-')}">${text}</label>`, true)
// The floor plan size slider goes from 30 to 85 since v1.2.13.7. Since v1.2.13.26 the usual glow is 19 px (Michael,
// 2026-12-21: "the glow size u put in should be around 15 to 20 px"; it was 34 px).
sliderAttributes(plain, 'cc-slider-floor-plan-size', { type: 'range', min: '30', max: '85', step: '1', value: '55' })
look(plain, '<label for="cc-slider-glow-size">Glow size</label><span class="cc-slider-value">19 px</span>', true)
sliderAttributes(plain, 'cc-slider-glow-size', { type: 'range', min: '0', max: '60', step: '1', value: '19' })
look(plain, '<label for="cc-slider-glow-strength">Glow strength</label><span class="cc-slider-value">100%</span>', true)
sliderAttributes(plain, 'cc-slider-glow-strength', { type: 'range', min: '0', max: '200', step: '10', value: '100' })
// The dark fade begins at 40% of the card, a fixed number (as before v1.2.13.26; Michael, 2026-12-21: "keep dark default what u have is
// good": it does not follow the house base line). The bottom of the card is 75% dark (it was 97%).
look(plain, '<label for="cc-slider-dark-starts-at">Dark starts at</label><span class="cc-slider-value">40%</span>', true)
sliderAttributes(plain, 'cc-slider-dark-starts-at', { type: 'range', min: '20', max: '60', step: '1', value: '40' })
look(plain, '<label for="cc-slider-darkness">Darkness</label><span class="cc-slider-value">75%</span>', true)
sliderAttributes(plain, 'cc-slider-darkness', { type: 'range', min: '50', max: '100', step: '1', value: '75' })
// While the zoom follows the roof there is no button to put it back to following (it comes once its slider was moved).
// The start of the dark fade no longer follows the house base line, so its button is never on the page.
for (const text of ['Fit the house', 'Follow the house base line']) look(plain, text, false)
// Since v1.2.13.27 the page has "Start a new card" at the top, next to the intro text. It asks first; the question is
// not on the page until the button is pressed. No AI step was used, so no line of AI steps is shown.
look(plain, 'Start a new card', true)
look(plain, 'Start a new card?', false)
look(plain, 'AI steps used', false)
// The card controls, from the title to the buttons, hold the two slider groups in this order: Positioning, then Dark and glow,
// then the download buttons. Since v1.2.13.26 the Spacing block is not among them: it sits under the card preview (see below).
const controls = plain.slice(plain.indexOf('class="cc-card-controls"'), plain.indexOf('class="cc-buttons"'))
const groupTitles = [...controls.matchAll(/<h4 class="cc-sub-title">([^<]+)<\/h4>/g)].map((match) => match[1])
const groupsRight = JSON.stringify(groupTitles) === JSON.stringify(['Positioning', 'Dark and glow'])
if (!groupsRight) failures++
console.log(`  ${groupsRight ? 'ok      ' : 'WRONG   '}  the card controls show two groups in this order: Positioning, Dark and glow${groupsRight ? '' : `   (found ${JSON.stringify(groupTitles)})`}`)
// The Spacing block (the three gaps, the "House base" control and its note) is the first thing under the card preview, above the
// layout check, so that "House base" is at hand without scrolling for it (Michael, 2026-12-21)
const column = plain.slice(plain.indexOf('class="cc-card-column"'), plain.indexOf('class="cc-card-controls"'))
const stageAt = column.indexOf('class="cc-card-stage"')
const spacingAt = column.indexOf('class="cc-spacing"')
const checkAt = column.indexOf('class="cc-layout-check"')
const spacingFirst = stageAt >= 0 && spacingAt > stageAt && checkAt > spacingAt && !controls.includes('class="cc-spacing"')
if (!spacingFirst) failures++
console.log(`  ${spacingFirst ? 'ok      ' : 'WRONG   '}  under the card preview come, in this order: the Spacing block (with "House base"), then the layout check; the controls hold no Spacing block`)
look(plain, '<h4 class="cc-sub-title">Spacing</h4>', true)
const controlSliders = [...controls.matchAll(/<label for="(cc-slider-[^"]+)">/g)].map((match) => match[1])
const orderRight = JSON.stringify(controlSliders) === JSON.stringify([
  'cc-slider-floor-plan-size', 'cc-slider-floor-plan-height', 'cc-slider-floor-plans-left/right', 'cc-slider-title-left/right', 'cc-slider-title-up/down',
  'cc-slider-glow-size', 'cc-slider-glow-strength', 'cc-slider-dark-starts-at', 'cc-slider-darkness', // the house sliders are shown only once a picture is loaded
])
if (!orderRight) failures++
console.log(`  ${orderRight ? 'ok      ' : 'WRONG   '}  the nine sliders always shown come in this order: the five of Positioning, then the four of Dark and glow${orderRight ? '' : `   (found ${JSON.stringify(controlSliders)})`}`)
// React writes "Level <!-- -->2" for the level numbers, so the texts are searched without the numbers
// The house sliders are part of the Positioning group, but they are shown only once a house picture is loaded
for (const text of ['Extend the bottom with AI', 'House zoom', 'House height', 'House left/right', 'Remove Level', 'Floor plan found', 'Background removed',
  'Download transparent PNG', 'Adjust', 'Working...', 'role="alert"']) look(plain, text, false)
const blocks1 = plain.split('class="cc-plan-title"').length - 1
if (blocks1 !== 1) failures++
console.log(`  ${blocks1 === 1 ? 'ok      ' : 'WRONG   '}  one plan block (Level 1) is shown`)

console.log('2. The page when another tool sends a title and a second plan sheet')
const sent = draw('/concept-card?hero=https%3A%2F%2Fexample.com%2Fhouse.jpg&plan1=https%3A%2F%2Fexample.com%2Flevel1.png&plan2=https%3A%2F%2Fexample.com%2Flevel2.png&title=The%20Spur')
for (const text of ['value="The Spur"', 'cc-plan-title', 'House picture']) look(sent, text, true)
// Since v1.2.13.27 every floor plan has a "Remove" button (it was "Remove Level 2", for Level 2 only). Like the "Remove" of
// the house picture it is shown only once a plan is loaded, and no plan is loaded in a first drawing: the page test covers it.
for (const text of ['Remove Level', '>Remove<']) look(sent, text, false)
// Since v1.2.13.28 Step 3 has a check mark "Stack the floor plans". It is shown only while two floor plans are loaded, and no
// plan is loaded in a first drawing (the plans sent in the address are cut out after it): the page test shows the box (flow.test.mjs).
for (const html of [plain, sent]) look(html, 'Stack the floor plans', false)
look(sent, 'Add a Level 2 plan', false)
const blocks2 = sent.split('class="cc-plan-title"').length - 1
if (blocks2 !== 2) failures++
console.log(`  ${blocks2 === 2 ? 'ok      ' : 'WRONG   '}  two plan blocks (Level 1 and Level 2) are shown`)

console.log('')
console.log(`html length ${plain.length}`)
console.log(failures === 0 ? 'The first drawing of the page is as expected.' : `${failures} text(s) not as expected (see WRONG above).`)
process.exit(failures === 0 ? 0 : 1)
