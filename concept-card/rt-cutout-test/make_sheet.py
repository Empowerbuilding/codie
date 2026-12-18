# Step 1 of the test: downscale a plan sheet to 2700x1800 and save it as PNG
# (for the Python reference) and as raw RGBA bytes (for the JS port).
# Usage: python3 make_sheet.py <source image> <name> [width] [height]
import json
import sys

from PIL import Image

OUT = "/home/node/.openclaw/workspace/concept-card/rt-cutout-test/sheets"

source, name = sys.argv[1], sys.argv[2]
w = int(sys.argv[3]) if len(sys.argv) > 3 else 2700
h = int(sys.argv[4]) if len(sys.argv) > 4 else 1800

im = Image.open(source).convert("RGB")
size_in = im.size
im = im.resize((w, h), Image.LANCZOS)
im.save(f"{OUT}/{name}.png")
rgba = im.convert("RGBA")
with open(f"{OUT}/{name}.rgba", "wb") as fh:
    fh.write(rgba.tobytes())
json.dump({"width": w, "height": h, "source": source, "source_size": size_in}, open(f"{OUT}/{name}.json", "w"))
raw = open(f"{OUT}/{name}.rgba", "rb").read()
print(f"{name}: source {size_in[0]}x{size_in[1]} -> {w}x{h}, raw bytes {len(raw)} (expected {w * h * 4})")
