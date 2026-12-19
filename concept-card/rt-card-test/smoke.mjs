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

console.log('1. The page as it opens, with nothing sent to it')
const plain = draw('/concept-card')
for (const text of [
  
  'House picture', 'Drop a house picture here', 'Choose image',
  'Floor plans', 'Drop a plan sheet here', 'Add a Level 2 plan',
  'Card', 'Download PNG 1280', 'Download PNG 2048', 'Floor plan size', 'Floor plan height', '46%', '91%',
  'type="file"', 'accept="image/png,image/jpeg,image/webp"', 'width="720" height="720"',
]) look(plain, text, true)
// React writes "Level <!-- -->2" for the level numbers, so the texts are searched without the numbers
for (const text of ['Extend the bottom with AI', 'House zoom', 'House height', 'Remove Level', 'Floor plan found', 'Background removed',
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
