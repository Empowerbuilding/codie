#!/usr/bin/env python3
"""Reference run of Tony's background removal (knockout + flatten_plan) for the Render Tool's concept card.

Tony's routine comes from his message of 2026-12-21 (scripts/make_concept_card.py in
Empowerbuilding/claw-workspace at bb2f603, where it is called knockout). It is typed over in
tony_knockout.py next to this file. His paper test removes white paper only, so a sheet whose outside is
drawn with light stripes (the Apex sheet of 2026-12-21) comes back whole. This file runs his steps 2 to 8
unchanged behind other paper tests:

    white    Tony's own test
    stripes  white, or a light pixel with a blue or lavender tint (the stripes of the Apex sheet)

Usage:
    python3 tony_knockout_ref.py <picture> <out.png> [white|stripes]

It prints the size of the result and how much of it is transparent, and saves the plan over a dark
background (<out name>-on-dark.jpg), the way it lies on the card.
"""

import os
import sys
import time

import numpy as np
from PIL import Image
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tony_knockout as tony  # noqa: E402


def paper_white(a):
    r, g, b = (a[..., i].astype(int) for i in range(3))
    return (r >= tony.KNOCKOUT_WHITE) & (g >= tony.KNOCKOUT_WHITE) & (b >= tony.KNOCKOUT_WHITE)


def paper_stripes(a):
    """White, or a light pixel with a blue or lavender tint: the stripes some sheets draw outside the plan.

    The numbers were tried on one sheet (the Apex, 2054 px wide): light from 135 and a blue tint of 12
    took every stripe away and left the blue bathroom tiles of the plan, which lie inside walls."""
    r, g, b = (a[..., i].astype(int) for i in range(3))
    white = paper_white(a)
    light = (r + g + b) / 3 >= 135
    bluish = (b - r >= 12) & (np.maximum.reduce([r, g, b]) - np.minimum.reduce([r, g, b]) <= 110)
    return white | (light & bluish)


PAPER_TESTS = {"white": paper_white, "stripes": paper_stripes}


def knockout_with(paper, fp_rgb):
    """Tony's knockout with only step 1 (the paper test) replaced; steps 2 to 8 are his, line for line."""
    a = np.array(fp_rgb)
    white = paper(a)
    lbl_w, _ = ndimage.label(white)
    border = set(lbl_w[0, :]) | set(lbl_w[-1, :]) | set(lbl_w[:, 0]) | set(lbl_w[:, -1])
    border.discard(0)
    bg = np.isin(lbl_w, list(border))
    fg_init = ~bg
    lbl_f0, nf = ndimage.label(fg_init)
    if nf:
        sizes0 = ndimage.sum(fg_init, lbl_f0, range(1, nf + 1))
        big0 = int(np.argmax(sizes0)) + 1
        sb = ndimage.find_objects(lbl_f0)[big0 - 1]
        my0, my1, mx0, mx1 = sb[0].start, sb[0].stop, sb[1].start, sb[1].stop
        objs_w = ndimage.find_objects(lbl_w)
        kills = []
        for wi in range(1, len(objs_w) + 1):
            if wi in border or objs_w[wi - 1] is None:
                continue
            sl = objs_w[wi - 1]
            gy0, gy1, gx0, gx1 = sl[0].start, sl[0].stop, sl[1].start, sl[1].stop
            ov_y = max(0, min(gy1, my1) - max(gy0, my0))
            ov_x = max(0, min(gx1, mx1) - max(gx0, mx0))
            own = (gy1 - gy0) * (gx1 - gx0)
            if own > 0 and (ov_y * ov_x) / own < 0.15:
                kills.append(wi)
        if kills:
            bg = bg | np.isin(lbl_w, kills)
    fg = ~bg
    lbl, n = ndimage.label(fg)
    if n:
        sizes = ndimage.sum(fg, lbl, range(1, n + 1))
        objs = ndimage.find_objects(lbl)
        keep = np.zeros(n + 1, bool)
        for i in range(1, n + 1):
            area = int(sizes[i - 1])
            if area < 600:
                continue
            sl = objs[i - 1]
            bh = sl[0].stop - sl[0].start
            bw = sl[1].stop - sl[1].start
            if bh * bw > 15000 and area / (bh * bw) < 0.12:
                continue
            keep[i] = True
        if keep.any():
            main_boxes = [(objs[i - 1][0].start, objs[i - 1][0].stop, objs[i - 1][1].start, objs[i - 1][1].stop)
                          for i in range(1, n + 1) if sizes[i - 1] >= 40000]
            for i in range(1, n + 1):
                if not keep[i] or sizes[i - 1] >= 40000:
                    continue
                sl = objs[i - 1]
                cy0, cy1, cx0, cx1 = sl[0].start, sl[0].stop, sl[1].start, sl[1].stop
                own = (cy1 - cy0) * (cx1 - cx0)
                best = 0.0
                for (my0b, my1b, mx0b, mx1b) in main_boxes:
                    ov_y = max(0, min(cy1, my1b) - max(cy0, my0b))
                    ov_x = max(0, min(cx1, mx1b) - max(cx0, mx0b))
                    best = max(best, (ov_y * ov_x) / own)
                if best < 0.55:
                    keep[i] = False
        fg = keep[lbl]
    if fg.any():
        ys, xs = np.where(fg)
        y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
        m = 24
        y0, x0 = max(0, y0 - m), max(0, x0 - m)
        y1, x1 = min(a.shape[0] - 1, y1 + m), min(a.shape[1] - 1, x1 + m)
        a = a[y0:y1 + 1, x0:x1 + 1]
        fg = fg[y0:y1 + 1, x0:x1 + 1]
    fg_f = ndimage.gaussian_filter(fg.astype(float), sigma=tony.KNOCKOUT_SIGMA)
    alpha = np.clip(fg_f * 255, 0, 255).astype(np.uint8)
    bright = a.mean(axis=2).astype(float)
    sat = a.max(axis=2).astype(int) - a.min(axis=2).astype(int)
    dens = ndimage.gaussian_filter(fg.astype(float), sigma=4.5)
    ghost_band = (bright >= 200) & (bright < tony.KNOCKOUT_WHITE) & (sat < 18) & (dens < 0.55)
    alpha = alpha.astype(float)
    alpha[ghost_band] *= 0.3
    alpha = np.clip(alpha, 0, 255).astype(np.uint8)
    semi = (alpha > 0) & (alpha < 128) & (bright >= 200)
    alpha[semi] = 255
    return Image.fromarray(np.dstack([a, alpha]).astype(np.uint8), "RGBA")


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    source, out = sys.argv[1], sys.argv[2]
    test = sys.argv[3] if len(sys.argv) > 3 else "stripes"
    sheet = Image.open(source).convert("RGB")
    started = time.time()
    plan = tony.flatten_plan(knockout_with(PAPER_TESTS[test], sheet))
    histogram = plan.getchannel("A").histogram()
    total = plan.width * plan.height
    print(f"{os.path.basename(source)} with the '{test}' paper test: {sheet.width}x{sheet.height} in, "
          f"{plan.width}x{plan.height} out, {sum(histogram[:16]) / total:.1%} transparent, {time.time() - started:.1f}s")
    plan.save(out)
    dark = Image.new("RGBA", plan.size, (12, 12, 12, 255))
    dark.alpha_composite(plan)
    dark = dark.convert("RGB")
    dark.thumbnail((1600, 1600))
    dark.save(os.path.splitext(out)[0] + "-on-dark.jpg", quality=90)


if __name__ == "__main__":
    main()
