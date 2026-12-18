# Extra check: rebuild every random sheet's result with the Python reference
# (same size settings as random_run_js.mjs) and compare the masks, the cut-out
# pixels, the crop box and the hole count with the JS port.
# The reference joins groups through the 4 neighbours when it keeps the largest
# piece, the JS port through all 8; both variants are reported.
import json
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

TEST = "/home/node/.openclaw/workspace/concept-card/rt-cutout-test"
sys.path.insert(0, TEST)
import pyref

ref = pyref.ref
DIR = f"{TEST}/random"
cases = json.load(open(f"{DIR}/cases.json"))
summary = {s["name"]: s for s in json.load(open(f"{DIR}/js_summary.json"))}
PARAMS = dict(thin_radius=3, bridge_gap=9, outer_margin=4, merge_radius=3, wall_reach=6)
original = ref.largest_component


def largest_component_8(mask):
    labels, count = ndimage.label(mask, structure=np.ones((3, 3)))
    if count == 0:
        return mask
    sizes = ndimage.sum(mask, labels, range(1, count + 1))
    return labels == (int(np.argmax(sizes)) + 1)


def load(path, shape):
    return np.frombuffer(open(path, "rb").read(), dtype=np.uint8).reshape(shape) > 0


all_ok = True
exact = 0
for c in cases:
    name, w, h = c["name"], c["width"], c["height"]
    js = summary[name]
    png = f"{DIR}/{name}.png"
    ref.largest_component = largest_component_8
    try:
        py8 = pyref.run_python(png, **PARAMS)
    finally:
        ref.largest_component = original
    py4 = pyref.run_python(png, **PARAMS)

    if "error" in py8:
        ok = not js["ok"]
        all_ok &= ok
        print(f"{name}: Python finds nothing ({py8['error']}); JS {'also errors' if not js['ok'] else 'FOUND a plan'} -> {'OK' if ok else 'MISMATCH'}")
        continue
    if not js["ok"]:
        all_ok = False
        print(f"{name}: MISMATCH: JS errors ({js['error']}) but Python finds a plan")
        continue

    shape = (h, w)
    js_solid, js_fp, js_rooms = load(f"{DIR}/{name}_js_solid.mask", shape), load(f"{DIR}/{name}_js_footprint.mask", shape), load(f"{DIR}/{name}_js_rooms.mask", shape)
    jw, jh = js["width"], js["height"]
    js_out = np.frombuffer(open(f"{DIR}/{name}_js_cutout.rgba", "rb").read(), dtype=np.uint8).reshape(jh, jw, 4)
    d_solid = int(np.count_nonzero(py8["solid"] ^ js_solid))
    d_rooms = int(np.count_nonzero(py8["rooms"] ^ js_rooms))
    d_fp8 = int(np.count_nonzero(py8["footprint"] ^ js_fp))
    d_fp4 = int(np.count_nonzero(py4["footprint"] ^ js_fp))
    same_crop = (js_out.shape == py8["cutout"].shape) and bool((js_out == py8["cutout"]).all())
    holes_ok = js["holes"] == py8["holes"]
    ok = d_solid == 0 and d_rooms == 0 and d_fp8 == 0 and same_crop and holes_ok and js["inputUntouched"] and js["masksSizeOk"]
    all_ok &= ok
    exact += ok
    print(f"{name}: solid diff {d_solid}, rooms diff {d_rooms}, footprint diff {d_fp8} (8-connected reference) / {d_fp4} (reference as written), "
          f"crop {jw}x{jh} vs {py8['width']}x{py8['height']}, cut-out pixels identical {same_crop}, holes JS {js['holes']} / Python {py8['holes']} -> {'OK' if ok else 'MISMATCH'}")
print(f"RANDOM SHEETS IDENTICAL TO THE 8-CONNECTED REFERENCE: {exact} of {len(cases)}; all checks passed: {all_ok}")
