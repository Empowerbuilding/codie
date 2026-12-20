// Outline cut for programs (the same cut as the page's Outline tool), used by outline_cut.sh:
//   node outline_cut.mjs <sheet.rgba> <w> <h> <out.rgba> '<points json>' [seal]
import { readFileSync, writeFileSync } from 'node:fs'
import { cutOutlines } from '/home/node/.openclaw/workspace/repos/render-tool/src/lib/floorplanBoxCut.js'
const [, , inFile, w, h, outFile, pointsJson, seal] = process.argv
const buffer = readFileSync(inFile)
const rgba = new Uint8ClampedArray(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength))
const result = cutOutlines(rgba, Number(w), Number(h), [JSON.parse(pointsJson)], { seal: seal === undefined ? undefined : Number(seal) })
writeFileSync(outFile, Buffer.from(result.rgba))
writeFileSync(`${outFile}.json`, JSON.stringify({ width: result.width, height: result.height }))
console.log(result.width, result.height)
