# Extra check: run the synthetic sheets (hollow_gen.py) through the JS port
# and the Python reference and compare. Also checks the known answers:
# hollow rooms next to the house are kept, far-away boxes and the sheet frame
# are not, faint lines do not seal a room.
import contextlib
import io
import json
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

TEST = "/home/node/.openclaw/workspace/concept-card/rt-cutout-test"
sys.path.insert(0, TEST)
import pyref

ref = pyref.ref
names = json.load(open(f"{TEST}/sheets/synthetic_cases.json"))
W, H = 600, 400
# Same size settings for both: the JS defaults for a 600 px wide sheet (scale 0.25)
PARAMS = dict(thin_radius=1, bridge_gap=6, outer_margin=4, merge_radius=3, wall_reach=6)

original = ref.largest_component


def largest_component_8(mask):
    """The JS port joins groups through all 8 neighbours; use the same rule for the exact comparison."""
    labels, count = ndimage.label(mask, structure=np.ones((3, 3)))
    if count == 0:
        return mask
    sizes = ndimage.sum(mask, labels, range(1, count + 1))
    return labels == (int(np.argmax(sizes)) + 1)


all_ok = True
for name in names:
    png = f"{TEST}/sheets/{name}.png"
    js = pyref.load_js(name, W, H)
    if "error" in js:
        py = pyref.run_python(png, **PARAMS)
        ok = "error" in py
        all_ok &= ok
        print(f"{name}: JS error: {js['error'][:40]}... | Python: {'also no floor plan' if ok else 'FOUND a floor plan'} -> {'OK' if ok else 'MISMATCH'}")
        continue
    py4 = pyref.run_python(png, **PARAMS)
    ref.largest_component = largest_component_8
    try:
        py8 = pyref.run_python(png, **PARAMS)
    finally:
        ref.largest_component = original
    fp = js["footprint"]

    def inside(x0, y0, x1, y1):
        """Fraction of the rectangle covered by the JS footprint."""
        part = fp[y0:y1 + 1, x0:x1 + 1]
        return part.mean()

    def rim_reaches(x0, y0, x1, y1):
        """Is any pixel of the rectangle opaque in the JS cut-out (placed on the sheet)?"""
        b = js["run"]["bbox"]
        full = np.zeros((H, W), dtype=bool)
        full[b["y"]:b["y"] + b["height"], b["x"]:b["x"] + b["width"]] = js["cutout"][:, :, 3] == 255
        return bool(full[y0:y1 + 1, x0:x1 + 1].any())

    checks = []
    if name == "synth_a":
        checks.append(("hollow rooms 2-4 kept", all(inside(x0, 152, x1, 228) > 0.98 if i != 3 else inside(x0, 232, x1, 328) > 0.98
                                                  for i, (x0, x1) in enumerate([(232, 328), (332, 418), (332, 418)]))))
        checks.append(("far-away hollow box not kept", not rim_reaches(30, 40, 80, 90)))
        checks.append(("far-away solid block not kept", not rim_reaches(60, 300, 80, 320)))
        checks.append(("sheet frame not kept (no opaque pixel on the frame rows/columns)",
                       not rim_reaches(10, 10, 589, 10) and not rim_reaches(10, 389, 589, 389) and not rim_reaches(10, 10, 10, 389) and not rim_reaches(589, 10, 589, 389)))
    if name == "synth_b":
        checks.append(("whole chain of hollow rooms kept", inside(142, 102, 318, 138) > 0.98))
    if name == "synth_c":
        checks.append(("2 px frame not kept", not rim_reaches(20, 20, 579, 21) and not rim_reaches(20, 378, 579, 379) and not rim_reaches(20, 20, 21, 379) and not rim_reaches(578, 20, 579, 379)))
        checks.append(("the filled room is kept", inside(252, 172, 348, 228) == 1.0))
    if name == "synth_d":
        checks.append(("no floor plan found", False))  # handled above: an error means nothing was found
    if name == "synth_e":
        checks.append(("faint outline does not add the room", inside(200, 130, 250, 150) == 0.0))
        checks.append(("the filled room is kept", inside(102, 102, 158, 158) == 1.0))
    if name == "synth_f":
        checks.append(("the filled room is kept", inside(252, 172, 348, 228) == 1.0))

    d8 = int(np.count_nonzero(js["footprint"] ^ py8["footprint"]))
    d4 = int(np.count_nonzero(js["footprint"] ^ py4["footprint"]))
    cut8 = (js["width"], js["height"]) == (py8["width"], py8["height"]) and bool((js["cutout"] == py8["cutout"]).all())
    ok = d8 == 0 and cut8 and all(c[1] for c in checks)
    all_ok &= ok
    print(f"{name}: JS {'found ' + str(js['width']) + 'x' + str(js['height']) if js['run'].get('width') else 'no floor plan'} | "
          f"footprint differs from Python: {d8} px (8-connected reference), {d4} px (reference as written, 4-connected) | "
          f"cut-out identical {cut8} | holes JS {js['holes']} Python {py8['holes']} -> {'OK' if ok else 'MISMATCH'}")
    for label, passed in checks:
        if not passed:
            print("   FAILED:", label)
print("ALL SYNTHETIC SHEETS OK:", all_ok)
