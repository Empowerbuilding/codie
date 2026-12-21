// The Library's "🎴 Concept Card ↻" button: it opens the Concept Card page with the picture of the render as the
// house picture (Michael, 2026-12-21: "load to generator to concept card process"). A concept card keeps its own
// button and a video gets none.
//   NODE_ENV=development node library-to-card.test.mjs
// The Library page is compiled by build_page.mjs and drawn in a stand-in document; Supabase is a stand-in that
// answers with the rows of this test. Nothing is sent anywhere.
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
import path from 'node:path'

const require = createRequire('/app/package.json')
process.env.NODE_ENV = 'development' // React's test helper `act` exists only in the development build

const { window, document } = require('linkedom')
  .parseHTML('<!doctype html><html><head></head><body></body></html>')
for (const name of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'Event', 'CustomEvent', 'HTMLInputElement', 'HTMLAnchorElement', 'HTMLImageElement', 'DocumentFragment', 'Text', 'Comment']) {
  if (window[name] !== undefined) globalThis[name] = window[name]
}
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'node' }, configurable: true })
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
globalThis.IS_REACT_ACT_ENVIRONMENT = true
console.warn = () => {}
console.error = () => {}
globalThis.fetch = async () => ({ ok: false, status: 500, json: async () => null, blob: async () => new Blob() })
globalThis.Image = class { set src(value) { this._src = value } }

const { BUILD, buildLibrary } = await import('./build_page.mjs')
// The stand-in for Supabase: every question about `renders` is answered with the rows of the test
writeFileSync(path.join(BUILD, 'supabase-stub.mjs'), `
const query = {
  select() { return query }, eq() { return query }, neq() { return query }, order() { return query }, limit() { return query },
  then(ok, fail) { return Promise.resolve({ data: globalThis.__libraryRows || [], error: null }).then(ok, fail) },
}
export const supabase = { from: () => query }
`)
const Library = await buildLibrary({ supabaseStub: true })
const React = await import('react')
const { createRoot } = await import('react-dom/client')
const { MemoryRouter, useLocation } = await import('react-router-dom')

let failures = 0
function check(name, condition, detail = '') {
  if (!condition) failures++
  console.log(`  ${condition ? 'ok      ' : 'WRONG   '}  ${name}${condition || detail === '' ? '' : `   ${detail}`}`)
}

let where = ''
function Probe() {
  where = useLocation().pathname + useLocation().search
  return null
}

const house = {
  id: 'render-1', render_type: 'exterior', profile_id: 'maca', is_favorited: true,
  original_image_url: 'https://example.com/house.jpg', enhanced_image_url: 'https://example.com/house-enhanced.jpg',
  prompt: 'A barn house', created_at: '2026-12-21T00:00:00Z',
}
const card = { ...house, id: 'card-1', render_type: 'concept-card', options: { kind: 'concept-card' } }
const video = { ...house, id: 'video-1', render_type: 'video', enhanced_image_url: 'https://example.com/walkthrough.mp4' }

/** Draws the Library with these rows, opens the window of the first card, and returns its buttons by their text. */
async function openWindow(rows, profileId = 'maca') {
  where = ''
  globalThis.__libraryRows = rows
  const container = document.body.appendChild(document.createElement('div'))
  const root = createRoot(container)
  await React.act(async () => {
    root.render(React.createElement(MemoryRouter, { initialEntries: ['/library'] }, React.createElement(Probe), React.createElement(Library, { profileId })))
  })
  await React.act(async () => { await new Promise((resolve) => setTimeout(resolve, 200)) })
  const wrapper = container.querySelector('.image-wrapper')
  if (wrapper) {
    await React.act(async () => { wrapper.dispatchEvent(new window.Event('click', { bubbles: true })) })
    await React.act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)) })
  }
  const button = (text) => [...container.querySelectorAll('button')].find((node) => node.textContent.trim() === text) || null
  return { container, button }
}

console.log('1. A saved render: the window has a Concept Card button, and it opens the Concept Card page with the picture of the render')
{
  const { button } = await openWindow([house])
  const conceptCard = button('🎴 Concept Card ↻')
  check('the window of a render has a "🎴 Concept Card ↻" button', Boolean(conceptCard))
  check('the "Load to Generator ↻" button is still there', Boolean(button('Load to Generator ↻')))
  if (conceptCard) {
    await React.act(async () => { conceptCard.dispatchEvent(new window.Event('click', { bubbles: true })) })
  }
  const wanted = `/concept-card?hero=${encodeURIComponent(house.enhanced_image_url)}`
  check('clicking it opens /concept-card with the picture of the render as the house picture', where === wanted, where)
}

console.log('2. The same button under another profile: the page of that profile')
{
  const { button } = await openWindow([{ ...house, profile_id: 'tony' }], 'tony')
  const conceptCard = button('🎴 Concept Card ↻')
  check('the button is there', Boolean(conceptCard))
  if (conceptCard) {
    await React.act(async () => { conceptCard.dispatchEvent(new window.Event('click', { bubbles: true })) })
  }
  check('it opens /tony/concept-card with the house picture', where === `/tony/concept-card?hero=${encodeURIComponent(house.enhanced_image_url)}`, where)
}

console.log('3. A saved concept card and a video: no Concept Card button')
{
  let opened = await openWindow([card])
  check('a concept card has its "🎴 Open Concept Card ↻" button and no "🎴 Concept Card ↻"', Boolean(opened.button('🎴 Open Concept Card ↻')) && !opened.button('🎴 Concept Card ↻'))
  opened = await openWindow([video])
  check('a video has no "🎴 Concept Card ↻" button', !opened.button('🎴 Concept Card ↻'))
}

console.log('')
console.log(failures === 0 ? 'Every check of the Library\'s Concept Card button passed.' : `${failures} check(s) failed (see WRONG above).`)
process.exit(failures === 0 ? 0 : 1)
