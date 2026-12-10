// Preview of the Designer Canvas "Building Shell" page without a browser.
// Runs the app's REAL renderer (src/lib/canvas/shell-render.ts) on a real house_shell JSON,
// records every canvas call and writes it out as an SVG that Inkscape can turn into a PNG.
//
// usage: node shell-preview.mjs <house_shell.json> <out.svg> [width] [height] [levelKey]
//        inkscape out.svg --export-type=png --export-filename=out.png -w 1400
//
// It calls the renderer exactly the way BuildingShellView.tsx does:
//   normalizeShell → levelGeometry → fitCamera(bbox, size) → drawShell(ctx, geom, cam, view, opts)
import fs from 'node:fs'
import { pathToFileURL } from 'node:url'

const REPO = '/home/node/.openclaw/workspace/repos/blueprint-intent-ui/src/lib/canvas/'
const { normalizeShell, levelGeometry, intentRoomStatus } = await import(pathToFileURL(REPO + 'shell-types.ts').href)
const { fitCamera, drawShell } = await import(pathToFileURL(REPO + 'shell-render.ts').href)

const [shellFile, outFile, wArg, hArg, levelArg, roomsFile] = process.argv.slice(2)
const shell = JSON.parse(fs.readFileSync(shellFile, 'utf8'))
const size = { w: Number(wArg || 1200), h: Number(hArg || 700) }

// ---- record -------------------------------------------------------------------
const ops = []
const props = {}
const ctx = new Proxy({}, {
  get(_t, name) {
    if (typeof name !== 'string') return undefined
    if (name === 'measureText') return (text) => ({ width: String(text).length * (parseFloat(String(props.font)) || 10) * 0.55 })
    if (name in props) return props[name]
    return (...args) => ops.push([String(name), args])
  },
  // style assignments are recorded in order too — a stroke takes the style set just before it
  set(_t, name, value) { props[name] = value; ops.push(['=' + String(name), [value]]); return true },
})

const n = normalizeShell(shell)
if (!n) { console.error('normalizeShell returned null'); process.exit(1) }
const levelKey = levelArg || n.levels[0]?.key
const geom = levelGeometry(n, levelKey)
const cam = fitCamera(n.bbox, size)
// intent room rows (as the canvas route loads them) -> the same status map BuildingShellView builds
const statusMap = new Map()
for (const r of roomsFile ? JSON.parse(fs.readFileSync(roomsFile, 'utf8')) : []) {
  const code = String(r.section_code ?? '').trim()
  if (code) statusMap.set(code.toLowerCase(), intentRoomStatus({ review_state: r.review_state ?? null, needs_2d: r.needs_2d ?? null, shell_changed: r.shell_changed ?? null }).status)
}
drawShell(ctx, geom, cam, size, { showFixtures: true, showDims: false, statusMap, hoverRoom: null })
console.log('intent rooms mapped:', statusMap.size)
console.log('levels', JSON.stringify(n.levels), '| drawing level', levelKey, '| camera', JSON.stringify(cam), '| calls', ops.length)

// ---- canvas calls -> SVG --------------------------------------------------------
const TAU = Math.PI * 2
const mul = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
let M = [1, 0, 0, 1, 0, 0]
const stack = []
const s = { fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '10px sans-serif', globalAlpha: 1, lineCap: 'butt', lineJoin: 'miter', dash: [], textAlign: 'start', textBaseline: 'alphabetic' }
let d = ''          // current path
let cur = null      // current point
let started = false
const out = []
const f = (v) => (Math.abs(v) < 1e-9 ? 0 : Number(v.toFixed(3)))

// canvas colours -> paint Inkscape 1.2 accepts: hex or rgb(), alpha carried separately
function paint(color, alpha) {
  let c = String(color)
  let a = 1
  let m = c.match(/^#([0-9a-f]{6})([0-9a-f]{2})$/i)
  if (m) { c = '#' + m[1]; a = parseInt(m[2], 16) / 255 }
  m = c.match(/^rgba?\(([^)]+)\)$/i)
  if (m) {
    const p = m[1].split(',').map((x) => parseFloat(x))
    c = '#' + [0, 1, 2].map((i) => Math.round(p[i]).toString(16).padStart(2, '0')).join('')
    a = p.length > 3 ? p[3] : 1
  }
  return { color: c, alpha: a * alpha }
}
const anchor = { start: 'start', left: 'start', center: 'middle', right: 'end', end: 'end' }[s.textAlign] || 'start'
const group = () => out.push(`<g transform="matrix(${M.map(f).join(' ')})">`) 
const ungroup = () => out.push('</g>')

// path bookkeeping: a path is a list of segments written straight into `d`
const seg = (t) => { d += (d && !d.endsWith(' ') ? ' ' : '') + t; started = true }

function emitPath(kind) {
  if (!d) return
  const p = kind === 'fill' ? paint(s.fillStyle, s.globalAlpha) : paint(s.strokeStyle, s.globalAlpha)
  const extra = kind === 'fill'
    ? `fill="${p.color}" fill-opacity="${f(p.alpha)}"`
    : `fill="none" stroke="${p.color}" stroke-opacity="${f(p.alpha)}" stroke-width="${f(s.lineWidth)}" stroke-linecap="${s.lineCap}" stroke-linejoin="${s.lineJoin}"${s.dash.length ? ` stroke-dasharray="${s.dash.map(f).join(' ')}"` : ''}`
  group(); out.push(`<path d="${d.trim()}" ${extra}/>`); ungroup()
}

