# Debug helper: where exactly do the JS and Python footprints differ, and is
# it the connectivity of "keep the largest piece" (Python joins groups through
# the 4 neighbours, the JS port through all 8)?
# Usage: python3 diff_blobs.py <sheet name>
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
name = sys.argv[1]
sheet = json.load(open(f"{TEST}/sheets/{name}.json"))
W, H = sheet["width"], sheet["height"]
js = pyref.load_js(name, W, H)
params = dict(thin_radius=2, bridge_gap=13, outer_margin=8, merge_radius=6, wall_reach=12)

py4 = pyref.run_python(f"{TEST}/sheets/{name}.png", **params)


def describe(a, b, label):
    js_only = a & ~b
    py_only = b & ~a
    print(f"{label}: JS-only {int(js_only.sum())} px, Python-only {int(py_only.sum())} px")
    for title, m in (("JS-only", js_only), ("Python-only", py_only)):
        blobs, n = ndimage.label(m, structure=np.ones((3, 3)))
        if n == 0:
            continue
        sizes = ndimage.sum(m, blobs, range(1, n + 1)).astype(int)
        print(f"   {title}: {n} blobs, sizes {sorted(sizes.tolist(), reverse=True)[:12]}")
        # Is each blob 4-connected or only 8-connected to the rest of its own mask?
        whole = a if title == "JS-only" else b
        for blob_id in np.argsort(-sizes)[:5] + 1:
            dil = ndimage.binary_dilation(blobs == blob_id, structure=np.ones((3, 3)))
            ring4 = ndimage.binary_dilation(blobs == blob_id, structure=ndimage.generate_binary_structure(2, 1))
            touch4 = int(np.count_nonzero(ring4 & whole & ~(blobs == blob_id)))
            touch8 = int(np.count_nonzero(dil & whole & ~(blobs == blob_id)))
            ys, xs = np.nonzero(blobs == blob_id)
            print(f"      blob size {int(sizes[blob_id - 1])} at x {xs.min()}-{xs.max()} y {ys.min()}-{ys.max()}: "
                  f"touches its own mask through 4-neighbours {touch4 > 0}, through 8-neighbours {touch8 > 0}")


describe(js["footprint"], py4["footprint"], "Python with 4-connected largest piece")

# Same run with the Python reference joining groups through all 8 neighbours, like the JS port
original = ref.largest_component


def largest_component_8(mask):
    labels, count = ndimage.label(mask, structure=np.ones((3, 3)))
    if count == 0:
        return mask
    sizes = ndimage.sum(mask, labels, range(1, count + 1))
    return labels == (int(np.argmax(sizes)) + 1)


ref.largest_component = largest_component_8
try:
    py8 = pyref.run_python(f"{TEST}/sheets/{name}.png", **params)
finally:
    ref.largest_component = original
d = int(np.count_nonzero(js["footprint"] ^ py8["footprint"]))
print(f"Python with 8-connected largest piece: footprint differs {d} px, crop {py8['width']}x{py8['height']} vs JS {js['width']}x{js['height']}")
if d:
    describe(js["footprint"], py8["footprint"], "Python with 8-connected largest piece")
