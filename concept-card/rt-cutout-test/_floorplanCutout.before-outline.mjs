/**
 * Concept Card - Floor Plan Cutout
 *
 * Finds the floor plan on an architectural plan sheet and cuts it out of the
 * page. This file is plain typed-array maths only: no DOM, no network. The
 * same code runs inside a Web Worker, on the main thread (fallback) and in
 * Node for the automated tests.
 *
 * The steps mirror the Python reference (concept-card/extract_floorplan.py):
 *   1. Mark every non-paper pixel of the sheet as ink.
 *   2. Opening (erode, then dilate): thin ink such as lines and text
 *      disappears, solid shapes such as walls, room fills and patios stay.
 *   3. Closing (dilate, then erode), fill interior holes, keep the largest
 *      piece: one solid house footprint.
 *   4. Rooms drawn only with thin lines (hollow walls, no colour fill) are
 *      not solid shapes, so step 3 can miss them. Every enclosed blank area
 *      near the footprint is added as a room, then the result is grown out
 *      to the outer wall lines.
 *   5. Keep the original drawing inside the footprint, add a clean white rim
 *      outside it, make everything else transparent and crop to the result.
 *   6. QA: count transparent spots that ended up enclosed inside the result.
 */

const REFERENCE_WIDTH = 5400 // page width the default sizes were tuned for
const INF = 1e12 // stands in for "infinitely far" inside the distance transform

/** Default size settings for an image of the given width (scaled from the 5400 px reference page). */
export function defaultParams(width) {
  const scale = Math.min(2, Math.max(0.25, width / REFERENCE_WIDTH))
  return {
    scale,
    thinRadius: Math.max(1, Math.round(4 * scale)), // strokes thinner than this are dropped
    bridgeGap: Math.max(4, Math.round(25 * scale)), // gaps up to this wide are closed
    outerMargin: Math.max(3, Math.round(15 * scale)), // width of the white rim
    mergeRadius: Math.max(3, Math.round(12 * scale)), // rooms closer than this are treated as one house
    wallReach: Math.max(6, Math.round(24 * scale)), // how far outside the rooms the outer wall lines are looked for
    lineThreshold: 200, // grey level (0-255) below which a pixel counts as a room wall line; not scaled
  }
}

/**
 * Cut the floor plan out of a plan sheet.
 *
 * @param {Uint8ClampedArray|Uint8Array} rgba  pixel data of the sheet (R, G, B, A per pixel)
 * @param {number} width
 * @param {number} height
 * @param {{thinRadius?: number, bridgeGap?: number, outerMargin?: number, mergeRadius?: number,
 *          wallReach?: number, lineThreshold?: number}} [overrides]
 *        optional replacements for the default size settings
 * @returns {{width: number, height: number, rgba: Uint8ClampedArray, bbox: object, stats: object,
 *            solid: Uint8Array, footprint: Uint8Array, rooms: Uint8Array}}
 *          width/height/rgba describe the cropped cut-out; solid, footprint and rooms are 0/1 masks
 *          the size of the input sheet; bbox is the crop position on the sheet.
 */
