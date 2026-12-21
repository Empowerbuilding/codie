#!/usr/bin/env python3
"""Try-out (2026-12-21): take tables, key plans and text outside the house off the sheet.
Run: python3 outside_removal_try.py <picture> <out.png> <closing as share of width, e.g. 0.004>"""
import sys, time
import numpy as np
from scipy import ndimage
from PIL import Image
import tony_knockout as tony
from tony_knockout_ref import paper_stripes, knockout_with

def disk(r):
    y, x = np.ogrid[-r:r + 1, -r:r + 1]
    return (x * x + y * y) <= r * r

def cut_sheet_frame(fg):
    """The frame of a sheet: lines within the outer 10% of the sheet drawn across 85% or more of its width or
    height. They are taken for paper, so the paper inside the frame counts as joined to the border. Only the thin
    line itself is taken (a wall of the plan that crosses the row stays)."""
    h, w = fg.shape
    rows = np.where(fg.sum(axis=1) >= 0.85 * w)[0]
    cols = np.where(fg.sum(axis=0) >= 0.85 * h)[0]
    rows = rows[(rows < h * 0.10) | (rows >= h * 0.90)]
    cols = cols[(cols < w * 0.10) | (cols >= w * 0.90)]
    cut = 0
    for y in rows:
        thin = ~fg[max(0, y - 3), :] | ~fg[min(h - 1, y + 3), :]
        line = fg[y, :] & thin
        for dy in (-1, 0, 1):
            fg[max(0, y + dy), line] = False
        cut += int(line.sum())
    for x in cols:
        thin = ~fg[:, max(0, x - 3)] | ~fg[:, min(w - 1, x + 3)]
        line = fg[:, x] & thin
        for dx in (-1, 0, 1):
            fg[line, max(0, x + dx)] = False
        cut += int(line.sum())
    if cut:
        print(f'   sheet frame: {len(rows)} row(s) and {len(cols)} column(s) of line taken for paper ({cut} px)')

def keep_plan_only(sheet, closing_share):
    a = np.array(sheet); h, w = a.shape[:2]
    paper = paper_stripes(a)
    lab_w, _ = ndimage.label(paper)
    border = set(lab_w[0, :]) | set(lab_w[-1, :]) | set(lab_w[:, 0]) | set(lab_w[:, -1]); border.discard(0)
    fg = ~np.isin(lab_w, list(border))
    cut_sheet_frame(fg)
    solid = ndimage.binary_opening(fg, structure=disk(2))
    lab, n = ndimage.label(solid)
    if n == 0:
        return fg
    sizes = ndimage.sum(solid, lab, range(1, n + 1))
    keep = lab == int(np.argmax(sizes)) + 1          # the building: the largest thick-walled piece
    c = max(3, round(w * closing_share))
    closed = ndimage.binary_closing(fg, structure=disk(c))
    labf, nf = ndimage.label(~closed)
    outer = set(labf[0, :]) | set(labf[-1, :]) | set(labf[:, 0]) | set(labf[:, -1]); outer.discard(0)
    added = 0
    for _ in range(4):                                 # enclosed areas that touch what is kept so far (rooms, porches, patios)
        near = ndimage.binary_dilation(keep, iterations=2)
        touch = set(np.unique(labf[near])) - outer - {0}
        if not touch:
            break
        region = np.isin(labf, list(touch))
        keep = keep | region | (closed & ndimage.binary_dilation(region, iterations=1))
        added += len(touch)
    print(f'   closing radius {c} px; {added} attached area(s) kept; removed {np.count_nonzero(fg & ~ndimage.binary_dilation(keep, iterations=1)) / np.count_nonzero(fg):.1%} of what was left after the paper went')
    return fg & ndimage.binary_dilation(keep, iterations=1)

def run(sheet, closing_share):
    a = np.array(sheet); h, w = a.shape[:2]
    fg = keep_plan_only(sheet, closing_share)
    ys, xs = np.where(fg); y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max(); m = 24
    y0, x0 = max(0, y0 - m), max(0, x0 - m); y1, x1 = min(h - 1, y1 + m), min(w - 1, x1 + m)
    a, fg = a[y0:y1 + 1, x0:x1 + 1], fg[y0:y1 + 1, x0:x1 + 1]
    alpha = np.clip(ndimage.gaussian_filter(fg.astype(float), sigma=tony.KNOCKOUT_SIGMA) * 255, 0, 255).astype(np.uint8)
    bright = a.mean(axis=2).astype(float); sat = a.max(axis=2).astype(int) - a.min(axis=2).astype(int)
    dens = ndimage.gaussian_filter(fg.astype(float), sigma=4.5)
    ghost = (bright >= 200) & (bright < tony.KNOCKOUT_WHITE) & (sat < 18) & (dens < 0.55)
    alpha = alpha.astype(float); alpha[ghost] *= 0.3; alpha = np.clip(alpha, 0, 255).astype(np.uint8)
    semi = (alpha > 0) & (alpha < 128) & (bright >= 200); alpha[semi] = 255
    return tony.flatten_plan(Image.fromarray(np.dstack([a, alpha]).astype(np.uint8), 'RGBA'))

if __name__ == '__main__':
    sheet = Image.open(sys.argv[1]).convert('RGB'); out = sys.argv[2]; share = float(sys.argv[3]) if len(sys.argv) > 3 else 0.004
    t = time.time(); plan = run(sheet, share)
    hist = plan.getchannel('A').histogram(); total = plan.width * plan.height
    print(f'{sys.argv[1].split("/")[-1]}: {sheet.width}x{sheet.height} in, {plan.width}x{plan.height} out, {sum(hist[:16]) / total:.1%} transparent, {time.time() - t:.1f}s')
    plan.save(out)
    dark = Image.new('RGBA', plan.size, (12, 12, 12, 255)); dark.alpha_composite(plan); dark = dark.convert('RGB'); dark.thumbnail((1500, 1500))
    dark.save(out.replace('.png', '-on-dark.jpg'), quality=90)
