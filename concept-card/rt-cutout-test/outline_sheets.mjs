// Extra check for the outline rule of the thin-line rooms (hollowRooms in floorplanCutout.js),
// on real plan sheets. Every sheet is cut out three times: with the usual rule (no setting given),
// with 'outline' and with 'paper' (the rule the page had before). The cut-outs are compared:
//   - the cut-out without the setting is the one with 'outline'
//   - every pixel that differs from the paper rule lies in a room of the plan, so the rim is as before
//   - no pixel inside a pale fill of a room differs: a room with furniture stays as it is
//   - the pixels that differ are transparent (the paper of a room drawn with lines only) or white
//     (its lines and labels, with the coloured edge of a label)
//   - the count of enclosed transparent spots is 0: the inside of a thin-line room is not counted
// A picture of the cut-outs on a dark card is written for every sheet, to look at: the paper rule
// on the left and the usual rule on the right.
//
//   node outline_sheets.mjs [folder of the sheets] [folder for the pictures]
//
// The sheets are the catalog sheets of five houses (three with one plan, two with two). A sheet
// that is not in the folder yet is downloaded from the public storage of the Render Tool.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'

const MODULE = process.env.CUTOUT_MODULE || '/home/node/.openclaw/workspace/repos/render-tool/src/lib/floorplanCutout.js'
const { runFloorplanCutout, defaultParams } = await import(MODULE)
// The canvas package of the page-draw tool reads the sheets (PNG) and writes the pictures (JPG)
const canvasPackage = fileURLToPath(new URL('../page-draw/node_modules/@napi-rs/canvas/index.js', import.meta.url))
const { createCanvas, loadImage, ImageData } = await import(pathToFileURL(canvasPackage).href)

const SHEETS = process.argv[2] || '/tmp/cards-5/new/sheets'
const PICTURES = process.argv[3] || '/tmp/cards-5/new'
const STORAGE = 'https://ejsnbluvkqocuchifdvp.supabase.co/storage/v1/object/public/docs/blueprint/catalog-tours-20261129'
const HOUSES = [
  // [folder on the storage, name of the sheet file without the level, levels]
  ['vanaheim', 'Vanaheim', [1]],
  ['laiken', 'Laiken', [1]],
  ['canyon_ridge', 'Canyon_Ridge', [1]],
  ['the_spur', 'The_Spur', [1, 2]],
  ['highland', 'Highland', [1, 2]],
]
const DARK = [28, 28, 30] // the colour of the card behind a cut-out in the pictures

/** The file of a sheet. Downloaded when it is not there yet. */
async function sheetFile(folder, name, level) {
  mkdirSync(SHEETS, { recursive: true })
  const file = `${SHEETS}/${name}_Level_${level}.png`
  if (!existsSync(file)) {
    const response = await fetch(`${STORAGE}/${folder}/${name}_Floor_Plan_Level_${level}.png`)
    if (!response.ok) throw new Error(`${name} level ${level}: the storage answered ${response.status}.`)
    writeFileSync(file, Buffer.from(await response.arrayBuffer()))
  }
  return file
}

/** The pixels of a picture file, flattened onto white as the page does before the cut-out. */
async function sheetPixels(file) {
  const image = await loadImage(readFileSync(file))
  const canvas = createCanvas(image.width, image.height)
  const context = canvas.getContext('2d')
  context.drawImage(image, 0, 0)
  return { rgba: context.getImageData(0, 0, image.width, image.height).data, width: image.width, height: image.height }
}

/** A cut-out drawn on a dark card. Returns the canvas. */
function onDark(cutout) {
  const canvas = createCanvas(cutout.width, cutout.height)
  const context = canvas.getContext('2d')
  context.fillStyle = `rgb(${DARK.join(',')})`
  context.fillRect(0, 0, canvas.width, canvas.height)
  const cut = createCanvas(cutout.width, cutout.height)
  cut.getContext('2d').putImageData(new ImageData(cutout.rgba, cutout.width, cutout.height), 0, 0)
  context.drawImage(cut, 0, 0)
  return canvas
}

let failures = 0
const check = (name, ok, detail = '') => {
  if (!ok) failures++
  console.log(`  ${ok ? 'ok      ' : 'FAILED  '} ${name}${ok ? '' : `   (${detail})`}`)
}

