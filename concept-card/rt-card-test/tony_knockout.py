# Tony's knockout + flatten_plan, typed over from his message of 2026-12-21 (he said it is
# scripts/make_concept_card.py in Empowerbuilding/claw-workspace at bb2f603; the repo was not reachable here).
import numpy as np
from scipy import ndimage
from PIL import Image

KNOCKOUT_WHITE = 244
KNOCKOUT_SIGMA = 2.0


def knockout(fp_rgb):
    a = np.array(fp_rgb)
    white = (a[..., 0] >= KNOCKOUT_WHITE) & (a[..., 1] >= KNOCKOUT_WHITE) & (a[..., 2] >= KNOCKOUT_WHITE)
    lbl_w, _ = ndimage.label(white)
    border = set(lbl_w[0, :]) | set(lbl_w[-1, :]) | set(lbl_w[:, 0]) | set(lbl_w[:, -1])
    border.discard(0)
    bg = np.isin(lbl_w, list(border))
    fg_init = ~bg
    lbl_f0, nf = ndimage.label(fg_init)
    if nf:
        sizes0 = ndimage.sum(fg_init, lbl_f0, range(1, nf + 1))
        big0 = int(np.argmax(sizes0)) + 1
        objs0 = ndimage.find_objects(lbl_f0)
        sb = objs0[big0 - 1]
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
            main_boxes = []
            for i in range(1, n + 1):
                if sizes[i - 1] >= 40000:
                    slm = objs[i - 1]
                    main_boxes.append((slm[0].start, slm[0].stop, slm[1].start, slm[1].stop))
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
    fg_f = ndimage.gaussian_filter(fg.astype(float), sigma=KNOCKOUT_SIGMA)
    alpha = np.clip(fg_f * 255, 0, 255).astype(np.uint8)
    bright = a.mean(axis=2).astype(float)
    sat = a.max(axis=2).astype(int) - a.min(axis=2).astype(int)
    dens = ndimage.gaussian_filter(fg.astype(float), sigma=4.5)
    ghost_band = (bright >= 200) & (bright < KNOCKOUT_WHITE) & (sat < 18) & (dens < 0.55)
    alpha = alpha.astype(float)
    alpha[ghost_band] *= 0.3
    alpha = np.clip(alpha, 0, 255).astype(np.uint8)
    semi = (alpha > 0) & (alpha < 128) & (bright >= 200)
    alpha[semi] = 255
    return Image.fromarray(np.dstack([a, alpha]).astype(np.uint8), "RGBA")


def flatten_plan(img):
    a = np.array(img.split()[3])
    m = ndimage.binary_dilation(a > 0, iterations=2)
    backing = Image.new("RGBA", img.size, (255, 255, 255, 255))
    backing.putalpha(Image.fromarray((m * 255).astype(np.uint8)))
    return Image.alpha_composite(backing, img)
