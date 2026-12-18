# Debug helper: compare the intermediate masks written by debug_masks.mjs with
# the same steps in the Python reference (clear_sheet_frame, enclosed_region_labels).
# Usage: python3 debug_masks.py <sheet name>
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
arr = np.asarray(Image.open(f"{TEST}/sheets/{name}.png").convert("RGB"))
luminance = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
lines = luminance < 200
cleared = ref.clear_sheet_frame(lines)
labels = ref.enclosed_region_labels(lines)
print(f"{name}: Python line pixels {int(lines.sum())}, after frame clearing {int(cleared.sum())}, enclosed areas {len(np.unique(labels)) - 1}")

js_lines = np.frombuffer(open(f"{TEST}/out/{name}_js_lines.mask", "rb").read(), dtype=np.uint8).reshape(H, W) > 0
js_cleared = np.frombuffer(open(f"{TEST}/out/{name}_js_lines_cleared.mask", "rb").read(), dtype=np.uint8).reshape(H, W) > 0
js_labels = np.frombuffer(open(f"{TEST}/out/{name}_js_labels.i32", "rb").read(), dtype=np.int32).reshape(H, W)
print(f"{name}: JS line pixels {int(js_lines.sum())}, after frame clearing {int(js_cleared.sum())}, enclosed areas {len(np.unique(js_labels)) - 1}")
print("lines identical:", bool((lines == js_lines).all()), "differing:", int(np.count_nonzero(lines ^ js_lines)))
print("cleared lines identical:", bool((cleared == js_cleared).all()), "differing:", int(np.count_nonzero(cleared ^ js_cleared)))
print("enclosed (label > 0) identical:", bool(((labels > 0) == (js_labels > 0)).all()),
      "differing:", int(np.count_nonzero((labels > 0) ^ (js_labels > 0))))
# Same partition? Every Python label must correspond to exactly one JS label and the other way round.
py_ids, py_inv = np.unique(labels, return_inverse=True)
js_ids, js_inv = np.unique(js_labels, return_inverse=True)
pair = py_inv.astype(np.int64) * (len(js_ids) + 1) + js_inv.astype(np.int64)
same_partition = len(np.unique(pair)) == len(np.unique(labels)) and len(np.unique(pair)) == len(np.unique(js_labels))
print("labels split the image the same way:", same_partition)

# Where do the enclosed areas differ, if at all?
d = (labels > 0) ^ (js_labels > 0)
if d.any():
    ys, xs = np.nonzero(d)
    py_only = int(np.count_nonzero((labels > 0) & ~(js_labels > 0)))
    js_only = int(np.count_nonzero((js_labels > 0) & ~(labels > 0)))
    print(f"differences at x {xs.min()}-{xs.max()} y {ys.min()}-{ys.max()} python-only {py_only} js-only {js_only}")

# Save pictures of the cleared lines and the enclosed areas (white), cropped to the plan
for title, mask in (("py_cleared_lines", cleared), ("js_cleared_lines", js_cleared), ("py_enclosed", labels > 0), ("js_enclosed", js_labels > 0)):
    out = np.zeros((H, W), dtype=np.uint8)
    out[mask] = 255
    im = Image.fromarray(out)
    im.thumbnail((1400, 1400))
    im.save(f"{TEST}/out/{name}_{title}.png")
