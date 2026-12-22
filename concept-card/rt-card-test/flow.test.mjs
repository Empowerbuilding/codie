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
//   - the AI step answers with a made-up picture. The page then draws the original picture
//     and the AI answer on a canvas (the composite), saves it and loads it back from a
//     blob: address, as in a browser. Nothing is sent over the network.
//   - the storage and the renders table are stand-ins too (supabase-stub.mjs): "Save to Library" and
//     opening a saved card write down what they would upload and save.
//   - a file can be dropped on an element and a picture pasted on it, as a user does on the house picture
//   - a section that is closed (<details> without "open") is not shown: the test tells shown text apart from
//     text that is only in the page (shownText), and opens such a section as a browser does when its
//     summary is clicked
//
// What this cannot show: how the card looks. Colours, fonts and the blur need a real browser.
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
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
  'house2.png': { kind: 'house', width: 300, height: 500 }, // another house picture, of another size: dropped on the loaded one (section 2b)
  'house3.png': { kind: 'house', width: 640, height: 480 }, // a third one: pasted on the loaded one (section 2b)
  'plan1.png': { kind: 'sheet', width: 400, height: 300 },
  'plan2.png': { kind: 'sheet', width: 300, height: 400 },
}
const pictures = new Map() // address -> { kind, width, height, blocked }
const blobFiles = new Map() // address of an uploaded file -> the file
const savedPictures = new Map() // a canvas that was saved as a picture file -> the pretend picture that file "contains"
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
  // A house picture: light sky, a dark roof band a quarter of the way down, grey walls below. With a picture marked
  // `trees` (section 21), a dark tree stands at each side of it, from the top of the picture down to the ground.
  house: (w, h, picture) => paint(w, h, (x, y) => {
    const tree = Boolean(picture?.trees) && (x < w * 0.1 || x > w * 0.9)
    if (y < h * 0.25) return tree ? 20 : 200
    if (y < h * 0.35) return tree || (x > w * 0.2 && x < w * 0.8) ? 20 : 200
    return tree ? 20 : 150
  }),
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
  // A blob: address made in this test belongs to an uploaded file or to a canvas that was saved as a picture
  const created = blobFiles.get(address)
  if (!created) return undefined
  return savedPictures.get(created) || made.files[created.name]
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
    globalAlpha: 1, // the opacity of a draw; the glow of a floor plan is the only thing drawn with another value
    fillRect: (...args) => context.calls.push(['fillRect', ...args]),
    drawImage: (image, ...args) => {
      // One record: ['drawImage', picture, x, y, width, height], or with a source rectangle first
      // ['drawImage', picture, sx, sy, sw, sh, x, y, width, height], with the settings attached
      const record = ['drawImage', image, ...args].map((n) => (typeof n === 'number' ? Number(n.toFixed(4)) : n))
      record.settings = { filter: context.filter, fillStyle: context.fillStyle, shadowColor: context.shadowColor, globalAlpha: context.globalAlpha }
      context.calls.push(record)
      lastDrawn = image
    },
    createLinearGradient: (...args) => {
      const g = gradient()
      context.calls.push(['gradient', ...args, g])
      return g
    },
    measureText: (text) => ({ width: text.length * Number(/([\d.]+)px/.exec(context.font)[1]) * 0.6 }),
    // One record: ['fillText', text, x, y, textAlign] (since v1.2.13.26 the text align says where the title sits: left, center or right)
    fillText: (...args) => context.calls.push(['fillText', ...args, context.textAlign]),
    strokeText: (...args) => context.calls.push(['strokeText', ...args, context.textAlign]),
    save: () => context.calls.push(['save']),
    restore: () => context.calls.push(['restore']),
    // A pattern is drawn at the size asked for, and gets the picture it stands for (the house pattern looks whether it has trees, section 21)
    getImageData: (x, y, width, height) => ({
      data: lastDrawn && lastDrawn.picture ? patterns[lastDrawn.picture.kind](width, height, lastDrawn.picture) : paint(width, height, () => 255),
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

// Saving a canvas as a picture: the size is written down and a pretend picture file is handed back at once.
// That file "contains" a picture as large as the canvas. The AI step saves its composite this way
// and then loads it back from a blob: address (see pictureFor).
const savedPngs = [] // every canvas handed in for saving, with its size
window.HTMLCanvasElement.prototype.toBlob = function (callback, type) {
  savedPngs.push({ size: this.width, type, draws: this._context.calls })
  const blob = new Blob(['pretend picture'], { type })
  savedPictures.set(blob, { kind: 'house', width: this.width, height: this.height, compositeOf: this })
  setTimeout(() => callback(blob), 0)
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
    made.messages = (made.messages || 0) + 1 // how many jobs the page sent to a worker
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

// The AI step: answers with a made-up picture and writes the request down.
// The finished card the Inkscape worker drew (see section 5): asked for without a body, answered with a known file.
const requests = []
const fetched = [] // every address asked for without a body
const WORKER_FILE = 'the card drawn by inkscape'
const fetchStandIn = async (address, options = {}) => {
  if (options.method !== 'POST') {
    fetched.push(address)
    return { ok: true, status: 200, blob: async () => new Blob([WORKER_FILE], { type: 'image/png' }) }
  }
  requests.push({ address, method: options.method, headers: options.headers, body: JSON.parse(options.body) })
  return { ok: true, status: 200, json: async () => ({ url: 'https://example.com/ai-result.png' }) }
}
globalThis.fetch = fetchStandIn

// The storage and the renders table, as stand-ins: everything is only written down, nothing is sent anywhere.
// The stand-in is used by the AI step (uploading), by "Save to Library" (uploading and saving a row) and
// by opening a saved card (reading a row). The helper that saves a row is the real one (see build_page.mjs).
const build = fileURLToPath(new URL('./build/', import.meta.url))
writeFileSync(path.join(build, 'supabase-stub.mjs'), `
  export const uploads = [] // every upload: { name, fileName, size }
  export const inserts = [] // every row handed in for saving, written down when the attempt is over
  export const updates = [] // every change handed in for a row: { changes, column, value }
  export const library = {
    rows: [], // the rows the Library page lists
    byId: {}, // the rows a saved card is opened from, by id
    jobs: {}, // the rows handed to the Inkscape worker, by id, as the worker leaves them
    jobAnswer: { status: 'done', cardUrl: 'https://example.com/storage/inkscape-card.png' }, // what "the worker" writes into a job
    refuseInserts: false, // when true, saving a row is refused
    holdInsert: null, // a promise; while it is pending a row is not saved yet
  }

  // A query on the renders table. It can be waited for at any point. Every filter given with eq() is applied then.
  const select = () => {
    const filters = []
    const query = {
      eq(column, value) {
        filters.push([column, value])
        return query
      },
      order() {
        return query
      },
      async maybeSingle() {
        return { data: library.byId[filters[0][1]] || library.jobs[filters[0][1]] || null, error: null }
      },
      then(resolve, reject) {
        const rows = library.rows.filter((row) => filters.every(([column, value]) => row[column] === value))
        return Promise.resolve({ data: rows, error: null }).then(resolve, reject)
      },
    }
    return query
  }

  export const supabase = {
    storage: {
      from: () => ({
        async upload(name, file) {
          uploads.push({ name, fileName: file.name, size: file.size, text: await file.text() })
          return { data: { path: name }, error: null }
        },
        getPublicUrl: (path) => ({ data: { publicUrl: 'https://example.com/storage/' + path } }),
      }),
    },
    from: () => ({
      // Saving a row: refused when the test says so, held back while the test asks for that
      insert(rows) {
        const [row] = Array.isArray(rows) ? rows : [rows]
        const save = async () => {
          if (library.holdInsert) await library.holdInsert
          inserts.push(row) // written down once the attempt is over
          if (row.metadata && row.metadata.status === 'queued') {
            // A job for the Inkscape worker: it gets a number of its own, and "the worker" answers at once
            const id = 'render-job-' + (Object.keys(library.jobs).length + 1)
            library.jobs[id] = { id, metadata: Object.assign({}, row.metadata, library.jobAnswer) }
            return { data: [{ ...row, id }], error: null }
          }
          if (library.refuseInserts) return { data: null, error: { message: 'refused by the stand-in' } }
          return { data: [{ ...row, id: 'saved-card-1' }], error: null }
        }
        return { select: save }
      },
      select,
      update(changes) {
        return {
          async eq(column, value) {
            updates.push({ changes, column, value })
            return { error: null }
          },
        }
      },
    }),
  }
`)

/* ---------------- load the real page and React ---------------- */

const { buildPage, buildLibrary, BUILD, REPO } = await import('./build_page.mjs')
const ConceptCard = await buildPage({ supabaseStub: true })
const { uploads, inserts, updates, library } = await import(pathToFileURL(path.join(BUILD, 'supabase-stub.mjs')).href)

const React = await import('react')
const { createRoot } = await import('react-dom/client')
const { MemoryRouter, useLocation } = await import('react-router-dom')

// The page address as the router has it, reported by a part that draws nothing
let where = ''
let wherePath = ''
function LocationProbe() {
  where = useLocation().search
  wherePath = useLocation().pathname
  return null
}
const { act } = React

/* ---------------- helpers that act like a user ---------------- */

let failures = 0
function check(name, condition, detail = '') {
  if (!condition) failures++
  console.log(`  ${condition ? 'ok      ' : 'WRONG   '}  ${name}${condition || detail === '' ? '' : `   ${detail}`}`)
}

let root = null
// `props` are the props Home.jsx gives the page, such as profileId
async function openPage(address = '/concept-card', props = {}) {
  if (root) await act(async () => root.unmount())
  root = createRoot(document.getElementById('root'))
  await act(async () => {
    root.render(React.createElement(MemoryRouter, { initialEntries: [address] }, React.createElement(ConceptCard, props), React.createElement(LocationProbe)))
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
/** Waits (in steps a user would not notice) until `condition` holds, for up to `milliseconds`. Returns whether it holds. */
async function waitFor(condition, milliseconds = 8000) {
  const until = Date.now() + milliseconds
  while (!condition() && Date.now() < until) await settle(100)
  return Boolean(condition())
}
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
// Presses the button with exactly this text. When the page has no such button, one check fails and the test
// goes on (on a page from before the button existed, the checks after it fail too, instead of the test stopping).
async function pressButton(name) {
  const button = byText('button', name)
  if (!button) {
    check(`the button "${name}" is on the page`, false)
    return false
  }
  await act(async () => button.click())
  return true
}
const file = (name, type = 'image/png') => new File(['pretend picture'], name, { type })
// A file dropped on an element, the way a user drops it (the file input is not used for this)
async function dropFile(element, dropped) {
  await act(async () => {
    const event = new window.Event('drop', { bubbles: true })
    Object.defineProperty(event, 'dataTransfer', { value: { files: [dropped] } })
    element.dispatchEvent(event)
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
}
// A picture pasted on an element (Ctrl+V), as the clipboard hands it over: an item of the kind image/png
async function pasteFile(element, pasted) {
  await act(async () => {
    const event = new window.Event('paste', { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'clipboardData', { value: { items: [{ type: 'image/png', getAsFile: () => pasted }], getData: () => '' } })
    element.dispatchEvent(event)
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
}

/** The last drawing of the card preview, split into kinds of drawing. (The canvas keeps every drawing since the page opened.) */
function preview() {
  const calls = document.querySelector('canvas.cc-card-preview')._context.calls
  // Every drawing starts with the black fillRect; the fade fillRect comes right after its gradient
  let start = 0
  calls.forEach((call, index) => {
    if (call[0] === 'fillRect' && calls[index - 1]?.[0] !== 'gradient') start = index
  })
  const last = calls.slice(start)
  // Two kinds of drawing use a canvas as their picture: the sky above the house picture and the
  // floor plans. The fade divides the drawing in two: the sky comes before it, the floor plans after it.
  const fadeAt = last.findIndex((call) => call[0] === 'gradient')
  const canvases = (after, before) => last.filter((call, index) => call[0] === 'drawImage' && call[1] instanceof window.HTMLCanvasElement && index > after && index < before)
  // After the fade, every floor plan is drawn twice: first its glow, then the sharp plan. The glow is drawn
  // from a second canvas that the page makes for it, larger than the plan's box by three times the blur on
  // every side: the plan itself is drawn on that canvas, blurred. A floor plan is a cut-out: nothing is ever
  // drawn on it with drawImage. That is how the two kinds of canvas are told apart here.
  const afterFade = canvases(fadeAt, last.length)
  return {
    calls: last,
    skies: canvases(-1, fadeAt),
    houses: last.filter((call) => call[0] === 'drawImage' && call[1].picture?.kind === 'house'),
    glows: afterFade.filter((call) => isGlowCanvas(call[1])), // one entry per draw of a glow; at 150% strength a glow is drawn twice
    plans: afterFade.filter((call) => !isGlowCanvas(call[1])), // the sharp floor plans, Level 1 first
    logos: last.filter((call) => call[0] === 'drawImage' && call[1].picture?.kind === 'logo'),
    titles: last.filter((call) => call[0] === 'fillText').map((call) => call[1]),
    // Where the title is drawn: one [text, x, baseline] per fillText. Each line is filled twice (shadow, then letters).
    titleDraws: last.filter((call) => call[0] === 'fillText').map((call) => call.slice(1, 4)),
    // The colour stops of the dark fade of this drawing, as [place, colour]: 0 is the top of the card, 1 the bottom
    fadeStops: last.find((call) => call[0] === 'gradient')?.at(-1).stops,
  }
}

/** True for a canvas that was made to hold the glow of a floor plan: the plan was drawn on it (blurred). */
// A floor plan saved with a card is made by drawing its saved picture onto a canvas once. That drawing is
// of a picture, not of a plan, so it does not make the canvas a glow canvas.
const isGlowCanvas = (canvas) => canvas._context.calls.some((call) => call[0] === 'drawImage' && !call[1].picture)

/** The labels of the sliders inside a part of the page, in the order they are shown. */
const sliderLabels = (scope) => [...scope.querySelectorAll('.cc-slider > label')].map((node) => node.textContent)

/** The text a user can read inside `scope`. What lies in a section that is closed (a <details> without "open") is left out, except its summary. */
function shownText(scope) {
  let text = ''
  const walk = (node) => {
    if (node.nodeType === 3) { // a piece of text
      text += node.data
      return
    }
    if (node.tagName === 'DETAILS' && !node.hasAttribute('open')) { // a closed section: only its summary is shown
      walk(node.firstElementChild)
      return
    }
    node.childNodes.forEach(walk)
  }
  walk(scope)
  return text
}
// The two collapsed sections of a plan block: "Adjust" and "Cut by hand (optional)", each found by its summary
const planSections = () => all('.cc-plan details.cc-adjust')
const planSection = (summary) => planSections().find((node) => node.querySelector('summary')?.textContent === summary)
const toolButton = (name) => all('.cc-segmented button').find((button) => button.textContent === name) // "Boxes" or "Outline"
const toolOn = (name) => toolButton(name)?.classList.contains('is-on') === true
const boxLayer = () => document.querySelector('[data-testid="cc-box-layer"]')
// Where an element comes in the page, counted over every element: a smaller number comes first
const placeInPage = (element) => all('*').indexOf(element)
// A pointer used on the layer over the sheet picture: pressed at (x, y), moved, let go. The stand-in document
// has no layout, so the layer is told first where it lies (the sheet is 400 x 300 in this test).
function sheetPointer(layer) {
  layer.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 300 })
  return (type, x, y) => {
    const event = new window.Event(type, { bubbles: true })
    Object.defineProperties(event, { clientX: { value: x }, clientY: { value: y }, pointerId: { value: 1 } })
    layer.dispatchEvent(event)
  }
}
const cardControls = () => document.querySelector('.cc-card-controls') // the controls next to the card preview
// The "Remove" button of a floor plan block (v1.2.13.27: every level has one once a plan is loaded in it), by the place of the block
const planRemoveButton = (index) => [...(all('.cc-plan')[index]?.querySelectorAll('.cc-plan-heading button') || [])].find((button) => button.textContent === 'Remove')
const planDropZone = (index) => all('.cc-plan')[index]?.querySelector('.cc-dropzone-title')?.textContent ?? null // the text of the empty drop zone of a block, or null while a plan is shown
const planTitles = () => all('.cc-plan').map((plan) => plan.querySelector('.cc-plan-title')?.textContent) // "Level 1", "Level 2"
// The line of Step 1 that lists the AI steps used on the house picture (v1.2.13.27), or null while there is none
const aiStepsLine = () => document.querySelector('.cc-ai-steps')?.textContent ?? null
const sliderNamed = (id) => all('input[type=range]').find((input) => input.id === id) // a slider, by the id of its input
const rangeOf = (input) => ['type', 'min', 'max', 'step', 'value'].map((name) => input?.getAttribute(name)).join(' ') // what a slider's tag says about its range

/* ---------------- the tests ---------------- */

// What the two AI buttons say to the AI. The same texts as EXTEND_PROMPT and ZOOMOUT_PROMPT in ConceptCard.jsx.
const EXTEND_PROMPT = 'Extend this image DOWNWARD to fill a square 1:1 frame: seamlessly continue the front lawn, grass, driveway and landscaping from the existing bottom edge down to the new bottom. CRITICAL: (a) the house, sky, lighting and ALL existing content must remain EXACTLY unchanged - same design, materials, colors and camera; (b) the new lawn must be SHARP and photorealistic - no blur, no bokeh, no soft focus - matching the existing grass texture, color and lighting exactly; (c) no visible seam or tone shift where old meets new. No text, no watermarks.'
const ZOOMOUT_PROMPT = 'Pull the camera back: zoom OUT so the house spans about 88-90% of the frame width with a visible strip of lawn margin on BOTH the left and right sides - fully visible, not touching or clipped at either edge. Keep the exact same house design, materials, colors, lighting and sky. Keep the house high in the frame (roofline in the upper fifth to quarter). Extend the lawn and driveway naturally below. Photorealistic, seamless, no text, no watermarks.'

const HOUSE = file('house.png')
const SHEET = file('plan1.png')
const SHEET2 = file('plan2.png')
pictures.set('https://example.com/ai-result.png', { kind: 'house', width: 1080, height: 1920 })
// The picture from the web is wider than it is tall, so the AI step has rows to add below it on the composite
pictures.set('https://example.com/house.jpg', { kind: 'house', width: 400, height: 300 })
pictures.set('https://example.com/blocked.png', { kind: 'house', width: 400, height: 400, blocked: true })
pictures.set('https://example.com/level1.png', { kind: 'sheet', width: 400, height: 300 })
pictures.set('https://example.com/missing.png', null)
pictures.set(pathToFileURL(path.join('/home/node/.openclaw/workspace/repos/render-tool/src/assets/concept-card-logo.png')).href, { kind: 'logo', width: 1031, height: 500 })

console.log('1. The page as it opens')
await openPage()
check('the preview shows the logo', preview().logos.length === 1, JSON.stringify(preview().calls.map((c) => c[0])))
check('nothing else is on the preview yet', preview().houses.length === 0 && preview().plans.length === 0 && preview().glows.length === 0)
check('the title font was asked for', fontLoads.includes('italic bold 122px Bitter'), fontLoads.join(', '))
// Since v1.2.13.16 a card with one plan shows it 55% of the card wide (70% from v1.2.13.7, 46% before), and the slider goes from 30 to 85.
check('the plan size starts at 55% for one plan', valueLabel('Floor plan size') === '55%', valueLabel('Floor plan size'))
check('the plan size slider goes from 30 to 85', rangeOf(sliderNamed('cc-slider-floor-plan-size')) === 'range 30 85 1 55', rangeOf(sliderNamed('cc-slider-floor-plan-size')))
check('the plan height starts at 88%', valueLabel('Floor plan height') === '88%', valueLabel('Floor plan height'))
check('the card controls show the three floor plan sliders and the two title sliders of the Positioning group, then the four "Dark and glow" sliders; the house sliders come once a picture is loaded',
  cardControls().querySelector('.cc-sub-title')?.textContent === 'Positioning'
  && JSON.stringify(sliderLabels(cardControls())) === JSON.stringify(['Floor plan size', 'Floor plan height', 'Floor plans left/right', 'Title left/right', 'Title up/down', 'Glow size', 'Glow strength', 'Dark starts at', 'Darkness']),
  JSON.stringify(sliderLabels(cardControls())))
check('"Floor plans left/right" starts centered', valueLabel('Floor plans left/right') === 'centered', valueLabel('Floor plans left/right'))
// Since v1.2.13.26 the title's sideways shift reads "no shift" at 0: its place from left to right is chosen with the Left, Center and Right buttons
check('"Title left/right" starts at "no shift" (the title sits at the left by the Left button, see section 20)', valueLabel('Title left/right') === 'no shift', valueLabel('Title left/right'))
check('"Title up/down" starts at "normal"', valueLabel('Title up/down') === 'normal', valueLabel('Title up/down'))
// The usual value of "Title up/down" is 3 (3% of the card down; Michael, 2026-12-21: "i would default the title to 2-3% down"), so the
// capital letters of the title start 7.4% below the top edge. The page says "normal" at that value, and the slider sits at 3.
check('   its slider sits at 3, its usual value (the title starts 3% lower than before)', rangeOf(sliderNamed('cc-slider-title-up/down')) === 'range -2 15 1 3', rangeOf(sliderNamed('cc-slider-title-up/down')))
check('   and titleShiftY is not in the page address at that value', !where.includes('titleShiftY='), where)
check('the Step 1 block shows no slider', all('.cc-step')[0].querySelectorAll('.cc-slider').length === 0)
check('Step 1 has no "Remove" button while there is no house picture', byText('button', 'Remove') === undefined && all('.cc-house-picture').length === 0)

console.log('2. A house picture is uploaded')
await chooseFile(document.querySelector('input[type=file]'), HOUSE)
await settle()
check('the picture is shown', document.querySelector('.cc-house-image')?.getAttribute('src')?.startsWith('blob:'))
check('the AI button is there', Boolean(byText('button', 'Extend the bottom with AI')))
// Since v1.2.13.24 the loaded house picture has a "Remove" button next to "Choose another picture", and takes
// another picture dropped on it or pasted (Michael, 2026-12-21: "for the house should have a remove button and or be able to drag others onto it").
const houseButtons = () => all('.cc-house-side button').map((button) => button.textContent.trim())
check('with a house picture loaded there is a "Remove" button, right after "Choose another picture"',
  houseButtons().slice(0, 2).join(' | ') === 'Choose another picture | Remove', houseButtons().join(' | '))
check('under the picture a line says that another picture can be dropped on it',
  all('.cc-house-picture p').map((node) => node.textContent.trim()).join(' | ') === 'Drop another picture on it to replace it.' && document.querySelector('.cc-house-picture img')?.className === 'cc-house-image')
// The house sliders used to be in Step 1. They are now part of the Positioning group of Step 3.
const houseSliderCount = (label) => all('label').filter((node) => node.textContent === label).length
check('the two house sliders are there, once each on the page (in Step 3 now)', houseSliderCount('House zoom') === 1 && houseSliderCount('House height') === 1, `${houseSliderCount('House zoom')} and ${houseSliderCount('House height')}`)
check('the Step 1 block no longer shows "House zoom"', !all('.cc-step')[0].textContent.includes('House zoom'))
check('the twelve sliders are shown in the card controls, in this order: the eight of the Positioning group, then the four of the "Dark and glow" group',
  JSON.stringify(sliderLabels(cardControls())) === JSON.stringify(['House zoom', 'House height', 'House left/right', 'Floor plan size', 'Floor plan height', 'Floor plans left/right', 'Title left/right', 'Title up/down', 'Glow size', 'Glow strength', 'Dark starts at', 'Darkness']),
  JSON.stringify(sliderLabels(cardControls())))
// Since v1.2.13.26 the zoom follows the roof of the picture until the "House zoom" slider is moved (Michael, 2026-12-21:
// "using house zoom to get it taking up 90% left to right too is important"). The roof band of this pretend house runs from
// column 81 to column 319 of its 400 px, so it is 59.5% of the picture wide: 0.90 / 0.595 = 1.5126, rounded to the slider's step.
check('the two house sliders are there, and "House height" starts at 26%', valueLabel('House height') === '26%' && houseSliderCount('House zoom') === 1, `${valueLabel('House zoom')} and ${valueLabel('House height')}`)
check('"House left/right" starts centered', valueLabel('House left/right') === 'centered', valueLabel('House left/right'))
check('the preview shows the house picture', preview().houses.length === 1)
check('no AI request was made', requests.length === 0)
check('no notice is shown', notice().length === 0, notice().join(' | '))
const zoomInput = all('input[type=range]').find((input) => input.id === 'cc-slider-house-zoom')
const zoomDraw = preview().houses[0]
check('until its slider is moved, "House zoom" follows the roof of the picture: it reads 1.51 here (0.90 / 0.595)', valueLabel('House zoom') === '1.51', valueLabel('House zoom'))
check('   the slider sits at that number', rangeOf(zoomInput) === 'range 1 1.6 0.01 1.51', rangeOf(zoomInput))
check('   the picture is 1.51 x 720 = 1087.2 px wide on the preview', Math.abs(zoomDraw[4] - 1087.2) < 1e-6, String(zoomDraw[4]))
check('   so the roof, 59.5% of the picture, is 646.884 px wide: 89.8% of the card, about 90%', Math.abs(0.595 * zoomDraw[4] - 646.884) < 1e-6 && Math.abs(0.595 * zoomDraw[4] / 720 - 0.89845) < 1e-6, String(0.595 * zoomDraw[4]))
check('   the roof line (a quarter of the way down the picture) sits at 26% of the card, whatever the zoom', Math.abs(zoomDraw[3] + 0.25 * zoomDraw[5] - 0.26 * 720) < 1e-6, String(zoomDraw[3] + 0.25 * zoomDraw[5]))
check('   at that zoom the picture reaches above the top of the card, so no sky is needed', zoomDraw[3] < 0 && preview().skies.length === 0, `${zoomDraw[3]} and ${preview().skies.length} sky draw(s)`)
check('   the zoom is not in the page address while it follows the roof', !where.includes('zoom='), where)
check('   and there is no "Fit the house" button while the zoom follows', byText('button', 'Fit the house') === undefined)
await act(async () => setInput(zoomInput, 1))
await settle()
const fixedZoom = preview().houses.at(-1)
check('once the slider is moved (to 1.00 here), the zoom is that number: the picture is 720 px wide, and zoom=1 is in the page address',
  Math.abs(fixedZoom[4] - 720) < 1e-6 && where.includes('zoom=1'), `${fixedZoom[4]} and ${where}`)
check('   and a small button "Fit the house" appears next to the value', Boolean(byText('button', 'Fit the house')))
// The picture has a quarter of its height as sky. A roof line at 26% is lower than that, so the picture
// starts 7.2 px below the top of the card and the tool fills the space above it with sky.
check('at zoom 1.00 the picture starts 7.2 px below the top of the card, 720 px wide (not enlarged to reach the roof line)', Math.abs(fixedZoom[3] - 7.2) < 1e-6 && Math.abs(fixedZoom[4] - 720) < 1e-6, `${fixedZoom[3]} and ${fixedZoom[4]}`)
const skyDraw = preview().skies[0]
check('the space above the picture is filled with sky: from the top of the card, as wide as the picture, down over the top of it (7.2 px of gap + 7.2 px of overlap)',
  Boolean(skyDraw) && skyDraw[3] === 0 && Math.abs(skyDraw[2] - fixedZoom[2]) < 1e-6 && Math.abs(skyDraw[4] - fixedZoom[4]) < 1e-6 && Math.abs(skyDraw[5] - 14.4) < 1e-6,
  skyDraw ? String(skyDraw.slice(2, 6)) : 'no sky drawn')
check('only one sky is drawn per drawing', preview().skies.length === 1, String(preview().skies.length))
const skyCalls = skyDraw[1]._context.calls // what was drawn on the second canvas that holds the sky
check('the sky is the top 5% of the house picture, stretched', skyCalls[0][0] === 'drawImage' && skyCalls[0][1].picture?.kind === 'house' && skyCalls[0].slice(2, 6).join(',') === '0,0,400,20', JSON.stringify(skyCalls[0]?.slice(0, 6)))
check('   blurred on its own canvas', skyCalls[0].settings.filter === 'blur(8.64px)', skyCalls[0].settings.filter)
check('   and faded out where it meets the picture', skyCalls.at(-1)[0] === 'fillRect' && skyCalls.at(-2)[0] === 'gradient' && skyCalls.at(-2).at(-1).stops.at(-1)[1] === 'rgba(0, 0, 0, 0)', JSON.stringify(skyCalls.map((call) => call[0])))

await act(async () => setInput(zoomInput, 1.3))
await settle()
check('at zoom 1.3 the picture is 1.3 x 720 px wide on the preview', Math.abs(preview().houses.at(-1)[4] - 720 * 1.3) < 1e-6, String(preview().houses.at(-1)[4]))
await act(async () => setInput(zoomInput, 1))
await settle()
const zoomedOut = preview().houses.at(-1)
check('at zoom 1.0 the picture is 720 px wide and its bottom is not above the bottom of the card', Math.abs(zoomedOut[4] - 720) < 1e-6 && zoomedOut[3] + zoomedOut[5] >= 720, `${zoomedOut[4]} and bottom at ${zoomedOut[3] + zoomedOut[5]}`)
// The small button puts the zoom back to following the roof
await pressButton('Fit the house') // fails its own check and goes on when the page has no such button
await settle()
check('"Fit the house" puts the zoom back to following the roof: the value reads 1.51 again, the picture is 1087.2 px wide, and the zoom leaves the page address',
  valueLabel('House zoom') === '1.51' && Math.abs(preview().houses.at(-1)[4] - 1087.2) < 1e-6 && !where.includes('zoom='), `${valueLabel('House zoom')} and ${where}`)
check('   and the button is gone, because the zoom follows again', byText('button', 'Fit the house') === undefined)
await act(async () => setInput(zoomInput, 1))
await settle()
check('moving the slider again fixes the zoom again: 1.00, zoom=1 in the address, and the button is back',
  valueLabel('House zoom') === '1.00' && where.includes('zoom=1') && Boolean(byText('button', 'Fit the house')), `${valueLabel('House zoom')} and ${where}`)
const heightInput = all('input[type=range]').find((input) => input.id === 'cc-slider-house-height')
await act(async () => setInput(heightInput, 30))
await settle()
const lowered = preview().houses.at(-1)
check('the roof line follows the "House height" slider', valueLabel('House height') === '30%')
check('a higher number moves the house down without zooming in: same width, top 28.8 px lower (from 7.2 to 36 px), roof line at 30% of the card',
  Math.abs(lowered[4] - zoomedOut[4]) < 1e-6 && Math.abs(lowered[3] - zoomedOut[3] - 28.8) < 1e-6 && Math.abs(lowered[3] + 0.25 * lowered[5] - 0.3 * 720) < 1e-6,
  `${lowered[3]} and ${lowered[4]}`)
check('more sky is added above the house: 36 px of gap, faded out over the next 36 px', Math.abs(preview().skies.at(-1)[5] - 72) < 1e-6, String(preview().skies.at(-1)?.[5]))
// The lowest roof line: the picture alone is not tall enough to reach the bottom of the card, so it is enlarged for that
await act(async () => setInput(heightInput, 12))
await settle()
const lowest = preview().houses.at(-1)
check('at 12% the picture is enlarged to 844.8 px so that it still reaches the bottom of the card', Math.abs(lowest[4] - 844.8) < 1e-6 && Math.abs(lowest[3] + lowest[5] - 720) < 1e-6, `${lowest[4]} and bottom at ${lowest[3] + lowest[5]}`)
check('   and no sky is needed, because the picture also reaches the top of the card', lowest[3] <= 0 && preview().skies.length === 0)
await act(async () => setInput(heightInput, 30))
await settle()

const shiftInput = all('input[type=range]').find((input) => input.id === 'cc-slider-house-left/right')
await act(async () => setInput(shiftInput, 10))
await settle()
const moved = preview().houses.at(-1)
check('moving "House left/right" moves the house picture sideways in what is drawn: 10% = 72 px to the right, same height',
  Math.abs(moved[2] - (lowered[2] + 72)) < 1e-6 && Math.abs(moved[3] - lowered[3]) < 1e-6 && Math.abs(moved[4] - lowered[4]) < 1e-6, `${moved[2]} and ${moved[3]}`)
check('   the value reads "10% right"', valueLabel('House left/right') === '10% right', valueLabel('House left/right'))
check('   the sky above the picture moves with it', Math.abs(preview().skies.at(-1)[2] - moved[2]) < 1e-6, String(preview().skies.at(-1)?.[2]))
await act(async () => setInput(shiftInput, -10))
await settle()
check('   a negative value moves it to the left and reads "10% left"', Math.abs(preview().houses.at(-1)[2] - (lowered[2] - 72)) < 1e-6 && valueLabel('House left/right') === '10% left', `${preview().houses.at(-1)[2]} and ${valueLabel('House left/right')}`)
await act(async () => setInput(shiftInput, 0))
await settle()
check('   back at 0 it reads "centered" and the picture is centred again', valueLabel('House left/right') === 'centered' && Math.abs(preview().houses.at(-1)[2] - lowered[2]) < 1e-6)

console.log('2b. The house picture: another picture is dropped or pasted on it, and "Remove" takes it off the page')
{
  const image = () => document.querySelector('.cc-house-image')
  const name = () => document.querySelector('.cc-house .cc-file-name')?.textContent // the file name shown beside the picture
  const drawn = () => preview().houses.at(-1) // the house picture as last drawn on the preview
  const picture = () => document.querySelector('.cc-house-picture')
  const before = image().getAttribute('src')
  // The base of the house belongs to one picture. It is placed here, so that it can be seen going with the picture.
  await act(async () => setInput(document.getElementById('cc-house-base'), 40))
  check('the base of the house is placed at 40%, and the page address says so', valueLabel('House base') === '40%' && where.includes('houseBase=40'), `${valueLabel('House base')} and ${where}`)

  // A file dragged over the loaded picture and let go on it
  await act(async () => picture().dispatchEvent(new window.Event('dragover', { bubbles: true, cancelable: true })))
  check('while a file is dragged over the loaded picture, the picture is marked as one that takes it', picture().classList.contains('cc-dragging'))
  await dropFile(picture(), file('house2.png'))
  check('a file dropped on the loaded picture replaces it: another picture is shown, with the name of the new file, and the preview draws the new picture',
    image()?.getAttribute('src')?.startsWith('blob:') && image().getAttribute('src') !== before && name() === 'house2.png' && drawn()[1].picture === made.files['house2.png'],
    `${name()} and a picture ${drawn()[1].picture?.width} px wide drawn`)
  check('   the base of the house went with the old picture: the new one starts at "first guess", and the page address no longer holds it', valueLabel('House base') === 'first guess' && !where.includes('houseBase='), `${valueLabel('House base')} and ${where}`)
  check('   the mark for a dragged file is gone after the drop', !picture().classList.contains('cc-dragging'))
  await pasteFile(picture(), file('house3.png'))
  check('a picture pasted on the loaded picture (Ctrl+V) replaces it the same way', name() === 'house3.png' && drawn()[1].picture === made.files['house3.png'] && valueLabel('House base') === 'first guess', `${name()} and ${valueLabel('House base')}`)

  // "Remove"
  await pressButton('Remove')
  await settle()
  check('"Remove" takes the house picture off the page: the drop zone of Step 1 is back and no picture is shown', Boolean(byText('.cc-dropzone-title', 'Drop a house picture here')) && image() === null && picture() === null)
  check('   the card preview has no house any more, and no sky above it', preview().houses.length === 0 && preview().skies.length === 0, `${preview().houses.length} house draw(s) and ${preview().skies.length} sky draw(s)`)
  check('   the controls that belong to the picture are gone with it: no house slider, no base of the house, no AI button and no "Remove" button',
    houseSliderCount('House zoom') === 0 && houseSliderCount('House base') === 0 && document.getElementById('cc-house-base') === null && byText('button', 'Extend the bottom with AI') === undefined && byText('button', 'Remove') === undefined)
  check('   no message is shown', notice().length === 0, notice().join(' | '))

  // The picture of the sections after this one is loaded again, through the drop zone of the empty Step 1
  await chooseFile(document.querySelector('input[type=file]'), HOUSE)
  await settle()
  check('a picture loaded afterwards starts clean: it is the new file, drawn on the preview, with no base placed yet',
    name() === 'house.png' && drawn()[1].picture === made.files['house.png'] && preview().houses.length === 1 && valueLabel('House base') === 'first guess', `${name()}, ${valueLabel('House base')}`)
}

console.log('3. A plan sheet is uploaded for Level 1 (cut out through the Web Worker path)')
await chooseFile(document.querySelector('.cc-plan input[type=file]'), SHEET)
await settle(400)
check('a worker was started', made.workers === 1, String(made.workers))
// Since v1.2.13.21 no box is guessed when a sheet comes in (Michael, 2026-12-21): the sheet goes through the
// two automatic steps, finding the floor plan and removing the background. The box tool is for drawing by hand.
check('the plan comes in cut out by the automatic steps, with no box drawn',
  Boolean(byText('.cc-check', 'Inside check: 0 cut-out spots')) && document.querySelectorAll('.cc-box').length === 0,
  all('.cc-check').map((n) => n.textContent).join(' | '))
check('the cut-out can be downloaded', Boolean(byText('button', 'Download transparent PNG')))

console.log('   The sheet comes in with no tool for cutting by hand on (v1.2.13.24)')
// Since v1.2.13.24 the background removal is the one process of Step 2 (Michael, 2026-12-21: "these all look
// perfect"). The box tool and the Outline tool are in a closed section, "Cut by hand (optional)", and no tool
// is on when a sheet comes in: nothing is drawn on the sheet picture until one of the two is chosen.
const byHand = planSection('Cut by hand (optional)')
check('Step 2 has two collapsed sections, in this order: "Adjust" and below it "Cut by hand (optional)"',
  planSections().map((node) => node.querySelector('summary')?.textContent).join(' | ') === 'Adjust | Cut by hand (optional)', planSections().map((node) => node.querySelector('summary')?.textContent).join(' | '))
check('the by-hand section is closed when the sheet comes in', byHand?.hasAttribute('open') === false)
check('no tool for cutting by hand is on: neither "Boxes" nor "Outline" is lit', !toolOn('Boxes') && !toolOn('Outline'), `Boxes ${toolOn('Boxes')}, Outline ${toolOn('Outline')}`)
check('the layer over the sheet picture lets every click and drag through while no tool is on', boxLayer()?.classList.contains('cc-box-layer-off') === true, boxLayer()?.className)
const styleSheet = readFileSync(path.join(REPO, 'src/pages/ConceptCard.css'), 'utf8')
check('   (its style says so: the layer marked as off takes no pointer)', /\.cc-box-layer\.cc-box-layer-off\s*\{[^}]*pointer-events:\s*none;/.test(styleSheet))
check('the by-hand controls are inside the section: the switch between "Boxes" and "Outline", "Clear" and "Leave out blue dimension lines"',
  Boolean(byHand?.querySelector('.cc-segmented')) && [...byHand.querySelectorAll('button')].some((button) => button.textContent === 'Clear') && byHand.textContent.includes('Leave out blue dimension lines') && byHand.querySelectorAll('input[type=range]').length === 0,
  byHand?.textContent.slice(0, 80))
check('nothing of the by-hand section is shown before it is opened: neither its first line nor the hint about dragging a box',
  !shownText(document.querySelector('.cc-plan')).includes('Only if the automatic cut keeps something it should not') && !shownText(document.querySelector('.cc-plan')).includes('Drag a new box on the sheet'))
{
  const plan = document.querySelector('.cc-plan')
  const order = ['.cc-sheet-wrap', '.cc-plan-previews', '.cc-result'].map((selector) => placeInPage(plan.querySelector(selector)))
    .concat([placeInPage(planSection('Adjust')), placeInPage(byHand)])
  check('the order of Step 2 is: the sheet picture, the two previews ("Floor plan found", "Background removed"), the inside check with "Download transparent PNG", "Adjust", then "Cut by hand (optional)"',
    order.every((place, index) => place >= 0 && (index === 0 || place > order[index - 1])), order.join(' < '))
}
{
  const pointer = sheetPointer(boxLayer())
  const runsBefore = made.messages
  await act(async () => { pointer('pointerdown', 40, 30); pointer('pointermove', 120, 90) })
  check('a drag on the sheet picture draws nothing while no tool is on', document.querySelectorAll('.cc-box, .cc-box-draft').length === 0)
  await act(async () => { pointer('pointerup', 200, 160) })
  await settle(400)
  check('   and the plan is not cut again: it is still the automatic cut', made.messages === runsBefore && Boolean(byText('.cc-check', 'Inside check: 0 cut-out spots')) && document.querySelectorAll('.cc-box').length === 0,
    `${made.messages - runsBefore} run(s) and ${document.querySelector('.cc-check')?.textContent}`)
}

console.log('   The four sliders of Adjust, and the hatching switch (the background removal, v1.2.13.22)')
const adjust = planSection('Adjust')
const adjustSliders = [...adjust.querySelectorAll('input[type=range]')]
check('Adjust shows four sliders: Gap to close, Space around plan, Edge softness, Wall thickness',
  JSON.stringify(sliderLabels(adjust)) === JSON.stringify(['Gap to close', 'Space around plan', 'Edge softness', 'Wall thickness', 'Take away light hatching']),
  JSON.stringify(sliderLabels(adjust)))
const inTheMiddle = adjustSliders.map((input) => Number(input.getAttribute('value')) === (Number(input.getAttribute('min')) + Number(input.getAttribute('max'))) / 2)
check('every usual value is in the middle of its slider: 1..7 at 4, 0..24 at 12, 0..4 at 2, 1..3 at 2',
  inTheMiddle.every(Boolean) && JSON.stringify(adjustSliders.map(rangeOf)) === JSON.stringify(['range 1 7 1 4', 'range 0 24 1 12', 'range 0 4 1 2', 'range 1 3 1 2']),
  `${JSON.stringify(inTheMiddle)} ${JSON.stringify(adjustSliders.map(rangeOf))}`)
check('the values are shown as shares of the sheet width and as pixels: 0.4%, 1.2%, 2 px, 2 px',
  JSON.stringify([...adjust.querySelectorAll('.cc-slider-value')].map((node) => node.textContent)) === JSON.stringify(['0.4%', '1.2%', '2 px', '2 px']),
  JSON.stringify([...adjust.querySelectorAll('.cc-slider-value')].map((node) => node.textContent)))
check('light hatching is taken away by default (the switch is on)', adjust.querySelector('input[type=checkbox]')?.checked === true)
const gapInput = sliderNamed('cc-1-gap')
const runsBefore = made.messages
await act(async () => setInput(gapInput, 6))
await settle(500)
check('moving "Gap to close" shows the new value (0.6%) and cuts the sheet out again', document.getElementById('cc-1-gap').value === '6' && adjust.querySelector('.cc-slider-value').textContent === '0.6%' && made.messages === runsBefore + 1, `${adjust.querySelector('.cc-slider-value').textContent}; ${document.getElementById('cc-1-gap').value}, ${made.messages} message(s) to the worker, ${runsBefore} before`)
await act(async () => byText('button', 'Reset').click())
await settle(500)
check('Reset puts every slider back to its usual value', [...adjust.querySelectorAll('input[type=range]')].map((input) => input.value).join() === '4,12,2,2', [...adjust.querySelectorAll('input[type=range]')].map((input) => input.value).join())
check('the preview shows one floor plan, blurred and sharp', preview().glows.length === 1 && preview().plans.length === 1, `${preview().glows.length} glow draw(s) and ${preview().plans.length} plan draw(s)`)
const planDraw = preview().plans[0] // the sharp plan
// 387.72 px is 53.85% of the 720 px preview: the plan of this sheet is tall, so it is made a little narrower
// than 55% to end below the house base line. (394.27 px with the cut-out of the old automatic cut, before v1.2.13.22.)
check('the plan width is auto-fitted to stay below the house base line (about 388 px of 720)', Math.abs(planDraw[4] - 387.72) < 1e-3, String(planDraw[4]))
check('the plan ends at 88% of the card', Math.abs(planDraw[3] + planDraw[5] - 0.88 * 720) < 1e-6, String(planDraw[3] + planDraw[5]))
// The glow is not drawn straight onto the card (there a blur is cut off at the edges of the plan's box). The page makes a
// second canvas for it, larger than the box by three times the blur on every side, draws the plan on it with the blur,
// and draws that canvas onto the card with no filter. On the 720 px preview a glow size of 19 px on a 1280 card (the usual size since v1.2.13.26) is 10.6875 px.
const blurOnPreview = 19 * 720 / 1280
const margin = 3 * blurOnPreview // 32.0625 px
const [glowDraw] = preview().glows
const drawnOnGlow = glowDraw[1]._context.calls // what was drawn on the second canvas that holds the glow
check('the glow copy is blurred by 19 px on a 1280 card, scaled to the preview, on a canvas of its own',
  drawnOnGlow.length === 1 && drawnOnGlow[0][0] === 'drawImage' && drawnOnGlow[0][1] === planDraw[1] && drawnOnGlow[0].settings.filter === `blur(${blurOnPreview}px)`,
  JSON.stringify(drawnOnGlow.map((call) => [call[0], call[1] === planDraw[1] ? 'the plan' : 'something else', call.settings.filter])))
check('   that canvas is larger than the plan box by 3 x 10.6875 px on every side (452 px wide for a 387.72 px plan)',
  Math.abs(glowDraw[1].width - (planDraw[4] + 2 * margin)) < 1 && Math.abs(glowDraw[1].height - (planDraw[5] + 2 * margin)) < 1, `${glowDraw[1].width} x ${glowDraw[1].height} for a plan ${planDraw[4]} px wide`)
check('   and the plan is drawn on it in the middle, a margin of 32.0625 px from every edge',
  Math.abs(drawnOnGlow[0][2] - margin) < 1e-6 && Math.abs(drawnOnGlow[0][3] - margin) < 1e-6 && Math.abs(drawnOnGlow[0][4] - planDraw[4]) < 1e-6 && Math.abs(drawnOnGlow[0][5] - planDraw[5]) < 1e-6,
  drawnOnGlow[0].slice(2, 6).join(', '))
check('the glow canvas is drawn onto the card over the plan box and the margin around it (the glow is not cut off at the edges of the box), with no filter and at full opacity',
  Math.abs(glowDraw[2] - (planDraw[2] - margin)) < 1e-6 && Math.abs(glowDraw[3] - (planDraw[3] - margin)) < 1e-6 && Math.abs(glowDraw[4] - (planDraw[4] + 2 * margin)) < 1e-6 && Math.abs(glowDraw[5] - (planDraw[5] + 2 * margin)) < 1e-6
  && glowDraw.settings.filter === 'none' && glowDraw.settings.globalAlpha === 1,
  `${glowDraw.slice(2, 6).join(', ')}, filter ${glowDraw.settings.filter}, opacity ${glowDraw.settings.globalAlpha}`)
check('   just before the sharp plan, which is drawn in its box with no filter and at full opacity',
  preview().calls.indexOf(glowDraw) < preview().calls.indexOf(planDraw) && preview().calls.indexOf(glowDraw) === preview().calls.indexOf(planDraw) - 1
  && planDraw.settings.filter === 'none' && planDraw.settings.globalAlpha === 1,
  `${planDraw.settings.filter} and ${planDraw.settings.globalAlpha}`)

console.log('   The "Dark and glow" sliders')
// The four sliders of the second group of the card controls. On the 720 px preview, one percent of the card is 7.2 px,
// and a glow size of 19 px on a 1280 card is 19 x 720 / 1280 = 10.6875 px.
const glowSizeInput = sliderNamed('cc-slider-glow-size')
const glowStrengthInput = sliderNamed('cc-slider-glow-strength')
const fadeStartInput = sliderNamed('cc-slider-dark-starts-at')
const darknessInput = sliderNamed('cc-slider-darkness')
const groupTitles = () => [...cardControls().querySelectorAll('.cc-sub-title')].map((node) => node.textContent)
// Since v1.2.13.26 the Spacing block is not among the controls any more: it sits under the card preview, above the layout check (section 20).
check('the "Dark and glow" group is the second group of the card controls, right after Positioning (the Spacing block moved under the preview)', JSON.stringify(groupTitles()) === JSON.stringify(['Positioning', 'Dark and glow']), JSON.stringify(groupTitles()))
// What the blocks of the card controls are, from the title field to the buttons.
const blockKinds = () => [...cardControls().children].map((child) => child.classList.contains('cc-positioning') ? `group "${child.querySelector('.cc-sub-title')?.textContent}"` : child.classList.contains('cc-spacing') ? `block "${child.querySelector('.cc-sub-title')?.textContent}"` : child.classList.contains('cc-buttons') ? 'buttons' : 'title field')
check('   each group is a block of its own, in that order, after the title field and before the download buttons, with no Spacing block among them',
  blockKinds().join(' | ') === 'title field | group "Positioning" | group "Dark and glow" | buttons', blockKinds().join(' | '))
// The usual values since v1.2.13.26: the glow is 19 px; the dark fade begins at 40%, a fixed number that does not follow the house
// base line (Michael, 2026-12-21: "keep dark default what u have is good"); and the bottom of the card is 75% dark.
// (Before v1.2.13.26: 34 px, 40% and 97%.)
check('the four sliders are range inputs with the right ranges, steps and start values (19 px, 100%, 40%, 75%)',
  rangeOf(glowSizeInput) === 'range 0 60 1 19' && rangeOf(glowStrengthInput) === 'range 0 200 10 100' && rangeOf(fadeStartInput) === 'range 20 60 1 40' && rangeOf(darknessInput) === 'range 50 100 1 75',
  [glowSizeInput, glowStrengthInput, fadeStartInput, darknessInput].map(rangeOf).join(' | '))
check('the values read "19 px", "100%", "40%" and "75%"',
  valueLabel('Glow size') === '19 px' && valueLabel('Glow strength') === '100%' && valueLabel('Dark starts at') === '40%' && valueLabel('Darkness') === '75%',
  [valueLabel('Glow size'), valueLabel('Glow strength'), valueLabel('Dark starts at'), valueLabel('Darkness')].join(', '))
check('"Dark starts at" is a fixed number and does not follow the house base line: there is no button to make it follow, and no fadeStart in the address at its usual value',
  byText('button', 'Follow the house base line') === undefined && !where.includes('fadeStart='), where)
check('while the four are at their usual values, none of them is in the page address',
  !/glowSize=|glowStrength=|fadeStart=|darkness=/.test(where), where)

// Glow size: the blur used on the glow canvas of the plan, and the size of that canvas
const previewBlur = (glowSize) => glowSize * 720 / 1280 // a glow size is in pixels on a 1280 card
const blurOnGlowCanvas = (glow) => glow[1]._context.calls[0].settings.filter // the filter the plan was drawn with on the glow canvas
await act(async () => setInput(glowSizeInput, 40))
await settle()
const wideGlow = preview().glows[0]
const wideMargin = 3 * previewBlur(40) // 67.5 px
check('moving "Glow size" to 40 changes the blur used on the glow canvas: 40 px on a 1280 card is 22.5 px on the preview', blurOnGlowCanvas(wideGlow) === 'blur(22.5px)', blurOnGlowCanvas(wideGlow))
check('   the glow canvas grows with it: drawn 67.5 px beyond the plan box on every side, and that much larger',
  Math.abs(wideGlow[2] - (planDraw[2] - wideMargin)) < 1e-6 && Math.abs(wideGlow[3] - (planDraw[3] - wideMargin)) < 1e-6 && Math.abs(wideGlow[4] - (planDraw[4] + 2 * wideMargin)) < 1e-6 && Math.abs(wideGlow[5] - (planDraw[5] + 2 * wideMargin)) < 1e-6
  && Math.abs(wideGlow[1].width - (planDraw[4] + 2 * wideMargin)) < 1 && Math.abs(wideGlow[1].height - (planDraw[5] + 2 * wideMargin)) < 1,
  `${wideGlow.slice(2, 6).join(', ')}`)
check('   the sharp plan does not move', Math.abs(preview().plans[0][2] - planDraw[2]) < 1e-6 && Math.abs(preview().plans[0][4] - planDraw[4]) < 1e-6)
check('   the value reads "40 px"', valueLabel('Glow size') === '40 px', valueLabel('Glow size'))
check('   and the setting is written into the page address: glowSize=40', where.includes('glowSize=40'), where)
await act(async () => setInput(glowSizeInput, 0))
await settle()
check('at 0 px no glow is drawn: only the sharp plan, in its usual place', preview().glows.length === 0 && preview().plans.length === 1 && Math.abs(preview().plans[0][2] - planDraw[2]) < 1e-6, `${preview().glows.length} glow draw(s)`)
await act(async () => setInput(glowSizeInput, 19))
await settle()
check('   back at 19 px the glow is drawn again, blurred by 10.6875 px', preview().glows.length === 1 && blurOnGlowCanvas(preview().glows[0]) === 'blur(10.6875px)', preview().glows.length ? blurOnGlowCanvas(preview().glows[0]) : 'no glow')
check('   and it is left out of the page address again, back at its usual value', !where.includes('glowSize='), where)

// Glow strength: how many times the glow is drawn, and at what opacity
const glowOpacities = () => preview().glows.map((draw) => draw.settings.globalAlpha)
check('at 100% the glow is drawn once, at full opacity', preview().glows.length === 1 && glowOpacities().join() === '1', glowOpacities().join())
await act(async () => setInput(glowStrengthInput, 50))
await settle()
check('moving "Glow strength" to 50 draws the glow once at half opacity; the sharp plan is still drawn at full opacity',
  preview().glows.length === 1 && glowOpacities().join() === '0.5' && preview().plans.length === 1 && preview().plans[0].settings.globalAlpha === 1,
  `${preview().glows.length} glow draw(s) at ${glowOpacities().join()}`)
check('   the value reads "50%"', valueLabel('Glow strength') === '50%', valueLabel('Glow strength'))
check('   and the setting is written into the page address: glowStrength=50', where.includes('glowStrength=50'), where)
await act(async () => setInput(glowStrengthInput, 150))
await settle()
check('   to 150 draws it twice, at full opacity and then at half', preview().glows.length === 2 && glowOpacities().join() === '1,0.5', glowOpacities().join())
check('   both draws come from the same glow canvas, just before the sharp plan',
  preview().glows[0][1] === preview().glows[1][1] && preview().calls.indexOf(preview().glows[1]) === preview().calls.indexOf(preview().plans[0]) - 1)
await act(async () => setInput(glowStrengthInput, 0))
await settle()
check('   to 0 draws no glow: only the sharp plan', preview().glows.length === 0 && preview().plans.length === 1, `${preview().glows.length} glow draw(s)`)
await act(async () => setInput(glowStrengthInput, 100))
await settle()
check('   back at 100% the glow is drawn once at full opacity', preview().glows.length === 1 && glowOpacities().join() === '1', glowOpacities().join())
check('   and it is left out of the page address again', !where.includes('glowStrength='), where)

// Dark starts at, and Darkness: the colour stops of the fade gradient
const fadeStops = () => preview().fadeStops.map(([at, color]) => `${at} ${color}`).join(', ')
// The usual fade begins at 40% of the card (a fixed number: it does not follow the house base line) and is 75% dark at the bottom.
const usualStops = '0.4 rgba(0, 0, 0, 0), 0.6 rgba(0, 0, 0, 0.5722), 0.85 rgba(0, 0, 0, 0.7191), 1 rgba(0, 0, 0, 0.75)'
check('at the start values the fade gradient has the four usual stops', fadeStops() === usualStops, fadeStops())
await act(async () => setInput(fadeStartInput, 20))
await settle()
check('moving "Dark starts at" to 20 moves the stops of the fade gradient up the card: 0.2, 0.4667, 0.8 and 1, with the same colours',
  fadeStops() === '0.2 rgba(0, 0, 0, 0), 0.4667 rgba(0, 0, 0, 0.5722), 0.8 rgba(0, 0, 0, 0.7191), 1 rgba(0, 0, 0, 0.75)', fadeStops())
check('   the value reads "20%"', valueLabel('Dark starts at') === '20%', valueLabel('Dark starts at'))
check('   and the setting is written into the page address: fadeStart=20', where.includes('fadeStart=20'), where)
check('   no button to follow the house base line appears next to the value: the start never follows the line', byText('button', 'Follow the house base line') === undefined)
await act(async () => setInput(fadeStartInput, 40))
await settle()
check('back at 40, its usual value, the stops are the usual ones again and the setting leaves the page address',
  valueLabel('Dark starts at') === '40%' && fadeStops() === usualStops && !where.includes('fadeStart='), `${valueLabel('Dark starts at')} and ${where}`)
await act(async () => setInput(darknessInput, 100))
await settle()
check('moving "Darkness" to 100 makes the bottom of the card fully black: the colours become 0, 0.7629, 0.9588 and 1 at the usual places',
  fadeStops() === '0.4 rgba(0, 0, 0, 0), 0.6 rgba(0, 0, 0, 0.7629), 0.85 rgba(0, 0, 0, 0.9588), 1 rgba(0, 0, 0, 1)', fadeStops())
check('   the value reads "100%"', valueLabel('Darkness') === '100%', valueLabel('Darkness'))
check('   and the setting is written into the page address: darkness=100', where.includes('darkness=100'), where)
await act(async () => setInput(darknessInput, 75))
await settle()
check('   back at 75 the colours are the usual ones', fadeStops() === usualStops, fadeStops())
check('none of the four sliders moves the floor plan', Math.abs(preview().plans[0][2] - planDraw[2]) < 1e-6 && Math.abs(preview().plans[0][3] - planDraw[3]) < 1e-6 && Math.abs(preview().plans[0][4] - planDraw[4]) < 1e-6)

console.log('3b. Cut by hand: the box tool, once it is chosen under "Cut by hand (optional)"')
{
  const byHand = planSection('Cut by hand (optional)')
  check('the sheet picture has a layer over it on which boxes can be dragged', Boolean(boxLayer()))
  const cutoutWidth = () => preview().plans.at(-1)?.[1].width // the canvas of the floor plan as last drawn on the preview
  const before = cutoutWidth() // the automatic cut
  const pointer = sheetPointer(boxLayer())
  // In a browser a click on the summary opens the section. The stand-in document has no such action of its own,
  // so the test opens it as the browser would.
  const openByHand = async () => { await act(async () => byHand.setAttribute('open', '')) }
  await openByHand()
  check('opened, the section shows its first line and its two tools. No tool is on yet: the layer still lets clicks through and "Clear" is switched off',
    byHand.hasAttribute('open') && shownText(byHand).includes('Only if the automatic cut keeps something it should not') && !toolOn('Boxes') && !toolOn('Outline')
    && boxLayer().classList.contains('cc-box-layer-off') && byText('button', 'Clear')?.disabled === true,
    `Boxes ${toolOn('Boxes')}, Clear ${byText('button', 'Clear')?.disabled}`)
  await act(async () => { pointer('pointerdown', 40, 30); pointer('pointermove', 120, 90); pointer('pointerup', 120, 90) })
  check('so a drag on the sheet picture still draws nothing', document.querySelectorAll('.cc-box, .cc-box-draft').length === 0)
  const runsBefore = made.messages
  await act(async () => toolButton('Boxes').click())
  await settle()
  check('choosing "Boxes" turns the box tool on: the switch shows it, the layer over the sheet takes the pointer, and the plan is still the automatic cut (it is not cut again)',
    toolOn('Boxes') && !toolOn('Outline') && !boxLayer().classList.contains('cc-box-layer-off') && Boolean(byText('.cc-check', 'Inside check: 0 cut-out spots')) && cutoutWidth() === before && made.messages === runsBefore,
    `${document.querySelector('.cc-check')?.textContent}; ${made.messages - runsBefore} run(s)`)
  check('the hint of the box tool is shown now', shownText(byHand).includes('Drag a new box on the sheet'))
  await act(async () => { pointer('pointerdown', 200, 150); pointer('pointerup', 205, 153) })
  await settle(400)
  check('a click on the sheet does not make a box', Boolean(before) && cutoutWidth() === before && !document.body.textContent.includes('Box cut:'))
  await act(async () => { pointer('pointerdown', 40, 30); pointer('pointermove', 120, 90) })
  check('while a box is dragged it is drawn on the sheet', document.querySelectorAll('.cc-box-draft').length === 1)
  await act(async () => { pointer('pointerup', 200, 160) })
  await settle(400)
  check('a dragged box becomes a box cut, and the page says so', document.body.textContent.includes('Box cut: everything outside the 1 box was cut off.'), document.querySelector('.cc-check')?.textContent)
  check('the cut-out is the box itself (160 x 130 px of the sheet): the lines of the box are not part of the cut-out', cutoutWidth() === 160 && preview().plans.at(-1)[1].height === 130, `${cutoutWidth()} x ${preview().plans.at(-1)?.[1].height}`)
  check('the box stays drawn on the sheet', document.querySelectorAll('.cc-box').length === 1 && document.querySelectorAll('.cc-box-draft').length === 0)
  check('the sliders of the automatic cut are put away during a box cut; the by-hand section stays', planSection('Adjust') === undefined && planSection('Cut by hand (optional)') === byHand)
  check('"Leave out blue dimension lines" can be switched, and is on', shownText(byHand).includes('Leave out blue dimension lines') && byHand.querySelector('.cc-figure-tools input[type=checkbox]')?.checked === true)
  check('"Clear" can be pressed', byText('button', 'Clear')?.disabled === false)
  await act(async () => { pointer('pointerdown', 200, 160); pointer('pointermove', 230, 190); pointer('pointerup', 230, 190) })
  await settle(400)
  check('dragging a corner of a box resizes it: the box, and so the cut-out, is now 190 x 160 px',
    cutoutWidth() === 190 && preview().plans.at(-1)[1].height === 160, `${cutoutWidth()} x ${preview().plans.at(-1)?.[1].height}`)
  await act(async () => { pointer('pointerdown', 120, 90); pointer('pointermove', 140, 100); pointer('pointerup', 140, 100) })
  await settle(400)
  check('dragging the middle of a box moves it 20 px to the right and 10 px down: the box on the sheet now starts at 15% of the width and 13.33% of the height',
    document.querySelector('.cc-box').style.left === '15%' && document.querySelector('.cc-box').style.top.startsWith('13.33'), `${document.querySelector('.cc-box').style.left} ${document.querySelector('.cc-box').style.top}`)
  await act(async () => { pointer('pointerdown', 270, 220); pointer('pointermove', 300, 240); pointer('pointerup', 380, 280) })
  await settle(400)
  check('a second box joins the first: the cut-out covers both boxes (x 60..380 and y 40..280 of the sheet, with the band)', document.body.textContent.includes('Box cut: everything outside the 2 boxes was cut off.') && cutoutWidth() === 320, String(cutoutWidth()))
  await act(async () => byText('button', 'Clear').click())
  await settle(400)
  check('"Clear" returns to the automatic cut: no tool is on (the switch shows none and the layer lets clicks through), no box is drawn, the sliders of Adjust are back, and the result is no longer a box cut',
    !toolOn('Boxes') && boxLayer().classList.contains('cc-box-layer-off') && document.querySelectorAll('.cc-box').length === 0 && planSection('Adjust') !== undefined && planSection('Adjust').querySelectorAll('input[type=range]').length === 4
    && Boolean(byText('.cc-check', 'Inside check: 0 cut-out spots')) && !document.body.textContent.includes('Box cut:') && cutoutWidth() === before,
    `${document.querySelector('.cc-check')?.textContent}; ${cutoutWidth()} px wide`)
  // A tool that was chosen but not used: "Clear" only switches it off
  const runsBeforeUnused = made.messages
  await act(async () => toolButton('Boxes').click())
  await act(async () => byText('button', 'Clear').click())
  await settle(400)
  check('a tool chosen and then cleared with nothing drawn is only switched off: the plan is not cut again and stays the automatic cut',
    !toolOn('Boxes') && made.messages === runsBeforeUnused && Boolean(byText('.cc-check', 'Inside check: 0 cut-out spots')) && cutoutWidth() === before, `${made.messages - runsBeforeUnused} run(s)`)
}

console.log('3c. Cut by hand: the Outline tool, an outline of straight lines clicked on the sheet picture')
{
  const byHand = planSection('Cut by hand (optional)')
  const layer = boxLayer()
  layer.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 300 })
  const pointer = (type, x, y) => {
    const event = new window.Event(type, { bubbles: true })
    Object.defineProperties(event, { clientX: { value: x }, clientY: { value: y }, pointerId: { value: 1 } })
    layer.dispatchEvent(event)
  }
  const click = async (x, y) => { await act(async () => { pointer('pointerdown', x, y); pointer('pointerup', x, y) }) }
  const cutoutWidth = () => preview().plans.at(-1)?.[1].width
  const automatic = cutoutWidth()
  await act(async () => byText('button', 'Outline').click())
  await settle()
  check('the Outline tool can be chosen: the switch shows it in place of "Boxes", and its hint is shown', toolOn('Outline') && !toolOn('Boxes') && shownText(byHand).includes('straight-line outline'))
  await click(40, 40)
  await click(360, 40)
  check('two corners are not an outline yet: the cut-out is still the automatic one', document.querySelectorAll('.cc-point').length === 2 && cutoutWidth() === automatic)
  await click(360, 200)
  await click(200, 200)
  await click(200, 260)
  await click(40, 260)
  await settle(400)
  check('with three corners or more the outline closes itself and the plan is cut: an L of 320 x 220 px, and the lines of the outline are not part of the cut-out',
    document.body.textContent.includes('Outline cut: everything outside the outline was cut off.') && cutoutWidth() === 320 && preview().plans.at(-1)[1].height === 220,
    `${cutoutWidth()} x ${preview().plans.at(-1)?.[1].height}`)
  await act(async () => { pointer('pointerdown', 200, 260); pointer('pointermove', 260, 260); pointer('pointerup', 260, 260) })
  await settle(400)
  check('a corner of the outline can be dragged: the cut-out is as wide as before the corner moved (the outline still reaches x 360)', cutoutWidth() === 320 && document.querySelectorAll('.cc-point').length === 6, String(cutoutWidth()))
  await act(async () => byText('button', 'Undo point').click())
  await settle(400)
  check('"Undo point" removes the last corner: with five left the outline is still closed and cut', document.querySelectorAll('.cc-point').length === 5 && document.body.textContent.includes('Outline cut:'))
  // Three more corners off: with two left the outline is open and cuts nothing
  for (let i = 0; i < 3; i++) {
    await act(async () => byText('button', 'Undo point').click())
    await settle(400)
  }
  check('with fewer than three corners the outline cuts nothing: the plan is back at the automatic cut',
    document.querySelectorAll('.cc-point').length === 2 && Boolean(byText('.cc-check', 'Inside check: 0 cut-out spots')) && !document.body.textContent.includes('Outline cut:') && cutoutWidth() === automatic,
    `${document.querySelectorAll('.cc-point').length} corner(s) and ${document.querySelector('.cc-check')?.textContent}`)
  await act(async () => byText('button', 'Clear').click())
  await settle(400)
  check('"Clear" removes the outline, switches the tool off and leaves the plan at the automatic cut', document.querySelectorAll('.cc-point').length === 0 && !toolOn('Outline') && boxLayer().classList.contains('cc-box-layer-off') && cutoutWidth() === automatic, String(cutoutWidth()))
}

console.log('4. Level 2 is added, so two plans go on the card')
await act(async () => byText('button', 'Add a Level 2 plan').click())
await settle()
check('a second plan block appears', all('.cc-plan').length === 2)
await chooseFile(all('.cc-plan input[type=file]')[1], SHEET2)
await settle(400)
check('the plan size slider switches to 44% for two plans', valueLabel('Floor plan size') === '44%', valueLabel('Floor plan size'))
const [leftDraw, rightDraw] = preview().plans // the sharp plans; their glows are drawn just before them
check('both plans are 44% wide', Math.abs(leftDraw[4] - 0.44 * 720) < 1e-6 && Math.abs(rightDraw[4] - 0.44 * 720) < 1e-6)
check('Level 1 is on the left and Level 2 on the right, with a gap of 3% of the card', leftDraw[2] < rightDraw[2] && Math.abs(rightDraw[2] - (leftDraw[2] + leftDraw[4]) - 0.03 * 720) < 1e-6, `${leftDraw[2]} and ${rightDraw[2]}`)
check('both end at 88%', Math.abs(leftDraw[3] + leftDraw[5] - 0.88 * 720) < 1e-6 && Math.abs(rightDraw[3] + rightDraw[5] - 0.88 * 720) < 1e-6)
check('each plan has its own glow canvas, drawn just before the plan: two glows and two sharp plans',
  preview().glows.length === 2 && preview().glows[0][1] !== preview().glows[1][1]
  && preview().calls.indexOf(preview().glows[0]) === preview().calls.indexOf(leftDraw) - 1 && preview().calls.indexOf(preview().glows[1]) === preview().calls.indexOf(rightDraw) - 1,
  `${preview().glows.length} glow draw(s)`)
check('each glow canvas holds its own plan, blurred by 10.6875 px',
  preview().glows.every((glow, index) => glow[1]._context.calls.length === 1 && glow[1]._context.calls[0][1] === preview().plans[index][1] && blurOnGlowCanvas(glow) === 'blur(10.6875px)'),
  preview().glows.map((glow) => blurOnGlowCanvas(glow)).join(' | '))

// The "Floor plans left/right" slider moves both plans sideways, by a share of the card width
const planShiftInput = all('input[type=range]').find((input) => input.id === 'cc-slider-floor-plans-left/right')
await act(async () => setInput(planShiftInput, 5))
await settle()
const [shiftLeft, shiftRight] = preview().plans // the sharp plans
check('moving "Floor plans left/right" moves both floor plans sideways in what is drawn: 5% = 36 px to the right',
  Math.abs(shiftLeft[2] - (leftDraw[2] + 36)) < 1e-6 && Math.abs(shiftRight[2] - (rightDraw[2] + 36)) < 1e-6 && Math.abs(shiftLeft[3] - leftDraw[3]) < 1e-6,
  `${shiftLeft[2]} and ${shiftRight[2]}`)
check('   the value reads "5% right"', valueLabel('Floor plans left/right') === '5% right', valueLabel('Floor plans left/right'))
await act(async () => setInput(planShiftInput, 0))
await settle()
check('   back at 0 it reads "centered" and the plans are where they were', valueLabel('Floor plans left/right') === 'centered' && Math.abs(preview().plans[0][2] - leftDraw[2]) < 1e-6, valueLabel('Floor plans left/right'))

const titleInput = document.getElementById('cc-title')
await act(async () => setInput(titleInput, 'The Spur'))
await settle()
check('the title is drawn on the preview', preview().titles.includes('The Spur'), preview().titles.join(' | '))

// The two title sliders move the title that is drawn. On the 720 px preview the title starts at
// x = 72 x 720 / 1280 = 40.5. Its usual place is 3% lower than the place in the layout (141.4 x 720 / 1280 = 79.5375):
// the "Title up/down" slider sits at 3, so the baseline is at 79.5375 + 3 x 7.2 = 101.1375 (the capital letters start
// 53.1 px, 7.4%, below the top edge; before this change the baseline was 66.0375). One percent of the card is 7.2 px.
console.log('   The two title sliders')
const titleXInput = all('input[type=range]').find((input) => input.id === 'cc-slider-title-left/right')
const titleYInput = all('input[type=range]').find((input) => input.id === 'cc-slider-title-up/down')
const titleDraws = () => preview().titleDraws
const titleXs = () => titleDraws().map((draw) => draw[1])
const titleBaselines = () => titleDraws().map((draw) => draw[2])
const titlePlaces = () => titleDraws().map(([text, x, baseline]) => `${text} at x ${x}, baseline ${baseline}`).join(' | ')
// True when every number in `values` is within a millionth of `expected`
const allNear = (values, expected) => values.length > 0 && values.every((value) => Math.abs(value - expected) < 1e-6)
const attribute = (input, name) => input?.getAttribute(name)
check('both title sliders are range inputs: left/right from -10 to 20 and up/down from -2 to 15, in steps of 1',
  attribute(titleXInput, 'type') === 'range' && attribute(titleXInput, 'min') === '-10' && attribute(titleXInput, 'max') === '20' && attribute(titleXInput, 'step') === '1'
  && attribute(titleYInput, 'type') === 'range' && attribute(titleYInput, 'min') === '-2' && attribute(titleYInput, 'max') === '15' && attribute(titleYInput, 'step') === '1',
  `${attribute(titleXInput, 'min')} to ${attribute(titleXInput, 'max')} and ${attribute(titleYInput, 'min')} to ${attribute(titleYInput, 'max')}`)
check('at its usual value (3) the title is drawn at x 40.5 and baseline 101.1375 (twice: shadow and letters), and the value reads "normal"',
  allNear(titleXs(), 40.5) && allNear(titleBaselines(), 101.1375) && titleDraws().length === 2 && valueLabel('Title up/down') === 'normal', `${titlePlaces()} and ${valueLabel('Title up/down')}`)
check('   the capital letters then start 101.1375 - 0.7 x 68.63 = 53.1 px below the top edge: 7.4% of the preview', Math.abs(101.1375 - 0.7 * 68.63 - 53.1) < 0.01, String(101.1375 - 0.7 * 68.63))
check('   and titleShiftY is not in the page address at that value', !where.includes('titleShiftY='), where)
await act(async () => setInput(titleXInput, 10))
await settle()
check('moving "Title left/right" moves the title sideways in what is drawn: 10% = 72 px to the right (x 112.5), same baseline',
  allNear(titleXs(), 40.5 + 72) && allNear(titleBaselines(), 101.1375), titlePlaces())
check('   the value reads "10% right"', valueLabel('Title left/right') === '10% right', valueLabel('Title left/right'))
await act(async () => setInput(titleXInput, -5))
await settle()
check('   a negative value moves it to the left (x 4.5) and reads "5% left"', allNear(titleXs(), 40.5 - 36) && valueLabel('Title left/right') === '5% left', `${titlePlaces()} and ${valueLabel('Title left/right')}`)
await act(async () => setInput(titleXInput, 0))
await settle()
check('   back at 0 it reads "no shift" and the title is drawn where it was', valueLabel('Title left/right') === 'no shift' && allNear(titleXs(), 40.5), valueLabel('Title left/right'))
await act(async () => setInput(titleYInput, 5))
await settle()
check('moving "Title up/down" to 5 moves the title down in what is drawn: 2% below its usual place = 14.4 px (baseline 115.5375), same x',
  allNear(titleBaselines(), 101.1375 + 14.4) && allNear(titleXs(), 40.5), titlePlaces())
check('   the value reads "5% down"', valueLabel('Title up/down') === '5% down', valueLabel('Title up/down'))
check('   and titleShiftY=5 is in the page address', where.includes('titleShiftY=5'), where)
await act(async () => setInput(titleYInput, 0))
await settle()
check('at 0 the title is 3% (21.6 px) above its usual place (baseline 79.5375) and reads "no shift"', allNear(titleBaselines(), 101.1375 - 21.6) && valueLabel('Title up/down') === 'no shift', `${titlePlaces()} and ${valueLabel('Title up/down')}`)
await act(async () => setInput(titleYInput, -2))
await settle()
check('   a negative value moves it further up (2% = 14.4 px, baseline 65.1375) and reads "2% up"', allNear(titleBaselines(), 79.5375 - 14.4) && valueLabel('Title up/down') === '2% up', `${titlePlaces()} and ${valueLabel('Title up/down')}`)
await act(async () => setInput(titleYInput, 3))
await settle()
check('   back at 3, its usual value, it reads "normal" again, the title is drawn where it was, and titleShiftY leaves the address',
  valueLabel('Title up/down') === 'normal' && allNear(titleBaselines(), 101.1375) && !where.includes('titleShiftY='), `${valueLabel('Title up/down')} and ${where}`)

console.log('5. Downloads')
// Since 2026-12-20 the finished PNG is drawn by Inkscape (see renderedCardPng in ConceptCard.jsx): the page hands the
// Inkscape worker the card's numbers in a queued row of the renders table and waits for the PNG. In this stand-in
// the worker answers at once, with a known file (library.jobAnswer in the stand-in for the table).
const U5 = uploads.length
const savedBeforeDownloads = savedPngs.length // canvases handed in for saving before the downloads
const toReference = 1280 / 720 // the preview is 720 px wide; the numbers in a job are for a 1280 px card
const round4 = (value) => Math.round(value * 10000) / 10000
// The preview's numbers are rounded to 4 decimals, so a scaled one can be a few ten-thousandths off
const nearly = (a, b) => Math.abs(a - b) < 0.002
const boxSides = ['x', 'y', 'width', 'height']
const buttonTextsNow = () => all('.cc-buttons button').map((button) => `${button.textContent.trim()}${button.disabled ? ' (switched off)' : ''}`)
const jobRows = () => inserts.filter((row) => row.metadata?.status === 'queued')
const savedRows = () => inserts.filter((row) => row.is_favorited === true)
const fileBehind = (download) => blobFiles.get(download.address) // the file behind a download

await act(async () => byText('button', 'Download PNG 1280').click())
check('while Inkscape draws, that button says so, and the other download button is switched off until it is done',
  buttonTextsNow().join(' | ') === 'Rendering in Inkscape... (switched off) | Download PNG 2048 (switched off) | 💾 Save to Library', buttonTextsNow().join(' | '))
await waitFor(() => downloads.length === 1)
await act(async () => byText('button', 'Download PNG 2048').click())
await waitFor(() => downloads.length === 2)
check('two PNG files were handed to the browser', downloads.map((d) => d.name).join(', ') === 'concept-card-1280.png, concept-card-2048.png', downloads.map((d) => d.name).join(', '))
const handedFiles = await Promise.all(downloads.map(async (download) => ({ type: fileBehind(download)?.type, text: await fileBehind(download)?.text() })))
check('both are the PNG Inkscape drew (the worker\'s file, fetched from its address); no card was drawn in the browser for them',
  handedFiles.map((file) => `${file.type} ${file.text}`).join(' | ') === `image/png ${WORKER_FILE} | image/png ${WORKER_FILE}`
  && savedPngs.slice(savedBeforeDownloads).every((png) => png.size !== 1280 && png.size !== 2048),
  `${JSON.stringify(handedFiles)} and canvases handed in since: ${savedPngs.slice(savedBeforeDownloads).map((png) => png.size).join(', ')}`)
check('the worker\'s file was fetched from the address it wrote into the row, once per download',
  fetched.join(' | ') === 'https://example.com/storage/inkscape-card.png | https://example.com/storage/inkscape-card.png', fetched.join(' | '))
check('each download is one job for Inkscape: two rows marked as queued, for a 1280 and a 2048 px card',
  jobRows().length === 2 && jobRows().map((row) => `${row.metadata.size}/${row.options.size}`).join(',') === '1280/1280,2048/2048',
  JSON.stringify(jobRows().map((row) => [row.metadata.size, row.options.size])))
const firstJob = jobRows()[0]
check('a job is not a saved card: of the same kind, not a favourite, queued, in the page\'s profile',
  firstJob.render_type === 'concept-card' && firstJob.is_favorited === false && firstJob.metadata.status === 'queued' && firstJob.metadata.profile_id === 'maca',
  JSON.stringify({ render_type: firstJob.render_type, is_favorited: firstJob.is_favorited, metadata: firstJob.metadata }))
const storageUrl = (fileName) => 'https://example.com/storage/' + uploads.slice(U5).find((u) => u.fileName === fileName).name
check('the job carries the title and the pictures at web addresses: the house picture and the two finished cut-outs, each put in storage once for both downloads',
  firstJob.options.title === 'The Spur' && firstJob.options.hero === storageUrl('house.png') && firstJob.options.plans.join() === [storageUrl('level-1-plan.png'), storageUrl('level-2-plan.png')].join()
  && uploads.slice(U5).map((u) => u.fileName).join(',') === 'house.png,level-1-plan.png,level-2-plan.png',
  `${firstJob.options.title} | ${firstJob.options.hero} | ${firstJob.options.plans} | ${uploads.slice(U5).map((u) => u.fileName)}`)

// What the preview shows is what the job says: every number of the job is the preview's, scaled from 720 to 1280 px
const jobCard = firstJob.options.card
const previewNow = preview()
const houseNow = previewNow.houses.at(-1) // the house picture as last drawn on the preview: [kind, picture, x, y, width, height]
const skyNow = previewNow.skies[0] // the sky above the picture, if any: as high as the gap above the picture and the fade over its top
const skyTopNow = skyNow ? (skyNow[5] / 2 <= 0.06 * houseNow[5] ? skyNow[5] / 2 : skyNow[5] - 0.06 * houseNow[5]) : 0
check('the job\'s card is a 1280 px card, with every number in its pixels', jobCard.cardSize === 1280 && jobRows()[1].options.card.cardSize === 1280, String(jobCard.cardSize))
check('the house box in the job is the one the preview shows, with the sky above it',
  boxSides.every((name, index) => nearly(jobCard.house[name], houseNow[2 + index] * toReference)) && nearly(jobCard.house.skyTop, skyTopNow * toReference),
  `${JSON.stringify(jobCard.house)} for a preview box ${houseNow.slice(2, 6)} and a sky ${skyNow?.slice(2, 6)}`)
check('the floor plan boxes in the job are the ones the preview shows',
  jobCard.plans.length === previewNow.plans.length && jobCard.plans.every((box, index) => boxSides.every((name, side) => nearly(box[name], previewNow.plans[index][2 + side] * toReference))),
  `${JSON.stringify(jobCard.plans)} for preview boxes ${JSON.stringify(previewNow.plans.map((draw) => draw.slice(2, 6)))}`)
// The usual fade begins at 40% and ends at 75% dark, and the usual glow is 19 px
check('the dark fade in the job is the preview\'s four stops',
  JSON.stringify(jobCard.fade) === JSON.stringify([{ at: 0.4, opacity: 0 }, { at: 0.6, opacity: 0.5722 }, { at: 0.85, opacity: 0.7191 }, { at: 1, opacity: 0.75 }]), JSON.stringify(jobCard.fade))
check('the glow in the job is the usual one: 19 px on the 1280 px card, at full strength (Inkscape scales it with the card)',
  jobCard.glowBlur === 19 && jobCard.glowStrength === 1 && jobRows()[1].options.card.glowBlur === 19, `${jobCard.glowBlur} and ${jobCard.glowStrength}`)
const titleNow = previewNow.titleDraws[0] // [text, x, baseline]
check('the title in the job is where the preview draws it, broken into lines with the title font',
  jobCard.title.lines.join('/') === 'The Spur' && nearly(jobCard.title.x, titleNow[1] * toReference) && nearly(jobCard.title.baseline, titleNow[2] * toReference) && jobCard.title.fontSize === 122,
  `${JSON.stringify(jobCard.title)} for a preview title at ${titleNow.slice(1)}`)
const logoNow = previewNow.logos[0]
check('the logo in the job is where the preview shows it',
  logoNow && boxSides.every((name, index) => nearly(jobCard.logo[name], logoNow[2 + index] * toReference)), `${JSON.stringify(jobCard.logo)} for ${logoNow?.slice(2, 6)}`)
check('both downloads asked for the same card, in two sizes',
  JSON.stringify(jobCard) === JSON.stringify(jobRows()[1].options.card) && firstJob.options.hero === jobRows()[1].options.hero && firstJob.options.plans.join() === jobRows()[1].options.plans.join())
check('after the downloads the buttons are back', buttonTextsNow().join(' | ') === 'Download PNG 1280 | Download PNG 2048 | 💾 Save to Library', buttonTextsNow().join(' | '))
check('no notice about the PNG', notice().length === 0, notice().join(' | '))
console.log('6. Level 2 is removed again')
// Since v1.2.13.27 every level has a "Remove" button (until v1.2.13.26 only Level 2 had one, called "Remove Level 2")
check('the block of Level 2 has a "Remove" button', Boolean(planRemoveButton(1)))
await act(async () => planRemoveButton(1)?.click())
await settle()
check('one plan block is left', all('.cc-plan').length === 1)
check('the preview shows one plan again', preview().glows.length === 1 && preview().plans.length === 1, `${preview().glows.length} glow draw(s) and ${preview().plans.length} plan draw(s)`)
check('the plan size goes back to 54% (auto-fitted for this tall plan)', valueLabel('Floor plan size') === '54%', valueLabel('Floor plan size'))

console.log('7. The AI step with an uploaded file')
// Since commit 6d1a0fa the AI answer is not used as it comes: the page draws the original picture and the
// AI answer on a canvas (the composite), saves it and loads that back from a blob: address.
const houseSrc = () => document.querySelector('.cc-house-image')?.getAttribute('src')
const houseName = () => document.querySelector('.cc-house .cc-file-name')?.textContent
const drawnHouse = () => preview().houses.at(-1)?.[1] // the picture that was last drawn as the house
const beforeAi = houseSrc()
await act(async () => byText('button', 'Extend the bottom with AI').click())
await settle()
check('the file was put in storage first', uploads.length === U5 + 4 && uploads[U5 + 3].fileName === 'house.png', JSON.stringify(uploads.slice(U5)))
check('one request went to the AI step', requests.length === 1 && requests[0].address === 'https://n8n.empowerbuilding.ai/webhook/rt-image-edit')
// Since commit 4bdafb1 the AI is asked for a square picture (1:1) with the bottom extended
check('the request asks for a 1:1 picture with the bottom extended', JSON.stringify({ ...requests[0].body, prompt: '' }) === JSON.stringify({
  imageUrl: 'https://example.com/storage/' + uploads[U5 + 3].name, // the house picture the AI step put in storage (the downloads put two before it)
  targetRatio: '1:1',
  expandDirection: 'bottom',
  prompt: '',
  maskBase64: null,
  options: { targetRatio: '1:1', expandDirection: 'bottom', hasMask: false },
  profileId: 'maca',
}), JSON.stringify(requests[0].body))
// Since 2026-12-19 (Tony, on Mitch's word) the AI is also told what to keep. The wording is the one of the
// desktop card script that made the approved catalog cards; before, the request went out with an empty prompt.
// Since 2026-12-19 (Tony, on Mitch's word) the AI is also told what to keep. The wording is the one of the
// desktop card script that made the approved catalog cards; before, the request went out with an empty prompt.
if (byText('button', 'Add room around the house with AI')) {
  check('the request tells the AI to keep the house as it is and to make the new lawn sharp (the wording of the catalog card script)',
    requests[0].body.prompt === EXTEND_PROMPT, requests[0].body.prompt)
} else {
  console.log('  skipped  the wording sent to the AI: this copy of the page is from before 2026-12-19 (git pull brings it)')
}
const composite = drawnHouse()?.picture // the pretend picture behind the blob: address, with the canvas it was saved from
const compositeDraws = composite?.compositeOf?._context.calls || []
check('after the AI step the house picture is the composite, loaded back from a blob: address (not the AI answer as it came)',
  houseSrc()?.startsWith('blob:') && houseSrc() !== beforeAi && Boolean(composite?.compositeOf) && composite.width === 400 && composite.height === 400,
  `${houseSrc()} and ${JSON.stringify(composite && { width: composite.width, height: composite.height })}`)
check('its name ends with "(Extended High-Res)"', houseName()?.endsWith('(Extended High-Res)'), houseName())
check('the original picture is drawn on top of the composite, at its full size',
  compositeDraws[0]?.[0] === 'drawImage' && compositeDraws[0][1].picture?.kind === 'house' && !compositeDraws[0][1].picture.compositeOf && compositeDraws[0].slice(2, 6).join(',') === '0,0,400,400',
  JSON.stringify(compositeDraws[0]?.slice(0, 6)))
check('this original is square, so no rows are left for the AI part below it', compositeDraws.length === 1, JSON.stringify(compositeDraws.map((call) => call[0])))
check('the AI answer itself is not the house picture', preview().houses.every((call) => call[1].src !== 'https://example.com/ai-result.png'), String(drawnHouse()?.src))
check('the composite is the only house picture drawn (the old picture is not drawn next to it)', preview().houses.length === 1)
check('no notice after the AI step', notice().length === 0, notice().join(' | '))

console.log('8. The AI step fails: the picture stays and a plain message appears')
requests.length = 0
globalThis.fetch = async () => ({ ok: false, status: 500, json: async () => null })
const beforeFailure = houseSrc()
await act(async () => byText('button', 'Extend the bottom with AI').click())
await settle()
check('the picture is still the one from before', houseSrc() === beforeFailure && houseSrc()?.startsWith('blob:'), houseSrc())
check('nothing was uploaded for this try: the house picture is no longer an uploaded file', uploads.length === U5 + 4, String(uploads.length - U5))
check('a plain message is shown', notice()[0] === 'The AI step did not finish. Your picture is unchanged. Please try again.', notice().join(' | '))

console.log('9. Another tool sends a card: hero, plan sheets and title')
globalThis.fetch = async (address, options) => {
  requests.push({ address, body: JSON.parse(options.body) })
  return { ok: true, status: 200, json: async () => ({ enhanced_image_url: 'https://example.com/ai-result.png' }) }
}
await openPage('/concept-card?hero=https%3A%2F%2Fexample.com%2Fhouse.jpg&plan1=https%3A%2F%2Fexample.com%2Flevel1.png&title=The%20Spur')
check('the house picture was loaded from the address', document.querySelector('.cc-house-image')?.getAttribute('src') === 'https://example.com/house.jpg')
check('the title was filled in', document.getElementById('cc-title').value === 'The Spur', document.getElementById('cc-title').value)
check('the plan sheet was loaded from its address and comes in cut out by the automatic steps, with no box drawn', Boolean(byText('.cc-check', 'Inside check: 0 cut-out spots')) && document.querySelectorAll('.cc-box').length === 0, all('.cc-check').map((n) => n.textContent).join(' | '))
check('the card shows house, plan and title', preview().houses.length === 1 && preview().glows.length === 1 && preview().plans.length === 1 && preview().titles.includes('The Spur'))
await act(async () => byText('button', 'Extend the bottom with AI').click())
await settle()
check('with a picture from the web nothing is uploaded; its address is sent to the AI step', uploads.length === U5 + 4 && requests.at(-1).body.imageUrl === 'https://example.com/house.jpg', requests.at(-1).body.imageUrl)
// This picture is 400 x 300 px. The composite is 400 x 400 px: the original on top, the AI rows below it.
const webComposite = drawnHouse()?.picture
const webDraws = webComposite?.compositeOf?._context.calls || []
check('the original stays on top of the composite, at its own size (400 x 300)', webDraws[0]?.slice(2, 6).join(',') === '0,0,400,300', JSON.stringify(webDraws[0]?.slice(0, 6)))
check('the answer is also understood when it is called enhanced_image_url: the AI picture is drawn below the original (its lower quarter, over the last 100 rows)',
  webDraws[1]?.[1].src === 'https://example.com/ai-result.png' && webDraws[1].slice(2, 10).join(',') === '0,1440,1080,480,0,300,400,100', JSON.stringify(webDraws[1]?.slice(0, 10)))
check('the composite is square and is the house picture now', webComposite?.width === 400 && webComposite?.height === 400 && houseSrc()?.startsWith('blob:') && houseName()?.endsWith('(Extended High-Res)'), houseName())
check('no notice after this AI step', notice().length === 0, notice().join(' | '))

console.log('10. A picture whose server does not allow export')
await openPage('/concept-card?hero=https%3A%2F%2Fexample.com%2Fblocked.png')
check('a plain message says the server does not allow export', notice()[0]?.startsWith("That picture's server does not allow export"), notice().join(' | '))
check('the picture is not used', document.querySelector('.cc-house-image') === null)
await openPage('/concept-card?hero=https%3A%2F%2Fexample.com%2Fmissing.png&plan1=https%3A%2F%2Fexample.com%2Fmissing.png')
check('a picture that cannot be loaded at all gets its own message', notice()[0]?.startsWith('That picture could not be loaded'), notice().join(' | '))
check('a plan sheet that cannot be loaded gets the same message', notice()[1]?.startsWith('That picture could not be loaded'), notice().join(' | '))

// Since v1.2.13.24 Step 1 has a "Remove" button (Michael, 2026-12-21). With a house picture that another tool
// sent in the page address, the test also sees that the name of the picture leaves the address with it, and
// that a picture the AI step made is not kept.
console.log('10b. "Remove" with a house picture sent from another tool: the picture leaves the page and its name leaves the page address')
{
  const image = () => document.querySelector('.cc-house-image')
  const name = () => document.querySelector('.cc-house .cc-file-name')?.textContent
  const dropZone = () => byText('.cc-dropzone-title', 'Drop a house picture here')
  await openPage('/concept-card?hero=https%3A%2F%2Fexample.com%2Fhouse.jpg&houseBase=40')
  await settle()
  check('the picture sent in the address is loaded, with the base of the house sent with it',
    image()?.getAttribute('src') === 'https://example.com/house.jpg' && valueLabel('House base') === '40%' && where.includes('hero=') && where.includes('houseBase=40'), `${valueLabel('House base')} and ${where}`)
  // The AI step makes another picture of it, which becomes the house picture
  await act(async () => byText('button', 'Extend the bottom with AI').click())
  await settle()
  check('after the AI step the house picture is the one the AI step made', name()?.endsWith('(Extended High-Res)') && Boolean(drawnHouse()?.picture?.compositeOf), name())
  await pressButton('Remove')
  await settle()
  check('"Remove" takes it off the page: the drop zone of Step 1 is back and the preview has no house', Boolean(dropZone()) && image() === null && preview().houses.length === 0 && preview().skies.length === 0)
  check('the name of the picture leaves the page address with it, and so does the base of the house; nothing is written in their place',
    !where.includes('hero=') && !where.includes('houseBase='), where)
  await chooseFile(document.querySelector('input[type=file]'), HOUSE)
  await settle()
  check('a picture loaded afterwards is the new file as it is: not the picture the AI step made, with no base placed yet, and the page address names no picture',
    name() === 'house.png' && !drawnHouse()?.picture?.compositeOf && drawnHouse()?.picture === made.files['house.png'] && valueLabel('House base') === 'first guess' && !where.includes('hero='),
    `${name()}, ${valueLabel('House base')}, ${where}`)
}

// The three sections below try the parts added on 2026-12-19. They are skipped on a copy of the page from
// before that day, so that this test also passes on a checkout that has not pulled them yet.
await openPage('/concept-card?hero=https%3A%2F%2Fexample.com%2Fhouse.jpg')
if (byText('button', 'Add room around the house with AI')) {
  console.log('11. The slider settings and the title are kept in the page address')
  // Since 2026-12-19 (Tony, on Mitch's word) the address of a tuned card opens the same card again.
  const range = (label) => all('input[type=range]').find((input) => input.id === `cc-slider-${label.toLowerCase().replace(/\s+/g, '-')}`)
  const spacingRows = () => Object.fromEntries(all('.cc-spacing-row').map((row) => [row.querySelector('dt').textContent, row.querySelector('dd').textContent]))
  await openPage('/concept-card?hero=https%3A%2F%2Fexample.com%2Fhouse.jpg&plan1=https%3A%2F%2Fexample.com%2Flevel1.png&title=The%20Spur&zoom=1.2&roofAt=30&houseShift=10&houseBase=48&planWidth=40&planBottom=90&planShift=5&titleShiftX=10&titleShiftY=5&glowSize=30&glowStrength=80&fadeStart=35&darkness=90')
  check('every setting sent in the address is used',
    valueLabel('House zoom') === '1.20' && valueLabel('House height') === '30%' && valueLabel('House left/right') === '10% right'
    && valueLabel('House base') === '48%' && valueLabel('Floor plan size') === '40%' && valueLabel('Floor plan height') === '90%'
    && valueLabel('Floor plans left/right') === '5% right' && valueLabel('Title left/right') === '10% right' && valueLabel('Title up/down') === '5% down'
    && valueLabel('Glow size') === '30 px' && valueLabel('Glow strength') === '80%' && valueLabel('Dark starts at') === '35%' && valueLabel('Darkness') === '90%',
    JSON.stringify(all('label').filter((node) => /House|Floor|Title/.test(node.textContent)).map((node) => `${node.textContent}=${node.nextElementSibling?.textContent}`)))
  check('and the address still holds all of them',
    ['zoom=1.2', 'roofAt=30', 'houseShift=10', 'houseBase=48', 'planWidth=40', 'planBottom=90', 'planShift=5', 'titleShiftX=10', 'titleShiftY=5', 'glowSize=30', 'glowStrength=80', 'fadeStart=35', 'darkness=90', 'title=The+Spur'].every((part) => where.includes(part)), where)
  await act(async () => setInput(range('House zoom'), 1.3))
  await settle()
  check('a moved slider is written into the address', where.includes('zoom=1.3'), where)
  await act(async () => setInput(range('House zoom'), 1))
  await settle()
  // Since v1.2.13.26 the usual zoom is not 1.00 but "the zoom follows the roof of the picture" (1.51 for this picture), which has no
  // zoom in the address. A slider moved to 1 is a fixed value, so it stays in the address as zoom=1; section 20 shows the way back.
  check('a slider moved to 1.00 is a fixed value and stays in the address (zoom=1): the usual zoom follows the roof since v1.2.13.26', where.includes('zoom=1'), where)
  const titleBox = document.getElementById('cc-title')
  await act(async () => setInput(titleBox, 'Stonebridge'))
  check('a title typed on the page is written into the address', where.includes('title=Stonebridge'), where)
  await act(async () => setInput(titleBox, ''))
  check('an emptied title is taken out of the address', !where.includes('title='), where)
  await openPage('/concept-card?hero=https%3A%2F%2Fexample.com%2Fhouse.jpg&zoom=9&roofAt=abc&houseBase=400&planWidth=-1&titleShiftY=99&glowSize=999&darkness=abc')
  check('a value in the address that is no number or out of range is ignored, and nothing is written for it',
    valueLabel('House zoom') === '1.51' && valueLabel('House height') === '26%' && valueLabel('Floor plan size') === '55%' && valueLabel('Title up/down') === 'normal'
    && valueLabel('Glow size') === '19 px' && valueLabel('Darkness') === '75%'
    && document.getElementById('cc-house-base').value !== '400' && where === '?hero=https%3A%2F%2Fexample.com%2Fhouse.jpg',
    `${where} | zoom ${valueLabel('House zoom')} | height ${valueLabel('House height')} | plan ${valueLabel('Floor plan size')} | base ${document.getElementById('cc-house-base').value}`)

  console.log('12. Spacing shows the three gaps of the card as numbers')
  await openPage('/concept-card?hero=https%3A%2F%2Fexample.com%2Fhouse.jpg&plan1=https%3A%2F%2Fexample.com%2Flevel1.png&title=The%20Spur&planBottom=90')
  await act(async () => byText('button', 'Clear').click()) // the automatic cut: its cut-out is the one the numbers below were measured with
  await settle(400)
  check('the three gaps are shown, and the one from the house is marked as a first guess until the base of the house is placed',
    /^\d+%$/.test(spacingRows()['Title to roof']) && /^~\d+%$/.test(spacingRows()['House to floor plans']) && spacingRows()['Floor plans to bottom edge'] === '10%',
    JSON.stringify(spacingRows()))
  // The base of the house is placed at 40% of the card (at 48% until v1.2.13.7, when one plan was 46% of the card wide).
  // Since v1.2.13.7 one plan is 70% wide, and its top then reaches 46.5% of the card when the plans end at 92%:
  // at 48% the house and the floor plans would overlap, here and in the checks below.
  await act(async () => setInput(document.getElementById('cc-house-base'), 40))
  check('once the base of the house is placed, its gap is a measured number', /^\d+%$/.test(spacingRows()['House to floor plans']) && valueLabel('House base') === '40%', JSON.stringify(spacingRows()))
  const gapFromHouse = Number(spacingRows()['House to floor plans'].replace('%', ''))
  await act(async () => setInput(range('Floor plan height'), 92))
  check('floor plans moved down by 2% of the card: the gap from the house is 2% wider and the gap to the bottom edge 2% smaller',
    Math.abs(Number(spacingRows()['House to floor plans'].replace('%', '')) - gapFromHouse - 2) <= 1 && spacingRows()['Floor plans to bottom edge'] === '8%', JSON.stringify(spacingRows()))
  check('with room everywhere the numbers say so', byText('.cc-check', 'No gap is too tight.') !== undefined, all('.cc-check').map((node) => node.textContent).join(' | '))
  await act(async () => setInput(range('House height'), 12))
  check('when the title comes too close to the roof, a warning names the two of them',
    document.querySelector('.cc-spacing [role=alert]')?.textContent === 'Too tight: the title and the roof. Move them apart before you use the card.',
    document.querySelector('.cc-spacing [role=alert]')?.textContent)
  await act(async () => setInput(range('House height'), 26))
  check('with room again the warning is gone', document.querySelector('.cc-spacing [role=alert]') === null, document.querySelector('.cc-spacing')?.textContent)
  await act(async () => setInput(range('Title up/down'), 15))
  const gapFromTitle = Number(spacingRows()['Title to roof'].replace('%', ''))
  await act(async () => setInput(range('Title up/down'), 0))
  check('the gap from the title is measured to where the title is drawn: 15% further down, it is 15% smaller',
    Math.abs(gapFromTitle - (Number(spacingRows()['Title to roof'].replace('%', '')) - 15)) <= 1, `${gapFromTitle}% -> ${spacingRows()['Title to roof']}`)
  check('the positioning sliders are the twelve, in their order: the eight of the Positioning group, then the four of the "Dark and glow" group. The base of the house has its own control under Spacing',
    JSON.stringify(sliderLabels(cardControls())) === JSON.stringify(['House zoom', 'House height', 'House left/right', 'Floor plan size', 'Floor plan height', 'Floor plans left/right', 'Title left/right', 'Title up/down', 'Glow size', 'Glow strength', 'Dark starts at', 'Darkness']), JSON.stringify(sliderLabels(cardControls())))
  check('the base of the house is marked on a layer of its own over the preview; the card itself is drawn as before',
    document.querySelectorAll('canvas.cc-card-base-line').length === 1 && document.querySelector('canvas.cc-card-base-line')._context.calls.some((call) => call[0] === 'fillRect') && preview().houses.length === 1 && preview().glows.length === 1 && preview().plans.length === 1, // one floor plan is drawn twice: its glow, then the plan
    JSON.stringify(document.querySelector('canvas.cc-card-base-line')._context.calls.map((call) => call[0])))

  console.log('13. "Add room around the house with AI": the AI pulls back a little')
  requests.length = 0
  await act(async () => byText('button', 'Add room around the house with AI').click())
  await settle()
  check('one request went to the AI step', requests.length === 1, String(requests.length))
  const { prompt: zoomOutPrompt, ...zoomOutRest } = requests[0].body
  check('the picture is asked for in its own shape (neither stretched nor extended), and its address is sent',
    JSON.stringify(zoomOutRest) === JSON.stringify({
      imageUrl: 'https://example.com/house.jpg',
      targetRatio: 'original',
      expandDirection: 'none',
      maskBase64: null,
      options: { targetRatio: 'original', expandDirection: 'none', hasMask: false },
      profileId: 'maca',
    }), JSON.stringify(zoomOutRest))
  check('the AI is told to pull back so that there is room on both sides of the house', zoomOutPrompt === ZOOMOUT_PROMPT, zoomOutPrompt)
  check('nothing was put in storage for it', uploads.length === U5 + 4, String(uploads.length - U5))
  check('the AI answer is the new house picture, used as it came', houseSrc() === 'https://example.com/ai-result.png' && houseName()?.endsWith('(room added by AI)'), `${houseSrc()} | ${houseName()}`)
  await act(async () => byText('button', 'Extend the bottom with AI').click())
  await settle()
  check('the other AI button still works after it: the picture is now one that only exists in this browser', houseSrc()?.startsWith('blob:'), houseSrc())
  await act(async () => byText('button', 'Add room around the house with AI').click())
  await settle()
  check('so that picture is put in storage first, and its address is sent',
    uploads.length === U5 + 5 && uploads[U5 + 4].fileName === 'house-picture.png' && requests.at(-1).body.imageUrl === 'https://example.com/storage/' + uploads[U5 + 4].name,
    `${uploads.length - U5} | ${uploads.at(-1)?.fileName} | ${requests.at(-1)?.body.imageUrl}`)
  check('no notice after the two AI steps', notice().length === 0, notice().join(' | '))

  console.log('14. Without a Web Worker the cut-out still runs on the page itself')
} else {
  console.log('11 to 13 skipped: settings in the page address, Spacing numbers and the second AI button. This copy of the page is from before 2026-12-19 (git pull brings them).')
}
const WorkerOfClass = globalThis.Worker // kept for section 15, which needs the Worker path again
globalThis.Worker = undefined
await openPage()
await chooseFile(document.querySelector('.cc-plan input[type=file]'), SHEET)
await settle(600)
check('the cut-out is ready', Boolean(byText('.cc-check', 'Inside check: 0 cut-out spots')), all('.cc-check').map((n) => n.textContent).join(' | '))

// The sections below try "Save to Library" and the opening of a saved card, added on 2026-12-20. They are
// skipped on a copy of the page from before that day, so that this test also passes on a checkout that has
// not pulled them yet.
globalThis.Worker = WorkerOfClass
await openPage('/concept-card', { profileId: 'maca' })
const saveButtons = () => all('.cc-buttons button').map((button) => `${button.textContent.trim()}${button.disabled ? ' (switched off)' : ''}`)
if (saveButtons().some((text) => text.includes('Save to Library'))) {
  console.log('15. Save to Library')
  // The same message as SAVE_FAILED in ConceptCard.jsx.
  const SAVE_FAILED = 'The card could not be saved to the library. Please try again.'
  const range = (id) => all('input[type=range]').find((input) => input.id === id)
  const setRange = async (id, value) => {
    await act(async () => setInput(range(id), value))
    await settle()
  }
  // The numbers of a drawing, with every picture replaced by a word: two drawings of the same card give the same text
  const shapeOf = (draws) => JSON.stringify(draws.map((call) => call.map((part) => (typeof part === 'number' ? part : part instanceof window.HTMLCanvasElement ? 'canvas' : part?.picture ? `picture ${part.picture.kind}` : typeof part === 'string' ? part : 'something else'))))
  const box = (draw) => draw.slice(2, 6) // x, y, width and height of a drawing
  // What the card is now: the value next to every label of the card (the controls, and the Spacing block under the preview since
  // v1.2.13.26, whose "House base" label comes first in the page), the place of the title, and the numbers of the drawing
  const cardState = () => ({
    labels: all('.cc-card label').map((node) => `${node.textContent}=${node.nextElementSibling?.textContent}`),
    titlePlace: [...document.querySelectorAll('.cc-title-align button')].find((button) => button.classList.contains('is-on'))?.textContent, // the lit button of Left, Center, Right
    base: document.getElementById('cc-house-base').value,
    title: document.getElementById('cc-title').value,
    house: box(preview().houses.at(-1)),
    plans: preview().plans.map(box),
    glows: preview().glows.map(box),
    titlePlace: preview().titleDraws,
    fade: preview().fadeStops,
  })

  globalThis.fetch = fetchStandIn // the stand-in that also answers the finished card (section 9 put another one in its place)
  // A card with a house picture from an uploaded file and two plan sheets, and every slider moved
  await chooseFile(document.querySelector('input[type=file]'), HOUSE)
  await settle()
  await chooseFile(document.querySelector('.cc-plan input[type=file]'), SHEET)
  await settle(400)
  await act(async () => byText('button', 'Add a Level 2 plan').click())
  await settle()
  await chooseFile(all('.cc-plan input[type=file]')[1], SHEET2)
  await settle(400)
  await act(async () => setInput(document.getElementById('cc-title'), 'The Spur'))
  for (const [id, value] of [
    ['cc-slider-house-zoom', 1.2], ['cc-slider-house-height', 30], ['cc-slider-house-left/right', 10], ['cc-house-base', 48],
    ['cc-slider-floor-plan-size', 40], ['cc-slider-floor-plan-height', 90], ['cc-slider-floor-plans-left/right', 5],
    ['cc-slider-title-left/right', 10], ['cc-slider-title-up/down', 5],
    ['cc-slider-glow-size', 30], ['cc-slider-glow-strength', 80], ['cc-slider-dark-starts-at', 35], ['cc-slider-darkness', 90],
  ]) await setRange(id, value)
  const before = cardState()
  // Since v1.2.13.30 the slider "Level 2 size" is shown while two plans are loaded, and since v1.2.13.32 "Floor plan spacing" and "Floor plans
  // up/down" (section 27); none of the three was moved here, so they read their usual values (sections 26 and 27).
  check('the card reads every setting that was set (the base of the house under the preview first, then the twelve sliders of the controls and the three sliders for two plans, which were not moved)',
    before.labels.join(' | ') === 'House base=48% | Title= | House zoom=1.20 | House height=30% | House left/right=10% right | Floor plan size=40% | Floor plan height=90% | Floor plans left/right=5% right | Floor plan spacing=50% | Floor plans up/down=50% | Level 2 size=100% | Title left/right=10% right | Title up/down=5% down | Glow size=30 px | Glow strength=80% | Dark starts at=35% | Darkness=90%' && before.base === '48',
    before.labels.join(' | '))
  check('the base of the house is at hand at the top of Step 3: its control lies under the card preview, above the layout check',
    placeInPage(document.getElementById('cc-house-base')) > placeInPage(document.querySelector('.cc-card-stage')) && placeInPage(document.getElementById('cc-house-base')) < placeInPage(document.querySelector('.cc-layout-check')),
    `${placeInPage(document.querySelector('.cc-card-stage'))} < ${placeInPage(document.getElementById('cc-house-base'))} < ${placeInPage(document.querySelector('.cc-layout-check'))}`)
  check('the card shows the house, two floor plans with their glow, and the title', preview().houses.length === 1 && preview().plans.length === 2 && preview().glows.length === 2 && preview().titles.includes('The Spur'))
  const cutSizes = preview().plans.map((draw) => [draw[1].width, draw[1].height]) // the size in pixels of each cut-out

  // The button, next to the two download buttons
  check('the "Save to Library" button is next to the two download buttons', saveButtons().join(' | ') === 'Download PNG 1280 | Download PNG 2048 | 💾 Save to Library', saveButtons().join(' | '))
  // The event that tells the Library page and the sidebar to read their rows again
  let libraryEvents = 0
  window.addEventListener('libraryUpdated', () => { libraryEvents++ })
  // The row is held back for a moment, so that the button can be looked at while it works
  let releaseSave
  library.holdInsert = new Promise((resolve) => { releaseSave = resolve })
  const pngsBefore = savedPngs.length
  const uploadsBefore = uploads.length
  await act(async () => all('.cc-buttons button')[2].click())
  await settle(300)
  check('while it works the button is switched off and says so', saveButtons().join(' | ') === 'Download PNG 1280 | Download PNG 2048 | Saving... (switched off)', saveButtons().join(' | '))
  check('the card is not saved yet', savedRows().length === 0 && jobRows().length === 2, `${savedRows().length} saved and ${jobRows().length} job(s)`)
  releaseSave()
  library.holdInsert = null
  await waitFor(() => saveButtons().at(-1) === '✅ Saved')

  const savedPngsNow = savedPngs.slice(pngsBefore)
  const uploadsNow = uploads.slice(uploadsBefore)
  check('the house picture, the two finished cut-outs and the card were put in storage: four uploads',
    uploadsNow.map((u) => u.fileName).join(', ') === 'house.png, level-1-plan.png, level-2-plan.png, concept-card.png', JSON.stringify(uploadsNow.map((u) => u.fileName)))
  check('the cut-outs were saved as PNG files of their own size; the card itself was not drawn in the browser',
    savedPngsNow.map((png) => `${png.size} ${png.type}`).join(', ') === `${cutSizes[0][0]} image/png, ${cutSizes[1][0]} image/png`, savedPngsNow.map((png) => `${png.size} ${png.type}`).join(', '))
  check('the card put in storage is the PNG Inkscape drew for a 2048 px card',
    uploadsNow.find((u) => u.fileName === 'concept-card.png')?.text === WORKER_FILE && jobRows().length === 3 && jobRows().at(-1).metadata.size === 2048 && fetched.at(-1) === 'https://example.com/storage/inkscape-card.png',
    JSON.stringify([uploadsNow.find((u) => u.fileName === 'concept-card.png')?.text, jobRows().length, jobRows().at(-1)?.metadata.size, fetched.at(-1)]))
  check('exactly one card was saved (the job for Inkscape is a row too, but not a card)', savedRows().length === 1, String(savedRows().length))
  const row = savedRows()[0]
  const sortedNames = (value) => JSON.stringify(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)))
  const storageUrlOf = (fileName) => 'https://example.com/storage/' + uploadsNow.find((u) => u.fileName === fileName).name
  check('the row is a concept card of the page, marked as a favourite, and nothing else was saved with it',
    row && row.render_type === 'concept-card' && row.profile_id === 'maca' && row.is_favorited === true && row.metadata?.profile_id === 'maca',
    JSON.stringify(row && { render_type: row.render_type, profile_id: row.profile_id, is_favorited: row.is_favorited, metadata: row.metadata }))
  check('the card itself is the picture of the row, and the house picture is its original picture',
    row.enhanced_image_url === storageUrlOf('concept-card.png') && row.original_image_url === storageUrlOf('house.png'), `${row.original_image_url} | ${row.enhanced_image_url}`)
  check('the title is the text of the row, which the library shows next to the card', row.prompt === 'The Spur', row.prompt)
  check('the options hold the kind, the three picture addresses, the title and every setting under its page-address name',
    sortedNames(row.options) === sortedNames({
      kind: 'concept-card', zoom: '1.2', roofAt: '30', houseShift: '10', houseBase: '48', planWidth: '40', planBottom: '90', planShift: '5',
      titleShiftX: '10', titleShiftY: '5', glowSize: '30', glowStrength: '80', fadeStart: '35', darkness: '90', title: 'The Spur',
      hero: storageUrlOf('house.png'), cut1: storageUrlOf('level-1-plan.png'), cut2: storageUrlOf('level-2-plan.png'),
    }), JSON.stringify(row.options))
  check('the button reads "Saved" and can be pressed again', saveButtons().join(' | ') === 'Download PNG 1280 | Download PNG 2048 | ✅ Saved', saveButtons().join(' | '))
  check('the "libraryUpdated" event was sent once', libraryEvents === 1, String(libraryEvents))
  check('no notice after saving', notice().length === 0, notice().join(' | '))
  const downloadsBefore = downloads.length
  await act(async () => byText('button', 'Download PNG 2048').click())
  await waitFor(() => downloads.length === downloadsBefore + 1)
  check('the saved card is exactly the card the 2048 px download draws: the same numbers handed to Inkscape',
    JSON.stringify(jobRows().at(-1).options) === JSON.stringify(jobRows().at(-2).options) && downloads.at(-1).name === 'concept-card-2048.png',
    JSON.stringify(jobRows().slice(-2).map((job) => job.metadata.size)))
  await setRange('cc-slider-glow-size', 31)
  check('when a setting is moved afterwards, the button comes back, since the card is no longer the saved one', saveButtons().at(-1) === '💾 Save to Library', saveButtons().join(' | '))
  await setRange('cc-slider-glow-size', 30)

  console.log('16. Saving fails: the button comes back and a plain message appears')
  library.refuseInserts = true
  libraryEvents = 0
  await act(async () => all('.cc-buttons button')[2].click())
  await waitFor(() => notice().includes(SAVE_FAILED))
  check('a plain message appears in the notice box', notice().includes(SAVE_FAILED), notice().join(' | '))
  check('the button is back to "Save to Library" and can be pressed again', saveButtons().at(-1) === '💾 Save to Library', saveButtons().join(' | '))
  check('the card was asked for once more and refused; no "libraryUpdated" event was sent', savedRows().length === 2 && libraryEvents === 0, `${savedRows().length} and ${libraryEvents}`)
  library.refuseInserts = false

  console.log('16b. Inkscape does not answer: the browser draws the PNG, and the page says so')
  // (The other way Inkscape can fail, not answering for four minutes, is not waited for here: the page then does the same.)
  library.jobAnswer = { status: 'failed', error: 'Inkscape failed: no such filter' }
  const downloadsBeforeMiss = downloads.length
  const pngsBeforeMiss = savedPngs.length
  await act(async () => byText('button', 'Download PNG 2048').click())
  await waitFor(() => downloads.length === downloadsBeforeMiss + 1)
  check('a PNG is still handed to the browser', downloads.length === downloadsBeforeMiss + 1, String(downloads.length - downloadsBeforeMiss))
  check('its file name says that the browser drew it, so that it cannot be mistaken for Inkscape\'s', downloads.at(-1).name === 'concept-card-2048-browser.png', downloads.at(-1).name)
  check('it was drawn in the browser, as a 2048 px card', savedPngs.length === pngsBeforeMiss + 1 && savedPngs.at(-1).size === 2048, savedPngs.slice(pngsBeforeMiss).map((png) => png.size).join(','))
  check('a plain message says that Inkscape did not draw it', notice()[0]?.startsWith('Inkscape did not draw this card'), notice().join(' | '))
  check('the buttons come back', saveButtons().join(' | ') === 'Download PNG 1280 | Download PNG 2048 | 💾 Save to Library', saveButtons().join(' | '))
  library.jobAnswer = { status: 'done', cardUrl: 'https://example.com/storage/inkscape-card.png' }
  await act(async () => byText('button', 'Download PNG 2048').click())
  await waitFor(() => downloads.length === downloadsBeforeMiss + 2)
  check('the next download is drawn by Inkscape again, and the message is gone', downloads.at(-1).name === 'concept-card-2048.png' && notice().length === 0, `${downloads.at(-1).name} | ${notice().join(' | ')}`)

  console.log('17. A saved card is opened again with ?render=<id>')
  // The pictures in storage "contain" the same pictures as before saving: the house picture from the file, and each cut-out at its own size
  pictures.set(row.options.hero, { ...made.files['house.png'] })
  ;[row.options.cut1, row.options.cut2].forEach((address, index) => pictures.set(address, { kind: 'sheet', width: cutSizes[index][0], height: cutSizes[index][1] }))
  library.byId['saved-card-1'] = { ...row, id: 'saved-card-1' }
  const uploadsBeforeOpening = uploads.length
  const insertsBeforeOpening = inserts.length
  await openPage('/concept-card?render=saved-card-1', { profileId: 'maca' })
  await settle(300)
  const after = cardState()
  check('the page address now holds the saved card itself (its pictures, its title and its settings) and no longer the number of the row',
    !where.includes('render=') && where.includes('hero=https%3A%2F%2Fexample.com%2Fstorage%2F') && where.includes('cut1=') && where.includes('cut2=') && where.includes('title=The+Spur') && where.includes('darkness=90'), where)
  check('the title is back', after.title === 'The Spur', after.title)
  check('every slider is back at its saved value, the dark and glow sliders included', JSON.stringify(after.labels) === JSON.stringify(before.labels) && after.base === before.base, after.labels.join(' | '))
  check('the house picture is the saved one', document.querySelector('.cc-house-image')?.getAttribute('src') === row.options.hero, document.querySelector('.cc-house-image')?.getAttribute('src'))
  check('both floor plans are back, used as they were saved',
    all('.cc-plan').length === 2 && all('.cc-result').length === 2 && all('.cc-result').every((block) => block.textContent.includes('Saved with the card as a finished cut-out.')) && !document.body.textContent.includes('Adjust'),
    all('.cc-result').map((block) => block.textContent).join(' | '))
  check('the card shows the house, both floor plans with their glow, and the title', preview().houses.length === 1 && preview().plans.length === 2 && preview().glows.length === 2 && preview().titles.includes('The Spur'))
  check('the house box is the same as before saving', JSON.stringify(after.house) === JSON.stringify(before.house), `${JSON.stringify(after.house)} vs ${JSON.stringify(before.house)}`)
  check('the two plan boxes are the same as before saving', JSON.stringify(after.plans) === JSON.stringify(before.plans), `${JSON.stringify(after.plans)} vs ${JSON.stringify(before.plans)}`)
  check('the two glow boxes are the same as before saving', JSON.stringify(after.glows) === JSON.stringify(before.glows), `${JSON.stringify(after.glows)} vs ${JSON.stringify(before.glows)}`)
  check('the title is drawn at the same place', JSON.stringify(after.titlePlace) === JSON.stringify(before.titlePlace), `${JSON.stringify(after.titlePlace)} vs ${JSON.stringify(before.titlePlace)}`)
  check('the dark fade has the same stops', JSON.stringify(after.fade) === JSON.stringify(before.fade), `${JSON.stringify(after.fade)} vs ${JSON.stringify(before.fade)}`)
  check('the floor plans were not cut out again: each is drawn from the saved picture of its level',
    preview().plans.every((draw, index) => {
      const draws = draw[1]._context.calls
      return draws.length === 1 && draws[0][0] === 'drawImage' && draws[0][1].src === [row.options.cut1, row.options.cut2][index]
    }),
    preview().plans.map((draw) => `${draw[1].width}x${draw[1].height}, drawn from ${draw[1]._context.calls[0]?.[1]?.src}`).join(' | '))
  check('nothing was put in storage or saved for opening the card', uploads.length === uploadsBeforeOpening && inserts.length === insertsBeforeOpening, `${uploads.length - uploadsBeforeOpening} upload(s) and ${inserts.length - insertsBeforeOpening} row(s)`)
  check('no notice after opening', notice().length === 0, notice().join(' | '))
  await openPage('/concept-card?render=missing', { profileId: 'maca' })
  check('a row that is not there gives a plain message and no card page', notice()[0] === 'That saved card could not be opened. It may have been removed from the library.' && document.querySelector('.cc-step') === null, notice().join(' | '))
  library.byId['other-kind'] = { id: 'other-kind', render_type: 'concept-card', profile_id: 'maca', options: { hero: 'https://example.com/x.png' } }
  await openPage('/concept-card?render=other-kind', { profileId: 'maca' })
  check('a row of the same type that was not made on this page is not opened', notice()[0] === 'That saved card could not be opened. It was not made on this page.' && document.querySelector('.cc-step') === null, notice().join(' | '))
  library.byId['elsewhere'] = { id: 'elsewhere', render_type: 'concept-card', profile_id: 'another-profile', options: { kind: 'concept-card', title: 'Elsewhere' } }
  await openPage('/concept-card?render=elsewhere', { profileId: 'maca' })
  check('a card of another profile is not opened inside this one', notice()[0] === 'That card belongs to another profile.' && document.querySelector('.cc-step') === null, notice().join(' | '))

  console.log('18. The library window: a concept card opens on its own page')
  const Library = await buildLibrary({ supabaseStub: true })
  const cardRow = { ...row, id: 'saved-card-1', created_at: '2026-12-20T04:00:00Z', profile_id: 'maca', is_favorited: true }
  const exteriorRow = { id: 'exterior-1', created_at: '2026-12-20T03:00:00Z', render_type: 'exterior', profile_id: 'maca', is_favorited: true, original_image_url: 'https://example.com/house.jpg', enhanced_image_url: 'https://example.com/exterior.png', prompt: 'A house', options: {} }
  library.rows = [cardRow, exteriorRow]
  updates.length = 0
  if (root) await act(async () => root.unmount())
  root = createRoot(document.getElementById('root'))
  await act(async () => {
    root.render(React.createElement(MemoryRouter, { initialEntries: ['/library'] }, React.createElement(Library, { profileId: 'maca' }), React.createElement(LocationProbe)))
  })
  await settle()
  const modalButtons = () => all('.modal-actions button').map((button) => button.textContent.trim())
  const cardOf = (type) => all('.gallery-card').find((card) => card.querySelector('.badge')?.textContent === type)
  const loadButtonOf = (type) => [...cardOf(type).querySelectorAll('button')].find((button) => button.textContent.trim() === 'Load ↻')
  check('the library lists the concept card with the card as its picture', all('.gallery-card').length === 2 && cardOf('concept-card')?.querySelector('img')?.getAttribute('src') === row.enhanced_image_url)
  await act(async () => cardOf('concept-card').querySelector('.image-wrapper').click())
  await settle()
  check('the window of a concept card offers opening it on the Concept Card page, downloading and removing, and no Edit, Video or Studio',
    JSON.stringify(modalButtons()) === JSON.stringify(['Download Image 💾', '🎴 Open Concept Card ↻', '🗑️ Remove from Library']), JSON.stringify(modalButtons()))
  await act(async () => byText('.modal-actions button', '🎴 Open Concept Card ↻').click())
  await settle()
  check('it opens the Concept Card page with the number of the row, and the window is closed', wherePath === '/concept-card' && where === '?render=saved-card-1' && document.querySelector('.modal-overlay') === null, `${wherePath}${where}`)
  await act(async () => cardOf('exterior').querySelector('.image-wrapper').click())
  await settle()
  check('the window of another kind of render offers the Generator, Concept Card, Edit, Video and Studio',
    JSON.stringify(modalButtons()) === JSON.stringify(['Download Image 💾', 'Load to Generator ↻', '🎴 Concept Card ↻', '✨ Edit / Square Up', '🎬 Load to Video', '✦ Load to Studio', '🗑️ Remove from Library']), JSON.stringify(modalButtons()))
  // The Concept Card button (Michael, 2026-12-21: "load to generator to concept card process"): the picture of the render becomes the house picture
  await act(async () => byText('.modal-actions button', '🎴 Concept Card ↻').click())
  await settle()
  check('   its Concept Card button opens the Concept Card page with the picture of the render as the house picture', wherePath === '/concept-card' && where === `?hero=${encodeURIComponent(exteriorRow.enhanced_image_url)}`, `${wherePath}${where}`)
  await act(async () => cardOf('exterior').querySelector('.image-wrapper').click())
  await settle()
  await act(async () => byText('.modal-actions button', 'Load to Generator ↻').click())
  await settle()
  check('   and still sends it to the Generator', wherePath === '/' && where === '', `${wherePath}${where}`)
  await act(async () => loadButtonOf('concept-card').click())
  await settle()
  check('the "Load" button of a concept card opens the Concept Card page too', wherePath === '/concept-card' && where === '?render=saved-card-1', `${wherePath}${where}`)
  await act(async () => cardOf('concept-card').querySelector('.image-wrapper').click())
  await settle()
  await act(async () => byText('.modal-actions button', '🗑️ Remove from Library').click())
  await settle()
  check('Remove works as for every other row: the row is unfavourited, the window closes and the card leaves the library',
    JSON.stringify(updates) === JSON.stringify([{ changes: { is_favorited: false }, column: 'id', value: 'saved-card-1' }]) && document.querySelector('.modal-overlay') === null && all('.gallery-card').length === 1,
    JSON.stringify(updates))
  await act(async () => root.unmount())
  root = null
} else {
  console.log('15 to 18 skipped: Save to Library and opening a saved card. This copy of the page is from before 2026-12-20 (git pull brings them).')
}

// Since v1.2.13.25 Step 3 has a layout check under the card preview (Michael, 2026-12-21: "maybe a qa step for the layout
// of the card"): five checks, each with a plain warning that names the slider to move (src/lib/conceptCardQa.js; the maths
// itself is tested by qa.test.mjs). Here the page is asked: is the block there, does it follow the sliders, and does a
// warning name its slider. A house picture with a wide roof is added for the roof check: the roof of the usual pretend
// house is narrow and is never cut off.
console.log('19. Layout check: the five checks of the card, right under the preview')
{
  const block = () => document.querySelector('.cc-layout-check')
  const firstLine = () => block()?.querySelector('.cc-sub-title')?.textContent
  const lines = () => all('.cc-layout-check-list > li')
  const names = () => lines().map((line) => line.children[1].firstChild.textContent)
  const warnings = () => lines().filter((line) => line.classList.contains('cc-check-warn'))
  const passed = () => lines().filter((line) => line.classList.contains('cc-check-ok'))
  const marks = () => lines().map((line) => line.children[0].textContent).join('')
  const warningText = (name) => warnings().find((line) => line.children[1].firstChild.textContent === name)?.children[1].children[0]?.textContent
  const underLine = (name) => lines().find((line) => line.children[1].firstChild.textContent === name)?.children[1].children[0]?.textContent
  const range = (label) => all('input[type=range]').find((input) => input.id === `cc-slider-${label.toLowerCase().replace(/\s+/g, '-')}`)
  const setRange = async (label, value) => {
    await act(async () => setInput(range(label), value))
    await settle()
  }
  const FIVE = ['Floor plans start below the house base line', 'Floor plans end at about 88% and stay clear of the logo', 'Title stays clear of the roof and the chimney',
    'Nothing runs off the card: house, plans and title', 'Two floor plans sit level with an even gap']
  const addressOf = (settings) => `/concept-card?hero=https%3A%2F%2Fexample.com%2F${settings.hero || 'house.jpg'}&plan1=https%3A%2F%2Fexample.com%2Flevel1.png${settings.plan2 === false ? '' : '&plan2=https%3A%2F%2Fexample.com%2Flevel1.png'}&title=The%20Spur${settings.more || ''}`
  const twoPlansCut = () => preview().plans.length === 2 && preview().houses.length === 1

  await openPage()
  check('the page as it opens has the layout check, as a block of its own under the card preview', Boolean(block()) && Boolean(document.querySelector('.cc-card-stage')))
  check('   its first line is "Layout check", and it says that the checks fill in as the card does',
    firstLine() === 'Layout check' && block()?.querySelector('.cc-slider-hint')?.textContent === 'The checks fill in as the house picture, the floor plans and the title are added.', block()?.textContent)
  check('   and it has no line of checks yet', lines().length === 0, String(lines().length))
  check('   nothing on the page is a warning', all('[role=alert]').length === 0 && block()?.querySelector('.cc-check-warn') === null)

  // A finished card: a house picture, two floor plans of one sheet and a title
  await openPage(addressOf({}))
  await waitFor(twoPlansCut)
  const stage = document.querySelector('.cc-card-stage')
  check('the layout check lies directly under the card preview: after the preview, before the slider groups, in the same column as the preview',
    placeInPage(block()) > placeInPage(stage) && placeInPage(block()) < placeInPage(document.querySelector('.cc-card-controls')) && block()?.parentElement === stage.parentElement,
    `${placeInPage(stage)} < ${placeInPage(block())} < ${placeInPage(document.querySelector('.cc-card-controls'))}`)
  check('on a finished card it shows five lines, one per check, with the names of the list, in its order',
    lines().length === 5 && JSON.stringify(names()) === JSON.stringify(FIVE), JSON.stringify(names()))
  check('   and its first line counts them: "Layout check: 5 of 5 pass"', firstLine() === 'Layout check: 5 of 5 pass', firstLine())
  check('   every line has a check mark and the green of a passed check', marks() === '✓✓✓✓✓' && passed().length === 5 && warnings().length === 0, `${marks()} and ${warnings().length} warning(s)`)
  // Since v1.2.13.26 the check works from the same first guess of the line as the Spacing numbers (halfway between the roof line
  // and the top of the floor plans) while the line is not placed, so the two never disagree.
  const plansTopNow = Math.round((preview().plans[0][3] / 720) * 100)
  const firstGuess = Math.round((26 + plansTopNow) / 2)
  check('   under the first check a short line says that the house base line is not placed yet, and gives the first guess it used: halfway between the roof line (26%) and the top of the floor plans',
    underLine(FIVE[0]) === `The house base line is not placed yet, so its first guess at ${firstGuess}% is used.`, `${underLine(FIVE[0])} for floor plans starting at ${plansTopNow}%`)
  const gapInCheck = /, (.+?) below the house base line/.exec(lines()[0].getAttribute('title') || '')?.[1] // the gap as the check states it (a passed check keeps its full note in the title of its line)
  const houseGapShown = all('.cc-spacing-row').find((row) => row.querySelector('dt').textContent === 'House to floor plans')?.querySelector('dd').textContent // and as the Spacing numbers show it
  check('   that is the line the Spacing numbers work from too: the gap they show (marked ~) is the gap the check states',
    gapInCheck !== undefined && houseGapShown === `~${gapInCheck}`, `${gapInCheck} in the check and ${houseGapShown} in the Spacing numbers`)
  check('   the other checks have no line under their names', FIVE.slice(1).every((name) => underLine(name) === undefined), JSON.stringify(FIVE.map(underLine)))
  check('the layout check is not among the slider groups: the card controls still show their two groups and their blocks in order',
    JSON.stringify([...cardControls().querySelectorAll('.cc-sub-title')].map((node) => node.textContent)) === JSON.stringify(['Positioning', 'Dark and glow'])
    && blockKinds().join(' | ') === 'title field | group "Positioning" | group "Dark and glow" | buttons',
    blockKinds().join(' | '))
  check('the Spacing block with the "House base" slider is the first thing under the card preview, above the layout check (Michael, 2026-12-21: "pull this house base thing up to the top")',
    placeInPage(document.querySelector('.cc-card-stage')) < placeInPage(document.querySelector('.cc-spacing')) && placeInPage(document.querySelector('.cc-spacing')) < placeInPage(block())
    && document.querySelector('.cc-spacing').parentElement === stage.parentElement && !cardControls().querySelector('.cc-spacing'),
    `${placeInPage(document.querySelector('.cc-card-stage'))} < ${placeInPage(document.querySelector('.cc-spacing'))} < ${placeInPage(block())}`)

  // The checks follow the sliders at once
  await setRange('Floor plan height', 97)
  check('"Floor plan height" at 97%: the check of the end of the floor plans fails at once, and its warning names the slider',
    warnings().length === 1 && warningText(FIVE[1]) === "The floor plans end at 97%. The rule is 88%. Move 'Floor plan height' up. A floor plan comes too close to the logo.",
    JSON.stringify(warnings().map((line) => line.textContent)))
  check('   the first line counts the warnings: "Layout check: 1 warning"', firstLine() === 'Layout check: 1 warning', firstLine())
  check('   the failed line has a warning mark and the amber of a warning, the others keep their check marks',
    marks() === '✓⚠✓✓✓' && warnings()[0].classList.contains('cc-check') && warnings()[0].classList.contains('cc-check-warn'), marks())
  await setRange('Title up/down', 15)
  check('"Title up/down" at 15% down: the title check fails too, with a warning that names its two sliders, and the first line counts two',
    warnings().length === 2 && warningText(FIVE[2]) === "The title reaches down to 28% of the card and the roof line is at 26%. Move 'Title up/down' up or 'House height' down." && firstLine() === 'Layout check: 2 warnings',
    `${firstLine()} | ${warningText(FIVE[2])}`)
  check('   the Spacing numbers say the same about the title and the roof (and about the floor plans, which still end at 97%)',
    document.querySelector('.cc-spacing [role=alert]')?.textContent === 'Too tight: the title and the roof, the floor plans and the bottom edge. Move them apart before you use the card.',
    document.querySelector('.cc-spacing [role=alert]')?.textContent)
  await setRange('Title up/down', 3) // back at its usual value
  await setRange('Floor plan height', 88)
  check('both sliders back: the warnings are gone and the first line reads "Layout check: 5 of 5 pass" again', warnings().length === 0 && firstLine() === 'Layout check: 5 of 5 pass' && document.querySelector('.cc-spacing [role=alert]') === null, firstLine())

  // The house base line: placed with its slider, the check works from it and no longer speaks of an assumed value
  await act(async () => setInput(document.getElementById('cc-house-base'), 60))
  check('the base of the house placed at 60%, under the floor plans: the check fails and names the slider to move',
    warnings().length === 1 && warningText(FIVE[0]) === "The floor plans start at 60% of the card, less than 1% below the house base line at 60%. Move 'Floor plan height' down or make the plans smaller.",
    JSON.stringify(warnings().map((line) => line.textContent)))
  check('   and the Spacing numbers agree: the gap from the house to the floor plans is too tight',
    document.querySelector('.cc-spacing [role=alert]')?.textContent === 'Too tight: the house and the floor plans. Move them apart before you use the card.',
    document.querySelector('.cc-spacing [role=alert]')?.textContent)
  await act(async () => setInput(document.getElementById('cc-house-base'), 50))
  check('the base moved up to 50%, above the floor plans: the check passes, with no line about an assumed value under it',
    warnings().length === 0 && underLine(FIVE[0]) === undefined && firstLine() === 'Layout check: 5 of 5 pass', `${firstLine()} | ${underLine(FIVE[0])}`)

  console.log('   While the house base line is not placed, the check and the Spacing numbers give one answer: both work from the first guess')
  // One floor plan half the card wide (planWidth=50). At 88% it starts at 56% of the card; the first guess of the line is halfway
  // between the roof line (26%) and that top: 41%. "Floor plan height" says where the floor plans end: a lower number moves them up.
  const guessLine = () => /first guess at (\d+)%/.exec(lines()[0].textContent)?.[1]
  const houseGap = () => all('.cc-spacing-row').find((row) => row.querySelector('dt').textContent === 'House to floor plans')?.querySelector('dd').textContent
  await openPage(addressOf({ plan2: false, more: '&planWidth=50' }))
  await waitFor(() => preview().plans.length === 1)
  check('one floor plan half the card wide, ending at 88%: four checks, all passed (the check of two floor plans is left out)',
    lines().length === 4 && warnings().length === 0 && firstLine() === 'Layout check: 4 of 4 pass', `${firstLine()} | ${JSON.stringify(names())}`)
  check('the first check works from the first guess of the line (41%: halfway between the roof at 26% and the plan at 56%), and so do the Spacing numbers: 15% from the line, marked ~',
    guessLine() === '41' && houseGap() === '~15%' && (lines()[0].getAttribute('title') || '').includes('15% below the house base line at 41%'), `${lines()[0].getAttribute('title')} | ${houseGap()}`)
  await setRange('Floor plan height', 84)
  check('"Floor plan height" at 84%: the plan starts at 52%, the first guess moves with it to 39%, and there is still room (13%): no warning anywhere',
    warnings().length === 0 && firstLine() === 'Layout check: 4 of 4 pass' && guessLine() === '39' && houseGap() === '~13%' && document.querySelector('.cc-spacing [role=alert]') === null,
    `${firstLine()} | ${lines()[0].textContent} | ${houseGap()}`)
  check('   (before v1.2.13.26 the check assumed 52% here and warned, while the Spacing numbers did not call the gap too tight)',
    document.querySelector('.cc-spacing [role=alert]') === null && (lines()[0].getAttribute('title') || '').includes('13% below the house base line at 39%'), `${lines()[0].getAttribute('title')} | ${document.querySelector('.cc-spacing')?.textContent}`)
  await setRange('Floor plan height', 88)
  check('back at 88% the first guess is 41% again', guessLine() === '41' && houseGap() === '~15%' && warnings().length === 0, `${guessLine()} and ${houseGap()}`)
  // The house base line placed: the check works from it, and the Spacing numbers from the same line
  await act(async () => setInput(document.getElementById('cc-house-base'), 55))
  check('with the line placed just above the plan (55%, 1% above its top): the check and the Spacing numbers both give a warning, and it names the slider to move',
    warnings().length === 1 && warnings()[0].children[1].firstChild.textContent === FIVE[0] && houseGap() === '1%' && !houseGap().includes('~')
    && document.querySelector('.cc-spacing [role=alert]')?.textContent === 'Too tight: the house and the floor plans. Move them apart before you use the card.'
    && guessLine() === undefined,
    `${JSON.stringify(warnings().map((line) => line.textContent))} | ${houseGap()}`)
  await act(async () => setInput(document.getElementById('cc-house-base'), 50))
  check('the line moved up to 50%: room again (6%), no warning in either place, and no word of a first guess',
    warnings().length === 0 && firstLine() === 'Layout check: 4 of 4 pass' && houseGap() === '6%' && document.querySelector('.cc-spacing [role=alert]') === null, `${firstLine()} | ${houseGap()}`)

  console.log('   The ends of the roof are read from the house picture when it is loaded, and the roof check uses them')
  // A house picture whose roof spans 85% of the picture (a dark bar from 7.5% to 92.5% of its width, on the rows where the
  // usual pretend house has its roof band). At zoom 1.00 the roof keeps 7.5% of the card from each side; at zoom 1.30 it is cut.
  patterns.wideRoof = (w, h) => paint(w, h, (x, y) => (y < h * 0.25 ? 200 : y < h * 0.35 && x > w * 0.075 && x < w * 0.925 ? 20 : 150))
  pictures.set('https://example.com/wideroof.jpg', { kind: 'wideRoof', width: 400, height: 400 })
  await openPage(addressOf({ hero: 'wideroof.jpg', more: '&zoom=1.3' }))
  await waitFor(twoPlansCut)
  check('a house picture with a wide roof at zoom 1.30: the roof reaches both sides of the card, and the warning names the slider to lower',
    warnings().length === 1 && warningText(FIVE[3]) === "The roof reaches both edges of the card, so the house is cut off on both sides. Lower 'House zoom'.",
    JSON.stringify(warnings().map((line) => line.textContent)))
  await setRange('House zoom', 1)
  check('   at zoom 1.00 the roof keeps clear of both sides: the warning is gone', warnings().length === 0 && firstLine() === 'Layout check: 5 of 5 pass', `${firstLine()} | ${JSON.stringify(warnings().map((line) => line.textContent))}`)
  await setRange('House left/right', 8)
  check('   moving "House left/right" to 8% right brings the roof to the right edge: the warning names both sliders',
    warningText(FIVE[3]) === "The house picture leaves an empty band at the side of the card. Move 'House left/right' back to the middle or raise 'House zoom'. The roof reaches the right edge of the card, so the house is cut off there. Lower 'House zoom' or move 'House left/right' back to the middle.",
    String(warningText(FIVE[3])))
  check('no notice came up while the checks changed', notice().length === 0, notice().join(' | '))
}

// Since v1.2.13.26 (Michael, 2026-12-21) the page has new defaults and new places, eight changes:
//   1. the Spacing block, with the "House base" slider, sits at the top of Step 3: under the card preview, above the layout check;
//   2. the bottom of the card is 75% dark by default (it was 97%);
//   3. the dark fade begins at 40%, a fixed number that does not follow the house base line (Michael, after the first build:
//      "keep dark default what u have is good");
//   4. the title sits Left, Center or Right, chosen with three buttons; the "Title left/right" slider shifts it from there;
//   5. the title's usual place is 3% lower than before: the "Title up/down" slider starts at 3, so the capital letters start at
//      7.4% of the card (4.4% before; Michael: "i would default the title to 2-3% down");
//   6. the house zoom makes the roof about 90% of the card wide, until the "House zoom" slider is moved;
//   7. the glow is 19 px (it was 34 px);
//   8. until the house base line is placed, the layout check works from the same first guess as the Spacing numbers.
// The sections above follow the new numbers where they always looked (sections 2, 3, 4, 11, 15 and 19); this
// section brings the eight changes together on the page.
console.log('20. The eight changes of v1.2.13.26 on the page')
{
  const range = (label) => all('input[type=range]').find((input) => input.id === `cc-slider-${label.toLowerCase().replace(/\s+/g, '-')}`)
  const setRange = async (label, value) => {
    await act(async () => setInput(range(label), value))
    await settle()
  }
  const alignButtons = () => [...document.querySelectorAll('.cc-title-align button')]
  const clickAlign = async (name) => {
    // Like pressButton: when the page has no such button (a copy from before v1.2.13.26), one check fails and the test goes on
    const button = alignButtons().find((node) => node.textContent === name)
    if (!button) {
      check(`the button "${name}" for the place of the title is on the page`, false)
      return
    }
    await act(async () => button.click())
    await settle()
  }
  const litAlign = () => alignButtons().find((button) => button.classList.contains('is-on'))?.textContent
  const titleAligns = () => [...new Set(preview().calls.filter((call) => call[0] === 'fillText').map((call) => call[4]))] // the text align the letters were drawn with
  const baseInput = () => document.getElementById('cc-house-base')
  const setBase = async (value) => {
    await act(async () => setInput(baseInput(), value))
    await settle()
  }
  const hasButton = (name) => Boolean(byText('button', name))
  const spacingAlert = () => document.querySelector('.cc-spacing [role=alert]')
  const CARD = '/concept-card?hero=https%3A%2F%2Fexample.com%2Fhouse.jpg&plan1=https%3A%2F%2Fexample.com%2Flevel1.png&title=The%20Spur'
  const onePlanCut = () => preview().plans.length === 1 && preview().houses.length === 1
  const openCard = async (more = '') => {
    await openPage(CARD + more)
    await waitFor(onePlanCut)
  }
  // The roof band of this pretend house picture (house.jpg, 400 x 300 px) runs from column 81 to column 319 of its 400 px:
  // 59.5% of its width. The zoom that makes the roof 90% of the card wide is 0.90 / 0.595 = 1.5126, so 1.51.

  console.log('   1. The Spacing block is at the top of Step 3')
  await openCard()
  const stage = document.querySelector('.cc-card-stage')
  const spacing = document.querySelector('.cc-spacing')
  const checkBlock = document.querySelector('.cc-layout-check')
  check('it lies directly under the card preview and above the layout check, in the column of the preview (and no longer among the slider groups)',
    placeInPage(stage) < placeInPage(spacing) && placeInPage(spacing) < placeInPage(checkBlock) && spacing.parentElement === stage.parentElement && !cardControls().contains(spacing),
    `${placeInPage(stage)} < ${placeInPage(spacing)} < ${placeInPage(checkBlock)}`)
  check('   so "House base" comes before every slider of the card: it is the first slider of Step 3 in the page',
    Boolean(baseInput()) && sliderLabels(cardControls()).every((label) => placeInPage(baseInput()) < placeInPage(range(label))), sliderLabels(cardControls()).join(', '))
  check('   the block is the one there was: the three gaps, the "House base" slider with its value, and the note under them',
    all('.cc-spacing-row').map((row) => row.querySelector('dt').textContent).join() === 'Title to roof,House to floor plans,Floor plans to bottom edge'
    && valueLabel('House base') === 'first guess' && spacing.textContent.includes('Where the walls of the house meet the ground') && spacing.querySelectorAll('.cc-slider-hint').length >= 2,
    spacing.textContent.slice(0, 120))
  check('   and the layout check lies directly under the Spacing block, before the slider groups',
    placeInPage(spacing) < placeInPage(checkBlock) && placeInPage(checkBlock) < placeInPage(cardControls()), `${placeInPage(spacing)} < ${placeInPage(checkBlock)} < ${placeInPage(cardControls())}`)
  check('   the base line is still marked on the layer over the preview (the block only moved)', document.querySelector('canvas.cc-card-base-line')?._context.calls.some((call) => call[0] === 'fillRect') === true)

  console.log('   2. The bottom of the card is 75% dark by default')
  check('"Darkness" reads 75%, the last stop of the fade is 75% black, and darkness is not in the page address',
    valueLabel('Darkness') === '75%' && preview().fadeStops.at(-1)[1] === 'rgba(0, 0, 0, 0.75)' && !where.includes('darkness='), `${valueLabel('Darkness')} and ${preview().fadeStops.at(-1)}`)

  console.log('   3. The dark fade begins at 40%, a fixed number: it does not follow the house base line')
  check('with the line not placed, "Dark starts at" reads 40% and the fade has the usual stops',
    valueLabel('Dark starts at') === '40%' && fadeStops() === usualStops, `${valueLabel('Dark starts at')} and ${fadeStops()}`)
  check('   the usual start is not in the page address, and there is no button next to the slider', !where.includes('fadeStart=') && !hasButton('Follow the house base line'), where)
  // (The slider of the line already sits at the first guess, 40% on this card. It is moved to 45%, a real move.)
  await setBase(45)
  check('the line placed at 45%: the fade still begins at 40%, because the start does not follow the line',
    valueLabel('Dark starts at') === '40%' && preview().fadeStops[0][0] === 0.4 && where.includes('houseBase=45') && !where.includes('fadeStart='), `${valueLabel('Dark starts at')} and ${where}`)
  await setBase(60)
  check('   the line at 60%: still 40%', valueLabel('Dark starts at') === '40%' && preview().fadeStops[0][0] === 0.4, valueLabel('Dark starts at'))
  await setBase(45)
  await setRange('Dark starts at', 30)
  check('once the slider is moved (to 30%), the start is that number: the fade begins at 30%, and fadeStart=30 is in the address',
    valueLabel('Dark starts at') === '30%' && preview().fadeStops[0][0] === 0.3 && where.includes('fadeStart=30'), `${valueLabel('Dark starts at')} and ${where}`)
  check('   and no button to follow the house base line appears: the start was never meant to follow the line', !hasButton('Follow the house base line'))
  await setBase(47)
  check('   the line moves to 47% and the fade still begins at 30%', valueLabel('Dark starts at') === '30%' && preview().fadeStops[0][0] === 0.3 && where.includes('houseBase=47'), `${valueLabel('Dark starts at')} and ${where}`)
  await setRange('Dark starts at', 40)
  check('back at 40, its usual value: the usual stops again, and fadeStart leaves the address',
    valueLabel('Dark starts at') === '40%' && fadeStops() === usualStops && !where.includes('fadeStart='), `${valueLabel('Dark starts at')} and ${where}`)
  await openCard('&fadeStart=30')
  check('a card whose address has fadeStart=30 opens with that start: 30%, and no button next to the slider',
    valueLabel('Dark starts at') === '30%' && !hasButton('Follow the house base line'), valueLabel('Dark starts at'))

  console.log('   4. The title sits Left, Center or Right')
  await openCard()
  const switchBox = document.querySelector('.cc-title-align')
  check('above the "Title left/right" slider there is a switch of three buttons: Left, Center and Right',
    JSON.stringify(alignButtons().map((button) => button.textContent)) === JSON.stringify(['Left', 'Center', 'Right'])
    && Boolean(switchBox?.querySelector('.cc-segmented[role=group]')) && placeInPage(switchBox) < placeInPage(range('Title left/right')),
    JSON.stringify(alignButtons().map((button) => button.textContent)))
  check('Left is on when the page opens, and the title is where it always was: it starts at x 40.5 (72 px on the 1280 card), drawn with the text align "left"',
    litAlign() === 'Left' && alignButtons().find((button) => button.textContent === 'Left').getAttribute('aria-pressed') === 'true' && titleAligns().join() === 'left' && allNear(titleXs(), 40.5), `${litAlign()} and ${titlePlaces()}`)
  check('   no titleAlign is in the page address', !where.includes('titleAlign='), where)
  await clickAlign('Center')
  check('Center: that button is on, and every line of the title has its middle at x 360, the middle of the 720 px preview, drawn with the text align "center"',
    litAlign() === 'Center' && titleAligns().join() === 'center' && allNear(titleXs(), 360), `${litAlign()} and ${titlePlaces()}`)
  check('   the page address says titleAlign=center', where.includes('titleAlign=center') && !where.includes('titleAlign=left'), where)
  await clickAlign('Right')
  check('Right: every line ends at x 679.5 (72 px from the right edge of the preview), drawn with the text align "right", and the address says titleAlign=right',
    litAlign() === 'Right' && titleAligns().join() === 'right' && allNear(titleXs(), 679.5) && where.includes('titleAlign=right'), `${litAlign()} and ${titlePlaces()} and ${where}`)
  check('   the layout check has nothing against a title in the middle or at the right: no warning', all('.cc-layout-check-list .cc-check-warn').length === 0, all('.cc-layout-check-list .cc-check-warn').map((line) => line.textContent).join(' | '))
  await clickAlign('Center')
  await setRange('Title left/right', 10)
  check('"Title left/right" still shifts the title from the place chosen: with Center and 10% right, the middle of the title is at x 432 and the value reads "10% right"',
    allNear(titleXs(), 432) && valueLabel('Title left/right') === '10% right' && titleAligns().join() === 'center', `${titlePlaces()} and ${valueLabel('Title left/right')}`)
  await setRange('Title left/right', 0)
  check('   back at 0 the value reads "no shift" (it no longer says "centered", which is now the name of a place)', valueLabel('Title left/right') === 'no shift' && allNear(titleXs(), 360), valueLabel('Title left/right'))
  await clickAlign('Left')
  check('Left again: the title starts at x 40.5 as before, and titleAlign leaves the address', allNear(titleXs(), 40.5) && titleAligns().join() === 'left' && !where.includes('titleAlign='), `${titlePlaces()} and ${where}`)
  await openCard('&titleAlign=center')
  check('a card whose address has titleAlign=center opens with its title in the middle', litAlign() === 'Center' && allNear(titleXs(), 360), `${litAlign()} and ${titlePlaces()}`)
  await openCard('&titleAlign=middle')
  check('a word that is not one of the three is ignored: the title is at the left, and nothing is written for it', litAlign() === 'Left' && !where.includes('titleAlign='), `${litAlign()} and ${where}`)

  console.log('   5. The usual place of the title is 3% lower than before: the capital letters start at 7.4% of the card')
  check('on the 720 px preview the capital letters start 53.1 px below the top edge (94.4 px on the 1280 card: 7.4% of it): the baseline is at 101.1375 px',
    allNear(titleBaselines(), 101.1375) && Math.abs(101.1375 - 0.7 * 68.63 - 53.1) < 0.01, titlePlaces())
  check('"Title up/down" sits at 3, its usual value, and reads "normal"; titleShiftY is not in the page address',
    valueLabel('Title up/down') === 'normal' && rangeOf(range('Title up/down')) === 'range -2 15 1 3' && !where.includes('titleShiftY='),
    `${valueLabel('Title up/down')} and ${rangeOf(range('Title up/down'))} and ${where}`)
  await setRange('Title up/down', 0)
  check('at 0 the title is 3% (21.6 px) higher than its usual place (baseline 79.5375), the value reads "no shift", and titleShiftY=0 is in the address',
    allNear(titleBaselines(), 79.5375) && valueLabel('Title up/down') === 'no shift' && where.includes('titleShiftY=0'), `${titlePlaces()} and ${valueLabel('Title up/down')} and ${where}`)
  await setRange('Title up/down', 3)
  check('back at 3 the title is at its usual place again, the value reads "normal", and titleShiftY leaves the address',
    allNear(titleBaselines(), 101.1375) && valueLabel('Title up/down') === 'normal' && !where.includes('titleShiftY='), `${titlePlaces()} and ${where}`)
  // Michael's own saved card has titleShiftY=3 in its address: it opens at the usual place, and the address no longer needs the setting
  await openCard('&titleShiftY=3')
  check('a card whose address has titleShiftY=3 opens at the usual place of the title, and the setting leaves the address (it is the usual value now)',
    valueLabel('Title up/down') === 'normal' && allNear(titleBaselines(), 101.1375) && !where.includes('titleShiftY='), `${valueLabel('Title up/down')} and ${titlePlaces()} and ${where}`)
  await openCard('&titleShiftY=0')
  check('a card whose address has titleShiftY=0 (a card saved with no shift) keeps it: 3% higher, "no shift", titleShiftY=0 stays in the address',
    valueLabel('Title up/down') === 'no shift' && allNear(titleBaselines(), 79.5375) && where.includes('titleShiftY=0'), `${valueLabel('Title up/down')} and ${where}`)

  console.log('   6. The house zoom makes the roof about 90% of the card wide, until the slider is moved')
  check('for this picture "House zoom" reads 1.51 without a zoom in the address, and there is no "Fit the house" button',
    valueLabel('House zoom') === '1.51' && !where.includes('zoom=') && !hasButton('Fit the house'), `${valueLabel('House zoom')} and ${where}`)
  check('   the picture is 1087.2 px wide on the preview, so the roof is 646.884 px wide: 89.8% of the card',
    Math.abs(preview().houses.at(-1)[4] - 1087.2) < 1e-6 && Math.abs(0.595 * preview().houses.at(-1)[4] - 646.884) < 1e-6, String(preview().houses.at(-1)[4]))
  // A picture whose roof takes 85% of its width (a dark bar from 7.5% to 92.5% of it): 0.90 / 0.85 = 1.06
  await openPage('/concept-card?hero=https%3A%2F%2Fexample.com%2Fwideroof.jpg&title=The%20Spur')
  await waitFor(() => preview().houses.length === 1)
  check('a picture whose roof runs from column 31 to column 369 of its 400 px (84.5% of its width) gets zoom 1.0651, so 1.07: the roof is about 90% of the card wide', valueLabel('House zoom') === '1.07', valueLabel('House zoom'))
  // A picture with a dark sky: its first dark row is right at the top, which is not a roof line, so there is no roof to fit
  patterns.darkSky = (w, h) => paint(w, h, (x, y) => (y < h * 0.03 ? 10 : y < h * 0.25 ? 200 : y < h * 0.35 && x > w * 0.2 && x < w * 0.8 ? 20 : 150))
  pictures.set('https://example.com/darksky.jpg', { kind: 'darkSky', width: 400, height: 400 })
  await openPage('/concept-card?hero=https%3A%2F%2Fexample.com%2Fdarksky.jpg&title=The%20Spur')
  await waitFor(() => preview().houses.length === 1)
  check('a picture with a dark sky (its first dark row is at the very top) has no roof line to fit: zoom 1.00', valueLabel('House zoom') === '1.00', valueLabel('House zoom'))
  // A picture without any dark row (a light sketch): it used to fail to load with a wrong message; since v1.2.13.26 it loads, at zoom 1.00
  patterns.noRoof = (w, h) => paint(w, h, () => 210)
  pictures.set('https://example.com/noroof.jpg', { kind: 'noRoof', width: 400, height: 400 })
  await openPage('/concept-card?hero=https%3A%2F%2Fexample.com%2Fnoroof.jpg&title=The%20Spur')
  await settle(200)
  check('a picture that shows no roof line at all still loads (no error message) and gets zoom 1.00', document.querySelector('.cc-house-image') !== null && notice().length === 0 && valueLabel('House zoom') === '1.00', `${notice().join(' | ')} and ${valueLabel('House zoom')}`)

  console.log('   7. The glow is 19 px')
  await openCard()
  check('"Glow size" reads 19 px, the glow of the plan is blurred by 10.6875 px on the preview (19 x 720 / 1280), and glowSize is not in the address',
    valueLabel('Glow size') === '19 px' && preview().glows.length === 1 && blurOnGlowCanvas(preview().glows[0]) === 'blur(10.6875px)' && !where.includes('glowSize='), `${valueLabel('Glow size')} and ${preview().glows.length ? blurOnGlowCanvas(preview().glows[0]) : 'no glow'}`)

  console.log('   8. One answer for the house base before the line is placed')
  check('while the line is not placed, the layout check and the Spacing block agree: neither warns', all('.cc-layout-check-list .cc-check-warn').length === 0 && spacingAlert() === null, all('.cc-layout-check-list .cc-check-warn').map((line) => line.textContent).join(' | '))
  await setBase(95)
  check('   and with the line placed far below the floor plans, both warn and name the same gap (the house and the floor plans)',
    all('.cc-layout-check-list .cc-check-warn').map((line) => line.children[1].firstChild.textContent).join() === 'Floor plans start below the house base line'
    && spacingAlert()?.textContent === 'Too tight: the house and the floor plans. Move them apart before you use the card.',
    `${all('.cc-layout-check-list .cc-check-warn').map((line) => line.textContent).join(' | ')} and ${spacingAlert()?.textContent}`)
  await setBase(45)
  check('   the line moved back above the floor plans: neither warns again', all('.cc-layout-check-list .cc-check-warn').length === 0 && spacingAlert() === null)

  console.log('   A saved card opens again with its choices')
  const savedTexts = () => all('.cc-buttons button').map((button) => button.textContent.trim())
  const saveTheCard = async () => {
    await act(async () => byText('button', '💾 Save to Library').click())
    await waitFor(() => savedTexts().at(-1) === '✅ Saved')
  }
  const cutSizes = preview().plans.map((draw) => [draw[1].width, draw[1].height])
  await clickAlign('Center')
  await setRange('House zoom', 1.2)
  await setRange('Dark starts at', 30)
  const jobsBefore = inserts.filter((row) => row.metadata?.status === 'queued').length
  await saveTheCard()
  const centredRow = inserts.filter((row) => row.is_favorited === true).at(-1)
  check('a card saved with its title in the middle keeps that choice under the name of the page address: titleAlign=center, next to the fixed zoom and start (zoom=1.2, fadeStart=30)',
    centredRow.options.titleAlign === 'center' && centredRow.options.zoom === '1.2' && centredRow.options.fadeStart === '30', JSON.stringify(centredRow.options))
  const centredJob = inserts.filter((row) => row.metadata?.status === 'queued').slice(jobsBefore).at(-1)
  check('   the picture of the saved card was drawn by Inkscape from the same numbers: its job says the title is "center" at x 640, the middle of the 1280 px card',
    centredJob.options.card.title.align === 'center' && Math.abs(centredJob.options.card.title.x - 640) < 1e-9, JSON.stringify(centredJob.options.card.title))
  pictures.set(centredRow.options.cut1, { kind: 'sheet', width: cutSizes[0][0], height: cutSizes[0][1] })
  library.byId['saved-card-20a'] = { ...centredRow, id: 'saved-card-20a' }
  await openPage('/concept-card?render=saved-card-20a', { profileId: 'maca' })
  await settle(300)
  check('opened again (?render=...), the card has its title in the middle: the Center button is on, the title is drawn at x 360, and the address says titleAlign=center',
    litAlign() === 'Center' && allNear(titleXs(), 360) && where.includes('titleAlign=center'), `${litAlign()} and ${titlePlaces()} and ${where}`)
  check('   its moved settings are back too: zoom 1.20 with its small button to fit the house again, and dark from 30% (a start that was moved has no button: it does not follow the house base line)',
    valueLabel('House zoom') === '1.20' && valueLabel('Dark starts at') === '30%' && hasButton('Fit the house') && !hasButton('Follow the house base line'), `${valueLabel('House zoom')} and ${valueLabel('Dark starts at')}`)
  // The other way round: a card saved while the zoom follows the roof and the start of the fade is at its usual value
  await pressButton('Fit the house')
  await setRange('Dark starts at', 40)
  await clickAlign('Left')
  await settle()
  check('the small button puts the zoom back to following the roof, 40 is the usual start of the fade again, and Left puts the title back: 1.51, dark from 40%, x 40.5, and neither zoom nor fadeStart nor titleAlign in the address',
    valueLabel('House zoom') === '1.51' && valueLabel('Dark starts at') === '40%' && preview().fadeStops[0][0] === 0.4 && allNear(titleXs(), 40.5) && !/zoom=|fadeStart=|titleAlign=/.test(where), `${valueLabel('House zoom')}, ${valueLabel('Dark starts at')} and ${where}`)
  await saveTheCard()
  const followingRow = inserts.filter((row) => row.is_favorited === true).at(-1)
  check('a card saved with the usual settings holds none of the three in its options: it opens the same way',
    !('zoom' in followingRow.options) && !('fadeStart' in followingRow.options) && !('titleAlign' in followingRow.options), JSON.stringify(followingRow.options))
  const followingJob = inserts.filter((row) => row.metadata?.status === 'queued').at(-1)
  check('   the picture of that card was asked for with the numbers of the card: the zoom that fits the roof (the roof 90% of the card), the fade from 40% and the title at the left',
    Math.abs(followingJob.options.card.house.width - 1.51 * 1280) < 1e-6 && followingJob.options.card.fade[0].at === 0.4 && followingJob.options.card.title.align === 'left',
    `${followingJob.options.card.house.width} and ${followingJob.options.card.fade[0].at}`)
  // This card was saved from the page opened above, whose cut-out is a canvas of its own: it was put in storage once more, under a new address
  pictures.set(followingRow.options.cut1, { kind: 'sheet', width: cutSizes[0][0], height: cutSizes[0][1] })
  library.byId['saved-card-20b'] = { ...followingRow, id: 'saved-card-20b' }
  await openPage('/concept-card?render=saved-card-20b', { profileId: 'maca' })
  await settle(300)
  check('opened again, that card opens as it was saved: the zoom follows the roof (1.51, no small button), the fade begins at 40%, and its title is at the left',
    valueLabel('House zoom') === '1.51' && valueLabel('Dark starts at') === '40%' && !hasButton('Fit the house') && !hasButton('Follow the house base line') && litAlign() === 'Left' && allNear(titleXs(), 40.5),
    `${valueLabel('House zoom')}, ${valueLabel('Dark starts at')}, ${litAlign()} and ${titlePlaces()}`)
  check('no notice came up in this section', notice().length === 0, notice().join(' | '))
}

// Since v1.2.13.27 (Michael, 2026-12-21) the page has five changes, each with its own section here:
//   21. the roof scan is not fooled by dark trees at the sides of the house;
//   22. every floor plan has a "Remove" button, also when it is the only plan;
//   23. "Start a new card" asks first, then empties the page and puts every setting back to its usual value;
//   24. the AI steps used are noted, saved with the card and shown again when the card is opened from the library.
// The buttons these sections press are pressed through pressButton, so that on a copy of the page from before v1.2.13.27
// their checks fail and the test goes on, instead of stopping at a button that is not there.
console.log('21. The roof scan is not fooled by dark trees at the sides of the house (v1.2.13.27)')
{
  // A house picture like the usual one (house.jpg, 400 x 300 px), with a dark tree standing at each side of it, from the top
  // of the picture down to the ground: columns 0 to 39 and 360 to 399 (10% of the width each). The roof itself is the usual
  // one, from column 81 to column 319 (59.5% of the width). The first dark row of the middle of the picture is still the roof row.
  pictures.set('https://example.com/treehouse.jpg', { kind: 'house', width: 400, height: 300, trees: true })
  const warnings = () => all('.cc-layout-check-list .cc-check-warn').map((line) => line.textContent)
  await openPage('/concept-card?hero=https%3A%2F%2Fexample.com%2Ftreehouse.jpg&title=The%20Spur')
  await waitFor(() => preview().houses.length === 1)
  check('the picture with dark trees at both sides loads, and its roof line is found (a quarter of the way down, as for the usual picture): the roof sits at 26% of the card',
    document.querySelector('.cc-house-image') !== null && notice().length === 0 && Math.abs(preview().houses.at(-1)[3] + 0.25 * preview().houses.at(-1)[5] - 0.26 * 720) < 1e-6, `${notice().join(' | ')} and roof at ${(preview().houses.at(-1)[3] + 0.25 * preview().houses.at(-1)[5]) / 7.2}%`)
  check('the ends of the roof are those of the roof itself (column 81 to column 319), not of the trees (column 0 to column 399): the zoom that follows the roof reads 1.51, as for the picture without trees',
    valueLabel('House zoom') === '1.51' && Math.abs(preview().houses.at(-1)[4] - 1087.2) < 1e-6, `${valueLabel('House zoom')} and a picture ${preview().houses.at(-1)[4]} px wide`)
  check('   (with the ends of the trees the roof was the whole picture wide, and the zoom fell to 1.00, the smallest there is)', valueLabel('House zoom') !== '1.00')
  await openPage('/concept-card?hero=https%3A%2F%2Fexample.com%2Ftreehouse.jpg&plan1=https%3A%2F%2Fexample.com%2Flevel1.png&plan2=https%3A%2F%2Fexample.com%2Flevel1.png&title=The%20Spur&zoom=1.3')
  await waitFor(() => preview().plans.length === 2 && preview().houses.length === 1)
  check('with two floor plans and "House zoom" at 1.30, the layout check has nothing against the roof: all five checks pass (the roof is 77% of the card wide)',
    warnings().length === 0 && document.querySelector('.cc-layout-check .cc-sub-title')?.textContent === 'Layout check: 5 of 5 pass', JSON.stringify(warnings()))
  check('   (with the ends of the trees the check said "The roof reaches both edges of the card, so the house is cut off on both sides.")',
    !warnings().some((text) => text.includes('The roof reaches')))
  check('no notice came up', notice().length === 0, notice().join(' | '))
}

console.log('22. Every floor plan has a "Remove" button, also when it is the only plan (v1.2.13.27)')
{
  const onePlan = '/concept-card?hero=https%3A%2F%2Fexample.com%2Fhouse.jpg&plan1=https%3A%2F%2Fexample.com%2Flevel1.png&title=The%20Spur'
  await openPage()
  check('the empty place of Level 1 has no "Remove" button: there is nothing to remove', all('.cc-plan').length === 1 && planRemoveButton(0) === undefined && planDropZone(0) === 'Drop a plan sheet here')
  await chooseFile(document.querySelector('.cc-plan input[type=file]'), SHEET)
  await settle(400)
  check('with one plan loaded, its block has a "Remove" button in the heading, next to "Level 1" (as the house picture has one)',
    planRemoveButton(0) !== undefined && planTitles().join() === 'Level 1' && placeInPage(planRemoveButton(0)) > placeInPage(document.querySelector('.cc-plan-title')) && planDropZone(0) === null,
    planTitles().join())
  check('   and there is still no "Remove Level" button: the button is called "Remove"', all('button').every((button) => !button.textContent.includes('Remove Level')))

  // The only plan is removed
  await openPage(onePlan)
  await waitFor(() => preview().plans.length === 1 && preview().houses.length === 1)
  check('a plan sent in the page address is loaded as Level 1, and the address names it (plan1=)', planTitles().join() === 'Level 1' && where.includes('plan1='), where)
  await act(async () => planRemoveButton(0)?.click())
  await settle()
  check('"Remove" on the only plan: the plan leaves the page and the card, and the empty drop zone of Level 1 is back',
    all('.cc-plan').length === 1 && planTitles().join() === 'Level 1' && planDropZone(0) === 'Drop a plan sheet here' && preview().plans.length === 0 && preview().glows.length === 0 && document.querySelector('.cc-sheet-image') === null,
    `${planTitles().join()}, ${preview().plans.length} plan(s) on the card and the drop zone "${planDropZone(0)}"`)
  check('   no "Remove" button is left in Step 2, and "Add a Level 2 plan" is still there', planRemoveButton(0) === undefined && Boolean(byText('button', 'Add a Level 2 plan')))
  check('   the page address forgets the plan (plan1= is gone); the house picture, the title and the other settings stay', !where.includes('plan1=') && where.includes('hero=') && where.includes('title=The+Spur') && preview().houses.length === 1 && document.getElementById('cc-title').value === 'The Spur', where)
  check('   no notice came up', notice().length === 0, notice().join(' | '))
  await chooseFile(document.querySelector('.cc-plan input[type=file]'), SHEET)
  await settle(400)
  check('a plan can be loaded again afterwards, and it is Level 1', preview().plans.length === 1 && planTitles().join() === 'Level 1' && !where.includes('plan1='), where)

  // Two plans
  const twoPlans = '/concept-card?hero=https%3A%2F%2Fexample.com%2Fhouse.jpg&plan1=https%3A%2F%2Fexample.com%2Flevel1.png&plan2=https%3A%2F%2Fexample.com%2Flevel1.png&title=The%20Spur'
  await openPage(twoPlans)
  await waitFor(() => preview().plans.length === 2 && preview().houses.length === 1)
  check('with two plans, both levels have a "Remove" button, and "Add a Level 2 plan" is not shown', Boolean(planRemoveButton(0)) && Boolean(planRemoveButton(1)) && byText('button', 'Add a Level 2 plan') === undefined, planTitles().join())
  await act(async () => planRemoveButton(1)?.click())
  await settle()
  check('"Remove" on Level 2: one plan is left, as Level 1, and the card shows one plan', all('.cc-plan').length === 1 && planTitles().join() === 'Level 1' && preview().plans.length === 1 && preview().glows.length === 1)
  check('   "Add a Level 2 plan" is back, and the page address forgets plan2= and keeps plan1=', Boolean(byText('button', 'Add a Level 2 plan')) && !where.includes('plan2=') && where.includes('plan1='), where)
  await pressButton('Add a Level 2 plan')
  await settle(300)
  check('a Level 2 added afterwards is empty: the plan that was removed does not come back by itself (it used to be loaded again from the address)',
    all('.cc-plan').length === 2 && planTitles().join() === 'Level 1,Level 2' && planDropZone(1) === 'Drop a plan sheet here' && preview().plans.length === 1, `${planTitles().join()} and ${preview().plans.length} plan(s) on the card`)
  await chooseFile(all('.cc-plan input[type=file]')[1], SHEET2)
  await settle(400)
  const planPictures = preview().plans.map((draw) => draw[1]) // the two cut-outs on the card, Level 1 then Level 2
  const sizeWithTwo = valueLabel('Floor plan size')
  await act(async () => planRemoveButton(0)?.click())
  await settle()
  check('"Remove" on Level 1 while there are two plans: the plan behind it moves up. One block is left and it is Level 1 now',
    all('.cc-plan').length === 1 && planTitles().join() === 'Level 1' && document.querySelector('.cc-sheet-image') !== null, planTitles().join())
  check('   it is the plan that was Level 2 (its own cut-out is still on the card), now in the place of Level 1',
    preview().plans.length === 1 && preview().plans[0][1] === planPictures[1], `${preview().plans.length} plan(s), the same cut-out as Level 2: ${preview().plans[0]?.[1] === planPictures[1]}`)
  check('   its controls follow it: the sliders of Adjust are those of Level 1 now (cc-1-gap is there, cc-2-gap is not)', document.getElementById('cc-1-gap') !== undefined && document.getElementById('cc-2-gap') === null)
  check('   with one plan left, the plan size is the one for a single plan again (it was 44% for two)', valueLabel('Floor plan size') !== sizeWithTwo, valueLabel('Floor plan size'))
  check('   the page address forgets plan1= with it (plan2= had already left it when Level 2 was removed above)', !where.includes('plan1=') && !where.includes('plan2='), where)

  // The other way round, from a page that has just opened: Level 1 is removed first, so the plan sent as plan2= stays
  await openPage(twoPlans)
  await waitFor(() => preview().plans.length === 2 && preview().houses.length === 1)
  const second = preview().plans[1][1]
  await act(async () => planRemoveButton(0)?.click())
  await settle()
  check('on a page that has just opened, "Remove" on Level 1: the plan sent as plan2= is left and is Level 1 now',
    all('.cc-plan').length === 1 && planTitles().join() === 'Level 1' && preview().plans.length === 1 && preview().plans[0][1] === second && preview().glows.length === 1, planTitles().join())
  check('   the page address forgets plan1= and keeps plan2=, the name the remaining plan was sent under', !where.includes('plan1=') && where.includes('plan2='), where)
  check('   "Add a Level 2 plan" is back', Boolean(byText('button', 'Add a Level 2 plan')))
  await openPage(`/concept-card${where}`)
  await waitFor(() => preview().plans.length === 1 && preview().houses.length === 1)
  check('that address opened again shows the remaining plan as the one plan, Level 1 (not as an empty Level 1 with a Level 2)',
    all('.cc-plan').length === 1 && planTitles().join() === 'Level 1' && preview().plans.length === 1 && planDropZone(0) === null && byText('button', 'Add a Level 2 plan') !== undefined, planTitles().join())

  // A plan saved with a card comes in as a finished cut-out (cut1=, cut2=). The card saved in section 17 has two of them.
  await openPage('/concept-card?render=saved-card-1', { profileId: 'maca' })
  await settle(300)
  check('a saved card opened from the library comes in with its two finished cut-outs, and each has a "Remove" button',
    preview().plans.length === 2 && all('.cc-result').every((block) => block.textContent.includes('Saved with the card as a finished cut-out.')) && Boolean(planRemoveButton(0)) && Boolean(planRemoveButton(1)) && where.includes('cut1=') && where.includes('cut2='),
    `${all('.cc-result').length} result block(s) and ${where}`)
  await act(async () => planRemoveButton(0)?.click())
  await settle()
  check('"Remove" takes such a plan off the page and the card the same way: the other cut-out is left, as Level 1, and the address forgets cut1=',
    all('.cc-plan').length === 1 && planTitles().join() === 'Level 1' && preview().plans.length === 1 && document.querySelector('.cc-result')?.textContent.includes('Saved with the card') && !where.includes('cut1=') && where.includes('cut2=') && where.includes('title=The+Spur'),
    `${planTitles().join()} and ${where}`)
  check('   "Add a Level 2 plan" is back', Boolean(byText('button', 'Add a Level 2 plan')))
  check('no notice came up in this section', notice().length === 0, notice().join(' | '))
}

console.log('23. "Start a new card" asks first, then empties the page and puts every setting back (v1.2.13.27)')
{
  const buttonNamed = (name) => all('button').filter((button) => button.textContent.trim() === name)
  const labels = () => all('.cc-card label').map((node) => `${node.textContent}=${node.nextElementSibling?.textContent}`).join(' | ')
  const litAlign = () => [...document.querySelectorAll('.cc-title-align button')].find((button) => button.classList.contains('is-on'))?.textContent
  // What the controls read at their usual values on a page without a house picture (the title box is empty)
  const USUAL = 'Title= | Floor plan size=55% | Floor plan height=88% | Floor plans left/right=centered | Title left/right=no shift | Title up/down=normal | Glow size=19 px | Glow strength=100% | Dark starts at=40% | Darkness=75%'
  await openPage()
  check('the page has one button "Start a new card"', buttonNamed('Start a new card').length === 1, String(buttonNamed('Start a new card').length))
  check('   at the top of the page, in the block of the intro text, before Step 1', buttonNamed('Start a new card')[0]?.parentElement === document.querySelector('.cc-intro')?.parentElement && placeInPage(buttonNamed('Start a new card')[0]) > placeInPage(document.querySelector('.cc-intro')) && placeInPage(buttonNamed('Start a new card')[0]) < placeInPage(all('.cc-step')[0]))
  check('the question is not on the page before the button is pressed', !document.body.textContent.includes('Start a new card?'))

  // A full card: a house picture, two floor plans and the title sent in the address, every setting moved, one AI step, and the base of the house placed
  const full = '/concept-card?hero=https%3A%2F%2Fexample.com%2Fhouse.jpg&plan1=https%3A%2F%2Fexample.com%2Flevel1.png&plan2=https%3A%2F%2Fexample.com%2Flevel1.png&title=The%20Spur&zoom=1.2&roofAt=30&houseShift=10&houseBase=48&planWidth=40&planBottom=90&planShift=5&titleShiftX=10&titleShiftY=5&titleAlign=center&glowSize=30&glowStrength=80&fadeStart=35&darkness=90'
  await openPage(full)
  await waitFor(() => preview().plans.length === 2 && preview().houses.length === 1)
  const baseLine = () => document.querySelector('canvas.cc-card-base-line')
  const baseDraws = () => baseLine()._context.calls.filter((call) => call[0] === 'fillRect').length
  check('the card before: the house picture, two floor plans, the title, every setting moved, and the base of the house placed at 48%',
    preview().houses.length === 1 && preview().plans.length === 2 && document.getElementById('cc-title').value === 'The Spur' && valueLabel('House zoom') === '1.20' && valueLabel('House base') === '48%' && valueLabel('Darkness') === '90%' && litAlign() === 'Center' && where.includes('houseBase=48'),
    `${where} | ${valueLabel('House base')}`)
  await act(async () => byText('button', 'Add room around the house with AI').click())
  await settle()
  const addressBefore = where
  check('   and one AI step is noted on it (the base of the house goes back to a first guess with the new picture)',
    aiStepsLine() === 'AI steps used: 1. Add room around the house with AI' && addressBefore.includes('aiSteps=add-room') && addressBefore.includes('title=The+Spur') && addressBefore.includes('plan2=') && valueLabel('House base') === 'first guess',
    `${addressBefore} | ${aiStepsLine()} | ${valueLabel('House base')}`)
  check('   the base of the house is marked on the preview (a first guess is marked like a placed line)', baseDraws() > 0)
  const rowsBefore = inserts.length
  const libraryBefore = JSON.stringify(library.rows)

  await pressButton('Start a new card')
  await settle()
  check('pressing it asks first: the question is shown with these words', document.querySelector('.cc-confirm')?.textContent.includes('Start a new card? The house picture, the floor plans and the title on this page will be removed.'), document.querySelector('.cc-confirm')?.textContent)
  check('   with two answers, "Yes, start a new card" and "Cancel"', buttonNamed('Yes, start a new card').length === 1 && buttonNamed('Cancel').length === 1)
  check('   and nothing is removed yet: the house picture, the plans, the title and the settings are all still there',
    preview().houses.length === 1 && preview().plans.length === 2 && document.getElementById('cc-title').value === 'The Spur' && valueLabel('House zoom') === '1.20' && where === addressBefore)
  await pressButton('Cancel')
  await settle()
  check('"Cancel" closes the question and changes nothing: the button is back and the card is as it was', document.querySelector('.cc-confirm') === null && buttonNamed('Start a new card').length === 1 && preview().plans.length === 2 && document.getElementById('cc-title').value === 'The Spur' && where === addressBefore, where)
  await pressButton('Start a new card')
  await settle()
  const baseDrawsBefore = baseDraws()
  await pressButton('Yes, start a new card')
  await settle(300)
  check('"Yes, start a new card" removes the house picture: the drop zone of Step 1 is back and no picture is shown', Boolean(byText('.cc-dropzone-title', 'Drop a house picture here')) && document.querySelector('.cc-house-image') === null && preview().houses.length === 0 && preview().skies.length === 0)
  check('   and every floor plan: the drop zone of Level 1 is back, there is no second level, and the card shows no plan',
    all('.cc-plan').length === 1 && planTitles().join() === 'Level 1' && planDropZone(0) === 'Drop a plan sheet here' && preview().plans.length === 0 && preview().glows.length === 0 && document.querySelector('.cc-sheet-image') === null,
    `${planTitles().join()} and ${preview().plans.length} plan(s) on the card`)
  check('   and the title: the title box is empty and no title is drawn', document.getElementById('cc-title').value === '' && preview().titles.length === 0)
  check('   and the base of the house: it is not placed any more (its control is gone, as on a page without a house picture) and no line is drawn on the preview',
    document.getElementById('cc-house-base') === null && baseDraws() === baseDrawsBefore, `${baseDraws() - baseDrawsBefore} line(s) drawn`)
  check('   and the AI steps: the line of AI steps is gone', aiStepsLine() === null, String(aiStepsLine()))
  check('every setting is back at its usual value', labels() === USUAL, labels())
  check('   the title sits at the left again (the Left button is on)', litAlign() === 'Left', String(litAlign()))
  check('   the question is closed and the button is back', document.querySelector('.cc-confirm') === null && buttonNamed('Start a new card').length === 1)
  await chooseFile(document.querySelector('input[type=file]'), HOUSE)
  await settle()
  check('the house zoom follows the roof again: a picture loaded afterwards reads 1.51, with no "Fit the house" button (zoom=1.2 is gone)',
    valueLabel('House zoom') === '1.51' && byText('button', 'Fit the house') === undefined && !where.includes('zoom='), `${valueLabel('House zoom')} and ${where}`)
  check('the page address loses every setting and every picture name: it is empty', where === '', where)
  check('a card saved in the library is not touched: nothing was saved for it, nothing was changed or removed there', inserts.length === rowsBefore && JSON.stringify(library.rows) === libraryBefore, `${inserts.length - rowsBefore} row(s) and the library list ${JSON.stringify(library.rows) === libraryBefore ? 'unchanged' : 'changed'}`)
  check('no notice came up', notice().length === 0, notice().join(' | '))
  // The page is as it was when it opened: a card can be made from the start
  await chooseFile(document.querySelector('.cc-plan input[type=file]'), SHEET)
  await settle(400)
  check('a new card can be made from there: a plan loaded afterwards is Level 1 and is drawn on the card', preview().plans.length === 1 && planTitles().join() === 'Level 1' && preview().houses.length === 1)
  await act(async () => setInput(document.getElementById('cc-title'), 'Live Oak'))
  check('   and a new title is written into the address', document.getElementById('cc-title').value === 'Live Oak' && where.includes('title=Live+Oak'), where)
  // On a page that is already empty the question comes just the same, and changes nothing
  await openPage()
  await pressButton('Start a new card')
  await settle()
  check('on an empty page the button asks first as well', Boolean(document.querySelector('.cc-confirm')))
  await pressButton('Yes, start a new card')
  await settle()
  check('   and confirming changes nothing there: the page is still empty, and so is the address', document.querySelector('.cc-house-image') === null && planDropZone(0) === 'Drop a plan sheet here' && where === '' && notice().length === 0, where)
}

console.log('24. The AI steps are noted, saved with the card and shown again when the card is opened (v1.2.13.27)')
{
  const savedRows = () => inserts.filter((row) => row.is_favorited === true)
  const CARD = '/concept-card?hero=https%3A%2F%2Fexample.com%2Fhouse.jpg&plan1=https%3A%2F%2Fexample.com%2Flevel1.png&title=The%20Spur'
  const saveTheCard = async () => {
    await act(async () => byText('button', '💾 Save to Library').click())
    await waitFor(() => all('.cc-buttons button').at(-1)?.textContent.trim() === '✅ Saved')
  }
  const BOTH = 'AI steps used: 1. Add room around the house with AI, 2. Extend the bottom with AI'
  await openPage(CARD)
  await waitFor(() => preview().plans.length === 1 && preview().houses.length === 1)
  check('without an AI step there is no line of AI steps in Step 1, and no aiSteps in the page address', aiStepsLine() === null && !where.includes('aiSteps='), `${aiStepsLine()} and ${where}`)
  // An AI step that fails is not noted
  globalThis.fetch = async () => ({ ok: false, status: 500, json: async () => null })
  await act(async () => byText('button', 'Extend the bottom with AI').click())
  await settle()
  globalThis.fetch = fetchStandIn
  check('an AI step that fails is not noted: the picture is unchanged and there is still no line of AI steps', aiStepsLine() === null && !where.includes('aiSteps=') && document.querySelector('.cc-house-image')?.getAttribute('src') === 'https://example.com/house.jpg', `${aiStepsLine()} and ${notice().join(' | ')}`)
  // The first step: "Add room around the house with AI" on a picture from the web (nothing is put in storage for it)
  await act(async () => byText('button', 'Add room around the house with AI').click())
  await settle()
  check('after "Add room around the house with AI" the page notes the step, in one line: "AI steps used: 1. Add room around the house with AI"', aiStepsLine() === 'AI steps used: 1. Add room around the house with AI', String(aiStepsLine()))
  check('   the line is in Step 1', placeInPage(document.querySelector('.cc-ai-steps')) > placeInPage(all('.cc-step')[0]) && placeInPage(document.querySelector('.cc-ai-steps')) < placeInPage(all('.cc-step')[1]))
  check('   and the page address keeps the step as its name, in order: aiSteps=add-room', where.includes('aiSteps=add-room'), where)
  // The second step: "Extend the bottom with AI" on the picture the first step made
  await act(async () => byText('button', 'Extend the bottom with AI').click())
  await settle()
  check('after "Extend the bottom with AI" as well, both steps are listed in their order: "AI steps used: 1. Add room around the house with AI, 2. Extend the bottom with AI"', aiStepsLine() === BOTH, String(aiStepsLine()))
  check('   the page address says aiSteps=add-room,extend-bottom', where.includes('aiSteps=add-room%2Cextend-bottom'), where)
  check('no notice came up while the steps were noted', notice().length === 0, notice().join(' | '))

  // Save to Library
  const cutSize = [preview().plans[0][1].width, preview().plans[0][1].height]
  await saveTheCard()
  const stepRow = savedRows().at(-1)
  const stored = Array.isArray(stepRow?.options?.aiSteps) ? stepRow.options.aiSteps : []
  check('"Save to Library" stores the list with the card: options.aiSteps is a list, with both steps in their order (not the text of the page address)',
    stored.length === 2 && stored.map((step) => `${step.order}. ${step.step}`).join(' | ') === '1. add-room | 2. extend-bottom', JSON.stringify(stepRow?.options?.aiSteps))
  const storageUrlOf = (fileName) => 'https://example.com/storage/' + uploads.filter((u) => u.fileName === fileName).at(-1).name
  check('   the first step keeps the picture it started from (the house picture) and the picture it made (the answer of the AI)',
    stored[0]?.from === 'https://example.com/house.jpg' && stored[0]?.result === 'https://example.com/ai-result.png', JSON.stringify(stored[0]))
  check('   the second step started from the picture the first one made', stored[1]?.from === 'https://example.com/ai-result.png' && stored[1]?.result === 'https://example.com/ai-result.png', JSON.stringify(stored[1]))
  check('   and the card itself was saved as before, with its pictures, its title and its settings', stepRow?.prompt === 'The Spur' && typeof stepRow?.options?.hero === 'string' && typeof stepRow?.options?.cut1 === 'string' && stepRow?.options?.kind === 'concept-card', JSON.stringify(stepRow?.options && Object.keys(stepRow.options)))

  // Opened again from the library
  // The pictures in storage "contain" the same pictures as before saving: the house picture (the composite the second
  // AI step made, 400 x 400 px) and the cut-out at its own size
  pictures.set(stepRow.options.hero, { kind: 'house', width: 400, height: 400 })
  pictures.set(stepRow.options.cut1, { kind: 'sheet', width: cutSize[0], height: cutSize[1] })
  library.byId['saved-card-24'] = { ...stepRow, id: 'saved-card-24' }
  const openSaved = async () => {
    await openPage('/concept-card?render=saved-card-24', { profileId: 'maca' })
    await waitFor(() => preview().houses.length === 1 && preview().plans.length === 1)
  }
  await openSaved()
  check('a saved card opened from the library shows the list in Step 1, in one plain line', aiStepsLine() === BOTH, String(aiStepsLine()))
  check('   the page address holds the steps as their names, in order', where.includes('aiSteps=add-room%2Cextend-bottom') && !where.includes('render='), where)
  check('   and the card is drawn as it was saved (the house picture, the plan and the title)',
    preview().houses.length === 1 && preview().plans.length === 1 && preview().titles.includes('The Spur') && document.querySelector('.cc-house-image')?.getAttribute('src') === stepRow.options.hero,
    `${preview().houses.length} house, ${preview().plans.length} plan(s), ${preview().titles.join(', ')}, picture ${document.querySelector('.cc-house-image')?.getAttribute('src')} for ${stepRow.options.hero}`)
  check('   a card saved before this change (no AI steps in its row) opens without a line of AI steps', await (async () => {
    await openPage('/concept-card?render=saved-card-1', { profileId: 'maca' })
    await settle(300)
    return aiStepsLine() === null && !where.includes('aiSteps=') && preview().houses.length === 1
  })(), `${aiStepsLine()} and ${where}`)

  // Removing the house picture starts the list again
  await openSaved()
  await act(async () => all('.cc-house-side button').find((button) => button.textContent.trim() === 'Remove').click())
  await settle()
  check('removing the house picture starts the list again: the line is gone and aiSteps leaves the page address', aiStepsLine() === null && !where.includes('aiSteps='), `${aiStepsLine()} and ${where}`)
  // Replacing the house picture starts the list again
  await openSaved()
  await dropFile(document.querySelector('.cc-house-picture'), HOUSE)
  await settle()
  check('replacing the house picture starts the list again too: the line is gone and aiSteps leaves the page address', aiStepsLine() === null && !where.includes('aiSteps=') && document.querySelector('.cc-house .cc-file-name')?.textContent === 'house.png', `${aiStepsLine()} and ${where}`)
  // "Start a new card" clears the list
  await openSaved()
  await pressButton('Start a new card')
  await settle()
  await pressButton('Yes, start a new card')
  await settle(300)
  check('"Start a new card" clears the list: no line of AI steps, and no aiSteps in the page address', aiStepsLine() === null && !where.includes('aiSteps='), `${aiStepsLine()} and ${where}`)
  check('no notice came up in this section', notice().length === 0, notice().join(' | '))
}

// Since v1.2.13.28 (Michael, 2026-12-21: "this a rare case and maybe we can check mark it.... Where floorplans can kinda stack
// can you do that and see how that would be") Step 3 has a check mark, "Stack the floor plans", under the floor plan sliders.
// Two very wide floor plans are tiny when they sit side by side (44% of the card wide each). With the box on, Level 1 lies
// above Level 2: both plans get the same width and keep their own shape (the card Michael approved; the first build gave them the
// same height), so both are centred, with 2% of the card between them; Level 2 ends where "Floor plan height" says; the stack
// fills the room from there up to 2% below the base line of the house (the line placed with "House base", or 52% plus 2% until
// it is placed); both plans are at most 80% of the card wide. With the line placed, the stack starts 2% below it, so the first
// check and the Spacing numbers pass (in the first build the stack started right at the line, and both always warned). The
// second check accepts stacked plans that end anywhere from 84% to 96%. "Floor plan size" has no effect while the plans are
// stacked, and its hint says so. The page address keeps the choice as stack=1, a card saved to the library stores it with its
// other settings, and the fifth check of the layout check takes the name "Two stacked floor plans sit centred with room between
// them". The maths is tested by layout.test.mjs and qa.test.mjs.
// On a copy of the page from before v1.2.13.28 there is no such box: these checks fail, and the test goes on.
console.log('25. Two floor plans can be stacked: the check mark "Stack the floor plans" (v1.2.13.28)')
{
  const box = () => document.getElementById('cc-plan-stack') // the check mark itself, or null while it is not shown
  const boxName = () => document.querySelector('.cc-stack-name')?.textContent ?? null // the words next to it
  // Ticks or unticks the box the way a click does in a browser: the browser switches the box first, and the page then answers the click
  const setStack = async (on) => {
    const input = box()
    if (!input) return false
    await act(async () => {
      input.checked = on
      input.dispatchEvent(new window.Event('click', { bubbles: true }))
    })
    await settle()
    return true
  }
  const range = (label) => all('input[type=range]').find((input) => input.id === `cc-slider-${label.toLowerCase().replace(/\s+/g, '-')}`)
  const setRange = async (label, value) => {
    await act(async () => setInput(range(label), value))
    await settle()
  }
  const hintOf = (label) => all('.cc-slider > label').find((node) => node.textContent === label)?.parentElement.querySelector('.cc-slider-hint')?.textContent ?? null
  const checkLines = () => all('.cc-layout-check-list > li')
  const names = () => checkLines().map((line) => line.children[1].firstChild.textContent)
  const marks = () => checkLines().map((line) => line.children[0].textContent).join('')
  const firstLine = () => document.querySelector('.cc-layout-check .cc-sub-title')?.textContent
  const boxOf = (draw) => draw.slice(2, 6) // x, y, width and height of a drawing on the preview
  const SIZE = 720 // the preview is 720 px wide
  const twoPlans = () => preview().plans.length === 2 && preview().houses.length === 1
  const STACKED = 'Two stacked floor plans sit centred with room between them'
  const SIDE = 'Two floor plans sit level with an even gap'
  const TWELVE = ['House zoom', 'House height', 'House left/right', 'Floor plan size', 'Floor plan height', 'Floor plans left/right', 'Title left/right', 'Title up/down', 'Glow size', 'Glow strength', 'Dark starts at', 'Darkness']
  const CARD2 = '/concept-card?hero=https%3A%2F%2Fexample.com%2Fhouse.jpg&plan1=https%3A%2F%2Fexample.com%2Flevel1.png&plan2=https%3A%2F%2Fexample.com%2Flevel1.png&title=The+Spur'
  const CARD1 = '/concept-card?hero=https%3A%2F%2Fexample.com%2Fhouse.jpg&plan1=https%3A%2F%2Fexample.com%2Flevel1.png&title=The+Spur'
  // The stacked boxes the rules give for cut-outs of these sizes (the width and the height of each cut-out in pixels), on the
  // 720 px preview. The room runs from where the stack starts (`start`: 2% below the base line, placed or assumed, so 54% until
  // the line is placed) down to where the plans end (`end`). Both plans get the same width: the room without the 2% gap, divided
  // by the height the two plans have together for one pixel of their width (1 / shape of each). That width is at least what keeps
  // the flatter plan 4% of the card tall, and at most 80% of the card. Each plan keeps its own shape and is centred; Level 2
  // ends at `end`; both are then moved sideways by `shift`.
  const stackedBoxes = (sizes, { start = 0.54, end = 0.88, shift = 0 } = {}) => {
    const gap = 0.02 * SIZE
    const shapes = sizes.map(([cutWidth, cutHeight]) => cutWidth / cutHeight)
    const perWidth = shapes.reduce((sum, shape) => sum + 1 / shape, 0)
    const width = Math.min(0.8 * SIZE, Math.max(0.04 * SIZE * Math.max(...shapes), ((end - start) * SIZE - gap) / perWidth))
    let y = end * SIZE - (width * perWidth + gap)
    return shapes.map((shape) => {
      const height = width / shape
      const box = [(SIZE - width) / 2 + shift * SIZE, y, width, height]
      y += height + gap
      return box
    })
  }
  const cutSizesNow = () => preview().plans.map((draw) => [draw[1].width, draw[1].height])
  const drawnBoxes = () => preview().plans.map(boxOf)
  // True when the drawn boxes are the expected ones (the preview's numbers are rounded to 4 decimals)
  const sameBoxes = (drawn, expected) => drawn.length === expected.length && drawn.every((box, index) => box.every((value, side) => Math.abs(value - expected[index][side]) < 1e-4))
  const boxesText = (boxes) => boxes.map((box) => box.map((n) => Math.round(n * 100) / 100).join(', ')).join(' | ')

  console.log('   The check mark is shown only while two plans are loaded')
  await openPage()
  check('on an empty page the check mark "Stack the floor plans" is not on the page', box() === null && boxName() === null, String(boxName()))
  await openPage(CARD1)
  await waitFor(() => preview().plans.length === 1 && preview().houses.length === 1)
  check('with one floor plan it is not shown either', box() === null && !document.querySelector('.cc-card-controls').textContent.includes('Stack the floor plans'), String(boxName()))
  await openPage(CARD2)
  await waitFor(twoPlans)
  check('with two floor plans it is shown under the floor plan sliders: right after "Floor plans left/right" and before the buttons for the title',
    boxName() === 'Stack the floor plans' && box()?.type === 'checkbox' && placeInPage(box()) > placeInPage(range('Floor plans left/right')) && placeInPage(box()) < placeInPage(document.querySelector('.cc-title-align')),
    `${boxName()} between places ${placeInPage(range('Floor plans left/right'))} and ${placeInPage(document.querySelector('.cc-title-align'))}`)
  check('   it is off when the page opens, and "stack" is not in the page address', box()?.checked === false && !where.includes('stack='), `${box()?.checked} and ${where}`)
  check('   with a short line under it that says what it does', document.querySelector('.cc-stack .cc-slider-hint')?.textContent === 'Puts Level 1 above Level 2. Good for two wide floor plans.', document.querySelector('.cc-stack')?.textContent)
  // Since v1.2.13.30 the slider "Level 2 size" is there too while two plans are loaded (section 26), and since v1.2.13.32 the two sliders
  // of section 27; the check mark itself is not a slider.
  check('   and it is not a slider: the card controls show the twelve sliders of the card and, since v1.2.13.30, "Level 2 size" while two plans are loaded, in their order (with the two sliders for two plans of v1.2.13.32 before it)',
    JSON.stringify(sliderLabels(cardControls())) === JSON.stringify([...TWELVE.slice(0, 6), 'Floor plan spacing', 'Floor plans up/down', 'Level 2 size', ...TWELVE.slice(6)]), JSON.stringify(sliderLabels(cardControls())))
  const [sideLeft, sideRight] = drawnBoxes()
  check('with the box off the two plans lie side by side, 44% of the card wide each, Level 1 on the left',
    Math.abs(sideLeft[2] - 0.44 * SIZE) < 1e-4 && Math.abs(sideRight[2] - 0.44 * SIZE) < 1e-4 && sideLeft[0] < sideRight[0] && Math.abs(sideLeft[1] - sideRight[1]) < 1e-4, boxesText([sideLeft, sideRight]))
  check('   and the fifth check of the layout check is the one for plans side by side, and all five pass', names()[4] === SIDE && marks() === '✓✓✓✓✓' && firstLine() === 'Layout check: 5 of 5 pass', `${firstLine()} | ${JSON.stringify(names())}`)

  console.log('   The box on: Level 1 lies above Level 2')
  check('the box can be ticked', await setStack(true) && box()?.checked === true, String(box()?.checked))
  const cutSizes = cutSizesNow()
  const stackedDraws = drawnBoxes()
  const [stackTop, stackBottom] = stackedDraws
  check('the plans are then drawn stacked, in the boxes the rules give: both as wide as each other, each keeping its own shape and centred, 2% between them, Level 2 ending at 88%, the stack starting at 54%',
    sameBoxes(stackedDraws, stackedBoxes(cutSizes)), `${boxesText(stackedDraws)} for cut-outs ${JSON.stringify(cutSizes)}; expected ${boxesText(stackedBoxes(cutSizes))}`)
  check('Level 1 is the top plan and Level 2 the one below', stackTop[1] + stackTop[3] <= stackBottom[1] && stackTop[1] < stackBottom[1], boxesText(stackedDraws))
  check('   both are as wide as each other', Math.abs(stackTop[2] - stackBottom[2]) < 1e-4, `${stackTop[2]} and ${stackBottom[2]}`)
  check('   and each keeps its own shape: its height is its width divided by its own width / height', Math.abs(stackTop[3] - stackTop[2] * cutSizes[0][1] / cutSizes[0][0]) < 1e-4 && Math.abs(stackBottom[3] - stackBottom[2] * cutSizes[1][1] / cutSizes[1][0]) < 1e-4, `${stackTop[3]} and ${stackBottom[3]} for cut-outs ${JSON.stringify(cutSizes)}`)
  check('   each is centred on its own', Math.abs(stackTop[0] + stackTop[2] / 2 - SIZE / 2) < 1e-4 && Math.abs(stackBottom[0] + stackBottom[2] / 2 - SIZE / 2) < 1e-4, `${stackTop[0] + stackTop[2] / 2} and ${stackBottom[0] + stackBottom[2] / 2}`)
  check('   with 2% of the card between them (14.4 px)', Math.abs(stackBottom[1] - (stackTop[1] + stackTop[3]) - 14.4) < 1e-4, String(stackBottom[1] - (stackTop[1] + stackTop[3])))
  check('   Level 2 ends at 88% (633.6 px)', Math.abs(stackBottom[1] + stackBottom[3] - 0.88 * SIZE) < 1e-4, String(stackBottom[1] + stackBottom[3]))
  check('   and the stack starts at 54% (388.8 px): 52%, the assumed base of the house, plus 2%', Math.abs(stackTop[1] - 0.54 * SIZE) < 1e-4, String(stackTop[1]))
  check('each plan keeps its glow, drawn just before it: two glows and two sharp plans', preview().glows.length === 2 && preview().calls.indexOf(preview().glows[1]) === preview().calls.indexOf(preview().plans[1]) - 1, String(preview().glows.length))
  check('the page address says stack=1', where.includes('stack=1'), where)
  check('the fifth check of the layout check now has the name for stacked plans and passes; the first line still says "Layout check: 5 of 5 pass"',
    names()[4] === STACKED && names().length === 5 && marks() === '✓✓✓✓✓' && firstLine() === 'Layout check: 5 of 5 pass', `${firstLine()} | ${JSON.stringify(names())}`)
  check('   its line says that the plans sit one above the other in the middle of the card, with 2% between them',
    checkLines()[4].getAttribute('title') === 'The two stacked floor plans sit one above the other in the middle of the card, with 2% of the card between them.', String(checkLines()[4].getAttribute('title')))

  console.log('   "Floor plan size" has no effect while the plans are stacked')
  check('the hint of "Floor plan size" says so while the plans are stacked', hintOf('Floor plan size') === 'Not used while the floor plans are stacked. Their size then follows the room under the house.', hintOf('Floor plan size'))
  await setRange('Floor plan size', 70)
  check('moving "Floor plan size" to 70% does not move the plans: the same stacked boxes', sameBoxes(drawnBoxes(), stackedDraws), boxesText(drawnBoxes()))
  check('   the slider reads 70%, and the page address holds planWidth=70 (the setting is kept for when the plans are side by side again)', valueLabel('Floor plan size') === '70%' && where.includes('planWidth=70'), `${valueLabel('Floor plan size')} and ${where}`)
  await setRange('Floor plan size', 44)

  console.log("   Michael's approved stacked card: the plans end at 95%, and the second check accepts that")
  await setRange('Floor plan height', 95)
  check('with "Floor plan height" at 95% the stack still starts at 54% and Level 2 ends at 95%',
    sameBoxes(drawnBoxes(), stackedBoxes(cutSizes, { end: 0.95 })) && Math.abs(drawnBoxes()[0][1] - 0.54 * SIZE) < 1e-4, `${boxesText(drawnBoxes())}; expected ${boxesText(stackedBoxes(cutSizes, { end: 0.95 }))}`)
  check('   the second check passes for stacked plans that end at 95%, and all five pass',
    marks() === '✓✓✓✓✓' && firstLine() === 'Layout check: 5 of 5 pass' && checkLines()[1].getAttribute('title') === 'The floor plans end at 95% of the card and stay clear of the logo.',
    `${firstLine()} | ${checkLines()[1].getAttribute('title')}`)
  await setRange('Floor plan height', 97)
  // The words under the name of a check that fails (a check that passes keeps its note in the title of its line)
  const warningText = (index) => checkLines()[index].children[1].children[0]?.textContent ?? null
  await setRange('Floor plan height', 97)
  check('   at 97% the second check warns (stacked plans may end between 84% and 96%), and only that check',
    marks() === '✓⚠✓✓✓' && firstLine() === 'Layout check: 1 warning' && warningText(1) === "The floor plans end at 97%. The rule is 88%. Move 'Floor plan height' up.",
    `${firstLine()} | ${warningText(1)}`)
  await setRange('Floor plan height', 95)
  await setStack(false)
  check('with the box off, the same plans side by side and ending at 95% get the warning',
    marks() === '✓⚠✓✓✓' && warningText(1)?.startsWith('The floor plans end at 95%. The rule is 88%.'), `${firstLine()} | ${warningText(1)}`)
  await setStack(true)
  await setRange('Floor plan height', 88)
  check('back to 88% with the box on: all five checks pass again', marks() === '✓✓✓✓✓' && firstLine() === 'Layout check: 5 of 5 pass', `${firstLine()} | ${marks()}`)

  console.log('   The base line of the house, placed with "House base": the stack starts 2% below the line')
  await act(async () => setInput(document.getElementById('cc-house-base'), 50))
  await settle()
  check('with the line placed at 50%, the stack starts 2% below the line (374.4 px) and fills the room down to 88%',
    sameBoxes(drawnBoxes(), stackedBoxes(cutSizes, { start: 0.52 })), `${boxesText(drawnBoxes())}; expected ${boxesText(stackedBoxes(cutSizes, { start: 0.52 }))}`)
  check('   the first check of the layout check passes, and the Spacing numbers do not call the gap too tight (in the first build the stack started right at the line, and both warned)',
    !checkLines()[0].classList.contains('cc-check-warn') && checkLines()[0].getAttribute('title') === 'The floor plans start at 52% of the card, 2% below the house base line at 50%.'
    && document.querySelector('.cc-spacing [role=alert]') === null && all('.cc-spacing-row').find((row) => row.querySelector('dt').textContent === 'House to floor plans')?.querySelector('dd').textContent === '2%',
    `${checkLines()[0].getAttribute('title')} | ${document.querySelector('.cc-spacing')?.textContent}`)
  check('   and all five checks pass', marks() === '✓✓✓✓✓' && firstLine() === 'Layout check: 5 of 5 pass', `${firstLine()} | ${marks()}`)
  await act(async () => setInput(document.getElementById('cc-house-base'), 46))
  await settle()
  check('the line moved up to 46%: the stack starts 2% below it (345.6 px) and the plans are a little larger',
    sameBoxes(drawnBoxes(), stackedBoxes(cutSizes, { start: 0.48 })) && !checkLines()[0].classList.contains('cc-check-warn') && document.querySelector('.cc-spacing [role=alert]') === null,
    `${boxesText(drawnBoxes())}; expected ${boxesText(stackedBoxes(cutSizes, { start: 0.48 }))}`)

  console.log('   "Floor plans left/right" still moves both stacked plans sideways')
  await openPage(`${CARD2}&stack=1`)
  await waitFor(twoPlans)
  check('a page whose address has stack=1 opens with the box ticked and the plans stacked', box()?.checked === true && sameBoxes(drawnBoxes(), stackedDraws), `${box()?.checked} and ${boxesText(drawnBoxes())}`)
  await setRange('Floor plans left/right', 5)
  check('5% to the right moves both plans 36 px to the right, and nothing else about them changes',
    sameBoxes(drawnBoxes(), stackedBoxes(cutSizes, { shift: 0.05 })) && Math.abs(drawnBoxes()[0][0] - stackTop[0] - 36) < 1e-4 && Math.abs(drawnBoxes()[1][0] - stackBottom[0] - 36) < 1e-4, boxesText(drawnBoxes()))
  check('   the value reads "5% right"', valueLabel('Floor plans left/right') === '5% right', valueLabel('Floor plans left/right'))
  check('   the fifth check still passes: the two plans moved together and stay one above the other', names()[4] === STACKED && marks() === '✓✓✓✓✓', `${firstLine()} | ${marks()}`)
  check('   its line no longer says that the plans are in the middle of the card', checkLines()[4].getAttribute('title') === 'The two stacked floor plans sit one above the other, with 2% of the card between them.', String(checkLines()[4].getAttribute('title')))
  await setRange('Floor plans left/right', 0)

  console.log('   The box off again')
  check('the box can be unticked', await setStack(false) && box()?.checked === false, String(box()?.checked))
  check('the plans lie side by side again, where they were', sameBoxes(drawnBoxes(), [sideLeft, sideRight]), boxesText(drawnBoxes()))
  check('   "stack" leaves the page address', !where.includes('stack='), where)
  check('   the fifth check has its name for plans side by side again, and passes', names()[4] === SIDE && marks() === '✓✓✓✓✓', `${firstLine()} | ${JSON.stringify(names())}`)
  check('   and the hint of "Floor plan size" is the usual one again (the width of one floor plan)', hintOf('Floor plan size')?.startsWith('Width of one floor plan, as a share of the card.') === true, hintOf('Floor plan size'))

  console.log('   The download: the job for Inkscape carries the stacked boxes as they are')
  await setStack(true)
  const jobsBefore = inserts.filter((row) => row.metadata?.status === 'queued').length
  const downloadsBefore = downloads.length
  await act(async () => byText('button', 'Download PNG 1280').click())
  await waitFor(() => downloads.length === downloadsBefore + 1)
  const stackJob = inserts.filter((row) => row.metadata?.status === 'queued').slice(jobsBefore).at(-1)
  const jobPlans = stackJob?.options?.card?.plans || []
  const drawnNow = drawnBoxes()
  check('the plan boxes in the job are the stacked boxes the preview shows, on the 1280 px card',
    jobPlans.length === 2 && jobPlans.every((box, index) => boxSides.every((name, side) => nearly(box[name], drawnNow[index][side] * toReference))),
    `${JSON.stringify(jobPlans)} for preview boxes ${boxesText(drawnNow)}`)
  check('   Level 1 above Level 2 in the job, both as wide as each other, 25.6 px (2% of the card) between them, the stack starting at 54% (691.2 px) and Level 2 ending at 88% (1126.4 px)',
    jobPlans.length === 2 && jobPlans[0].y + jobPlans[0].height <= jobPlans[1].y && nearly(jobPlans[0].width, jobPlans[1].width) && nearly(jobPlans[1].y - (jobPlans[0].y + jobPlans[0].height), 25.6) && nearly(jobPlans[0].y, 691.2) && nearly(jobPlans[1].y + jobPlans[1].height, 1126.4),
    JSON.stringify(jobPlans))
  check('   the file is the PNG Inkscape drew', downloads.at(-1).name === 'concept-card-1280.png', String(downloads.at(-1)?.name))

  console.log('   A plan removed while the box is on')
  await act(async () => planRemoveButton(1)?.click())
  await settle()
  check('with Level 2 removed the check mark is not shown any more, and the one plan is drawn as usual: one plan, centred, ending at 88%',
    box() === null && preview().plans.length === 1 && Math.abs(preview().plans[0][2] + preview().plans[0][4] / 2 - SIZE / 2) < 1e-4 && Math.abs(preview().plans[0][3] + preview().plans[0][5] - 0.88 * SIZE) < 1e-4,
    `${boxName()} and ${boxesText(drawnBoxes())}`)
  check('   the setting stays in the page address (stack=1): there is nothing to stack with one plan', where.includes('stack=1'), where)
  await pressButton('Add a Level 2 plan')
  await settle()
  await chooseFile(all('.cc-plan input[type=file]')[1], SHEET2)
  await settle(400)
  const mixedSizes = cutSizesNow()
  check('when a second plan is loaded again, the check mark is back, still ticked, and the two plans are stacked (each keeping its own shape)',
    box()?.checked === true && twoPlans() && sameBoxes(drawnBoxes(), stackedBoxes(mixedSizes)), `${box()?.checked} and ${boxesText(drawnBoxes())}; expected ${boxesText(stackedBoxes(mixedSizes))}`)
  // The two plans now have different shapes (the sheet of Level 2 is taller than it is wide). They still get the same width,
  // as on the card Michael approved; the first build gave them the same height instead, which made them different widths.
  const [mixedTop, mixedBottom] = drawnBoxes()
  const shapes = mixedSizes.map(([cutWidth, cutHeight]) => cutWidth / cutHeight)
  check('the two plans have different shapes, and still get the same width',
    Math.abs(shapes[0] - shapes[1]) > 0.5 && Math.abs(mixedTop[2] - mixedBottom[2]) < 1e-4, `${boxesText([mixedTop, mixedBottom])} for cut-outs ${JSON.stringify(mixedSizes)}`)
  check('   their heights differ, each keeping its own shape (height = width / shape)', Math.abs(mixedTop[3] - mixedBottom[3]) > 1 && Math.abs(mixedTop[3] - mixedTop[2] / shapes[0]) < 1e-4 && Math.abs(mixedBottom[3] - mixedBottom[2] / shapes[1]) < 1e-4, boxesText([mixedTop, mixedBottom]))
  check('   Level 2 ends at 88% and the stack starts at 54%, so the stack fills the room', Math.abs(mixedBottom[1] + mixedBottom[3] - 0.88 * SIZE) < 1e-4 && Math.abs(mixedTop[1] - 0.54 * SIZE) < 1e-4, boxesText([mixedTop, mixedBottom]))

  await pressButton('Start a new card')
  await settle()
  await pressButton('Yes, start a new card')
  await settle(300)
  check('"Start a new card" puts the check mark back to off: stack leaves the page address', !where.includes('stack='), where)

  console.log('   A card saved to the library keeps the choice')
  await openPage(CARD2)
  await waitFor(twoPlans)
  await setStack(true)
  const savedRows = () => inserts.filter((row) => row.is_favorited === true)
  await act(async () => byText('button', '💾 Save to Library').click())
  await waitFor(() => all('.cc-buttons button').at(-1)?.textContent.trim() === '✅ Saved')
  const stackRow = savedRows().at(-1)
  check('"Save to Library" stores the choice with the other settings of the card: stack is "1" in the row, under the name of the page address',
    stackRow?.options?.stack === '1' && stackRow?.options?.kind === 'concept-card' && stackRow?.options?.title === 'The Spur', JSON.stringify(stackRow?.options && Object.fromEntries(Object.entries(stackRow.options).filter(([name]) => !/^(hero|cut\d)$/.test(name)))))
  const savedJob = inserts.filter((row) => row.metadata?.status === 'queued').at(-1)
  check('   and the picture of the saved card was drawn by Inkscape from the stacked boxes (its job says so)',
    savedJob?.options?.card?.plans?.length === 2 && savedJob.options.card.plans[0].y + savedJob.options.card.plans[0].height <= savedJob.options.card.plans[1].y && savedJob.metadata.size === 2048,
    JSON.stringify(savedJob?.options?.card?.plans))
  // The pictures in storage "contain" the same pictures as before saving: the house picture from the web, and each cut-out at its own size
  pictures.set(stackRow.options.cut1, { kind: 'sheet', width: cutSizes[0][0], height: cutSizes[0][1] })
  pictures.set(stackRow.options.cut2, { kind: 'sheet', width: cutSizes[1][0], height: cutSizes[1][1] })
  library.byId['saved-card-25'] = { ...stackRow, id: 'saved-card-25' }
  await openPage('/concept-card?render=saved-card-25', { profileId: 'maca' })
  await waitFor(twoPlans)
  check('opened from the library, the card comes up stacked: the check mark is ticked and the plans are drawn in the stacked boxes',
    box()?.checked === true && sameBoxes(drawnBoxes(), stackedBoxes(cutSizes)), `${box()?.checked} and ${boxesText(drawnBoxes())}`)
  check('   the page address says stack=1 and no longer names the row', where.includes('stack=1') && !where.includes('render='), where)
  check('   and the fifth check is the one for stacked plans', names()[4] === STACKED && marks() === '✓✓✓✓✓', `${firstLine()} | ${JSON.stringify(names())}`)
  await openPage('/concept-card?render=saved-card-1', { profileId: 'maca' })
  await waitFor(twoPlans)
  check('a card saved before this change (no stack in its row) opens with the check mark off and its plans side by side',
    box()?.checked === false && !where.includes('stack=') && preview().plans[0][2] < preview().plans[1][2] && Math.abs(preview().plans[1][2] - (preview().plans[0][2] + preview().plans[0][4]) - 0.03 * SIZE) < 1e-4,
    `${box()?.checked} and ${where}`)
  check('no notice came up in this section', notice().length === 0, notice().join(' | '))
}

/* ---------- 26. "Level 2 size": Level 2 is drawn smaller than Level 1, in proportion (v1.2.13.30) ---------- */
// Michael, 2026-12-22: "is there a way to make level 1 and level 2 floorplan proportional cuz typically level 2 is smaller than level 1".
// Until v1.2.13.29 both plans always got the same width. Step 3 now has a slider, "Level 2 size", from 20 to 100 (the usual value is
// 100: both plans are the same width, as before), shown only while two plans are loaded, next to the check mark of section 25. Below
// 100, Level 2 is drawn at that percent of the size of Level 1, side by side and stacked; side by side both plans start at the same
// line (v1.2.13.31; Michael: "can u make same palisades basically but flip bottom and top and then make second bit smaller"), the taller
// plan ends where "Floor plan height" says, and the pair is centred; by default Level 1 is never wider than what lets it start 2% below
// the house base line. "Floor plan size" then sets the width of Level 1 and keeps its range of 30 to 85. The page address keeps the
// setting as plan2Scale=40 and leaves it out at 100; a card saved to the library stores it with its other settings; "Start a new card"
// puts it back to 100. With the plans side by side and Level 2 smaller, the fifth check of the layout check is "Two floor plans start
// level with an even gap". The maths is tested by layout.test.mjs (section 15) and qa.test.mjs (section 9), the job for Inkscape by
// defaults.test.mjs (section 4).
// Under the check mark of section 25 is a second check mark, "Level 2 on the left" (v1.2.13.31; Michael, 2026-12-22: "floorplans flip
// locations basically left to right"), shown only while two plans are loaded. With it on, the two plans swap places side by side: Level 2 on the left and
// Level 1 on the right, with the same sizes and the same top line. With one plan and while the plans are stacked it does nothing. The
// page address keeps the choice as plan2Left=1 and leaves it out while it is off; a card saved to the library stores it with its other
// settings; "Start a new card" puts it off.
// On a copy of the page from before v1.2.13.30 there is no such slider, and before v1.2.13.31 no such check mark: these checks fail, and
// the test goes on.
console.log('26. "Level 2 size": Level 2 is drawn smaller than Level 1, in proportion (v1.2.13.30)')
{
  const LABEL = 'Level 2 size'
  const range = (name) => all('input[type=range]').find((input) => input.id === `cc-slider-${name.toLowerCase().replace(/\s+/g, '-')}`)
  const slider = () => range(LABEL) ?? null // the slider itself, or null while it is not shown
  const setRange = async (name, value) => {
    await act(async () => setInput(range(name), value))
    await settle()
  }
  // Ticks or unticks the check mark "Stack the floor plans" the way a click does in a browser (as in section 25)
  const setStack = async (on) => {
    const input = document.getElementById('cc-plan-stack')
    if (!input) return false
    await act(async () => {
      input.checked = on
      input.dispatchEvent(new window.Event('click', { bubbles: true }))
    })
    await settle()
    return true
  }
  const hintOf = (name) => all('.cc-slider > label').find((node) => node.textContent === name)?.parentElement.querySelector('.cc-slider-hint')?.textContent ?? null
  const leftBox = () => document.getElementById('cc-plan2-left') // the check mark "Level 2 on the left" (v1.2.13.31), or null while it is not shown
  const leftBoxName = () => document.querySelector('#cc-plan2-left-name')?.textContent ?? null // the words next to it
  // Ticks or unticks the check mark "Level 2 on the left" the way a click does in a browser (as setStack does above)
  const setLeft = async (on) => {
    const input = leftBox()
    if (!input) return false
    await act(async () => {
      input.checked = on
      input.dispatchEvent(new window.Event('click', { bubbles: true }))
    })
    await settle()
    return true
  }
  const SIZE = 720 // the preview is 720 px wide
  const twoPlans = () => preview().plans.length === 2 && preview().houses.length === 1
  const CARD2 = '/concept-card?hero=https%3A%2F%2Fexample.com%2Fhouse.jpg&plan1=https%3A%2F%2Fexample.com%2Flevel1.png&plan2=https%3A%2F%2Fexample.com%2Flevel1.png&title=The+Spur'
  const CARD1 = '/concept-card?hero=https%3A%2F%2Fexample.com%2Fhouse.jpg&plan1=https%3A%2F%2Fexample.com%2Flevel1.png&title=The+Spur'
  const boxOf = (draw) => draw.slice(2, 6) // x, y, width and height of a drawing on the preview
  const drawnBoxes = () => preview().plans.map(boxOf)
  const cutSizesNow = () => preview().plans.map((draw) => [draw[1].width, draw[1].height]) // the width and the height of each cut-out in pixels
  // True when the drawn boxes are the expected ones (the preview's numbers are rounded to 4 decimals)
  const sameBoxes = (drawn, expected) => drawn.length === expected.length && drawn.every((box, index) => box.every((value, side) => Math.abs(value - expected[index][side]) < 1e-4))
  const boxesText = (boxes) => boxes.map((box) => box.map((n) => Math.round(n * 100) / 100).join(', ')).join(' | ')
  // The boxes of two plans side by side on the 720 px preview, by the rules: Level 1 is `width` of the card wide and Level 2 `scale`
  // times that, each keeping its own shape; the usual 3% of the card between them; the pair centred and then moved sideways by `shift`.
  // While Level 2 is smaller than Level 1 (scale below 1) both plans start at the same line (v1.2.13.31): the top of the taller plan,
  // which ends at `end`. Otherwise both end at `end`, each with its own top. With `level2Left` (the check mark "Level 2 on the left")
  // the two plans swap places. The boxes stay Level 1 first, Level 2 second. Until "Floor plan size" is moved, `width` is what keeps
  // the pair as wide as it always was, 88% / (1 + scale), and below 100 no more than what lets Level 1 start 2% below the house base
  // line at 52%: (end - 54%) / (the height / the width of Level 1), rounded to 4 decimals as the page rounds it.
  const sideBoxes = (sizes, { scale = 1, width = null, end = 0.88, shift = 0, level2Left = false } = {}) => {
    const byPair = 0.88 / (1 + scale)
    const byRoom = Math.round((Math.max(0.18, end - 0.52 - 0.02) / (sizes[0][1] / sizes[0][0])) * 10000) / 10000
    width ?? (width = scale < 1 ? Math.min(byPair, byRoom) : byPair)
    const widths = [width * SIZE, width * scale * SIZE]
    const heights = sizes.map(([cutWidth, cutHeight], index) => (widths[index] * cutHeight) / cutWidth)
    const gap = 0.03 * SIZE
    const top = end * SIZE - Math.max(...heights) // where both plans start while Level 2 is smaller than Level 1
    const places = level2Left ? [1, 0] : [0, 1] // the places from left to right, as numbers of the plans
    const xs = []
    let x = (SIZE - widths[0] - widths[1] - gap) / 2 + shift * SIZE
    places.forEach((index) => {
      xs[index] = x
      x += widths[index] + gap
    })
    return sizes.map((size, index) => [xs[index], scale < 1 ? top : end * SIZE - heights[index], widths[index], heights[index]])
  }
  // The boxes of two stacked plans on the 720 px preview: Level 1 is W wide and Level 2 `scale` times W, each keeping its own shape,
  // both centred and moved by `shift`, with 2% of the card between them, Level 2 ending at `end`. W fills the room from `start` down to
  // `end` without the gap, and is at least what keeps Level 1 4% of the card tall and Level 2 its least height (4% x scale, never under 2%).
  const stackedBoxes = (sizes, { scale = 1, start = 0.54, end = 0.88, shift = 0 } = {}) => {
    const gap = 0.02 * SIZE
    const shapes = sizes.map(([cutWidth, cutHeight]) => cutWidth / cutHeight)
    const perWidth = 1 / shapes[0] + scale / shapes[1] // how tall the two plans are together for one pixel of the width of Level 1
    const least = Math.max(0.04 * SIZE * shapes[0], (Math.max(0.04 * scale, 0.02) * SIZE * shapes[1]) / scale)
    const width = Math.min(0.8 * SIZE, Math.max(least, ((end - start) * SIZE - gap) / perWidth))
    const drawn = [width, width * scale]
    let y = end * SIZE - (width * perWidth + gap)
    return shapes.map((shape, index) => {
      const height = drawn[index] / shape
      const box = [(SIZE - drawn[index]) / 2 + shift * SIZE, y, drawn[index], height]
      y += height + gap
      return box
    })
  }
  const checkLines = () => all('.cc-layout-check-list > li')
  const names = () => checkLines().map((line) => line.children[1].firstChild.textContent)
  const marks = () => checkLines().map((line) => line.children[0].textContent).join('')
  const firstLine = () => document.querySelector('.cc-layout-check .cc-sub-title')?.textContent
  const noteOf = (index) => checkLines()[index]?.getAttribute('title') ?? null
  const STARTS = 'Two floor plans start level with an even gap'
  const SIDE = 'Two floor plans sit level with an even gap'
  const STACKED = 'Two stacked floor plans sit centred with room between them'
  const HINT = '100: both plans are the same width, as before. Lower: Level 2 is drawn smaller than Level 1, in proportion, and both plans start at the same line. 40 draws Level 2 at 40% of the size of Level 1.'
  const LEFT = 'Level 2 on the left' // the words of the second check mark
  const LEFT_HINT = 'Swaps the two floor plans: Level 2 on the left, Level 1 on the right.'
  const USUAL_SIZE_HINT = 'Width of one floor plan, as a share of the card. It starts at 55% with one plan and 44% with two.'
  // Since v1.2.13.32 the two sliders of section 27 come between "Floor plans left/right" and "Level 2 size".
  const FIFTEEN = ['House zoom', 'House height', 'House left/right', 'Floor plan size', 'Floor plan height', 'Floor plans left/right', 'Floor plan spacing', 'Floor plans up/down', 'Level 2 size', 'Title left/right', 'Title up/down', 'Glow size', 'Glow strength', 'Dark starts at', 'Darkness']

  console.log('   The slider is shown only while two plans are loaded')
  await openPage()
  check('on an empty page there is no slider "Level 2 size"', slider() === null && !sliderLabels(cardControls()).includes(LABEL), sliderLabels(cardControls()).join(', '))
  check('   and no check mark "Level 2 on the left"', leftBox() === null && leftBoxName() === null, String(leftBoxName()))
  await openPage(CARD1)
  await waitFor(() => preview().plans.length === 1 && preview().houses.length === 1)
  const oneWidth = drawnBoxes()[0][2] // how wide the one plan is drawn, for a comparison further down
  check('with one floor plan it is not shown either: the card controls show the twelve sliders of a card with a house picture and one plan, without "Level 2 size"',
    slider() === null && !sliderLabels(cardControls()).includes(LABEL) && sliderLabels(cardControls()).length === 12, sliderLabels(cardControls()).join(', '))
  check('   and the check mark "Level 2 on the left" is not shown either', leftBox() === null && !cardControls().textContent.includes(LEFT), String(leftBoxName()))
  check('   and the hint of "Floor plan size" is the usual one', hintOf('Floor plan size') === USUAL_SIZE_HINT, hintOf('Floor plan size'))
  await openPage(CARD2)
  await waitFor(twoPlans)
  const cutSizes = cutSizesNow()
  check('with two floor plans it is shown under the floor plan sliders: right after "Floor plans left/right" and before the check mark "Stack the floor plans"',
    slider()?.type === 'range' && placeInPage(slider()) > placeInPage(range('Floor plans left/right')) && placeInPage(slider()) < placeInPage(document.getElementById('cc-plan-stack')),
    `between places ${placeInPage(range('Floor plans left/right'))} and ${placeInPage(document.getElementById('cc-plan-stack'))}`)
  check('   it goes from 20 to 100 in steps of 1, and starts at 100', rangeOf(slider()) === 'range 20 100 1 100' && valueLabel(LABEL) === '100%', `${rangeOf(slider())} and ${valueLabel(LABEL)}`)
  check('   plan2Scale is not in the page address while it is 100', !where.includes('plan2Scale='), where)
  check('with two floor plans the check mark "Level 2 on the left" is shown under the check mark "Stack the floor plans", before the buttons for the title',
    leftBoxName() === LEFT && leftBox()?.type === 'checkbox' && placeInPage(leftBox()) > placeInPage(document.getElementById('cc-plan-stack')) && placeInPage(leftBox()) < placeInPage(document.querySelector('.cc-title-align')),
    `${leftBoxName()} between places ${placeInPage(document.getElementById('cc-plan-stack'))} and ${placeInPage(document.querySelector('.cc-title-align'))}`)
  check('   it is off when the page opens, and plan2Left is not in the page address', leftBox()?.checked === false && !where.includes('plan2Left='), `${leftBox()?.checked} and ${where}`)
  check('   with a short line under it that says what it does', document.getElementById('cc-plan2-left-hint')?.textContent === LEFT_HINT, String(document.getElementById('cc-plan2-left-hint')?.textContent))
  check('   with a hint that says what it does', hintOf(LABEL) === HINT, hintOf(LABEL))
  check('   and the card controls then show the twelve sliders of the card, "Level 2 size" and, since v1.2.13.32, the two sliders of section 27, in their order', JSON.stringify(sliderLabels(cardControls())) === JSON.stringify(FIFTEEN), JSON.stringify(sliderLabels(cardControls())))
  check('while both plans are the same width, "Floor plan size" goes from 30 to 85 and has its usual hint', rangeOf(range('Floor plan size')) === 'range 30 85 1 44' && hintOf('Floor plan size') === USUAL_SIZE_HINT, `${rangeOf(range('Floor plan size'))} and ${hintOf('Floor plan size')}`)

  console.log('   Level 2 at 40% of the size of Level 1: the plans are drawn in proportion')
  await setRange(LABEL, 40)
  const [big, small] = drawnBoxes()
  check('the two plans are drawn in the boxes the rules give: Level 1 only as wide as lets it start 2% below the house base line (34% / (137 / 217) = 53.85% of the card here, less than the 62.9% of the usual pair), so Level 1 is 387.72 px wide and Level 2 155.09 px (40% of that), 3% between them, both starting at 54% of the card, Level 1 ending at 88%, the pair centred',
    sameBoxes(drawnBoxes(), sideBoxes(cutSizes, { scale: 0.4 })), `${boxesText(drawnBoxes())} for cut-outs ${JSON.stringify(cutSizes)}; expected ${boxesText(sideBoxes(cutSizes, { scale: 0.4 }))}`)
  check('   so Level 2 is drawn at 40% of the size of Level 1', Math.abs(small[2] / big[2] - 0.4) < 1e-4, String(small[2] / big[2]))
  check('   both start at the same line, about 54% of the card (388.82 px here: the width of Level 1 is rounded): their top edges are level; Level 1 ends at 88% (633.6 px) and the smaller Level 2 ends higher',
    Math.abs(small[1] - big[1]) < 1e-4 && Math.abs(big[1] + big[3] - 0.88 * SIZE) < 1e-4 && small[1] + small[3] < big[1] + big[3] && Math.abs(big[1] - 0.54 * SIZE) < 0.1, boxesText([big, small]))
  check('   and each keeps its own shape (height = width x the height / width of the cut-out)',
    Math.abs(big[3] - big[2] * cutSizes[0][1] / cutSizes[0][0]) < 1e-4 && Math.abs(small[3] - small[2] * cutSizes[1][1] / cutSizes[1][0]) < 1e-4, boxesText([big, small]))
  check('the value reads "40%"', valueLabel(LABEL) === '40%', valueLabel(LABEL))
  check('the page address says plan2Scale=40', where.includes('plan2Scale=40'), where)
  const apart = Math.round((Math.abs(big[3] - small[3]) / SIZE) * 100)
  check('the fifth check of the layout check now has the name for a smaller Level 2 and passes; all five pass',
    names()[4] === STARTS && names().length === 5 && marks() === '✓✓✓✓✓' && firstLine() === 'Layout check: 5 of 5 pass', `${firstLine()} | ${JSON.stringify(names())}`)
  check(`its line says that Level 2 is drawn at 40% of the size of Level 1 and that the plans therefore end ${apart}% apart, as a fact, and that they start level with 3% of the card between them`,
    noteOf(4) === `Level 2 is drawn at 40% of the size of Level 1, so the two plans end ${apart}% apart. That is normal. They start level, with 3% of the card between them.`, String(noteOf(4)))
  check('each plan keeps its glow, drawn just before it: two glows and two sharp plans', preview().glows.length === 2 && preview().calls.indexOf(preview().glows[1]) === preview().calls.indexOf(preview().plans[1]) - 1, String(preview().glows.length))

  console.log('   The check mark "Level 2 on the left" (v1.2.13.31): the two plans swap places')
  check('the box can be ticked', await setLeft(true) && leftBox()?.checked === true, String(leftBox()?.checked))
  const [level1Now, level2Now] = drawnBoxes() // still Level 1 first, Level 2 second: the pictures follow their boxes
  check('with the box on Level 2 takes the left place and Level 1 the right one, in the boxes the rules give',
    sameBoxes(drawnBoxes(), sideBoxes(cutSizes, { scale: 0.4, level2Left: true })), `${boxesText(drawnBoxes())}; expected ${boxesText(sideBoxes(cutSizes, { scale: 0.4, level2Left: true }))}`)
  check('   sizes, heights and the top line stay as they are: Level 1 is still 387.72 px wide and Level 2 155.09 px, both still starting at 388.82 px from the top',
    nearly(level1Now[2], big[2]) && nearly(level2Now[2], small[2]) && nearly(level1Now[3], big[3]) && nearly(level2Now[3], small[3]) && nearly(level1Now[1], big[1]) && nearly(level2Now[1], small[1]), boxesText([level1Now, level2Now]))
  check('   Level 2 is now on the left of Level 1, with the same 3% of the card between them', level2Now[0] < level1Now[0] && nearly(level1Now[0] - (level2Now[0] + level2Now[2]), 0.03 * SIZE), boxesText([level1Now, level2Now]))
  check('the page address says plan2Left=1', where.includes('plan2Left=1'), where)
  check('the fifth check still passes, with the same words: the 3% between the plans is found on the left of Level 1 as well',
    names()[4] === STARTS && marks() === '✓✓✓✓✓' && noteOf(4) === `Level 2 is drawn at 40% of the size of Level 1, so the two plans end ${apart}% apart. That is normal. They start level, with 3% of the card between them.`, `${firstLine()} | ${String(noteOf(4))}`)
  check('each plan keeps its glow, drawn just before it: two glows and two sharp plans', preview().glows.length === 2 && preview().calls.indexOf(preview().glows[1]) === preview().calls.indexOf(preview().plans[1]) - 1, String(preview().glows.length))
  check('the box can be unticked', await setLeft(false) && leftBox()?.checked === false, String(leftBox()?.checked))
  check('   the plans are back in their places: Level 1 on the left, Level 2 on the right', sameBoxes(drawnBoxes(), [big, small]), boxesText(drawnBoxes()))
  check('   and plan2Left leaves the page address', !where.includes('plan2Left='), where)
  await openPage(`${CARD2}&plan2Scale=40&plan2Left=1`)
  await waitFor(twoPlans)
  check('a page whose address has plan2Left=1 opens with the box ticked and the plans swapped',
    leftBox()?.checked === true && drawnBoxes()[1][0] < drawnBoxes()[0][0] && sameBoxes(drawnBoxes(), sideBoxes(cutSizes, { scale: 0.4, level2Left: true })), `${leftBox()?.checked} and ${boxesText(drawnBoxes())}`)
  await setLeft(false)

  console.log('   "Floor plan size" then sets the width of Level 1')
  check('its hint says that it sets the width of Level 1', hintOf('Floor plan size') === 'Width of Level 1, as a share of the card. Level 2 is drawn at 40% of the size of Level 1, as "Level 2 size" says.', hintOf('Floor plan size'))
  check('   the slider reads 54%, the width at which Level 1 starts 2% below the house base line', valueLabel('Floor plan size') === '54%', valueLabel('Floor plan size'))
  check('   and it keeps its usual range, from 30 to 85: it still sets a share of the card, whatever the size of Level 2',
    rangeOf(range('Floor plan size')) === 'range 30 85 1 54', rangeOf(range('Floor plan size')))
  await setRange('Floor plan size', 60)
  check('with "Floor plan size" at 60%, Level 1 is 432 px wide (60% of the card) and Level 2 172.8 px (40% of that), both starting at the same line, Level 1 ending at 88%',
    sameBoxes(drawnBoxes(), sideBoxes(cutSizes, { scale: 0.4, width: 0.6 })), `${boxesText(drawnBoxes())}; expected ${boxesText(sideBoxes(cutSizes, { scale: 0.4, width: 0.6 }))}`)
  check('   the page address holds planWidth=60 and plan2Scale=40', where.includes('planWidth=60') && where.includes('plan2Scale=40'), where)
  await setRange('Floor plans left/right', 5)
  check('"Floor plans left/right" still moves both plans: 5% to the right is 36 px for each', sameBoxes(drawnBoxes(), sideBoxes(cutSizes, { scale: 0.4, width: 0.6, shift: 0.05 })), boxesText(drawnBoxes()))
  await setRange('Floor plans left/right', 0)

  console.log('   Back to 100')
  await setRange(LABEL, 100)
  check('at 100 both plans are the same width again, as "Floor plan size" says (60% of the card each here)', sameBoxes(drawnBoxes(), sideBoxes(cutSizes, { width: 0.6 })), `${boxesText(drawnBoxes())}; expected ${boxesText(sideBoxes(cutSizes, { width: 0.6 }))}`)
  check('   plan2Scale leaves the page address, and planWidth stays', !where.includes('plan2Scale=') && where.includes('planWidth=60'), where)
  check('   the fifth check has its usual name again, and passes (the fourth check warns here: two plans of 60% run off the card)',
    names()[4] === SIDE && !checkLines()[4].classList.contains('cc-check-warn'), `${firstLine()} | ${marks()}`)
  check('   "Floor plan size" goes from 30 to 85 again, with its usual hint', rangeOf(range('Floor plan size')) === 'range 30 85 1 60' && hintOf('Floor plan size') === USUAL_SIZE_HINT, `${rangeOf(range('Floor plan size'))} and ${hintOf('Floor plan size')}`)

  console.log('   The range of "Floor plan size" does not change with "Level 2 size"')
  await setRange(LABEL, 20)
  check('at 20 the slider still goes from 30 to 85, and the width set with it stays as it is: Level 1 is 60% of the card wide',
    rangeOf(range('Floor plan size')) === 'range 30 85 1 60' && Math.abs(drawnBoxes()[0][2] - 0.6 * SIZE) < 1e-4, `${rangeOf(range('Floor plan size'))} and ${boxesText(drawnBoxes())}`)
  check('   and Level 2 is 12% of the card wide: 20% of Level 1', Math.abs(drawnBoxes()[1][2] - 0.2 * 0.6 * SIZE) < 1e-4, boxesText(drawnBoxes()))
  check('   the page address holds planWidth=60 and plan2Scale=20', where.includes('planWidth=60') && where.includes('plan2Scale=20'), where)
  await setRange(LABEL, 100)
  check('when "Level 2 size" goes back to 100, the width set with "Floor plan size" stays: 60% of the card for both plans',
    valueLabel('Floor plan size') === '60%' && rangeOf(range('Floor plan size')) === 'range 30 85 1 60' && Math.abs(drawnBoxes()[0][2] - 0.6 * SIZE) < 1e-4 && Math.abs(drawnBoxes()[1][2] - 0.6 * SIZE) < 1e-4,
    `${valueLabel('Floor plan size')} and ${boxesText(drawnBoxes())}`)
  check('   and the page address holds planWidth=60 and no plan2Scale', where.includes('planWidth=60') && !where.includes('plan2Scale='), where)

  console.log('   Stacked plans are drawn in proportion too')
  await openPage(`${CARD2}&plan2Scale=40`)
  await waitFor(twoPlans)
  check('a page whose address has plan2Scale=40 opens with the slider at 40% and the plans in proportion',
    slider()?.value === '40' && sameBoxes(drawnBoxes(), sideBoxes(cutSizes, { scale: 0.4 })), `${slider()?.value} and ${boxesText(drawnBoxes())}`)
  check('the check mark "Stack the floor plans" can be ticked', await setStack(true) && document.getElementById('cc-plan-stack')?.checked === true, String(document.getElementById('cc-plan-stack')?.checked))
  const [stackBig, stackSmall] = drawnBoxes()
  check('with the check mark on, Level 1 is W wide and Level 2 40% of W: both centred on their own, 2% between them, Level 2 ending at 88%, the stack starting at 54%',
    sameBoxes(drawnBoxes(), stackedBoxes(cutSizes, { scale: 0.4 })), `${boxesText(drawnBoxes())} for cut-outs ${JSON.stringify(cutSizes)}; expected ${boxesText(stackedBoxes(cutSizes, { scale: 0.4 }))}`)
  check('   so the two plans have neither the same width nor the same left edge', Math.abs(stackSmall[2] / stackBig[2] - 0.4) < 1e-4 && stackSmall[0] > stackBig[0], boxesText([stackBig, stackSmall]))
  check('   the fifth check is the one for stacked plans and passes, and all five pass', names()[4] === STACKED && marks() === '✓✓✓✓✓' && firstLine() === 'Layout check: 5 of 5 pass', `${firstLine()} | ${JSON.stringify(names())}`)
  check('   the page address says stack=1 and plan2Scale=40', where.includes('stack=1') && where.includes('plan2Scale=40'), where)
  check('the hint of "Level 2 size" is the same while the plans are stacked', hintOf(LABEL) === HINT, hintOf(LABEL))
  check('while the plans are stacked the check mark "Level 2 on the left" is still shown, and ticking it changes nothing: the same stacked boxes',
    await setLeft(true) && leftBox()?.checked === true && sameBoxes(drawnBoxes(), stackedBoxes(cutSizes, { scale: 0.4 })), `${leftBox()?.checked} and ${boxesText(drawnBoxes())}`)
  check('   (the choice is kept in the page address, as the size of Level 2 is with one plan: stack=1 and plan2Left=1)', where.includes('stack=1') && where.includes('plan2Left=1'), where)
  await setLeft(false)

  console.log('   A plan removed, and "Start a new card"')
  await setLeft(true)
  await act(async () => planRemoveButton(1)?.click())
  await settle()
  check('with Level 2 removed the check mark "Level 2 on the left" is not shown any more, and its choice stays in the page address (plan2Left=1)',
    leftBox() === null && where.includes('plan2Left=1'), `${String(leftBoxName())} and ${where}`)
  check('with Level 2 removed the slider is not shown any more, and the one plan is drawn as usual: centred, ending at 88%',
    slider() === null && preview().plans.length === 1 && Math.abs(preview().plans[0][2] + preview().plans[0][4] / 2 - SIZE / 2) < 1e-4 && Math.abs(preview().plans[0][3] + preview().plans[0][5] - 0.88 * SIZE) < 1e-4,
    boxesText(drawnBoxes()))
  check('   the one plan is as wide as on a card without the setting: the size of Level 2 does nothing with one plan', Math.abs(drawnBoxes()[0][2] - oneWidth) < 1e-4, `${drawnBoxes()[0][2]} against ${oneWidth}`)
  check('   and the setting stays in the page address (plan2Scale=40): there is no Level 2 to size', where.includes('plan2Scale=40'), where)
  await pressButton('Start a new card')
  await settle()
  await pressButton('Yes, start a new card')
  await settle(300)
  check('"Start a new card" puts the size of Level 2 back to 100: plan2Scale leaves the page address', !where.includes('plan2Scale='), where)
  check('   and the check mark "Level 2 on the left" back to off: plan2Left leaves the page address too', !where.includes('plan2Left='), where)
  await chooseFile(all('.cc-plan input[type=file]')[0], SHEET)
  await settle(400)
  await pressButton('Add a Level 2 plan')
  await settle()
  await chooseFile(all('.cc-plan input[type=file]')[1], SHEET2)
  await settle(400)
  await waitFor(twoPlans)
  const mixedSizes = cutSizesNow()
  check('with two plans loaded again, the slider is back and reads 100%, and the plans are side by side with the same width',
    slider()?.value === '100' && valueLabel(LABEL) === '100%' && sameBoxes(drawnBoxes(), sideBoxes(mixedSizes)), `${slider()?.value} and ${boxesText(drawnBoxes())}; expected ${boxesText(sideBoxes(mixedSizes))}`)

  console.log('   A card saved to the library keeps the size of Level 2 and the check mark')
  await openPage(CARD2)
  await waitFor(twoPlans)
  await setRange(LABEL, 40)
  await setLeft(true)
  const savedRows = () => inserts.filter((row) => row.is_favorited === true)
  await act(async () => byText('button', '💾 Save to Library').click())
  await waitFor(() => all('.cc-buttons button').at(-1)?.textContent.trim() === '✅ Saved')
  const scaledRow = savedRows().at(-1)
  check('"Save to Library" stores the setting with the other settings of the card: plan2Scale is "40" in the row, under the name of the page address',
    scaledRow?.options?.plan2Scale === '40' && scaledRow?.options?.kind === 'concept-card' && scaledRow?.options?.title === 'The Spur',
    JSON.stringify(scaledRow?.options && Object.fromEntries(Object.entries(scaledRow.options).filter(([name]) => !/^(hero|cut\d)$/.test(name)))))
  check('   and the choice of the check mark with it: plan2Left is "1" in the row', scaledRow?.options?.plan2Left === '1', JSON.stringify(scaledRow?.options?.plan2Left))
  const savedJob = inserts.filter((row) => row.metadata?.status === 'queued').at(-1)
  const jobPlans = savedJob?.options?.card?.plans || []
  check('   and the picture of the saved card was drawn by Inkscape from the two different boxes: in its job Level 2 is 40% as wide as Level 1, both start at the same line, and Level 2 lies on the left',
    jobPlans.length === 2 && nearly(jobPlans[1].width / jobPlans[0].width, 0.4) && nearly(jobPlans[1].y, jobPlans[0].y) && jobPlans[1].x < jobPlans[0].x && savedJob.metadata.size === 2048,
    JSON.stringify(jobPlans))
  // The pictures in storage "contain" the same pictures as before saving: the house picture from the web, and each cut-out at its own size
  pictures.set(scaledRow.options.cut1, { kind: 'sheet', width: cutSizes[0][0], height: cutSizes[0][1] })
  pictures.set(scaledRow.options.cut2, { kind: 'sheet', width: cutSizes[1][0], height: cutSizes[1][1] })
  library.byId['saved-card-26'] = { ...scaledRow, id: 'saved-card-26' }
  await openPage('/concept-card?render=saved-card-26', { profileId: 'maca' })
  await waitFor(twoPlans)
  check('opened from the library, the card comes up with Level 2 at 40% and on the left: the slider reads 40%, the check mark is ticked, and the plans are drawn in the boxes of the rules',
    slider()?.value === '40' && valueLabel(LABEL) === '40%' && leftBox()?.checked === true && sameBoxes(drawnBoxes(), sideBoxes(cutSizes, { scale: 0.4, level2Left: true })), `${slider()?.value} and ${leftBox()?.checked} and ${boxesText(drawnBoxes())}`)
  check('   the page address says plan2Scale=40 and plan2Left=1, and no longer names the row', where.includes('plan2Scale=40') && where.includes('plan2Left=1') && !where.includes('render='), where)
  check('   and the fifth check is the one for a smaller Level 2', names()[4] === STARTS && marks() === '✓✓✓✓✓', `${firstLine()} | ${JSON.stringify(names())}`)
  await openPage('/concept-card?render=saved-card-1', { profileId: 'maca' })
  await waitFor(twoPlans)
  check('a card saved before this change (no plan2Scale in its row) opens with Level 2 as large as Level 1 and the check mark "Level 2 on the left" off: the slider reads 100%, and the plans are as wide as each other',
    slider()?.value === '100' && leftBox()?.checked === false && !where.includes('plan2Scale=') && !where.includes('plan2Left=') && Math.abs(drawnBoxes()[0][2] - drawnBoxes()[1][2]) < 1e-4, `${slider()?.value} and ${where}`)
  check('   and the fifth check is the usual one, which compares the tops of the plans (that older card has warnings of its own)',
    names()[4] === SIDE, `${firstLine()} | ${JSON.stringify(names())}`)
  check('no notice came up in this section', notice().length === 0, notice().join(' | '))
}

/* ---------- 27. "Floor plan spacing" and "Floor plans up/down": the room between the two plans and their heights (v1.2.13.32) ---------- */
// Michael, 2026-12-22: "can u also make a floorplan spacing slider sometimes nice to push away or get closer and an offset slider for up / down
// of both of them (one would go up other goes down) both default to 50% where it is now". Step 3 has two sliders for two floor plans, from 0
// to 100, both at 50 until they are moved. They sit under "Floor plans left/right" and above "Level 2 size", and are shown only while two
// plans are loaded (the settings are kept when a plan is removed, as the size of Level 2 is). "Floor plan spacing" sets the room between the
// two plans: the usual room at 50 (3% of the card side by side, 2% stacked), in proportion, so the plans touch at 0 and have twice the room
// at 100. "Floor plans up/down" moves Level 2 up and Level 1 down by the same share of the card above 50 (each up to 6%), the other way round
// below it; it does nothing while the plans are stacked, and its line says so. The page address keeps the values as planGap=70 and
// planOffset=25 and leaves them out at 50; a card saved to the library stores them with its other settings; "Start a new card" puts both back
// to 50. With "Floor plans up/down" moved, the fifth check of the layout check is "Two floor plans sit at the heights of 'Floor plans up/down'".
// The maths is tested by layout.test.mjs (section 16), the layout check by qa.test.mjs (section 10) and the job for Inkscape by
// defaults.test.mjs (section 5). On a copy of the page from before v1.2.13.32 there are no such sliders: these checks fail, and the test goes on.
console.log('27. "Floor plan spacing" and "Floor plans up/down": the room between the two plans and their heights (v1.2.13.32)')
{
  const SPACING = 'Floor plan spacing'
  const UP_DOWN = 'Floor plans up/down'
  const range = (name) => all('input[type=range]').find((input) => input.id === `cc-slider-${name.toLowerCase().replace(/\s+/g, '-')}`) ?? null // a slider, or null while it is not shown
  const setRange = async (name, value) => {
    await act(async () => setInput(range(name), value))
    await settle()
  }
  const hintOf = (name) => all('.cc-slider > label').find((node) => node.textContent === name)?.parentElement.querySelector('.cc-slider-hint')?.textContent ?? null
  const setStack = async (on) => {
    const input = document.getElementById('cc-plan-stack')
    if (!input) return false
    await act(async () => {
      input.checked = on
      input.dispatchEvent(new window.Event('click', { bubbles: true }))
    })
    await settle()
    return true
  }
  const SIZE = 720 // the preview is 720 px wide
  const twoPlans = () => preview().plans.length === 2 && preview().houses.length === 1
  const CARD2 = '/concept-card?hero=https%3A%2F%2Fexample.com%2Fhouse.jpg&plan1=https%3A%2F%2Fexample.com%2Flevel1.png&plan2=https%3A%2F%2Fexample.com%2Flevel1.png&title=The+Spur'
  const CARD1 = '/concept-card?hero=https%3A%2F%2Fexample.com%2Fhouse.jpg&plan1=https%3A%2F%2Fexample.com%2Flevel1.png&title=The+Spur'
  const boxOf = (draw) => draw.slice(2, 6) // x, y, width and height of a drawing on the preview
  const drawnBoxes = () => preview().plans.map(boxOf)
  const cutSizesNow = () => preview().plans.map((draw) => [draw[1].width, draw[1].height]) // the width and the height of each cut-out in pixels
  // True when the drawn boxes are the expected ones (the preview's numbers are rounded to 4 decimals)
  const sameBoxes = (drawn, expected) => drawn.length === expected.length && drawn.every((box, index) => box.every((value, side) => Math.abs(value - expected[index][side]) < 1e-4))
  const boxesText = (boxes) => boxes.map((box) => box.map((n) => Math.round(n * 100) / 100).join(', ')).join(' | ')
  // The boxes of two plans side by side on the 720 px preview, by the rules (as in section 26), with the room between the plans (`room`, a
  // share of the card: the usual 3%) and the move of "Floor plans up/down" (`move`, a share of the card: Level 1 down by it and Level 2 up
  // by it; negative for the other way round).
  const sideBoxes = (sizes, { scale = 1, width = null, end = 0.88, shift = 0, level2Left = false, room = 0.03, move = 0 } = {}) => {
    const byPair = 0.88 / (1 + scale)
    const byRoom = Math.round((Math.max(0.18, end - 0.52 - 0.02) / (sizes[0][1] / sizes[0][0])) * 10000) / 10000
    width ?? (width = scale < 1 ? Math.min(byPair, byRoom) : byPair)
    const widths = [width * SIZE, width * scale * SIZE]
    const heights = sizes.map(([cutWidth, cutHeight], index) => (widths[index] * cutHeight) / cutWidth)
    const top = end * SIZE - Math.max(...heights) // where both plans start while Level 2 is smaller than Level 1
    const places = level2Left ? [1, 0] : [0, 1] // the places from left to right, as numbers of the plans
    const xs = []
    let x = (SIZE - widths[0] - widths[1] - room * SIZE) / 2 + shift * SIZE
    places.forEach((index) => {
      xs[index] = x
      x += widths[index] + room * SIZE
    })
    return sizes.map((size, index) => [xs[index], (scale < 1 ? top : end * SIZE - heights[index]) + (index === 1 ? -move : move) * SIZE, widths[index], heights[index]])
  }
  // The boxes of two stacked plans on the 720 px preview (as in section 26), with `room` between them (a share of the card: the usual 2%)
  const stackedBoxes = (sizes, { scale = 1, start = 0.54, end = 0.88, shift = 0, room = 0.02 } = {}) => {
    const gap = room * SIZE
    const shapes = sizes.map(([cutWidth, cutHeight]) => cutWidth / cutHeight)
    const perWidth = 1 / shapes[0] + scale / shapes[1]
    const least = Math.max(0.04 * SIZE * shapes[0], (Math.max(0.04 * scale, 0.02) * SIZE * shapes[1]) / scale)
    const width = Math.min(0.8 * SIZE, Math.max(least, ((end - start) * SIZE - gap) / perWidth))
    const drawn = [width, width * scale]
    let y = end * SIZE - (width * perWidth + gap)
    return shapes.map((shape, index) => {
      const height = drawn[index] / shape
      const box = [(SIZE - drawn[index]) / 2 + shift * SIZE, y, drawn[index], height]
      y += height + gap
      return box
    })
  }
  const checkLines = () => all('.cc-layout-check-list > li')
  const names = () => checkLines().map((line) => line.children[1].firstChild.textContent)
  const marks = () => checkLines().map((line) => line.children[0].textContent).join('')
  const firstLine = () => document.querySelector('.cc-layout-check .cc-sub-title')?.textContent
  const noteOf = (index) => checkLines()[index]?.getAttribute('title') ?? null
  const STARTS = 'Two floor plans start level with an even gap'
  const SIDE = 'Two floor plans sit level with an even gap'
  const STACKED = 'Two stacked floor plans sit centred with room between them'
  const MOVED = "Two floor plans sit at the heights of 'Floor plans up/down'"
  const SPACING_HINT = '50: the usual space between the two floor plans (3% of the card). Higher pushes them apart. Lower brings them closer, and below 25 the two plans overlap; at 0 the narrower plan lies half over the other.'
  const UP_DOWN_HINT = '50: both plans at the same height. Higher moves Level 2 up and Level 1 down; lower moves them the other way. Each moves up to 6% of the card.'
  const STACKED_HINT = ' While the plans are stacked, it does nothing.'

  console.log('   The two sliders are shown only while two plans are loaded')
  await openPage()
  check('on an empty page there are no sliders "Floor plan spacing" and "Floor plans up/down"', range(SPACING) === null && range(UP_DOWN) === null && !sliderLabels(cardControls()).includes(SPACING) && !sliderLabels(cardControls()).includes(UP_DOWN), sliderLabels(cardControls()).join(', '))
  check('   and nothing of them is in the page address', !where.includes('planGap=') && !where.includes('planOffset='), where)
  await openPage(CARD1)
  await waitFor(() => preview().plans.length === 1 && preview().houses.length === 1)
  check('with one floor plan they are not shown either', range(SPACING) === null && range(UP_DOWN) === null && sliderLabels(cardControls()).length === 12, sliderLabels(cardControls()).join(', '))
  const onePlanUsual = drawnBoxes()[0] // the one plan of this card, where it is drawn without the settings
  check('   and the one plan is drawn where it always was: centred, ending at 88%',
    Math.abs(onePlanUsual[0] + onePlanUsual[2] / 2 - SIZE / 2) < 1e-4 && Math.abs(onePlanUsual[1] + onePlanUsual[3] - 0.88 * SIZE) < 1e-4, boxesText(drawnBoxes()))
  await openPage(`${CARD1}&planGap=0&planOffset=100`) // the settings sent with one plan
  await waitFor(() => preview().plans.length === 1 && preview().houses.length === 1)
  check('a page address with planGap and planOffset but one plan draws that plan as usual: with one plan the settings do nothing',
    sameBoxes(drawnBoxes(), [onePlanUsual]) && !sliderLabels(cardControls()).includes(SPACING), boxesText(drawnBoxes()))
  await openPage(CARD2)
  await waitFor(twoPlans)
  const cutSizes = cutSizesNow()
  const usual = drawnBoxes()
  check('with two floor plans both are shown under "Floor plans left/right" and above "Level 2 size": first "Floor plan spacing", then "Floor plans up/down"',
    range(SPACING)?.type === 'range' && range(UP_DOWN)?.type === 'range' && placeInPage(range(SPACING)) > placeInPage(range('Floor plans left/right')) && placeInPage(range(UP_DOWN)) > placeInPage(range(SPACING)) && placeInPage(range(UP_DOWN)) < placeInPage(range('Level 2 size')),
    `places ${placeInPage(range('Floor plans left/right'))} < ${placeInPage(range(SPACING))} < ${placeInPage(range(UP_DOWN))} < ${placeInPage(range('Level 2 size'))}`)
  check('   both go from 0 to 100 in steps of 1, and start at 50', rangeOf(range(SPACING)) === 'range 0 100 1 50' && rangeOf(range(UP_DOWN)) === 'range 0 100 1 50', `${rangeOf(range(SPACING))} and ${rangeOf(range(UP_DOWN))}`)
  check('   the value next to each reads "50%"', valueLabel(SPACING) === '50%' && valueLabel(UP_DOWN) === '50%', `${valueLabel(SPACING)} and ${valueLabel(UP_DOWN)}`)
  check('   and neither is in the page address at 50', !where.includes('planGap=') && !where.includes('planOffset='), where)
  check('"Floor plan spacing" has a line that says what it does', hintOf(SPACING) === SPACING_HINT, hintOf(SPACING))
  check('"Floor plans up/down" has a line that says what it does', hintOf(UP_DOWN) === UP_DOWN_HINT, hintOf(UP_DOWN))
  check('with both at 50 the two plans are drawn where they always were: 44% of the card wide each, 3% between them, both ending at 88%', sameBoxes(usual, sideBoxes(cutSizes)), `${boxesText(usual)}; expected ${boxesText(sideBoxes(cutSizes))}`)

  console.log('   "Floor plan spacing": the room between the plans grows and shrinks, the pair stays centred')
  await setRange(SPACING, 100)
  const wideRoom = drawnBoxes()
  check('at 100 the room between the plans is 6% of the card (43.2 px), twice the usual: the plans are 21.6 px further apart', nearly(wideRoom[1][0] - (wideRoom[0][0] + wideRoom[0][2]), 43.2), boxesText(wideRoom))
  check('   and each plan moved 10.8 px towards its side, half of the 21.6 px the room grew: the pair is still centred',
    nearly(wideRoom[0][0] - usual[0][0], -10.8) && nearly(wideRoom[1][0] - usual[1][0], 10.8) && nearly(wideRoom[0][0], SIZE - (wideRoom[1][0] + wideRoom[1][2])) ? 1 : 0, 1, boxesText(wideRoom))
  check('   with the same sizes, heights and tops', sameBoxes(wideRoom, sideBoxes(cutSizes, { room: 0.06 })), `${boxesText(wideRoom)}; expected ${boxesText(sideBoxes(cutSizes, { room: 0.06 }))}`)
  check('the value reads "100%" and the page address says planGap=100', valueLabel(SPACING) === '100%' && where.includes('planGap=100') && !where.includes('planOffset='), `${valueLabel(SPACING)} and ${where}`)
  await setRange(SPACING, 25)
  const touching = drawnBoxes()
  check('at 25 the plans touch: no room between them, and each plan moved 10.8 px towards the middle',
    nearly(touching[1][0] - (touching[0][0] + touching[0][2]), 0) && nearly(touching[0][0] - usual[0][0], 10.8) && nearly(touching[1][0] - usual[1][0], -10.8) ? 1 : 0, 1, boxesText(touching))
  check('   the fifth check of the layout check passes and says the room in its note: "The two floor plans start level, with 0% of the card between them."',
    names()[4] === SIDE && marks() === '✓✓✓✓✓' && noteOf(4) === 'The two floor plans start level, with 0% of the card between them.', `${firstLine()} | ${String(noteOf(4))}`)
  await setRange(SPACING, 0)
  const overlapping = drawnBoxes()
  check('below 25 the plans overlap (Michael, 2026-12-22: "0 would be like 50% overlap"): at 0 the narrower plan lies half over the other. Here both plans are 44% of the card wide, so they overlap by 22% of the card (158.4 px), and each plan moved 90 px towards the middle',
    sameBoxes(overlapping, sideBoxes(cutSizes, { room: -0.22 })) && nearly(overlapping[0][0] - usual[0][0], 90) && nearly(overlapping[1][0] - usual[1][0], -90) ? 1 : 0, 1, boxesText(overlapping))
  check('   the page address says planGap=0', where.includes('planGap=0'), where)
  check('   the fifth check passes and says the overlap in its note: "The two floor plans start level, overlapping by 22% of the card, as \'Floor plan spacing\' says."',
    names()[4] === SIDE && marks() === '✓✓✓✓✓' && noteOf(4) === "The two floor plans start level, overlapping by 22% of the card, as 'Floor plan spacing' says.", `${firstLine()} | ${String(noteOf(4))}`)
  check('   where they overlap, Level 2 is drawn over Level 1: it is drawn after it, as always', preview().calls.indexOf(preview().plans[1]) > preview().calls.indexOf(preview().plans[0]) ? 1 : 0, 1)
  await setRange(SPACING, 70)
  check('at 70 the room is 4.2% of the card (30.24 px), and the page address says planGap=70', nearly(drawnBoxes()[1][0] - (drawnBoxes()[0][0] + drawnBoxes()[0][2]), 30.24) && where.includes('planGap=70'), `${boxesText(drawnBoxes())} and ${where}`)
  await setRange(SPACING, 50)
  check('back at 50 the plans are where they were, and planGap leaves the page address', sameBoxes(drawnBoxes(), usual) && !where.includes('planGap='), `${boxesText(drawnBoxes())} and ${where}`)

  console.log('   "Floor plans up/down": Level 2 moves one way and Level 1 the other')
  await setRange(UP_DOWN, 75)
  const at75 = drawnBoxes()
  check('at 75 Level 2 is 3% of the card (21.6 px) higher and Level 1 21.6 px lower than at 50', nearly(at75[1][1] - usual[1][1], -21.6) && nearly(at75[0][1] - usual[0][1], 21.6), boxesText(at75))
  check('   with the same sizes and the same places from left to right', sameBoxes(at75, sideBoxes(cutSizes, { move: 0.03 })), `${boxesText(at75)}; expected ${boxesText(sideBoxes(cutSizes, { move: 0.03 }))}`)
  check('the value reads "75%" and the page address says planOffset=75', valueLabel(UP_DOWN) === '75%' && where.includes('planOffset=75') && !where.includes('planGap='), `${valueLabel(UP_DOWN)} and ${where}`)
  check('the fifth check of the layout check now has the name for the moved slider and passes: all five pass', names()[4] === MOVED && marks() === '✓✓✓✓✓' && firstLine() === 'Layout check: 5 of 5 pass', `${firstLine()} | ${JSON.stringify(names())}`)
  check(`its line says what the slider did: "'Floor plans up/down' moves Level 2 up by 3% of the card and Level 1 down by as much. Their top edges lie 6% apart, with 3% of the card between them."`,
    noteOf(4) === "'Floor plans up/down' moves Level 2 up by 3% of the card and Level 1 down by as much. Their top edges lie 6% apart, with 3% of the card between them.", String(noteOf(4)))
  await setRange(UP_DOWN, 25)
  check('at 25 it is the other way round: Level 2 21.6 px lower and Level 1 21.6 px higher; the page address says planOffset=25',
    nearly(drawnBoxes()[1][1] - usual[1][1], 21.6) && nearly(drawnBoxes()[0][1] - usual[0][1], -21.6) && where.includes('planOffset=25'), `${boxesText(drawnBoxes())} and ${where}`)
  await setRange(UP_DOWN, 100)
  check('at 100 each plan has moved 6% of the card (43.2 px)', nearly(drawnBoxes()[1][1] - usual[1][1], -43.2) && nearly(drawnBoxes()[0][1] - usual[0][1], 43.2), boxesText(drawnBoxes()))
  check('   Level 1 then ends at 94%, past the 92% the second check allows: the warning names the slider to move back: "The floor plans end at 94%. The rule is 88%. Move \'Floor plans up/down\' towards 50 or \'Floor plan height\' up. A floor plan comes too close to the logo."',
    !checkLines()[1].classList.contains('cc-check-ok') && checkLines()[1].children[1].lastChild.textContent === "The floor plans end at 94%. The rule is 88%. Move 'Floor plans up/down' towards 50 or 'Floor plan height' up. A floor plan comes too close to the logo.",
    checkLines()[1].children[1].lastChild.textContent)
  await setRange(UP_DOWN, 50)
  check('back at 50 both plans are where they were, the fifth check has its usual name again, and planOffset leaves the page address',
    sameBoxes(drawnBoxes(), usual) && names()[4] === SIDE && !where.includes('planOffset='), `${boxesText(drawnBoxes())} and ${where}`)
  await setRange(SPACING, 100)
  await setRange(UP_DOWN, 25)
  check('both sliders together: at 100 for the room and 25 for the move the plans are drawn where each slider puts them',
    sameBoxes(drawnBoxes(), sideBoxes(cutSizes, { room: 0.06, move: -0.03 })), `${boxesText(drawnBoxes())}; expected ${boxesText(sideBoxes(cutSizes, { room: 0.06, move: -0.03 }))}`)
  check('   the page address says planGap=100 and planOffset=25', where.includes('planGap=100') && where.includes('planOffset=25'), where)
  await openPage(`${CARD2}&planGap=70&planOffset=25`)
  await waitFor(twoPlans)
  check('a page whose address has planGap=70 and planOffset=25 opens with the sliders at 70 and 25 and the plans moved accordingly',
    range(SPACING)?.value === '70' && range(UP_DOWN)?.value === '25' && sameBoxes(drawnBoxes(), sideBoxes(cutSizes, { room: 0.042, move: -0.03 })), `${range(SPACING)?.value} and ${range(UP_DOWN)?.value}; ${boxesText(drawnBoxes())}`)
  await openPage(`${CARD2}&planGap=120&planOffset=-5&planGap=abc`)
  await waitFor(twoPlans)
  check('values outside the sliders in the page address are not used: both read 50, and the plans are where they always were',
    range(SPACING)?.value === '50' && range(UP_DOWN)?.value === '50' && sameBoxes(drawnBoxes(), usual), `${range(SPACING)?.value} and ${range(UP_DOWN)?.value}; ${boxesText(drawnBoxes())}`)

  console.log('   With a smaller Level 2 and with "Level 2 on the left"')
  await openPage(`${CARD2}&plan2Scale=40`)
  await waitFor(twoPlans)
  await setRange(SPACING, 0)
  await setRange(UP_DOWN, 75)
  const smallMoved = drawnBoxes()
  // The narrower plan is Level 2, 40% of Level 1 (0.5385 of the card wide), so at 0 it lies half over Level 1: by 0.2154 / 2 = 0.1077 of the card
  check('with Level 2 at 40%, the room at 0 and the move at 75: the boxes follow every rule at once (Level 1 only as wide as lets it start 2% below the house base line, both tops level before the move, then Level 2 up and Level 1 down, and Level 2 half over Level 1)',
    sameBoxes(smallMoved, sideBoxes(cutSizes, { scale: 0.4, room: -0.1077, move: 0.03 })), `${boxesText(smallMoved)}; expected ${boxesText(sideBoxes(cutSizes, { scale: 0.4, room: -0.1077, move: 0.03 }))}`)
  check('   the fifth check keeps the name for the moved slider and passes, and its line says how large Level 2 is drawn',
    names()[4] === MOVED && marks() === '✓✓✓✓✓' && noteOf(4) === "'Floor plans up/down' moves Level 2 up by 3% of the card and Level 1 down by as much. Level 2 is drawn at 40% of the size of Level 1. Their top edges lie 6% apart, overlapping by 11% of the card, as 'Floor plan spacing' says.",
    `${firstLine()} | ${String(noteOf(4))}`)
  // Ticks the check mark "Level 2 on the left" the way a click does in a browser (as section 26 does)
  await act(async () => {
    const input = document.getElementById('cc-plan2-left')
    input.checked = true
    input.dispatchEvent(new window.Event('click', { bubbles: true }))
  })
  await settle()
  check('with "Level 2 on the left" ticked the plans swap places and keep their sizes, their tops and the overlap',
    sameBoxes(drawnBoxes(), sideBoxes(cutSizes, { scale: 0.4, room: -0.1077, move: 0.03, level2Left: true })), `${boxesText(drawnBoxes())}; expected ${boxesText(sideBoxes(cutSizes, { scale: 0.4, room: -0.1077, move: 0.03, level2Left: true }))}`)

  console.log('   Stacked plans: the room follows "Floor plan spacing", and "Floor plans up/down" does nothing')
  await openPage(`${CARD2}&stack=1`)
  await waitFor(twoPlans)
  check('while the plans are stacked the line of "Floor plans up/down" says that it does nothing', hintOf(UP_DOWN) === UP_DOWN_HINT + STACKED_HINT, hintOf(UP_DOWN))
  check('   and the line of "Floor plan spacing" is the same as ever', hintOf(SPACING) === SPACING_HINT, hintOf(SPACING))
  const stackedUsual = drawnBoxes()
  await setRange(SPACING, 25)
  check('with the room at 25 the stacked plans touch, and are a little wider because the stack fills the same room', sameBoxes(drawnBoxes(), stackedBoxes(cutSizes, { room: 0 })), `${boxesText(drawnBoxes())}; expected ${boxesText(stackedBoxes(cutSizes, { room: 0 }))}`)
  check('   the fifth check is the one for stacked plans and passes, and says the room', names()[4] === STACKED && marks() === '✓✓✓✓✓' && noteOf(4) === 'The two stacked floor plans sit one above the other in the middle of the card, with 0% of the card between them.', `${firstLine()} | ${String(noteOf(4))}`)
  await setRange(SPACING, 0)
  // The shorter plan is 17% of the card tall when the plans just touch (the room from 54% to 88% shared by two plans of the same shape), so at 0 they overlap by half of it
  check('below 25 the stacked plans overlap: at 0 by half of the shorter plan, 8.5% of the card (61.2 px), and the stack is wider still because it fills the same room',
    sameBoxes(drawnBoxes(), stackedBoxes(cutSizes, { room: -0.085 })) && nearly(drawnBoxes()[1][1] - (drawnBoxes()[0][1] + drawnBoxes()[0][3]), -61.2), `${boxesText(drawnBoxes())}; expected ${boxesText(stackedBoxes(cutSizes, { room: -0.085 }))}`)
  check('   the fifth check passes and says the overlap', names()[4] === STACKED && marks() === '✓✓✓✓✓' && noteOf(4) === "The two stacked floor plans sit one above the other in the middle of the card, overlapping by 9% of the card, as 'Floor plan spacing' says.", `${firstLine()} | ${String(noteOf(4))}`)
  await setRange(SPACING, 100)
  check('at 100 the room between the stacked plans is 4% of the card (28.8 px), twice the usual 2%, and the plans are narrower', sameBoxes(drawnBoxes(), stackedBoxes(cutSizes, { room: 0.04 })) && nearly(drawnBoxes()[1][1] - (drawnBoxes()[0][1] + drawnBoxes()[0][3]), 28.8), boxesText(drawnBoxes()))
  await setRange(UP_DOWN, 100)
  check('moving "Floor plans up/down" changes nothing while the plans are stacked: the same stacked boxes', sameBoxes(drawnBoxes(), stackedBoxes(cutSizes, { room: 0.04 })), boxesText(drawnBoxes()))
  check('   the choice is kept in the page address (planOffset=100), as the other settings of two plans are', where.includes('planOffset=100') && where.includes('planGap=100') && where.includes('stack=1'), where)
  check('   and all five checks still pass', marks() === '✓✓✓✓✓', `${firstLine()} | ${JSON.stringify(names())}`)
  check('the check mark can be unticked', await setStack(false) && document.getElementById('cc-plan-stack')?.checked === false, String(document.getElementById('cc-plan-stack')?.checked))
  check('with the plans side by side again the line of "Floor plans up/down" no longer speaks of stacking, and the slider now moves the plans',
    hintOf(UP_DOWN) === UP_DOWN_HINT && !sameBoxes(drawnBoxes(), sideBoxes(cutSizes, { room: 0.06 })) && sameBoxes(drawnBoxes(), sideBoxes(cutSizes, { room: 0.06, move: 0.06 })), `${hintOf(UP_DOWN)} | ${boxesText(drawnBoxes())}`)
  check('   and the fifth check is the one for the moved slider', names()[4] === MOVED, JSON.stringify(names()))

  console.log('   A plan removed, and "Start a new card"')
  await act(async () => planRemoveButton(1)?.click())
  await settle()
  check('with Level 2 removed the two sliders are not shown any more, and their settings stay in the page address (planGap=100 and planOffset=100)',
    range(SPACING) === null && range(UP_DOWN) === null && where.includes('planGap=100') && where.includes('planOffset=100'), `${String(valueLabel(SPACING))} and ${where}`)
  check('   and the one plan is drawn as usual: centred, ending at 88%, as before the sliders were moved',
    preview().plans.length === 1 && sameBoxes(drawnBoxes(), [onePlanUsual]), boxesText(drawnBoxes()))
  await pressButton('Start a new card')
  await settle()
  await pressButton('Yes, start a new card')
  await settle(300)
  check('"Start a new card" puts both sliders back to 50: planGap and planOffset leave the page address', !where.includes('planGap=') && !where.includes('planOffset='), where)

  console.log('   A card saved to the library keeps both settings')
  await openPage(CARD2)
  await waitFor(twoPlans)
  await setRange(SPACING, 70)
  await setRange(UP_DOWN, 25)
  const savedRows = () => inserts.filter((row) => row.is_favorited === true)
  await act(async () => byText('button', '💾 Save to Library').click())
  await waitFor(() => all('.cc-buttons button').at(-1)?.textContent.trim() === '✅ Saved')
  const movedRow = savedRows().at(-1)
  check('"Save to Library" stores both settings with the other settings of the card: planGap is "70" and planOffset "25" in the row, under the names of the page address',
    movedRow?.options?.planGap === '70' && movedRow?.options?.planOffset === '25' && movedRow?.options?.kind === 'concept-card' && movedRow?.options?.title === 'The Spur',
    JSON.stringify(movedRow?.options && Object.fromEntries(Object.entries(movedRow.options).filter(([name]) => !/^(hero|cut\d)$/.test(name)))))
  const movedJob = inserts.filter((row) => row.metadata?.status === 'queued').at(-1)
  const jobPlans = movedJob?.options?.card?.plans || []
  // The job carries the boxes of the 1280 px card: the preview's boxes times 1280 / 720, rounded to 4 decimals
  check('   and the picture of the saved card was drawn by Inkscape from the moved boxes: in its job (the 1280 px card) the plans are 4.2% of the card apart (53.76 px), and Level 1 lies 3% of the card (38.4 px) higher than Level 2 and Level 2 38.4 px lower',
    jobPlans.length === 2 && nearly(jobPlans[1].x - (jobPlans[0].x + jobPlans[0].width), 53.76) && nearly(jobPlans[1].y - jobPlans[0].y, 76.8) && movedJob.metadata.size === 2048,
    JSON.stringify(jobPlans))
  pictures.set(movedRow.options.cut1, { kind: 'sheet', width: cutSizes[0][0], height: cutSizes[0][1] })
  pictures.set(movedRow.options.cut2, { kind: 'sheet', width: cutSizes[1][0], height: cutSizes[1][1] })
  library.byId['saved-card-27'] = { ...movedRow, id: 'saved-card-27' }
  await openPage('/concept-card?render=saved-card-27', { profileId: 'maca' })
  await waitFor(twoPlans)
  check('opened from the library, the card comes up with both settings: the sliders read 70% and 25%, and the plans are drawn accordingly',
    range(SPACING)?.value === '70' && range(UP_DOWN)?.value === '25' && sameBoxes(drawnBoxes(), sideBoxes(cutSizes, { room: 0.042, move: -0.03 })), `${range(SPACING)?.value} and ${range(UP_DOWN)?.value}; ${boxesText(drawnBoxes())}`)
  check('   the page address says planGap=70 and planOffset=25, and no longer names the row', where.includes('planGap=70') && where.includes('planOffset=25') && !where.includes('render='), where)
  await openPage('/concept-card?render=saved-card-1', { profileId: 'maca' })
  await waitFor(twoPlans)
  check('a card saved before this change (no planGap and no planOffset in its row) opens with both sliders at 50, and the plans where they always were',
    range(SPACING)?.value === '50' && range(UP_DOWN)?.value === '50' && !where.includes('planGap=') && !where.includes('planOffset='), `${range(SPACING)?.value} and ${range(UP_DOWN)?.value} and ${where}`)
  check('no notice came up in this section', notice().length === 0, notice().join(' | '))
}

console.log('')
console.log(failures === 0 ? 'Every page check passed.' : `${failures} page check(s) failed (see WRONG above).`)
process.exit(failures === 0 ? 0 : 1)