export function runFloorplanCutout(rgba, width, height, overrides = {}) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new Error('Invalid image size')
  }
  const count = width * height
  if (rgba.length < count * 4) {
    throw new Error('Image data does not match the given size')
  }

  // 2. Size settings: scaled defaults, unless the caller supplies its own values
  const defaults = defaultParams(width)
  const thinRadius = pickInt(overrides.thinRadius, defaults.thinRadius)
  const bridgeGap = pickInt(overrides.bridgeGap, defaults.bridgeGap)
  const outerMargin = pickInt(overrides.outerMargin, defaults.outerMargin)
  const mergeRadius = pickInt(overrides.mergeRadius, defaults.mergeRadius)
  const wallReach = pickInt(overrides.wallReach, defaults.wallReach)
  const lineThreshold = pickInt(overrides.lineThreshold, defaults.lineThreshold)
  const stats = {
    holes: 0,
    scale: defaults.scale,
    thinRadius,
    bridgeGap,
    outerMargin,
    mergeRadius,
    wallReach,
    lineThreshold,
    inkFraction: 0,
    footprintFraction: 0,
  }

  // Scratch memory. Allocated once here and reused by every step, because a
  // full-size sheet has millions of pixels.
  const longest = Math.max(width, height)
  const masks = {
    ink: new Uint8Array(count),
    solid: new Uint8Array(count),
    footprint: new Uint8Array(count),
    withRim: new Uint8Array(count),
  }
  const work = {
    // Squared distances, one per pixel. Float32 is enough: values up to 16.7 million
    // (far more than any radius used here) are stored exactly, and larger values only
    // ever need to stay large. This halves the memory of the biggest buffer.
    dist: new Float32Array(count),
    queue: new Int32Array(count), // pixel indices waiting in a flood fill
    f: new Float64Array(longest), // 1D distance transform: input line
    d: new Float64Array(longest), // 1D distance transform: output line
    v: new Int32Array(longest), // 1D distance transform: parabola positions
    z: new Float64Array(longest + 1), // 1D distance transform: parabola boundaries
  }

  // 1. Flatten transparency onto white, find the paper colour, mark the ink.
  // Paper within one level of pure white counts as white: plan sheets saved
  // as an image are often 254 rather than 255, and the Python reference uses a
  // fixed 246 (= 255 - 9) for them.
  const flat = flattenOntoWhite(rgba, count)
  const measured = Math.round(paperLuminance(flat, width, height)) // whole grey level
  const paper = measured < 254 ? measured : 255
  const inkLevel = Math.min(paper - 9, 246)
  let inkCount = 0
  for (let i = 0; i < count; i++) {
    const p = i * 4
    const luminance = 0.299 * flat[p] + 0.587 * flat[p + 1] + 0.114 * flat[p + 2]
    if (luminance < inkLevel) {
      masks.ink[i] = 1
      inkCount++
    }
  }
  stats.inkFraction = inkCount / count

  // 3. Opening: erode then dilate. Thin lines and text vanish, solid shapes stay.
  const { ink, solid, footprint, withRim } = masks
  erode(ink, solid, thinRadius, width, height, work)
  dilate(solid, solid, thinRadius, width, height, work)

  // 4. Closing: dilate then erode. Bridges small gaps (doors, open rooms).
  dilate(solid, footprint, bridgeGap, width, height, work)
  erode(footprint, footprint, bridgeGap, width, height, work)
  fillHoles(footprint, width, height, work.queue)
  keepLargestComponent(footprint, width, height, work.queue)

  // 5. Rooms drawn only with thin lines (hollow walls, unfilled rooms) are not
  // solid shapes, so step 4 can miss them. Add the ones next to the footprint
  // to it, so the whole house is kept.
  const rooms = findThinLineRooms(
    footprint, solid, ink, flat, { mergeRadius, wallReach, lineThreshold }, width, height, work
  )
  for (let i = 0; i < count; i++) {
    if (rooms[i]) footprint[i] = 1
  }
  stats.footprintFraction = keepLargestComponent(footprint, width, height, work.queue) / count

  // 6. Rim: the footprint grown by outerMargin. Holes are filled so narrow
  // recesses the rim closes over become solid white, not transparent pockets.
  dilate(footprint, withRim, outerMargin, width, height, work)
  fillHoles(withRim, width, height, work.queue)

  // 7. Build the output: original pixels inside, white rim, transparent elsewhere
  const bbox = boundingBox(withRim, width, height)
  const out = new Uint8ClampedArray(bbox.width * bbox.height * 4)
  for (let y = 0; y < bbox.height; y++) {
    const sheetRow = (bbox.y + y) * width + bbox.x
    const outRow = y * bbox.width
    for (let x = 0; x < bbox.width; x++) {
      const i = sheetRow + x
      const o = (outRow + x) * 4
      if (footprint[i]) {
        const p = i * 4
        const r = flat[p]
        const g = flat[p + 1]
        const b = flat[p + 2]
        // If the room paper is pure white / near-white, give it a warm cream tint (#FAF7F0)
        // so unfilled rooms (like Level 2) look warm and defined instead of a white blob
        if (r > 250 && g > 250 && b > 250) {
          out[o] = 250
          out[o + 1] = 247
          out[o + 2] = 240
        } else {
          out[o] = r
          out[o + 1] = g
          out[o + 2] = b
        }
        out[o + 3] = 255
      } else if (withRim[i]) {
        const d = Math.sqrt(work.dist[i])
        const alphaRatio = Math.max(0, 1 - Math.max(0, d - 1) / Math.max(1, outerMargin))
        const alpha = Math.round(255 * Math.pow(alphaRatio, 0.75))
        out[o] = 255
        out[o + 1] = 255
        out[o + 2] = 255
        out[o + 3] = alpha
      }
      // else: leave the pixel fully transparent (all zeros)
    }
  }

  // 8. QA: nothing transparent may be enclosed by the cut-out
  stats.holes = countEnclosedTransparent(out, bbox.width, bbox.height, work.queue)

  return { width: bbox.width, height: bbox.height, rgba: out, bbox, stats, solid, footprint, rooms }
}

