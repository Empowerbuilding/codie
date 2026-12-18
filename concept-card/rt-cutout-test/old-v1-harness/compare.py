# Steps 4 and 5 of the test: run the Python reference on the same sheet and
# compare it with the JS port (footprint overlap = IoU, enclosed spots, crop sizes).
import io
import json
import os
import sys
import contextlib

import numpy as np
from PIL import Image
from scipy import ndimage

sys.path.insert(0, "/home/node/.openclaw/workspace/concept-card")
import extract_floorplan as ref

DIR = "/home/node/.openclaw/workspace/concept-card/rt-cutout-test"
SHEET = f"{DIR}/sheet_2700x1800.png"
W, H = 2700, 1800

js = json.load(open(f"{DIR}/js_run.json"))
js_mask = np.frombuffer(open(f"{DIR}/js_footprint.mask", "rb").read(), dtype=np.uint8).reshape(H, W) > 0


def run_reference(label, **kwargs):
    """Run the Python reference with debug previews in its own folder; return the IoU with the JS mask."""
    debug = f"{DIR}/python-{label}"
    os.makedirs(debug, exist_ok=True)
    out_png = f"{debug}/python_cutout.png"
    log = io.StringIO()
    with contextlib.redirect_stdout(log):
        ref.extract_floorplan_from_image(SHEET, out_png, debug_dir=debug, **kwargs)
    report = log.getvalue()

    # IoU on the reference's own footprint preview (a 1200 px wide JPG), as the task describes
    preview = np.asarray(Image.open(f"{debug}/3_footprint_mask.jpg").convert("L")) >= 128
    js_small = np.asarray(
        Image.fromarray((js_mask * 255).astype(np.uint8)).resize((preview.shape[1], preview.shape[0]), Image.BOX)
    ) >= 128
    inter = np.count_nonzero(preview & js_small)
    union = np.count_nonzero(preview | js_small)
    iou_preview = inter / union

    # IoU at full resolution against a footprint rebuilt here with the same scipy calls
    arr = np.asarray(Image.open(SHEET).convert("RGB"))
    lum = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
    ink = lum < 246
    tr, bg, om = kwargs.get("thin_radius", 4), kwargs.get("bridge_gap", 25), kwargs.get("outer_margin", 15)
    solid = ndimage.binary_opening(ink, structure=ref.disk(tr))
    full = ref.shrink(ref.grow(solid, bg), bg)
    full = ndimage.binary_fill_holes(full)
    labels, count = ndimage.label(full)
    sizes = ndimage.sum(full, labels, range(1, count + 1))
    full = labels == (int(np.argmax(sizes)) + 1)
    inter2 = np.count_nonzero(full & js_mask)
    union2 = np.count_nonzero(full | js_mask)
    iou_full = inter2 / union2

    py_out = Image.open(out_png)
    py_w, py_h = py_out.size
    js_w, js_h = js["width"], js["height"]
    aspect_py, aspect_js = py_w / py_h, js_w / js_h
    qa = [line for line in report.splitlines() if line.startswith("QA:")]
    print(f"--- Python reference: {label} {kwargs}")
    print("   ", qa[0] if qa else report)
    print(f"    Python crop: {py_w}x{py_h}  JS crop: {js_w}x{js_h}")
    print(f"    aspect Python {aspect_py:.4f}  JS {aspect_js:.4f}  difference {(aspect_js / aspect_py - 1) * 100:+.2f}%")
    print(f"    IoU (Python preview 1200px vs JS mask downscaled): {iou_preview:.4f}   [target >= 0.97]")
    print(f"    IoU (full resolution, same scipy steps):            {iou_full:.6f}")
    print(f"    pixels that differ at full resolution: {np.count_nonzero(full ^ js_mask)} of {full.size}")
    return iou_preview, iou_full


print("JS result:", js["stats"])
print(f"JS crop: {js['width']}x{js['height']}, bbox {js['bbox']}")
a = run_reference("default")
b = run_reference("matched", thin_radius=2, bridge_gap=13, outer_margin=8)
print()
print("PASS IoU default >= 0.97:", a[0] >= 0.97)
print("PASS IoU matched >= 0.97:", b[0] >= 0.97)
print("PASS JS enclosed spots == 0:", js["stats"]["holes"] == 0)