for (const [name, a] of ops) {
  if (name[0] === '=') { const key = name.slice(1); if (key in s) s[key] = a[0]; continue }
  if (name === 'save') { stack.push({ M: [...M], ...s }); continue }
  if (name === 'restore') { const p = stack.pop(); if (p) { M = p.M; Object.assign(s, { fillStyle: p.fillStyle, strokeStyle: p.strokeStyle, lineWidth: p.lineWidth, font: p.font, globalAlpha: p.globalAlpha, lineCap: p.lineCap, lineJoin: p.lineJoin, dash: p.dash }); } continue }
  if (name === 'translate') { M = [M[0], M[1], M[2], M[3], M[0] * a[0] + M[2] * a[1] + M[4], M[1] * a[0] + M[3] * a[1] + M[5]]; continue }
  if (name === 'rotate') { const c = Math.cos(a[0]), si = Math.sin(a[0]); M = [M[0] * c + M[2] * si, M[1] * c + M[3] * si, -M[0] * si + M[2] * c, -M[1] * si + M[3] * c, M[4], M[5]]; continue }
  if (name === 'setTransform') { M = [a[0], a[1], a[2], a[3], a[4], a[5]]; continue }
  if (name in s) { s[name] = name === 'setLineDash' ? a[0] : a[0]; continue }
  switch (name) {
    case 'setLineDash': s.dash = a[0]; break
    case 'beginPath': d = ''; started = false; cur = null; break
    case 'closePath': seg('Z'); break
    case 'moveTo': seg(`M${f(a[0])} ${f(a[1])}`); cur = [a[0], a[1]]; break
    case 'lineTo': seg(`${started ? 'L' : 'M'}${f(a[0])} ${f(a[1])}`); cur = [a[0], a[1]]; break
    case 'quadraticCurveTo': seg(`${started ? '' : 'M' + f(a[0]) + ' ' + f(a[1])}Q${f(a[0])} ${f(a[1])} ${f(a[2])} ${f(a[3])}`); cur = [a[2], a[3]]; break
    case 'ellipse':
    case 'arc': {
      const [x, y, r1, r2, rot, a0, a1, ccw] = name === 'arc' ? [a[0], a[1], a[2], a[2], 0, a[3], a[4], a[5]] : a
      const pt = (ang) => { const cx = r1 * Math.cos(ang), cy = r2 * Math.sin(ang); return [x + cx * Math.cos(rot) - cy * Math.sin(rot), y + cx * Math.sin(rot) + cy * Math.cos(rot)] }
      let span = ccw ? ((a0 - a1) % TAU + TAU) % TAU : ((a1 - a0) % TAU + TAU) % TAU
      if (Math.abs(a1 - a0) >= TAU) span = TAU
      if (span === 0) break
      const [sx, sy] = pt(a0)
      const [ex, ey] = pt(ccw ? a0 - span : a0 + span)
      const lead = cur && (cur[0] !== sx || cur[1] !== sy) ? `L${f(sx)} ${f(sy)}` : (started ? '' : `M${f(sx)} ${f(sy)}`)
      if (span >= TAU - 1e-9) {
        const [mx, my] = pt(a0 + Math.PI)
        seg(`${lead || `M${f(sx)} ${f(sy)}`} A${f(r1)} ${f(r2)} ${f((rot * 180) / Math.PI)} 0 1 ${f(mx)} ${f(my)} A${f(r1)} ${f(r2)} ${f((rot * 180) / Math.PI)} 0 1 ${f(sx)} ${f(sy)}`)
      } else seg(`${lead || `M${f(sx)} ${f(sy)}`} A${f(r1)} ${f(r2)} ${f((rot * 180) / Math.PI)} ${span > Math.PI ? 1 : 0} ${ccw ? 0 : 1} ${f(ex)} ${f(ey)}`)
      cur = [ex, ey]
      break
    }
    case 'fill': emitPath('fill'); break
    case 'stroke': emitPath('stroke'); break
    case 'fillRect': case 'strokeRect': {
      const p = name === 'fillRect' ? paint(s.fillStyle, s.globalAlpha) : paint(s.strokeStyle, s.globalAlpha)
      group()
      out.push(name === 'fillRect'
        ? `<rect x="${f(a[0])}" y="${f(a[1])}" width="${f(a[2])}" height="${f(a[3])}" fill="${p.color}" fill-opacity="${f(p.alpha)}"/>`
        : `<rect x="${f(a[0])}" y="${f(a[1])}" width="${f(a[2])}" height="${f(a[3])}" fill="none" stroke="${p.color}" stroke-opacity="${f(p.alpha)}" stroke-width="${f(s.lineWidth)}"/>`)
      ungroup()
      break
    }
    case 'fillText': {
      const p = paint(s.fillStyle, s.globalAlpha)
      const fm = String(s.font).match(/(\d+(?:\.\d+)?)px\s+(.*)/)
      const weight = /^bold\b/.test(String(s.font)) ? 'bold' : (String(s.font).match(/^(\d{3})\b/) || [])[1] || 'normal'
      const base = { top: 'text-before-edge', middle: 'central', bottom: 'text-after-edge', alphabetic: 'auto' }[s.textBaseline] || 'auto'
      group()
      out.push(`<text x="${f(a[1])}" y="${f(a[2])}" font-family="${fm ? fm[2].replace(/"/g, '') : 'sans-serif'}" font-size="${fm ? fm[1] : 10}" font-weight="${weight}" fill="${p.color}" fill-opacity="${f(p.alpha)}" text-anchor="${anchor}">${String(a[0]).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`)
      ungroup()
      break
    }
    default: break
  }
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size.w}" height="${size.h}" viewBox="0 0 ${size.w} ${size.h}">\n${out.join('\n')}\n</svg>\n`
fs.writeFileSync(outFile, svg)
console.log('wrote', outFile, '| svg elements', out.length)