/* ------------------------------------------------------------------ */
/* Pixel helpers                                                       */
/* ------------------------------------------------------------------ */

/** Use the caller's value when it is a usable number, otherwise the default. Always a whole number >= 0. */
function pickInt(value, fallback) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.max(0, Math.round(value))
}

/**
 * Composite transparent pixels onto white.
 * Returns the input itself when the image has no transparency.
 */
function flattenOntoWhite(rgba, count) {
  let transparent = false
  for (let i = 3; i < count * 4; i += 4) {
    if (rgba[i] !== 255) {
      transparent = true
      break
    }
  }
  if (!transparent) return rgba

  const flat = new Uint8ClampedArray(count * 4)
  for (let i = 0; i < count; i++) {
    const p = i * 4
    const alpha = rgba[p + 3]
    const rest = 255 - alpha
    flat[p] = (rgba[p] * alpha + 255 * rest) / 255
    flat[p + 1] = (rgba[p + 1] * alpha + 255 * rest) / 255
    flat[p + 2] = (rgba[p + 2] * alpha + 255 * rest) / 255
    flat[p + 3] = 255
  }
  return flat
}

/** Median luminance of the pixels along the image border: the colour of the paper. */
function paperLuminance(rgba, width, height) {
  const border = []
  const add = (i) => {
    const p = i * 4
    border.push(0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2])
  }
  for (let x = 0; x < width; x++) {
    add(x)
    add((height - 1) * width + x)
  }
  for (let y = 1; y < height - 1; y++) {
    add(y * width)
    add(y * width + width - 1)
  }
  border.sort((a, b) => a - b)
  const middle = border.length >> 1
  if (border.length % 2 === 1) return border[middle]
  return (border[middle - 1] + border[middle]) / 2
}

/** Smallest rectangle (x, y, width, height) that contains every set pixel of the mask. */
function boundingBox(mask, width, height) {
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < height; y++) {
    const row = y * width
    for (let x = 0; x < width; x++) {
      if (mask[row + x]) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        maxY = y
      }
    }
  }
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 }
}

/* ------------------------------------------------------------------ */
/* Dilation and erosion (exact Euclidean distance transform)          */
/* ------------------------------------------------------------------ */

/**
 * Grow every set pixel of src by `radius` pixels into dst.
 * A pixel is in the result when the nearest set pixel of src is at most `radius` away.
 */
function dilate(src, dst, radius, width, height, work) {
  squaredDistanceTo(src, 1, width, height, work)
  const limit = radius * radius
  const dist = work.dist
  for (let i = 0; i < src.length; i++) dst[i] = dist[i] <= limit ? 1 : 0
}

/**
 * Shrink every set pixel of src by `radius` pixels into dst.
 * A pixel stays only when the nearest unset pixel of src is more than `radius` away.
 * Only pixels inside the image count, so a shape touching the image edge is
 * not worn away at that edge.
 */
function erode(src, dst, radius, width, height, work) {
  squaredDistanceTo(src, 0, width, height, work)
  const limit = radius * radius
  const dist = work.dist
  for (let i = 0; i < src.length; i++) dst[i] = dist[i] > limit ? 1 : 0
}

/**
 * Fill work.dist[i] with the squared distance from pixel i to the nearest
 * pixel of mask whose value equals `target`.
 *
 * Exact Euclidean distances, computed with the two-pass method of
 * Felzenszwalb and Huttenlocher: first along every row, then along every column.
 * Lines without any target pixel get INF straight away (nothing to measure from).
 */
function squaredDistanceTo(mask, target, width, height, work) {
  const { dist, f, d, v, z } = work

  // Pass 1: distance to the nearest target pixel in the same row
  for (let y = 0; y < height; y++) {
    const row = y * width
    let hasTarget = false
    for (let x = 0; x < width; x++) {
      if (mask[row + x] === target) {
        f[x] = 0
        hasTarget = true
      } else {
        f[x] = INF
      }
    }
    if (!hasTarget) {
      dist.fill(INF, row, row + width)
      continue
    }
    distance1d(f, d, width, v, z)
    for (let x = 0; x < width; x++) dist[row + x] = d[x]
  }

  // Pass 2: combine the row distances down every column
  for (let x = 0; x < width; x++) {
    let hasTarget = false
    for (let y = 0; y < height; y++) {
      const value = dist[y * width + x]
      if (value < INF) hasTarget = true
      f[y] = value
    }
    if (!hasTarget) continue // every pixel of this column is already INF
    distance1d(f, d, height, v, z)
    for (let y = 0; y < height; y++) dist[y * width + x] = d[y]
  }
}

