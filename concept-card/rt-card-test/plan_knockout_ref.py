#!/usr/bin/env python3
"""Reference (2026-12-21): the background removal of a floor plan sheet that Michael approved for the Render
Tool's concept card ("those look good": make it the default tool in the page).

It starts from Tony's knockout (tony_knockout.py, his message of 2026-12-21) and changes three things, each
because of a sheet it was tried on:

  1. Paper is more than white. Tony's test (all channels 244 or more) is kept, and two more count as paper:
     neutral light grey (a page whose drawing area inside the frame is grey: the catalog sheets) and light
     pixels with a blue or lavender tint (a sheet drawn with stripes outside the plan: the Apex sheet).
  2. The frame of a sheet is cut, so the paper inside it counts as joined to the border.
  3. What is kept is the plan as whole areas, not "everything that is not paper". The building is the largest
     piece that survives an opening (its thick walls and fills). Every enclosed area that touches it is kept
     whole (rooms, patios, porches; a closing bridges doorways and dashed lines), and areas that touch those.
     Tables, key plans, north arrows and text outside the house are enclosed areas or pieces that do not
     touch the plan, so they are dropped. Nothing inside a kept area is ever taken away.

Then Tony's finishing steps follow: crop with a margin, a soft edge (Gaussian blur), near-white half-transparent
pixels made opaque, and a white backing under the plan. (His rule for faint grey lines in sparse places is left
out: the rule after it made those pixels opaque again, so together they did nothing.)

A sheet that is already cut out (a picture with a transparent background, 2026-12-22 / v1.2.13.29): a transparent
pixel is white paper, in the masks and in the colours of the finished cut-out. A browser stores black under
transparency; read as a colour, the transparent surround counted as something drawn and the rooms filled with
light grey (a garage, the porches) came out black.

Usage:
    python3 plan_knockout_ref.py <picture> <out.png> [closing as share of the width, default 0.004]

Prints the sizes and how much of the result is transparent, and saves <out name>-on-dark.jpg (the plan over a
dark card). With several pictures, pass "many" first and then pairs of picture and out name.
"""

import sys
import time

import numpy as np
from PIL import Image
from scipy import ndimage

WHITE = 244  # Tony's KNOCKOUT_WHITE: a pixel is paper when its red, green and blue are all this or more
GREY = 236  # neutral light grey from here up is paper too (a drawing area with a grey fill)
PAPER_ALPHA = 128  # a pixel less opaque than this is transparent: it is white paper (a sheet that is already cut out)
SOFT_EDGE = 2.0  # Tony's KNOCKOUT_SIGMA
CLOSING_SHARE = 0.004  # radius of the closing that bridges doorways and dashed lines, as a share of the width
MARGIN_SHARE = 0.012  # empty margin kept around the plan, as a share of the width (about Tony's 24 px)


def disk(radius):
    y, x = np.ogrid[-radius:radius + 1, -radius:radius + 1]
    return x * x + y * y <= radius * radius


def paper_mask(a):
    r, g, b = (a[..., i].astype(int) for i in range(3))
    top = np.maximum.reduce([r, g, b])
    low = np.minimum.reduce([r, g, b])
    white = low >= WHITE
    grey = (top - low <= 3) & (low >= GREY)
    light = (r + g + b) / 3 >= 135
    bluish = (b - r >= 12) & (top - low <= 110)
    return white | grey | (light & bluish)


def border_labels(labels):
    border = set(labels[0, :]) | set(labels[-1, :]) | set(labels[:, 0]) | set(labels[:, -1])
    border.discard(0)
    return border


def cut_sheet_frame(ink, paper):
    """The frame of a sheet: lines within the outer 10% of the sheet drawn across 85% or more of its width or
    height. They are taken for paper, so the paper inside the frame counts as joined to the border. Only the
    thin line itself is taken (a thick wall of the plan that crosses such a row stays)."""
    height, width = ink.shape
    rows = np.where(ink.sum(axis=1) >= 0.85 * width)[0]
    cols = np.where(ink.sum(axis=0) >= 0.85 * height)[0]
    rows = rows[(rows < height * 0.10) | (rows >= height * 0.90)]
    cols = cols[(cols < width * 0.10) | (cols >= width * 0.90)]
    for y in rows:
        thin = ~ink[max(0, y - 3), :] | ~ink[min(height - 1, y + 3), :]
        line = ink[y, :] & thin
        for dy in (-1, 0, 1):
            taken = line & ink[max(0, y + dy), :]
            ink[max(0, y + dy), taken] = False
            paper[max(0, y + dy), taken] = True
    for x in cols:
        thin = ~ink[:, max(0, x - 3)] | ~ink[:, min(width - 1, x + 3)]
        line = ink[:, x] & thin
        for dx in (-1, 0, 1):
            taken = line & ink[:, max(0, x + dx)]
            ink[taken, max(0, x + dx)] = False
            paper[taken, max(0, x + dx)] = True
    return len(rows), len(cols)


