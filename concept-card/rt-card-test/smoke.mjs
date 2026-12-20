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
  'Card', 'Download PNG 1280', 'Download PNG 2048', '💾 Save to Library', 'Floor plan size', 'Floor plan height', '70%', '88%',
  'Positioning', 'Floor plans left/right', 'centered', // the Positioning group of Step 3
  'Title left/right', 'Title up/down', // the two title sliders at the end of the Positioning group
  'type="file"', 'accept="image/png,image/jpeg,image/webp"', 'width="720" height="720"',
]) look(plain, text, true)
// The two title sliders: the value shown at 0, and how far each one goes
look(plain, '<label for="cc-slider-title-left/right">Title left/right</label><span class="cc-slider-value">centered</span>', true)
sliderAttributes(plain, 'cc-slider-title-left/right', { type: 'range', min: '-10', max: '20', step: '1', value: '0' })
look(plain, '<label for="cc-slider-title-up/down">Title up/down</label><span class="cc-slider-value">normal</span>', true)
sliderAttributes(plain, 'cc-slider-title-up/down', { type: 'range', min: '-2', max: '15', step: '1', value: '0' })
// The "Dark and glow" group comes after the Positioning group. Its four sliders are always shown, like the floor plan sliders.
look(plain, '<h4 class="cc-sub-title">Dark and glow</h4>', true)
for (const text of ['Glow size', 'Glow strength', 'Dark starts at', 'Darkness']) look(plain, `<label for="cc-slider-${text.toLowerCase().replace(/\s+/g, '-')}">${text}</label>`, true)
// The floor plan size slider goes from 30 to 85 since v1.2.13.7, and the usual glow is 34 px (it was 19 px)
sliderAttributes(plain, 'cc-slider-floor-plan-size', { type: 'range', min: '30', max: '85', step: '1', value: '70' })
look(plain, '<label for="cc-slider-glow-size">Glow size</label><span class="cc-slider-value">34 px</span>', true)
sliderAttributes(plain, 'cc-slider-glow-size', { type: 'range', min: '0', max: '60', step: '1', value: '34' })
look(plain, '<label for="cc-slider-glow-strength">Glow strength</label><span class="cc-slider-value">100%</span>', true)
sliderAttributes(plain, 'cc-slider-glow-strength', { type: 'range', min: '0', max: '200', step: '10', value: '100' })
look(plain, '<label for="cc-slider-dark-starts-at">Dark starts at</label><span class="cc-slider-value">40%</span>', true)
sliderAttributes(plain, 'cc-slider-dark-starts-at', { type: 'range', min: '20', max: '60', step: '1', value: '40' })
look(plain, '<label for="cc-slider-darkness">Darkness</label><span class="cc-slider-value">97%</span>', true)
sliderAttributes(plain, 'cc-slider-darkness', { type: 'range', min: '50', max: '100', step: '1', value: '97' })
// The card controls, from the preview to the buttons, hold the groups in this order: Positioning, then Dark and glow, then Spacing
// (its house-base control is not one of the CardSlider sliders), then the download buttons
const controls = plain.slice(plain.indexOf('class="cc-card-controls"'), plain.indexOf('class="cc-buttons"'))
const groupTitles = [...controls.matchAll(/<h4 class="cc-sub-title">([^<]+)<\/h4>/g)].map((match) => match[1])
const groupsRight = JSON.stringify(groupTitles) === JSON.stringify(['Positioning', 'Dark and glow', 'Spacing'])
if (!groupsRight) failures++
console.log(`  ${groupsRight ? 'ok      ' : 'WRONG   '}  the card controls show three groups in this order: Positioning, Dark and glow, Spacing${groupsRight ? '' : `   (found ${JSON.stringify(groupTitles)})`}`)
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
for (const text of ['value="The Spur"', 'cc-plan-title', 'Remove Level', 'House picture']) look(sent, text, true)
look(sent, 'Add a Level 2 plan', false)
const blocks2 = sent.split('class="cc-plan-title"').length - 1
if (blocks2 !== 2) failures++
console.log(`  ${blocks2 === 2 ? 'ok      ' : 'WRONG   '}  two plan blocks (Level 1 and Level 2) are shown`)

console.log('')
console.log(`html length ${plain.length}`)
console.log(failures === 0 ? 'The first drawing of the page is as expected.' : `${failures} text(s) not as expected (see WRONG above).`)
process.exit(failures === 0 ? 0 : 1)