/**
 * One-dimensional squared distance transform (Felzenszwalb & Huttenlocher).
 * Input f, output d, line length n, scratch arrays v and z (z needs n + 1 slots).
 * Computes d[q] = min over p of ( (q - p)^2 + f[p] ).
 */
function distance1d(f, d, n, v, z) {
  let k = 0 // index of the last parabola on the lower envelope
  v[0] = 0
  z[0] = -Infinity
  z[1] = Infinity
  for (let q = 1; q < n; q++) {
    const lifted = f[q] + q * q
    let s = (lifted - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k])
    while (s <= z[k]) {
      k--
      s = (lifted - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k])
    }
    k++
    v[k] = q
    z[k] = s
    z[k + 1] = Infinity
  }
  k = 0
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++
    const r = q - v[k]
    d[q] = r * r + f[v[k]]
  }
}

/* ------------------------------------------------------------------ */
/* Region helpers (flood fills)                                        */
/* ------------------------------------------------------------------ */

/**
 * Mark every pixel that has value `value` AND can reach the image border by
 * stepping between pixels of that same value (up, down, left, right).
 * Marked pixels get value `mark`. Uses `queue` as scratch space.
 */
function markBorderConnected(mask, value, mark, width, height, queue) {
  let head = 0
  let tail = 0
  const enqueue = (i) => {
    mask[i] = mark
    queue[tail++] = i
  }
  // Seeds: matching pixels on the border of the image
  for (let x = 0; x < width; x++) {
    if (mask[x] === value) enqueue(x)
    const bottom = (height - 1) * width + x
    if (mask[bottom] === value) enqueue(bottom)
  }
  for (let y = 0; y < height; y++) {
    const left = y * width
    if (mask[left] === value) enqueue(left)
    if (mask[left + width - 1] === value) enqueue(left + width - 1)
  }
  // Spread from the seeds
  while (head < tail) {
    const i = queue[head++]
    const x = i % width
    if (x > 0 && mask[i - 1] === value) enqueue(i - 1)
    if (x < width - 1 && mask[i + 1] === value) enqueue(i + 1)
    if (i >= width && mask[i - width] === value) enqueue(i - width)
    if (i < (height - 1) * width && mask[i + width] === value) enqueue(i + width)
  }
}

/** Set every enclosed 0-pixel of the mask to 1. A pixel is enclosed when it cannot reach the image border. */
function fillHoles(mask, width, height, queue) {
  // Temporary values: 1 = inside, 0 = enclosed hole, 2 = outside (reaches the border)
  markBorderConnected(mask, 0, 2, width, height, queue)
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] === 2) mask[i] = 0
    else if (mask[i] === 0) mask[i] = 1
  }
}

/**
 * Keep only the largest 8-connected group of set pixels and clear the rest.
 * Returns the number of pixels kept. Throws when the mask is empty.
 */
function keepLargestComponent(mask, width, height, queue) {
  // Temporary values: 1 = not visited yet, 2 = visited
  let bestSize = 0
  let bestStart = 0
  let bestEnd = 0
  let head = 0
  let tail = 0
  for (let start = 0; start < mask.length; start++) {
    if (mask[start] !== 1) continue
    // Flood fill one group. Its pixels sit in queue[groupStart .. tail).
    const groupStart = tail
    mask[start] = 2
    queue[tail++] = start
    while (head < tail) {
      const i = queue[head++]
      const x = i % width
      const y = (i - x) / width
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy
        if (ny < 0 || ny >= height) continue
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx
          if (nx < 0 || nx >= width) continue
          const n = ny * width + nx
          if (mask[n] === 1) {
            mask[n] = 2
            queue[tail++] = n
          }
        }
      }
    }
    if (tail - groupStart > bestSize) {
      bestSize = tail - groupStart
      bestStart = groupStart
      bestEnd = tail
    }
  }

  if (bestSize === 0) {
    throw new Error('No floor plan was found on this sheet. Open Adjust and lower "Ignore lines thinner than".')
  }

  // Clear everything, then put back the winning group
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] === 2) mask[i] = 0
  }
  for (let k = bestStart; k < bestEnd; k++) mask[queue[k]] = 1
  return bestSize
}

