// Extra check: feed the worker file a fake `self` and verify both message paths
// (success and "no floor plan") including the transferred buffers.
import { readFileSync } from 'node:fs'

const posted = []
globalThis.self = {
  onmessage: null,
  postMessage: (data, transfer) => posted.push({ data, transfer }),
}
await import('/home/node/.openclaw/workspace/repos/render-tool/src/lib/floorplanCutout.worker.js')

const W = 120, H = 80
const rgba = new Uint8ClampedArray(W * H * 4).fill(255)
for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255
for (let y = 20; y < 60; y++) for (let x = 20; x < 100; x++) { const p = (y * W + x) * 4; rgba[p] = rgba[p + 1] = rgba[p + 2] = 60 }

self.onmessage({ data: { id: 7, rgba, width: W, height: H, params: { thinRadius: 2, bridgeGap: 6, outerMargin: 3 } } })
let m = posted[0]
console.log('success path:', m.data.id === 7, m.data.ok === true, 'size', m.data.result.width + 'x' + m.data.result.height,
  'holes', m.data.result.stats.holes, '| transfer list has rgba+solid+footprint+rooms:',
  m.transfer.length === 4 && m.transfer.includes(m.data.result.rgba.buffer) && m.transfer.includes(m.data.result.solid.buffer) && m.transfer.includes(m.data.result.footprint.buffer) && m.transfer.includes(m.data.result.rooms.buffer),
  '| rooms mask present and the size of the sheet:', m.data.result.rooms && m.data.result.rooms.length === W * H)

self.onmessage({ data: { id: 8, rgba: new Uint8ClampedArray(W * H * 4).fill(255), width: W, height: H, params: {} } })
m = posted[1]
console.log('error path:', m.data.id === 8, m.data.ok === false, '| message:', JSON.stringify(m.data.error))

self.onmessage({ data: { id: 9, rgba: new Uint8ClampedArray(10), width: W, height: H } })
m = posted[2]
console.log('bad input path:', m.data.id === 9, m.data.ok === false, '| message:', JSON.stringify(m.data.error))
