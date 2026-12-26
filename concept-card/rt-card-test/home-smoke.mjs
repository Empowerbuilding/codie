// The Generator page (Home.jsx) with everything it imports, loaded in the stand-in document the way the
// Library's "Load to Generator" sends a render to it.   NODE_ENV=development node home-smoke.mjs
import { createRequire } from 'node:module'
const require = createRequire('/app/package.json')
process.env.NODE_ENV = 'development'
const { window, document } = require('linkedom').parseHTML('<!doctype html><html><head></head><body><div id="root"></div></body></html>')
for (const name of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'Event', 'CustomEvent', 'HTMLInputElement', 'HTMLCanvasElement', 'HTMLAnchorElement', 'HTMLImageElement', 'DocumentFragment', 'Text', 'Comment']) {
  if (window[name] !== undefined) globalThis[name] = window[name]
}
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
globalThis.screen = { width: 1280, height: 800 }
Object.defineProperty(window.Document.prototype, 'oninput', { value: null, writable: true, configurable: true })
globalThis.IS_REACT_ACT_ENVIRONMENT = true
window.localStorage = globalThis.localStorage
window.parent = window // the page tells the portal it is ready through the parent window
window.postMessage = () => {}
window.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
globalThis.fetch = async () => ({ ok: false, status: 500, json: async () => null, blob: async () => new Blob() })
globalThis.Image = class { set src(value) { this._src = value; setTimeout(() => { Object.assign(this, { naturalWidth: 800, naturalHeight: 600 }); if (this.onload) this.onload(new window.Event('load')) }, 0) } get src() { return this._src } }
window.HTMLCanvasElement.prototype.getContext = function () { return (this._context ||= { canvas: this, fillRect() {}, drawImage() {}, getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }), createLinearGradient: () => ({ addColorStop() {} }) }) }
window.HTMLCanvasElement.prototype.toBlob = function (callback) { callback(new Blob(['x'], { type: 'image/png' })) }
// a pretend Web Worker: the page starts workers for heavy steps; they do nothing here
globalThis.Worker = window.Worker = class { postMessage() {} addEventListener() {} removeEventListener() {} terminate() {} }
let error = null
let Home
try {
  ;({ default: Home } = await import('./build/home-bundle.mjs'))
} catch (err) { error = err; console.log('LOADING THE PAGE FAILED:', String(err)); process.exit(1) }
const React = await import('react')
const { createRoot } = await import('react-dom/client')
const { MemoryRouter, useLocation } = await import('react-router-dom')
const render = { id: 'render-1', render_type: 'exterior', profile_id: 'maca', is_favorited: true, original_image_url: 'https://example.com/house.jpg', enhanced_image_url: 'https://example.com/house-enhanced.jpg', prompt: 'A barn house', options: { projectStyle: 'Barndominium' } }
let where = ''
function Probe() { where = useLocation().pathname + useLocation().search; return null }
const root = createRoot(document.body.appendChild(document.createElement('div')))
try {
  await React.act(async () => { root.render(React.createElement(MemoryRouter, { initialEntries: [{ pathname: '/', state: { loadRender: render } }] }, React.createElement(Probe), React.createElement(Home, { profileId: 'maca' }))) })
} catch (err) { error = err }
await React.act(async () => { await new Promise((resolve) => setTimeout(resolve, 400)) })
const text = document.body.textContent
console.log('error thrown:', error ? String(error) : 'none'); if (error) console.log(String(error.stack).split('\n').slice(0, 9).join('\n').slice(0, 1500))
console.log('path:', where, '| page text length:', text.length, '| pictures on the page:', JSON.stringify([...document.querySelectorAll('img')].map((img) => img.getAttribute('src'))))
console.log('prompt field holds the loaded prompt:', document.querySelector('textarea')?.value)
process.exit(error ? 1 : 0)
