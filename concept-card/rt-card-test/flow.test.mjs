// Whole-page logic test for the Concept Card page, run in Node without a browser.
//
//   NODE_ENV=development node flow.test.mjs      (run.sh does this)
//
// The real page is mounted in a small stand-in for the browser's document
// (linkedom, already on this machine as part of OpenClaw; nothing is installed).
// Pictures, the canvas and the Web Worker are pretend versions that write down
// what happens, so the test can click, type and upload like a user would:
//   - files go in through the "Choose image" inputs
//   - the plan sheets are cut out by the real cut-out code
//   - every drawing of the card preview is recorded
//   - the AI step answers with a made-up picture, and nothing is sent over the network
//
// What this cannot show: how the card looks. Colours, fonts and the blur need a real browser.
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'

process.env.NODE_ENV = 'development' // React's test helper `act` exists only in the development build

const { window, document } = createRequire('/app/package.json')('linkedom')
  .parseHTML('<!doctype html><html><head></head><body><div id="root"></div></body></html>')
for (const name of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'Event', 'CustomEvent', 'HTMLInputElement',
  'HTMLCanvasElement', 'HTMLAnchorElement', 'HTMLImageElement', 'DocumentFragment', 'Text', 'Comment']) {
  if (window[name] !== undefined) globalThis[name] = window[name]
}
// Two things a browser has and linkedom does not: a screen (its size decides how large a plan sheet is kept)
globalThis.screen = { width: 1280, height: 800 }
// and a sign that typing fires "input" events, which React looks for
Object.defineProperty(window.Document.prototype, 'oninput', { value: null, writable: true, configurable: true })
globalThis.IS_REACT_ACT_ENVIRONMENT = true
// Two tests below make the AI step and the Web Worker fail on purpose. The page reports
// that on the console, as it should; here the reporting is switched off to keep the output readable.
if (!process.env.DEBUG_FLOW) {
  console.warn = () => {}
  console.error = () => {}
}

/* ---------------- pretend pictures, canvas, worker, network ---------------- */

const made = {} // what the pretend parts have seen
// What each pretend uploaded file "contains": its kind of picture and its size in pixels
made.files = {
  'house.png': { kind: 'house', width: 400, height: 400 },
  'plan1.png': { kind: 'sheet', width: 400, height: 300 },
  'plan2.png': { kind: 'sheet', width: 300, height: 400 },
}
const pictures = new Map() // address -> { kind, width, height, blocked }
const blobFiles = new Map() // address of an uploaded file -> the file
const realCreateObjectURL = URL.createObjectURL.bind(URL)
URL.createObjectURL = (blob) => {
  const url = realCreateObjectURL(blob)
  blobFiles.set(url, blob)
  return url
}

// Pixel patterns of the pretend pictures, drawn at any size
const patterns = {
  // A plan sheet: white paper with a solid dark block in the middle (the "house")
  sheet: (w, h) => paint(w, h, (x, y) => (x > w * 0.25 && x < w * 0.75 && y > h * 0.33 && y < h * 0.73 ? 20 : 255)),
  // A house picture: light sky, a dark roof band a quarter of the way down, grey walls below
  house: (w, h) => paint(w, h, (x, y) => (y < h * 0.25 ? 200 : y < h * 0.35 && x > w * 0.2 && x < w * 0.8 ? 20 : 150)),
  logo: (w, h) => paint(w, h, () => 255),
}

function paint(width, height, shade) {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4
      data[o] = data[o + 1] = data[o + 2] = shade(x, y)
      data[o + 3] = 255
    }
  }
  return data
}

function pictureFor(address) {
  if (pictures.has(address)) return pictures.get(address)
  const file = blobFiles.get(address)
  return file ? made.files[file.name] : undefined
}