def plan_mask(a, closing_share=CLOSING_SHARE):
    """The plan as whole areas: a boolean mask the size of the sheet."""
    height, width = a.shape[:2]
    paper = paper_mask(a)
    cut_sheet_frame(~paper, paper)  # the frame is looked for in what is drawn, and taken for paper
    labels = ndimage.label(paper)[0]
    bg = np.isin(labels, list(border_labels(labels)))
    fg = ~bg

    solid = ndimage.binary_opening(fg, structure=disk(2))
    labels, count = ndimage.label(solid)
    if count == 0:
        return fg
    sizes = ndimage.sum(solid, labels, range(1, count + 1))
    keep = labels == int(np.argmax(sizes)) + 1

    # The closing is made with a square, not with a disk: only a square bridges the gaps of a dashed line.
    # (With a disk the band is thinner at a gap than anywhere else, and the second step takes the bridge away.)
    c = max(3, round(width * closing_share))
    closed = ndimage.binary_closing(fg, structure=np.ones((2 * c + 1, 2 * c + 1), bool))
    free = ndimage.label(~closed)[0]
    outer = border_labels(free)
    # An area touches the plan when only a gap the closing bridges, and the lines around it, lie between: so a
    # porch whose dashed outline starts a little away from the wall counts as touching the house.
    reach = 2 * c + 2
    for _ in range(4):
        near = ndimage.binary_dilation(keep, structure=np.ones((3, 3)), iterations=reach)
        touching = set(np.unique(free[near])) - outer - {0}
        if not touching:
            break
        area = np.isin(free, list(touching))
        keep = keep | area | (closed & ndimage.binary_dilation(area, iterations=1))
    return ndimage.binary_dilation(keep, iterations=1)


def knockout_plan(sheet, closing_share=CLOSING_SHARE):
    """The sheet as RGBA with everything but the plan transparent, cropped, with Tony's finishing steps."""
    a = np.array(sheet)
    height, width = a.shape[:2]
    keep = plan_mask(a, closing_share)
    ys, xs = np.where(keep)
    if len(ys) == 0:
        raise RuntimeError("No floor plan was found on this sheet.")
    margin = max(8, round(width * MARGIN_SHARE))
    y0, y1 = max(0, ys.min() - margin), min(height - 1, ys.max() + margin)
    x0, x1 = max(0, xs.min() - margin), min(width - 1, xs.max() + margin)
    a, keep = a[y0:y1 + 1, x0:x1 + 1], keep[y0:y1 + 1, x0:x1 + 1]

    alpha = np.clip(ndimage.gaussian_filter(keep.astype(float), sigma=SOFT_EDGE) * 255, 0, 255).astype(np.uint8)
    # Tony's rule for faint grey lines in sparse places (transparency x 0.3) is left out: his later rule makes
    # every near-white half-transparent pixel opaque again, so the two cancelled each other out.
    bright = a.mean(axis=2).astype(float)
    semi = (alpha > 0) & (alpha < 128) & (bright >= 200)  # Tony: near-white half-transparent pixels made opaque
    alpha[semi] = 255
    backing = ndimage.binary_dilation(alpha > 0, iterations=max(2, round(width * 0.001)))
    # Tony's flatten_plan: an opaque white backing under the plan, 2 px wider than the plan
    backing = ndimage.binary_dilation(alpha > 0, iterations=max(2, round(width * 0.001)))
    white = np.zeros_like(a)
    white[:] = 255
    out = a.copy()
    out[backing & (alpha < 255)] = 255
    alpha = np.maximum(alpha, backing.astype(np.uint8) * 255)
    return Image.fromarray(np.dstack([out, alpha]).astype(np.uint8), "RGBA"), {"bbox": {"x": x0, "y": y0, "width": x1 - x0 + 1, "height": y1 - y0 + 1}}


def read_sheet(source):
    """The sheet as RGB. A pixel less opaque than PAPER_ALPHA is transparent: it is white paper here, whatever
    colour is stored under its transparency (the same rule as floorplanKnockout.js since v1.2.13.29)."""
    rgba = np.array(Image.open(source).convert("RGBA"))
    rgb = rgba[:, :, :3].copy()
    rgb[rgba[:, :, 3] < PAPER_ALPHA] = 255
    return Image.fromarray(rgb, "RGB")


def main():
    args = sys.argv[1:]
    jobs = [(args[0], args[1], float(args[2]) if len(args) > 2 else CLOSING_SHARE)] if args and args[0] != "many" \
        else [(args[i], args[i + 1], CLOSING_SHARE) for i in range(1, len(args), 2)]
    for source, out, share in jobs:
        sheet = read_sheet(source)
        started = time.time()
        plan, info = knockout_plan(sheet, share)
        histogram = plan.getchannel("A").histogram()
        total = plan.width * plan.height
        print(f"{source.split('/')[-1]}: {sheet.width}x{sheet.height} in, {plan.width}x{plan.height} out, "
              f"{sum(histogram[:16]) / total:.1%} transparent, {time.time() - started:.1f}s")
        plan.save(out)
        dark = Image.new("RGBA", plan.size, (12, 12, 12, 255))
        dark.alpha_composite(plan)
        dark = dark.convert("RGB")
        dark.thumbnail((1600, 1600))
        dark.save(out.replace(".png", "") + "-on-dark.jpg", quality=90)


if __name__ == "__main__":
    main()