/* ------------------------------------------------------------------ */
/* Rooms outlined by thin lines                                        */
/* ------------------------------------------------------------------ */

/**
 * Find the rooms that are drawn with thin lines only (hollow walls, no colour
 * fill). The opening step drops thin lines, so such rooms are missing from the
 * solid shapes. Starting from the footprint, add every enclosed blank area that
 * touches it, then grow the result out to the outer wall lines.
 * Returns a new 0/1 mask: the rooms together with the footprint, largest piece only.
 *
 * @param {Uint8Array} footprint  the solid house footprint from the closing step
 * @param {Uint8Array} solid      the solid shapes from the opening step
 * @param {Uint8Array} ink        every non-paper pixel
 * @param {Uint8ClampedArray|Uint8Array} flat  sheet pixels, transparency flattened onto white
 * @param {{mergeRadius: number, wallReach: number, lineThreshold: number}} params
 */
function findThinLineRooms(footprint, solid, ink, flat, params, width, height, work) {
  const count = width * height
  const { mergeRadius, wallReach, lineThreshold } = params

  // Only clearly drawn lines count as room walls, so faint site shading does not seal off areas
  const lines = new Uint8Array(count)
  for (let i = 0; i < count; i++) {
    const p = i * 4
    const luminance = 0.299 * flat[p] + 0.587 * flat[p + 1] + 0.114 * flat[p + 2]
    if (luminance < lineThreshold) lines[i] = 1
  }

  // Enclosed blank areas are rooms. The page background can flow around the
  // lines out to the border; the sheet frame must not block that flow.
  const clearedLines = clearSheetFrame(lines, width, height)
  const { labels, count: labelCount } = enclosedRegionLabels(clearedLines, width, height, work.queue)

  const rooms = new Uint8Array(count)
  const near = new Uint8Array(count)
  const grown = new Uint8Array(count)
  const touching = new Uint8Array(labelCount + 1) // touching[label] = 1: that room touches the grown rooms
  rooms.set(footprint)

  // Three rounds: each one picks up the rooms next to what we have so far
  for (let round = 0; round < 3; round++) {
    dilate(rooms, near, mergeRadius, width, height, work)
    touching.fill(0)
    for (let i = 0; i < count; i++) {
      if (near[i] && labels[i]) touching[labels[i]] = 1
    }
    for (let i = 0; i < count; i++) {
      // A room that touches the grown rooms, or a solid shape that touches them
      if ((labels[i] && touching[labels[i]]) || (solid[i] && near[i])) rooms[i] = 1
    }
  }

  // Grow out to the outer wall lines: always 2 px, plus any ink up to wallReach px away
  dilate(rooms, grown, 2, width, height, work)
  dilate(rooms, near, wallReach, width, height, work)
  for (let i = 0; i < count; i++) {
    if (grown[i] || (ink[i] && near[i])) rooms[i] = 1
  }

  // Tidy up: close gaps, fill holes, keep the largest piece
  dilate(rooms, rooms, mergeRadius, width, height, work)
  erode(rooms, rooms, mergeRadius, width, height, work)
  fillHoles(rooms, width, height, work.queue)
  keepLargestComponent(rooms, width, height, work.queue)
  return rooms
}

/**
 * Remove the thin frame line that plan sheets have near the page edge. Without
 * this the page background could not flow past it and the whole sheet inside the
 * frame would count as one enclosed room.
 * Returns a copy of the lines mask. For each of the four sides, the outer 8% of
 * the image is scanned inward for the first row (or column) that is more than
 * 60% line. Everything from the image edge up to 3 px past that line is wiped.
 * The line runs on while the row (or column) stays more than 30% line, for at
 * most 200 px.
 */
