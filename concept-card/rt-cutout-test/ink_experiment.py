# Experiment: is the ink threshold the reason the JS and Python results differ?
# The JS port measures the paper colour and uses min(paper - 9, 246) as the ink
# threshold; the Python reference always uses 246. On these sheets the paper
# measures 254, so the JS port uses 245. This runs the Python reference with
# the JS threshold (a copy of the reference with the constant replaced; the
# original file is not touched) and compares with the JS masks.
# Usage: python3 ink_experiment.py <sheet name>
import contextlib
import io
import json
import os
import sys
import types

import numpy as np
from PIL import Image

TEST = "/home/node/.openclaw/workspace/concept-card/rt-cutout-test"
REF = "/home/node/.openclaw/workspace/concept-card/extract_floorplan.py"
sys.path.insert(0, TEST)
import pyref

name = sys.argv[1]
level = int(sys.argv[2]) if len(sys.argv) > 2 else 245
sheet = json.load(open(f"{TEST}/sheets/{name}.json"))
W, H = sheet["width"], sheet["height"]
js = pyref.load_js(name, W, H)

source = open(REF).read().replace("ink = luminance < 246", f"ink = luminance < {level}")
assert f"ink = luminance < {level}" in source
mod = types.ModuleType("extract_floorplan_patched")
mod.__dict__["__file__"] = REF
exec(compile(source, "extract_floorplan_patched", "exec"), mod.__dict__)

masks = {}


def capture(pil_image, path, max_side=1200, background=(26, 26, 30)):
    step = os.path.basename(path)
    if step.startswith(("2_", "3_", "3b_")):
        masks[step] = np.asarray(pil_image.convert("RGBA"))[:, :, 3] > 0


mod.save_preview = capture
out_png = f"{TEST}/out/py_cutout_tmp.png"
with contextlib.redirect_stdout(io.StringIO()):
    mod.extract_floorplan_from_image(f"{TEST}/sheets/{name}.png", out_png, debug_dir="capture",
                                     thin_radius=2, bridge_gap=13, outer_margin=8, merge_radius=6, wall_reach=12)
cut = Image.open(out_png).convert("RGBA")
print(f"{name}: Python with ink < {level}: crop {cut.size[0]}x{cut.size[1]}  JS crop {js['width']}x{js['height']}")
for key, step in (("solid", "2_solid_shapes.jpg"), ("rooms", "3b_rooms_mask.jpg"), ("footprint", "3_footprint_mask.jpg")):
    m = masks[step]
    print(f"   {key:9s} IoU {pyref.iou(js[key], m):.5f}  differing pixels {int(np.count_nonzero(js[key] ^ m))}")
same = cut.size == (js["width"], js["height"]) and bool((np.asarray(cut) == js["cutout"]).all())
print("   cut-out pixels identical:", same)
