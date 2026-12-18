# Extra check: where exactly do the JS and Python footprints differ, and why?
import sys
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, "/home/node/.openclaw/workspace/concept-card")
import extract_floorplan as ref

DIR = "/home/node/.openclaw/workspace/concept-card/rt-cutout-test"
W, H = 2700, 1800
js_mask = np.frombuffer(open(f"{DIR}/js_footprint.mask", "rb").read(), dtype=np.uint8).reshape(H, W) > 0
js_solid = np.frombuffer(open(f"{DIR}/js_solid.mask", "rb").read(), dtype=np.uint8).reshape(H, W) > 0
arr = np.asarray(Image.open(f"{DIR}/sheet_2700x1800.png").convert("RGB"))
lum = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]

for ink_level, conn in [(246, 4), (245, 4), (245, 8)]:
    ink = lum < ink_level
    solid = ndimage.binary_opening(ink, structure=ref.disk(2))
    fp = ref.shrink(ref.grow(solid, 13), 13)
    fp = ndimage.binary_fill_holes(fp)
    st = ndimage.generate_binary_structure(2, conn)
    labels, count = ndimage.label(fp, structure=st)
    sizes = ndimage.sum(fp, labels, range(1, count + 1))
    fp = labels == (int(np.argmax(sizes)) + 1)
    d_sol = np.count_nonzero(solid ^ js_solid)
    d_fp = np.count_nonzero(fp ^ js_mask)
    print(f"ink<{ink_level} label {conn}-conn: solid differs {d_sol}px, footprint differs {d_fp}px, components {count}, largest sizes {sorted(sizes.astype(int))[-3:]}")

# Check whether any ink touches the image border (where scipy and the JS port treat the edge differently)
ink = lum < 245
print("ink pixels within 3px of the border:", int(np.count_nonzero(ndimage.binary_erosion(np.pad(ink, 3, constant_values=False)[3:-3, 3:-3] | 0) * 0) + np.count_nonzero(ink[:3, :]) + np.count_nonzero(ink[-3:, :]) + np.count_nonzero(ink[:, :3]) + np.count_nonzero(ink[:, -3:])))