function clearSheetFrame(lines, width, height) {
  const cleared = lines.slice()
  const rowSearch = Math.trunc(height * 0.08) // rows checked at the top and bottom
  const colSearch = Math.trunc(width * 0.08) // columns checked at the left and right

  // Line pixels per row and per column, so the line fractions are quick to look up
  const rowLines = new Int32Array(height)
  const colLines = new Int32Array(width)
  for (let y = 0; y < height; y++) {
    const row = y * width
    for (let x = 0; x < width; x++) {
      if (lines[row + x]) {
        rowLines[y]++
        colLines[x]++
      }
    }
  }

  // Wipe the horizontal frame line that starts at row r. Returns false when row r is not a frame line.
  const wipeRows = (r) => {
    if (rowLines[r] / width <= 0.6) return false
    let end = r // first row after the frame line
    while (end < height && rowLines[end] / width > 0.3 && end - r < 200) end++
    const fromTop = r < height / 2
    const from = fromTop ? 0 : r - 3
    const to = fromTop ? end + 3 : height
    cleared.fill(0, Math.max(0, from) * width, Math.min(height, to) * width)
    return true
  }

  // Wipe the vertical frame line that starts at column c. Returns false when column c is not a frame line.
  const wipeCols = (c) => {
    if (colLines[c] / height <= 0.6) return false
    let end = c // first column after the frame line
    while (end < width && colLines[end] / height > 0.3 && end - c < 200) end++
    const fromLeft = c < width / 2
    const from = fromLeft ? 0 : c - 3
    const to = fromLeft ? end + 3 : width
    for (let x = Math.max(0, from); x < Math.min(width, to); x++) {
      for (let i = x; i < cleared.length; i += width) cleared[i] = 0
    }
    return true
  }

  // Stop at the first frame line found on each side. The right and bottom scans
  // each check one row/column fewer than the left and top ones, as in the Python reference.
  for (let r = 0; r < rowSearch; r++) if (wipeRows(r)) break
  for (let r = height - 1; r > height - rowSearch; r--) if (wipeRows(r)) break
  for (let c = 0; c < colSearch; c++) if (wipeCols(c)) break
  for (let c = width - 1; c > width - colSearch; c--) if (wipeCols(c)) break
  return cleared
}

/**
 * Label every blank (non-line) area of the mask that cannot reach the image
 * border by stepping between blank pixels (up, down, left and right only).
 * These are the areas that thin lines enclose, i.e. rooms with hollow walls.
 * Blank areas that do reach the border are page background.
 * Returns { labels, count }: labels is an Int32Array that holds 0 for line or
 * page background and 1..count for the enclosed areas. `stack` is scratch
 * space for the flood fill and needs one slot per pixel.
 */
function enclosedRegionLabels(lines, width, height, stack) {
  const labels = new Int32Array(lines.length)
  let count = 0

  // A pixel is still open for labelling when it is blank and has no label yet
  const open = (i) => !lines[i] && labels[i] === 0

  // Fill the blank area around pixel `start` with `label`. Stack-based flood fill, no recursion.
  const flood = (start, label) => {
    let top = 0
    labels[start] = label
    stack[top++] = start
    while (top > 0) {
      const i = stack[--top]
      const x = i % width
      if (x > 0 && open(i - 1)) {
        labels[i - 1] = label
        stack[top++] = i - 1
      }
      if (x < width - 1 && open(i + 1)) {
        labels[i + 1] = label
        stack[top++] = i + 1
      }
      if (i >= width && open(i - width)) {
        labels[i - width] = label
        stack[top++] = i - width
      }
      if (i < lines.length - width && open(i + width)) {
        labels[i + width] = label
        stack[top++] = i + width
      }
    }
  }

  // Page background: blank areas that touch the image border. Marked -1 for now.
  for (let x = 0; x < width; x++) {
    if (open(x)) flood(x, -1)
    const bottom = (height - 1) * width + x
    if (open(bottom)) flood(bottom, -1)
  }
  for (let y = 0; y < height; y++) {
    if (open(y * width)) flood(y * width, -1)
    if (open(y * width + width - 1)) flood(y * width + width - 1, -1)
  }
  // Every blank area left over is enclosed: it gets its own number
  for (let i = 0; i < labels.length; i++) {
    if (open(i)) flood(i, ++count)
  }
  // Page background counts as 0, like the lines
  for (let i = 0; i < labels.length; i++) {
    if (labels[i] === -1) labels[i] = 0
  }
  return { labels, count }
}

/** Number of transparent pixels of an RGBA image that are fully enclosed by opaque pixels. */
function countEnclosedTransparent(rgba, width, height, queue) {
  // 1 = opaque, 0 = transparent, 2 = transparent and connected to the border
  const state = new Uint8Array(width * height)
  for (let i = 0; i < state.length; i++) state[i] = rgba[i * 4 + 3] === 255 ? 1 : 0
  markBorderConnected(state, 0, 2, width, height, queue)
  let holes = 0
  for (let i = 0; i < state.length; i++) {
    if (state[i] === 0) holes++
  }
  return holes
}
