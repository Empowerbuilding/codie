# Step 3 of the test: turn the raw JS output into viewable PNGs:
# the cut-out composited on a dark background, and the footprint mask.
import sys
import numpy as np
from PIL import Image

DIR = "/home/node/.openclaw/workspace/concept-card/rt-cutout-test"
W, H = 2700, 1800
prefix = sys.argv[1] if len(sys.argv) > 1 else "js"
meta_file = sys.argv[2] if len(sys.argv) > 2 else None

# The crop size is written by compare.py after it reads the JSON line from the JS run;
# default to the known v1 run so the script also works on its own.
import json, os
if meta_file and os.path.exists(meta_file):
    m = json.load(open(meta_file))
    ow, oh = m["width"], m["height"]
else:
    ow, oh = 1352, 1585

rgba = np.frombuffer(open(f"{DIR}/{prefix}_cutout.rgba", "rb").read(), dtype=np.uint8).reshape(oh, ow, 4)
cut = Image.fromarray(rgba, "RGBA")
dark = Image.new("RGBA", cut.size, (28, 28, 30, 255))
flat = Image.alpha_composite(dark, cut).convert("RGB")
flat.save(f"{DIR}/{prefix}_cutout_on_dark.png")
flat.thumbnail((1200, 1200))
flat.save(f"{DIR}/{prefix}_cutout_on_dark_small.jpg", quality=88)

mask = np.frombuffer(open(f"{DIR}/{prefix}_footprint.mask", "rb").read(), dtype=np.uint8).reshape(H, W)
out = np.zeros((H, W, 4), dtype=np.uint8)
out[mask > 0] = [255, 255, 255, 255]
Image.fromarray(out, "RGBA").convert("RGB").save(f"{DIR}/{prefix}_footprint_mask.png")
print("wrote", f"{prefix}_cutout_on_dark.png", cut.size, "and footprint mask", (W, H))