/** A pretend picture: it "loads" a moment after its address is set. */
const FakeImage = class FakeImage {
  constructor() {
    this.onload = null
    this.onerror = null
  }
  set src(address) {
    this._address = address
    setTimeout(() => {
      const picture = pictureFor(address)
      if (process.env.DEBUG_FLOW) console.log('  [picture]', address.slice(0, 70), '->', JSON.stringify(picture), this.crossOrigin || '')
      if (!picture || (picture.blocked && this.crossOrigin === 'anonymous')) {
        if (this.onerror) this.onerror(new Event('error'))
        return
      }
      Object.assign(this, { naturalWidth: picture.width, naturalHeight: picture.height, picture })
      if (this.onload) this.onload(new Event('load'))
    }, 0)
  }
  get src() {
    return this._address
  }
}
// The page asks for "Image" without "window" in front, so the global name is the one to replace
globalThis.Image = FakeImage

/** A pretend canvas: every drawing is written down, and reading pixels back gives the pattern of the picture last drawn. */
window.HTMLCanvasElement.prototype.getContext = function () {
  if (this._context) return this._context
  const canvas = this
  let lastDrawn = null
  const gradient = () => {
    const stops = []
    return { stops, addColorStop(at, color) { stops.push([at, color]) } }
  }
  const context = {
    canvas,
    calls: [],
    fillStyle: '#000000', strokeStyle: '#000000', lineWidth: 1, lineJoin: 'miter', font: '10px sans-serif',
    textBaseline: 'alphabetic', textAlign: 'start', shadowColor: 'transparent', shadowBlur: 0,
    shadowOffsetX: 0, shadowOffsetY: 0, filter: 'none', imageSmoothingQuality: 'low',
    fillRect: (...args) => context.calls.push(['fillRect', ...args]),
    drawImage: (image, x, y, width, height) => {
      // One record: ['drawImage', picture, x, y, width, height], with the settings attached
      const record = ['drawImage', image, x, y, width, height].map((n) => (typeof n === 'number' ? Number(n.toFixed(4)) : n))
      record.settings = { filter: context.filter, fillStyle: context.fillStyle, shadowColor: context.shadowColor }
      context.calls.push(record)
      lastDrawn = image
    },
    createLinearGradient: (...args) => {
      const g = gradient()
      context.calls.push(['gradient', ...args, g])
      return g
    },
    measureText: (text) => ({ width: text.length * Number(/([\d.]+)px/.exec(context.font)[1]) * 0.6 }),
    fillText: (...args) => context.calls.push(['fillText', ...args]),
    strokeText: (...args) => context.calls.push(['strokeText', ...args]),
    save: () => context.calls.push(['save']),
    restore: () => context.calls.push(['restore']),
    getImageData: (x, y, width, height) => ({
      data: lastDrawn && lastDrawn.picture ? patterns[lastDrawn.picture.kind](width, height) : paint(width, height, () => 255),
      width,
      height,
    }),
    putImageData: (imageData) => {
      canvas.pixels = imageData
    },
    createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4), width, height }),
  }
  this._context = context
  return context
}
globalThis.ImageData = class {
  constructor(data, width, height) {
    this.data = data
    this.width = width
    this.height = height
  }
}

// Saving a canvas as a PNG: the size is written down and a pretend PNG file is handed back at once
const savedPngs = [] // every canvas handed in for saving, with its size
window.HTMLCanvasElement.prototype.toBlob = function (callback, type) {
  savedPngs.push({ size: this.width, type, draws: this._context.calls })
  setTimeout(() => callback(new Blob(['pretend PNG'], { type })), 0)
}

// "Download" buttons hand the picture to a link, which is clicked; the click is written down instead
const downloads = []
window.HTMLAnchorElement.prototype.click = function () {
  downloads.push({ name: this.download, address: this.href })
}

// A pretend Web Worker that runs the real worker file on this thread
let workerFile
globalThis.Worker = class FakeWorker {
  constructor(address) {
    this.address = address
    this.listeners = new Map()
    this.terminated = false
    made.workers = (made.workers || 0) + 1
  }
  addEventListener(type, listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set())
    this.listeners.get(type).add(listener)
  }
  removeEventListener(type, listener) {
    this.listeners.get(type)?.delete(listener)
  }
  terminate() {
    this.terminated = true
  }
  postMessage(data) {
    setTimeout(async () => {
      if (this.terminated) return
      // The worker file expects "self" to exist while it loads and while it works
      const standIn = (previous) => ({ postMessage: (message) => deliver(this, message), onmessage: previous?.onmessage })
      globalThis.self = standIn(globalThis.self)
      workerFile ||= import(this.address.href)
      await workerFile
      globalThis.self = standIn(globalThis.self)
      globalThis.self.onmessage({ data })
    }, 0)
  }
}
function deliver(worker, message) {
  for (const listener of worker.listeners.get('message') || []) listener({ data: message })
}

