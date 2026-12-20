// Test of cutting the floor plan again by itself (src/lib/conceptCardCut.js), with the Render Tool's own cut-out.
//
//   node cut.test.mjs
//
// 1 to 5 use made-up cuts, so that every path of the search is walked.
// 6 cuts a real sheet: the one Michael dropped into the page on 2026-12-20, whose usual cut left 93 spots.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { findCleanCut, autoCutCandidates, showsWholePlan, autoCutNote } from '../../repos/render-tool/src/lib/conceptCardCut.js'
import { runFloorplanCutout, defaultParams } from '../../repos/render-tool/src/lib/floorplanCutout.js'

let failures = 0
function check(name, condition, detail = '') {
  if (!condition) failures++
  console.log(`  ${condition ? 'ok      ' : 'WRONG   '}  ${name}${condition || detail === '' ? '' : `   ${detail}`}`)
}

const cut = (holes, { width = 900, height = 900, footprint = 0.16 } = {}) => ({ width, height, stats: { holes, footprintFraction: footprint } })

console.log('1. The settings tried after the usual ones')
const usual = { thinRadius: 1, bridgeGap: 7, outerMargin: 4 } // the usual settings of a sheet about 1400 px wide
const candidates = autoCutCandidates(usual)
check('three tries, in order: a wider gap, an even wider gap, then lighter lines counted as walls',
  candidates.map(({ params }) => `${params.bridgeGap}/${params.lineThreshold}`).join(' ') === '12/undefined 21/undefined 7/230',
  candidates.map(({ params }) => `${params.bridgeGap}/${params.lineThreshold}`).join(' '))
check('every try keeps the other usual settings', candidates.every(({ params }) => params.thinRadius === 1 && params.outerMargin === 4))
check('a try never goes beyond the widest gap the slider can show', autoCutCandidates({ thinRadius: 1, bridgeGap: 50, outerMargin: 4 }).every(({ params }) => params.bridgeGap <= 60))
check('a try that would be the same as the usual settings is left out',
  autoCutCandidates({ thinRadius: 1, bridgeGap: 60, outerMargin: 4 }).every(({ params }) => JSON.stringify(params) !== JSON.stringify({ thinRadius: 1, bridgeGap: 60, outerMargin: 4 })))

console.log('2. A cut is only accepted when it shows the whole plan')
check('a clean cut of about the size of the first cut is accepted', showsWholePlan(cut(0, { width: 900, height: 963 }), cut(93)))
check('a clean cut of less than four fifths of the first cut is refused (it cleaned itself by leaving part of the plan out)',
  !showsWholePlan(cut(0, { width: 700, height: 700 }), cut(93)), `${700 * 700} against ${900 * 900}`)
check('a clean cut with a clearly smaller footprint is refused', !showsWholePlan(cut(0, { footprint: 0.1 }), cut(93, { footprint: 0.16 })))

console.log('3. The first clean cut is kept')
const tried = []
const found = await findCleanCut(async (params) => { tried.push(params.bridgeGap); return params.bridgeGap === 12 ? cut(0) : cut(5) }, usual, cut(93))
check('it stops at the first try that gives a clean cut', found && found.clean === true && found.params.bridgeGap === 12 && tried.join() === '12', JSON.stringify(tried))
check('it says which setting did it', found && found.label === 'a wider "Gap to close"', found && found.label)

console.log('4. A clean cut that is too small is passed over')
const passed = await findCleanCut(async (params) => (params.bridgeGap === 12 ? cut(0, { width: 500, height: 500 }) : cut(0, { width: 950, height: 950 })), usual, cut(93))
check('the next clean cut is kept instead', passed && passed.clean === true && passed.params.bridgeGap === 21, passed && passed.params.bridgeGap)

console.log('5. When no setting gives a clean cut')
const fewer = await findCleanCut(async () => cut(40), usual, cut(93))
check('the cut with fewer spots than the first is kept, and marked as not clean', fewer && fewer.clean === false && fewer.outcome.stats.holes === 40)
const worse = await findCleanCut(async () => cut(120), usual, cut(93))
check('when every try is worse than the first cut, nothing is kept', worse === null)
const interrupted = await findCleanCut(async () => null, usual, cut(93))
check('when the search is interrupted (a newer sheet or slider), nothing is kept', interrupted === null)
const notes = autoCutNote({ clean: true, label: 'a wider "Gap to close"' }, cut(93))
check('the page says what happened, in plain words: ' + notes,
  notes === 'The usual settings left 93 spots in the cut-out, so it was cut again by itself with a wider "Gap to close". The sliders in Adjust show these settings.')

console.log('6. A real sheet: the one whose usual cut left 93 spots (2026-12-20)')
const sheet = fileURLToPath(new URL('../../tmp/michael-sheet.png', import.meta.url))
if (!existsSync(sheet)) {
  console.log('  skipped: the sheet is not in tmp/michael-sheet.png')
} else {
  const build = fileURLToPath(new URL('./build/', import.meta.url))
  const [width, height] = execFileSync('python3', ['-c', 'from PIL import Image; import sys; im = Image.open(sys.argv[1]).convert("RGBA"); open(sys.argv[2], "wb").write(im.tobytes()); print(im.width, im.height)', sheet, `${build}/michael-sheet.rgba`], { encoding: 'utf8' }).split(' ').map(Number)
  const buffer = readFileSync(`${build}/michael-sheet.rgba`)
  const rgba = new Uint8ClampedArray(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength))
  const run = (params) => Promise.resolve(runFloorplanCutout(rgba.slice(), width, height, params))
  const first = await run(defaultParams(width))
  check('the usual settings leave spots in the cut-out (the picture Michael saw)', first.stats.holes === 93, String(first.stats.holes))
  const runs = []
  const real = await findCleanCut(async (params) => { const outcome = await run(params); runs.push(params.bridgeGap); return outcome }, defaultParams(width), first)
  check('the plan is cut again by itself, and the first try already gives a clean cut', real && real.clean === true && runs.join() === '12' && real.outcome.stats.holes === 0, JSON.stringify(runs))
  check('the clean cut is not smaller than the first one: it shows the whole plan', real && showsWholePlan(real.outcome, first),
    real && `${real.outcome.width}x${real.outcome.height} with footprint ${(real.outcome.stats.footprintFraction * 100).toFixed(1)}%, against ${first.width}x${first.height} and ${(first.stats.footprintFraction * 100).toFixed(1)}%`)
}

console.log('')
console.log(failures === 0 ? 'Every check of cutting again passed.' : `${failures} check(s) failed (see WRONG above).`)
process.exit(failures === 0 ? 0 : 1)