for (const [folder, name, levels] of HOUSES) {
  for (const level of levels) {
    const sheet = await sheetPixels(await sheetFile(folder, name, level))
    const { width, height } = sheet
    const defaults = defaultParams(width)
    const params = { thinRadius: defaults.thinRadius, bridgeGap: defaults.bridgeGap, outerMargin: defaults.outerMargin } // pickParams on the page
    const paper = runFloorplanCutout(sheet.rgba, width, height, { ...params, hollowRooms: 'paper' })
    const usual = runFloorplanCutout(sheet.rgba, width, height, params) // no rule given: the usual one
    const outline = runFloorplanCutout(sheet.rgba, width, height, { ...params, hollowRooms: 'outline' })
    console.log(`${name} level ${level}: sheet ${width} x ${height}, cut-out ${paper.width} x ${paper.height}`)

    // The cut-out is cropped: every pixel of it lies at (bbox.x, bbox.y) of the sheet
    const b = paper.bbox
    const rooms = paper.rooms // the footprint with the thin-line rooms, as a mask of the sheet
    const luminance = (i) => { const p = i * 4; return 0.299 * sheet.rgba[p] + 0.587 * sheet.rgba[p + 1] + 0.114 * sheet.rgba[p + 2] }
    const spread = (i) => { const p = i * 4; return Math.max(sheet.rgba[p], sheet.rgba[p + 1], sheet.rgba[p + 2]) - Math.min(sheet.rgba[p], sheet.rgba[p + 1], sheet.rgba[p + 2]) }
    // A pale fill: light, with a clear colour in it. Only a pixel whose whole surroundings (5 x 5 px) are a
    // pale fill counts here, so that the coloured edge of a red label, which becomes white, does not.
    const deepPaleFill = (i) => {
      const x = i % width
      const y = (i - x) / width
      if (x < 2 || y < 2 || x > width - 3 || y > height - 3) return false
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const j = i + dy * width + dx
          if (luminance(j) < 215 || spread(j) <= 12) return false
        }
      }
      return true
    }
    let changed = 0
    let changedOutsideRooms = 0
    let paleFillChanged = 0 // pixels inside a pale fill of a room that changed: there must be none, a room with furniture stays as it is
    let colouredEdgeChanged = 0 // light pixels with a colour that changed: the coloured edge of a label, which becomes white like the label
    let transparent = 0 // pixels of the thin-line rooms that became transparent
    let white = 0 // pixels of the thin-line rooms that became white
    let other = 0 // changed pixels that are neither transparent nor white
    for (let y = 0; y < paper.height; y++) {
      for (let x = 0; x < paper.width; x++) {
        const o = (y * paper.width + x) * 4
        const i = (b.y + y) * width + b.x + x
        if ([0, 1, 2, 3].every((k) => paper.rgba[o + k] === usual.rgba[o + k])) continue
        changed++
        if (!rooms[i]) changedOutsideRooms++
        if (luminance(i) >= 215 && spread(i) > 12) {
          if (deepPaleFill(i)) paleFillChanged++
          else colouredEdgeChanged++
        }
        if (usual.rgba[o + 3] === 0) transparent++
        else if (usual.rgba[o] === 255 && usual.rgba[o + 1] === 255 && usual.rgba[o + 2] === 255 && usual.rgba[o + 3] === 255) white++
        else other++
      }
    }

    check('the usual rule is the outline rule: a cut-out without the setting is the same as with "outline"',
      usual.rgba.every((v, k) => v === outline.rgba[k]) && usual.stats.holes === outline.stats.holes)
    check('every pixel that changed lies in a room of the plan (the rim is as before)', changedOutsideRooms === 0, `${changedOutsideRooms} pixels outside`)
    check('no pixel inside a pale fill of a room changed (a room with furniture stays as it is)', paleFillChanged === 0, `${paleFillChanged} pixels`)
    check('the changed pixels are transparent or white, nothing else', other === 0, `${other} pixels of another colour`)
    check('the inside of the thin-line rooms is transparent with the usual rule', transparent > 0, `${transparent} pixels`)
    check('the count of enclosed transparent spots does not count the inside of the thin-line rooms',
      usual.stats.holes === 0, `${usual.stats.holes} spots (with the paper rule: ${paper.stats.holes})`)
    console.log(`    changed pixels ${changed}: ${transparent} transparent, ${white} white (among them the coloured edge of ${colouredEdgeChanged} label pixels); the rim, the furnished rooms and their wall lines are as before`)

    // The picture: both cut-outs on a dark card, the paper rule on the left and the usual rule on the right
    const left = onDark(paper)
    const right = onDark(outline)
    const margin = 40
    const picture = createCanvas(left.width + right.width + 3 * margin, Math.max(left.height, right.height) + 2 * margin)
    const context = picture.getContext('2d')
    context.fillStyle = `rgb(${DARK.join(',')})`
    context.fillRect(0, 0, picture.width, picture.height)
    context.drawImage(left, margin, margin)
    context.drawImage(right, left.width + 2 * margin, margin)
    mkdirSync(PICTURES, { recursive: true })
    const file = `${PICTURES}/${name}_Level_${level}-cutout-rules.jpg`
    writeFileSync(file, picture.toBuffer('image/jpeg', 88))
    console.log(`    picture: ${file}`)
  }
}

console.log(failures === 0 ? 'ALL SHEETS OK' : `${failures} check(s) FAILED`)
process.exit(failures === 0 ? 0 : 1)