// The title font: "loaded" at once
const fontLoads = []
document.fonts = {
  load: (font) => {
    fontLoads.push(font)
    return Promise.resolve([])
  },
}

// The AI step: answers with a made-up picture and writes the request down
const requests = []
globalThis.fetch = async (address, options) => {
  requests.push({ address, method: options.method, headers: options.headers, body: JSON.parse(options.body) })
  return { ok: true, status: 200, json: async () => ({ url: 'https://example.com/ai-result.png' }) }
}

// The storage used before the AI step: a stand-in that only writes down the upload
const build = fileURLToPath(new URL('./build/', import.meta.url))
writeFileSync(path.join(build, 'supabase-stub.mjs'), `
  export const uploads = []
  export const supabase = {
    storage: {
      from: () => ({
        async upload(name, file) {
          uploads.push({ name, fileName: file.name })
          return { data: { path: name }, error: null }
        },
        getPublicUrl: (path) => ({ data: { publicUrl: 'https://example.com/storage/' + path } }),
      }),
    },
  }
`)

/* ---------------- load the real page and React ---------------- */

const { buildPage, BUILD } = await import('./build_page.mjs')
const ConceptCard = await buildPage({ supabaseStub: true })
const { uploads } = await import(pathToFileURL(path.join(BUILD, 'supabase-stub.mjs')).href)

const React = await import('react')
const { createRoot } = await import('react-dom/client')
const { MemoryRouter } = await import('react-router-dom')
const { act } = React

/* ---------------- helpers that act like a user ---------------- */

let failures = 0
function check(name, condition, detail = '') {
  if (!condition) failures++
  console.log(`  ${condition ? 'ok      ' : 'WRONG   '}  ${name}${condition || detail === '' ? '' : `   ${detail}`}`)
}

let root = null
async function openPage(address = '/concept-card') {
  if (root) await act(async () => root.unmount())
  root = createRoot(document.getElementById('root'))
  await act(async () => {
    root.render(React.createElement(MemoryRouter, { initialEntries: [address] }, React.createElement(ConceptCard)))
  })
  await settle()
}

// Wait for timers (picture loading, the worker, the slider delay) with React watching
function settle(milliseconds = 80) {
  return act(async () => {
    await new Promise((resolve) => setTimeout(resolve, milliseconds))
  })
}

