// Loads the Generator page (Home.jsx) in the stand-in document, the way the Library's "Load to Generator"
// sends a render to it, and checks that the page comes up with the render loaded.
//   NODE_ENV=development node home.test.mjs
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import path from 'node:path'

const require = createRequire('/app/package.json')
const { window, document } = require('linkedom')
Object.assign(globalThis, { window, document, navigator: { userAgent: 'node' }, HTMLElement: window.HTMLElement, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } })
window.localStorage = globalThis.localStorage
window.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
globalThis.fetch = async () => ({ ok: false, status: 500, json: async () => null, blob: async () => new Blob() })
globalThis.Image = class { set src(value) { this._src = value; setTimeout(() => { Object.assign(this, { naturalWidth: 800, naturalHeight: 600 }); if (this.onload) this.onload(new Event('load')) }, 0) } get src() { return this._src } }
window.HTMLCanvasElement.prototype.getContext = function () { return (this._context ||= { canvas: this, calls: [], fillRect() {}, drawImage() {}, getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }), createLinearGradient: () => ({ addColorStop() {} }) }) }
window.HTMLCanvasElement.prototype.toBlob = function (callback) { callback(new Blob(['x'], { type: 'image/png' })) }

const { buildHome } = await import('./build_page.mjs')
const Home = await buildHome({ supabaseStub: true })
const React = await import('react')
const { createRoot } = await import('react-dom/client')
const { MemoryRouter, useLocation } = await import('react-router-dom')

const render = {
  id: 'render-1', render_type: 'exterior', profile_id: 'maca', is_favorited: true,
  original_image_url: 'https://example.com/house.jpg', enhanced_image_url: 'https://example.com/house-enhanced.jpg',
  prompt: 'A barn house', options: { projectStyle: 'Barndominium' },
}
let where = ''
function Probe() { where = useLocation().pathname + useLocation().search; return null }
const root = createRoot(document.body.appendChild(document.createElement('div')))
let error = null
try {
  await React.act(async () => {
    root.render(React.createElement(MemoryRouter, { initialEntries: [{ pathname: '/', state: { loadRender: render } }] },
      React.createElement(Probe),
      React.createElement(Home, { profileId: 'maca' })))
  })
} catch (err) { error = err }
await React.act(async () => { await new Promise((resolve) => setTimeout(resolve, 300)) })
const text = document.body.textContent
console.log('error thrown:', error ? String(error) : 'none')
console.log('path:', where, '| page text length:', text.length, '| has the exterior tab:', text.includes('Exterior'), '| mentions a preview image:', /preview|Preview/.test(text))
const images = [...document.querySelectorAll('img')].map((img) => img.getAttribute('src'))
console.log('pictures on the page:', JSON.stringify(images))
process.exit(error ? 1 : 0)
