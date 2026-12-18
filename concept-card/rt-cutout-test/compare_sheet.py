# Steps 3-5 of the test: run the Python reference on the same sheet and
# compare it with the JS port (footprint and rooms overlap = IoU, enclosed
# spots, crop sizes, cut-out pixels). Also writes the viewable result images.
# Usage: python3 compare_sheet.py <sheet name> [overrides as JSON for both]
import json
import os
import sys

import numpy as np
from PIL import Image

TEST = "/home/node/.openclaw/workspace/concept-card/rt-cutout-test"
sys.path.insert(0, TEST)
import pyref

name = sys.argv[1]
overrides = json.loads(sys.argv[2]) if len(sys.argv) > 2 else {}
sheet = json.load(open(f"{TEST}/sheets/{name}.json"))
W, H = sheet["width"], sheet["height"]
py_params = {k: v for k, v in overrides.items()}

js = pyref.load_js(name, W, H)
py = pyref.run_python(f"{TEST}/sheets/{name}.png", **py_params)

# IoU at full resolution
iou_fp = pyref.iou(js["footprint"], py["footprint"])
iou_rooms = pyref.iou(js["rooms"], py["rooms"])
iou_solid = pyref.iou(js["solid"], py["solid"])

# IoU the way the first build measured it: the Python debug preview (1200 px JPG)
# against the JS mask downscaled to the same size
os.makedirs(f"{TEST}/py", exist_ok=True)
debug = f"{TEST}/py/{name}"
os.makedirs(debug, exist_ok=True)
with open(os.devnull, "w") as devnull, open("/dev/null", "w") as _:
    import contextlib
    with contextlib.redirect_stdout(devnull):
        pyref.ref.extract_floorplan_from_image(f"{TEST}/sheets/{name}.png", f"{debug}/python_cutout.png", debug_dir=debug, **py_params)
preview = np.asarray(Image.open(f"{debug}/3_footprint_mask.jpg").convert("L")) >= 128
js_small = np.asarray(Image.fromarray((js["footprint"] * 255).astype(np.uint8)).resize((preview.shape[1], preview.shape[0]), Image.BOX)) >= 128
iou_preview = pyref.iou(preview, js_small)

jw, jh, pw, ph = js["width"], js["height"], py["width"], py["height"]
d_fp = int(np.count_nonzero(js["footprint"] ^ py["footprint"]))
d_rooms = int(np.count_nonzero(js["rooms"] ^ py["rooms"]))
d_solid = int(np.count_nonzero(js["solid"] ^ py["solid"]))
same_size = (jw, jh) == (pw, ph)
same_pixels = same_size and bool((js["cutout"] == py["cutout"]).all())
diff_pixels = 0 if not same_size else int(np.count_nonzero((js["cutout"] != py["cutout"]).any(axis=2)))

# Is the whole house there? Compare against the Python crop size stated in the task (full-size run).
print(f"=== {name}  overrides {py_params}")
print(f"JS stats: {json.dumps(js['run']['stats'])}")
print(f"JS time: {js['run']['timeMs']} ms")
print(py["log"].strip().replace("\n", " | "))
print(f"footprint IoU (full resolution):      {iou_fp:.5f}   [target >= 0.97]")
print(f"footprint IoU (1200px preview):       {iou_preview:.5f}")
print(f"rooms IoU:                            {iou_rooms:.5f}")
print(f"solid IoU:                            {iou_solid:.5f}")
print(f"differing pixels: solid {d_solid}, rooms {d_rooms}, footprint {d_fp} of {W * H}")
print(f"enclosed spots: JS {js['holes']} / Python {py['holes']}   [target 0]")
print(f"crop: JS {jw}x{jh} / Python {pw}x{ph}   width {100 * (jw / pw - 1):+.2f}%  height {100 * (jh / ph - 1):+.2f}%   [target within 3%]")
print(f"cut-out pixels identical: {same_pixels} (differing pixels {diff_pixels})")

ok = bool(iou_fp >= 0.97 and js["holes"] == 0 and abs(jw / pw - 1) <= 0.03 and abs(jh / ph - 1) <= 0.03)
print("PASS" if ok else "FAIL", name)

# Result images for viewing
dark = pyref.on_dark(js["cutout"], f"{TEST}/out/{name}_js_cutout_on_dark.png", max_side=2700, jpg=False)
pyref.on_dark(js["cutout"], f"{TEST}/out/{name}_js_cutout_on_dark_small.jpg")
pyref.on_dark(py["cutout"], f"{TEST}/out/{name}_py_cutout_on_dark.png", max_side=2700, jpg=False)
pyref.on_dark(py["cutout"], f"{TEST}/out/{name}_py_cutout_on_dark_small.jpg")

# Difference picture: grey = both, red = JS only, blue = Python only, over a faded page
page = np.asarray(Image.open(f"{TEST}/sheets/{name}.png").convert("L")).astype(np.float32)
page = (255 - (255 - page) * 0.15).astype(np.uint8)
diff = np.stack([page] * 3, axis=2)
diff[js["footprint"] & ~py["footprint"]] = [220, 30, 30]
diff[~js["footprint"] & py["footprint"]] = [30, 60, 220]
Image.fromarray(diff).save(f"{TEST}/out/{name}_footprint_diff.png")

# Rooms masks side by side (Python left, JS right), cropped to the footprint area
ys, xs = np.nonzero(py["footprint"] | js["footprint"])
y0, y1, x0, x1 = max(0, ys.min() - 20), min(H, ys.max() + 21), max(0, xs.min() - 20), min(W, xs.max() + 21)
panels = []
for m in (py["rooms"], js["rooms"], py["footprint"], js["footprint"]):
    rgb = np.zeros((y1 - y0, x1 - x0, 3), dtype=np.uint8)
    rgb[m[y0:y1, x0:x1]] = [255, 255, 255]
    panels.append(rgb)
gap = np.full((y1 - y0, 8, 3), 90, dtype=np.uint8)
row1 = np.concatenate([panels[0], gap, panels[1]], axis=1)
row2 = np.concatenate([panels[2], gap, panels[3]], axis=1)
both = np.concatenate([row1, np.full((8, row1.shape[1], 3), 90, dtype=np.uint8), row2], axis=0)
side = Image.fromarray(both)
side.thumbnail((1600, 1600))
side.save(f"{TEST}/out/{name}_masks_python_left_js_right.jpg", quality=88)

json.dump({
    "name": name, "iou_footprint": iou_fp, "iou_preview": iou_preview, "iou_rooms": iou_rooms,
    "js_holes": js["holes"], "python_holes": py["holes"],
    "js_crop": [jw, jh], "python_crop": [pw, ph], "differing_pixels": {"solid": d_solid, "rooms": d_rooms, "footprint": d_fp},
    "cutout_identical": same_pixels, "pass": ok,
}, open(f"{TEST}/out/{name}_compare.json", "w"), indent=1)