const all = (selector) => [...document.querySelectorAll(selector)]
const byText = (selector, text) => all(selector).find((element) => element.textContent.trim() === text)
const notice = () => all('.cc-notice').map((element) => element.textContent.trim())
const valueLabel = (label) => {
  const element = all('label').find((node) => node.textContent === label)
  return element?.nextElementSibling?.textContent
}
function setInput(input, value) {
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, String(value))
  input.dispatchEvent(new window.Event('input', { bubbles: true }))
}
// Choosing a file and waiting a moment for the page to react, with React watching
async function chooseFile(input, file) {
  await act(async () => {
    Object.defineProperty(input, 'files', { value: [file], configurable: true })
    input.dispatchEvent(new window.Event('change', { bubbles: true }))
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
}
const file = (name, type = 'image/png') => new File(['pretend picture'], name, { type })

/** The last drawing of the card preview, split into kinds of drawing. (The canvas keeps every drawing since the page opened.) */
function preview() {
  const calls = document.querySelector('canvas.cc-card-preview')._context.calls
  // Every drawing starts with the black fillRect; the fade fillRect comes right after its gradient
  let start = 0
  calls.forEach((call, index) => {
    if (call[0] === 'fillRect' && calls[index - 1]?.[0] !== 'gradient') start = index
  })
  const last = calls.slice(start)
  return {
    calls: last,
    houses: last.filter((call) => call[0] === 'drawImage' && call[1].picture?.kind === 'house'),
    plans: last.filter((call) => call[0] === 'drawImage' && call[1] instanceof window.HTMLCanvasElement),
    logos: last.filter((call) => call[0] === 'drawImage' && call[1].picture?.kind === 'logo'),
    titles: last.filter((call) => call[0] === 'fillText').map((call) => call[1]),
  }
}

/* ---------------- the tests ---------------- */

const HOUSE = file('house.png')
const SHEET = file('plan1.png')
const SHEET2 = file('plan2.png')
pictures.set('https://example.com/ai-result.png', { kind: 'house', width: 1080, height: 1920 })
pictures.set('https://example.com/house.jpg', { kind: 'house', width: 400, height: 400 })
pictures.set('https://example.com/blocked.png', { kind: 'house', width: 400, height: 400, blocked: true })
pictures.set('https://example.com/level1.png', { kind: 'sheet', width: 400, height: 300 })
pictures.set('https://example.com/missing.png', null)
pictures.set(pathToFileURL(path.join('/home/node/.openclaw/workspace/repos/render-tool/src/assets/concept-card-logo.png')).href, { kind: 'logo', width: 1031, height: 500 })

console.log('1. The page as it opens')
await openPage()
check('the preview shows the logo', preview().logos.length === 1, JSON.stringify(preview().calls.map((c) => c[0])))
check('nothing else is on the preview yet', preview().houses.length === 0 && preview().plans.length === 0)
check('the title font was asked for', fontLoads.includes('italic bold 122px Bitter'), fontLoads.join(', '))
check('the plan size starts at 46% for one plan', valueLabel('Floor plan size') === '46%', valueLabel('Floor plan size'))
check('the plan height starts at 91%', valueLabel('Floor plan height') === '91%', valueLabel('Floor plan height'))

console.log('2. A house picture is uploaded')
await chooseFile(document.querySelector('input[type=file]'), HOUSE)
await settle()
check('the picture is shown', document.querySelector('.cc-house-image')?.getAttribute('src')?.startsWith('blob:'))
check('the AI button is there', Boolean(byText('button', 'Extend the bottom with AI')))
check('the two house sliders are there', valueLabel('House zoom') === '1.18' && valueLabel('House height') === '18%')
check('the preview shows the house picture', preview().houses.length === 1)
check('no AI request was made', requests.length === 0)
check('no notice is shown', notice().length === 0, notice().join(' | '))
const zoomDraw = preview().houses[0]
check('at zoom 1.18 the picture is 1.18 x 720 px wide on the preview', Math.abs(zoomDraw[4] - 720 * 1.18) < 1e-6, String(zoomDraw[4]))
check('the roof line (a quarter of the way down the picture) sits at 18% of the card', Math.abs(zoomDraw[3] + 0.25 * zoomDraw[5] - 0.18 * 720) < 1e-6, String(zoomDraw[3] + 0.25 * zoomDraw[5]))

const zoomInput = all('input[type=range]').find((input) => input.id === 'cc-slider-house-zoom')
await act(async () => setInput(zoomInput, 1))
await settle()
const zoomedOut = preview().houses.at(-1)
check('at zoom 1.0 the square picture is enlarged to cover the bottom of the card', zoomedOut[3] + zoomedOut[5] >= 720, `bottom at ${zoomedOut[3] + zoomedOut[5]}`)
const heightInput = all('input[type=range]').find((input) => input.id === 'cc-slider-house-height')
await act(async () => setInput(heightInput, 30))
await settle()
check('the roof line follows the "House height" slider', valueLabel('House height') === '30%')

console.log('3. A plan sheet is uploaded for Level 1 (cut out through the Web Worker path)')
await chooseFile(document.querySelector('.cc-plan input[type=file]'), SHEET)
await settle(400)
check('a worker was started', made.workers === 1, String(made.workers))
check('the cut-out is shown with the inside check', Boolean(byText('.cc-check', 'Inside check: 0 cut-out spots')), all('.cc-check').map((n) => n.textContent).join(' | '))
check('the cut-out can be downloaded', Boolean(byText('button', 'Download transparent PNG')))
check('the preview shows one floor plan, blurred and sharp', preview().plans.length === 2, String(preview().plans.length))
const planDraw = preview().plans[0]
check('the plan is 46% of the card wide', Math.abs(planDraw[4] - 0.46 * 720) < 1e-6, String(planDraw[4]))
check('the plan ends at 91% of the card', Math.abs(planDraw[3] + planDraw[5] - 0.91 * 720) < 1e-6, String(planDraw[3] + planDraw[5]))
check('the glow copy is blurred by 19 px on a 1280 card, scaled to the preview', planDraw.settings.filter.startsWith('blur(10.') && preview().plans[1].settings.filter === 'none', planDraw.settings.filter)

console.log('4. Level 2 is added, so two plans go on the card')
await act(async () => byText('button', 'Add a Level 2 plan').click())
await settle()
check('a second plan block appears', all('.cc-plan').length === 2)
await chooseFile(all('.cc-plan input[type=file]')[1], SHEET2)
await settle(400)
check('the plan size slider switches to 44% for two plans', valueLabel('Floor plan size') === '44%', valueLabel('Floor plan size'))
const [leftDraw, , rightDraw] = preview().plans
check('both plans are 44% wide', Math.abs(leftDraw[4] - 0.44 * 720) < 1e-6 && Math.abs(rightDraw[4] - 0.44 * 720) < 1e-6)
check('Level 1 is on the left and Level 2 on the right, with a gap of 3% of the card', leftDraw[2] < rightDraw[2] && Math.abs(rightDraw[2] - (leftDraw[2] + leftDraw[4]) - 0.03 * 720) < 1e-6, `${leftDraw[2]} and ${rightDraw[2]}`)
check('both end at 91%', Math.abs(leftDraw[3] + leftDraw[5] - 0.91 * 720) < 1e-6 && Math.abs(rightDraw[3] + rightDraw[5] - 0.91 * 720) < 1e-6)

const titleInput = document.getElementById('cc-title')
await act(async () => setInput(titleInput, 'The Spur'))
await settle()
check('the title is drawn on the preview', preview().titles.includes('The Spur'), preview().titles.join(' | '))

console.log('5. Downloads')
await act(async () => byText('button', 'Download PNG 1280').click())
await settle()
await act(async () => byText('button', 'Download PNG 2048').click())
await settle()
check('two PNG files were handed to the browser', downloads.map((d) => d.name).join(', ') === 'concept-card-1280.png, concept-card-2048.png', downloads.map((d) => d.name).join(', '))
const exported = savedPngs
check('the PNGs were made from canvases of 1280 and 2048 px', exported.map((png) => png.size).join(',') === '1280,2048', exported.map((png) => png.size).join(','))
check('the PNGs are PNG files', exported.every((png) => png.type === 'image/png'))
check('the 2048 px PNG draws the title at 1.6 times the size of the 1280 px card', exported[1].draws.some((call) => call[0] === 'fillText' && call[1] === 'The Spur' && call[2] === 115.2 && call[3] === 267.2), JSON.stringify(exported[1].draws.filter((call) => call[0] === 'fillText').map((call) => call.slice(1, 5))))
check('no notice about the PNG', notice().length === 0, notice().join(' | '))

console.log('6. Level 2 is removed again')
await act(async () => byText('button', 'Remove Level 2').click())
await settle()
check('one plan block is left', all('.cc-plan').length === 1)
check('the preview shows one plan again', preview().plans.length === 2)
check('the plan size goes back to 46%', valueLabel('Floor plan size') === '46%', valueLabel('Floor plan size'))

console.log('7. The AI step with an uploaded file')
await act(async () => byText('button', 'Extend the bottom with AI').click())
await settle()
check('the file was put in storage first', uploads.length === 1 && uploads[0].fileName === 'house.png', JSON.stringify(uploads))
check('one request went to the AI step', requests.length === 1 && requests[0].address === 'https://n8n.empowerbuilding.ai/webhook/rt-image-edit')
check('the request asks for a 9:16 picture with the bottom extended', JSON.stringify(requests[0].body) === JSON.stringify({
  imageUrl: 'https://example.com/storage/' + uploads[0].name,
  targetRatio: '9:16',
  expandDirection: 'bottom',
  prompt: '',
  maskBase64: null,
  options: { targetRatio: '9:16', expandDirection: 'bottom', hasMask: false },
  profileId: 'maca',
}), JSON.stringify(requests[0].body))
check('the AI result becomes the house picture', document.querySelector('.cc-house-image')?.getAttribute('src') === 'https://example.com/ai-result.png')
check('the AI result is used as it comes (the old picture is not drawn next to it)', preview().houses.length === 1)
check('no notice after the AI step', notice().length === 0, notice().join(' | '))

console.log('8. The AI step fails: the picture stays and a plain message appears')
requests.length = 0
globalThis.fetch = async () => ({ ok: false, status: 500, json: async () => null })
await act(async () => byText('button', 'Extend the bottom with AI').click())
await settle()
check('the picture is still the one from before', document.querySelector('.cc-house-image')?.getAttribute('src') === 'https://example.com/ai-result.png')
check('a plain message is shown', notice()[0] === 'The AI step did not finish. Your picture is unchanged. Please try again.', notice().join(' | '))

console.log('9. Another tool sends a card: hero, plan sheets and title')
globalThis.fetch = async (address, options) => {
  requests.push({ address, body: JSON.parse(options.body) })
  return { ok: true, status: 200, json: async () => ({ enhanced_image_url: 'https://example.com/ai-result.png' }) }
}
await openPage('/concept-card?hero=https%3A%2F%2Fexample.com%2Fhouse.jpg&plan1=https%3A%2F%2Fexample.com%2Flevel1.png&title=The%20Spur')
check('the house picture was loaded from the address', document.querySelector('.cc-house-image')?.getAttribute('src') === 'https://example.com/house.jpg')
check('the title was filled in', document.getElementById('cc-title').value === 'The Spur', document.getElementById('cc-title').value)
check('the plan sheet was loaded from its address and cut out', Boolean(byText('.cc-check', 'Inside check: 0 cut-out spots')), all('.cc-check').map((n) => n.textContent).join(' | '))
check('the card shows house, plan and title', preview().houses.length === 1 && preview().plans.length === 2 && preview().titles.includes('The Spur'))
await act(async () => byText('button', 'Extend the bottom with AI').click())
await settle()
check('with a picture from the web nothing is uploaded; its address is sent to the AI step', uploads.length === 1 && requests.at(-1).body.imageUrl === 'https://example.com/house.jpg', requests.at(-1).body.imageUrl)
check('the answer is also understood when it is called enhanced_image_url', document.querySelector('.cc-house-image')?.getAttribute('src') === 'https://example.com/ai-result.png')

console.log('10. A picture whose server does not allow export')
await openPage('/concept-card?hero=https%3A%2F%2Fexample.com%2Fblocked.png')
check('a plain message says the server does not allow export', notice()[0]?.startsWith("That picture's server does not allow export"), notice().join(' | '))
check('the picture is not used', document.querySelector('.cc-house-image') === null)
await openPage('/concept-card?hero=https%3A%2F%2Fexample.com%2Fmissing.png&plan1=https%3A%2F%2Fexample.com%2Fmissing.png')
check('a picture that cannot be loaded at all gets its own message', notice()[0]?.startsWith('That picture could not be loaded'), notice().join(' | '))
check('a plan sheet that cannot be loaded gets the same message', notice()[1]?.startsWith('That picture could not be loaded'), notice().join(' | '))

console.log('11. Without a Web Worker the cut-out still runs on the page itself')
globalThis.Worker = undefined
await openPage()
await chooseFile(document.querySelector('.cc-plan input[type=file]'), SHEET)
await settle(600)
check('the cut-out is ready', Boolean(byText('.cc-check', 'Inside check: 0 cut-out spots')), all('.cc-check').map((n) => n.textContent).join(' | '))

console.log('')
console.log(failures === 0 ? 'Every page check passed.' : `${failures} page check(s) failed (see WRONG above).`)
process.exit(failures === 0 ? 0 : 1)
