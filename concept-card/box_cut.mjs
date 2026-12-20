// Straight box cut of a floor plan sheet, for programs: the same cut as the page's box tool makes.
// usage: node box_cut.mjs <sheet.rgba> <width> <height> <out.rgba> '<boxes json>' [seal]
//   boxes json: [[x, y, width, height], ...] in pixels of the sheet
import { readFileSync, writeFileSync } from 'node:fs'
import { cutBoxes } from '/home/node/.openclaw/workspace/repos/render-tool/src/lib/floorplanBoxCut.js'

const [, , inFile, w, h, outFile, boxesJson, seal] = process.argv
const width = Number(w)
const height = Number(h)
const buffer = readFileSync(inFile)
const rgba = new Uint8ClampedArray(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength))
const boxes = JSON.parse(boxesJson).map(([x, y, boxWidth, boxHeight]) => ({ x, y, width: boxWidth, height: boxHeight }))
const result = cutBoxes(rgba, width, height, boxes, { seal: seal === undefined ? undefined : Number(seal) })
writeFileSync(outFile, Buffer.from(result.rgba.buffer.slice(result.rgba.byteOffset, result.rgba.byteOffset + result.rgba.byteLength)))
writeFileSync(`${outFile}.json`, JSON.stringify({ width: result.width, height: result.height, bbox: result.bbox }))
console.log(JSON.stringify({ width: result.width, height: result.height, bbox: result.bbox, stats: result.stats }))
