# Extra check at 3600x2400: is the JS footprint identical to the scipy steps when the same ink threshold is used?
import sys
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, "/home/node/.openclaw/workspace/concept-card")
import extract_floorplan as ref
DIR = "/home/node/.openclaw/workspace/concept-card/rt-cutout-test"
W, H = 3600, 2400
arr = np.asarray(Image.open(f"{DIR}/sheet_3600x2400.png").convert("RGB"))
lum = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
for level in (246, 245):
    solid = ndimage.binary_opening(lum < level, structure=ref.disk(3))
    fp = ndimage.binary_fill_holes(ref.shrink(ref.grow(solid, 17), 17))
    labels, count = ndimage.label(fp)
    sizes = ndimage.sum(fp, labels, range(1, count + 1))
    fp = labels == (int(np.argmax(sizes)) + 1)
    rim = ref.grow(fp, 10)
    opaque = rim
    holes = int(np.count_nonzero(ndimage.binary_fill_holes(opaque) & ~opaque))
    np.save(f"{DIR}/py3600_footprint_{level}.npy", fp)
    print(f"ink < {level}: footprint pixels {int(fp.sum())}, enclosed spots {holes}")
js = np.frombuffer(open(f"{DIR}/js_footprint_3600.mask", "rb").read(), dtype=np.uint8).reshape(H, W) > 0
for level in (246, 245):
    fp = np.load(f"{DIR}/py3600_footprint_{level}.npy")
    print(f"JS footprint vs scipy (ink < {level}): differing pixels {int(np.count_nonzero(fp ^ js))}")
