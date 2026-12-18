// Extra check: tiny images, blank images and a shape that touches the image border.
import { runFloorplanCutout } from '/home/node/.openclaw/workspace/repos/render-tool/src/lib/floorplanCutout.js'

function gray(w, h, shade, paint) {
  const rgba = new Uint8ClampedArray(w * h * 4)
  rgba.fill(shade)
  for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255
  if (paint) paint(rgba, w)
  return rgba
}
const rect = (rgba, w, x0, y0, x1, y1, shade) => {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const p = (y * w + x) * 4
    rgba[p] = rgba[p + 1] = rgba[p + 2] = shade
  }
}
const attempt = (label, rgba, w, h, params) => {
  try {
    const r = runFloorplanCutout(rgba, w, h, params)
    console.log(label, '->', `${r.width}x${r.height}`, 'bbox', JSON.stringify(r.bbox), 'holes', r.stats.holes, 'stats', JSON.stringify(r.stats))
    return r
  } catch (e) {
    console.log(label, '-> error:', e.message)
  }
}
// 1. A wall-like block touching the left border: must stay attached to the border (not eroded away there)
let r = attempt('block touching left border', gray(60, 40, 255, (c, w) => rect(c, w, 0, 10, 14, 29, 0)), 60, 40, { thinRadius: 3, bridgeGap: 9, outerMargin: 4 })
console.log('   left edge column of footprint is set:', r.footprint.some((v, i) => v && i % 60 === 0), '| bbox.x =', r.bbox.x)
// 2. Same block one pixel away from the border, for comparison
r = attempt('block 1px from left border', gray(60, 40, 255, (c, w) => rect(c, w, 1, 10, 15, 29, 0)), 60, 40, { thinRadius: 3, bridgeGap: 9, outerMargin: 4 })
// 3. A transparent PNG-style image: transparent area counts as paper, a black shape inside is found
{
  const c = new Uint8ClampedArray(40 * 30 * 4) // everything transparent (black with alpha 0)
  for (let y = 10; y < 20; y++) for (let x = 10; x < 30; x++) { const p = (y * 40 + x) * 4; c[p + 3] = 255 }
  const out = attempt('transparent image with opaque white block', c, 40, 30, { thinRadius: 2, bridgeGap: 5, outerMargin: 3 })
  console.log('   first kept pixel is white:', Array.from(out.rgba.slice(0, 4)).join(','))
}
// 4. Blank / tiny inputs
attempt('blank white 10x10', gray(10, 10, 255), 10, 10)
attempt('all black 6x4', gray(6, 4, 0), 6, 4)
attempt('1x1 black', gray(1, 1, 0), 1, 1)
attempt('1x1 white', gray(1, 1, 255), 1, 1)
attempt('3x2 black', gray(3, 2, 0), 3, 2)
attempt('sized defaults for a 5400 px sheet', gray(5400, 10, 0), 5400, 10) // scale 1 -> 4 / 25 / 15
attempt('sized defaults for a 900 px sheet', gray(900, 10, 0), 900, 10)   // scale 0.25 -> 1 / 6 / 4 (clamped)
attempt('bad size', gray(4, 4, 0), 5, 4)
