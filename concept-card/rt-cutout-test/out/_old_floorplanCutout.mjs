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
 *   4. Keep the original drawing inside the footprint, add a clean white rim
 *      outside it, make everything else transparent and crop to the result.
 *   5. QA: count transparent spots that ended up enclosed inside the result.
 */

const REFERENCE_WIDTH = 5400 // page width the three default sizes were tuned for
const INF = 1e12 // stands in for "infinitely far" inside the distance transform

/** Default size settings for an image of the given width (scaled from the 5400 px reference page). */
export function defaultParams(width) {
  const scale = Math.min(2, Math.max(0.25, width / REFERENCE_WIDTH))
  return {
    scale,
    thinRadius: Math.max(1, Math.round(4 * scale)), // strokes thinner than this are dropped
    bridgeGap: Math.max(4, Math.round(25 * scale)), // gaps up to this wide are closed
    outerMargin: Math.max(3, Math.round(15 * scale)), // width of the white rim
  }
}

/**
 * Cut the floor plan out of a plan sheet.
 *
 * @param {Uint8ClampedArray|Uint8Array} rgba  pixel data of the sheet (R, G, B, A per pixel)
 * @param {number} width
 * @param {number} height
 * @param {{thinRadius?: number, bridgeGap?: number, outerMargin?: number}} [overrides]
 *        optional replacements for the default size settings
 * @returns {{width: number, height: number, rgba: Uint8ClampedArray, bbox: object, stats: object,
 *            solid: Uint8Array, footprint: Uint8Array}}
 *          width/height/rgba describe the cropped cut-out; solid and footprint are 0/1 masks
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
  const stats = {
    holes: 0,
    scale: defaults.scale,
    thinRadius,
    bridgeGap,
    outerMargin,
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

  // 1. Flatten transparency onto white, find the paper colour, mark the ink
  const flat = flattenOntoWhite(rgba, count)
  const paper = paperLuminance(flat, width, height)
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
  const footprintCount = keepLargestComponent(footprint, width, height, work.queue)
  stats.footprintFraction = footprintCount / count

  // 5. Rim: the footprint grown by outerMargin
  dilate(footprint, withRim, outerMargin, width, height, work)

  // 6. Build the output: original pixels inside, white rim, transparent elsewhere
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
        out[o] = flat[p]
        out[o + 1] = flat[p + 1]
        out[o + 2] = flat[p + 2]
        out[o + 3] = 255
      } else if (withRim[i]) {
        out[o] = 255
        out[o + 1] = 255
        out[o + 2] = 255
        out[o + 3] = 255
      }
      // else: leave the pixel fully transparent (all zeros)
    }
  }

  // 7. QA: nothing transparent may be enclosed by the cut-out
  stats.holes = countEnclosedTransparent(out, bbox.width, bbox.height, work.queue)

  return { width: bbox.width, height: bbox.height, rgba: out, bbox, stats, solid, footprint }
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
