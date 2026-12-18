# Step 1 of the test: downscale the raw plan sheet to 2700x1800 and save it
# as PNG (for the Python reference) and as raw RGBA bytes (for the JS port).
from PIL import Image

SRC = "/home/node/.openclaw/workspace/media-out/concept-card-steps/step1_raw_page.png"
OUT = "/home/node/.openclaw/workspace/concept-card/rt-cutout-test"

im = Image.open(SRC).convert("RGB")
print("source:", im.size)
im = im.resize((2700, 1800), Image.LANCZOS)
im.save(f"{OUT}/sheet_2700x1800.png")
rgba = im.convert("RGBA")
with open(f"{OUT}/sheet_2700x1800.rgba", "wb") as fh:
    fh.write(rgba.tobytes())
raw = open(f"{OUT}/sheet_2700x1800.rgba", "rb").read()
print("resized:", im.size, "raw bytes:", len(raw), "expected:", 2700 * 1800 * 4)
# Is the paper white? (the JS port derives the ink threshold from the border)
border = list(rgba.crop((0, 0, 2700, 1)).getdata()) + list(rgba.crop((0, 1799, 2700, 1800)).getdata())
lum = sorted(0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2] for p in border)
print("border luminance min/median/max:", lum[0], lum[len(lum) // 2], lum[-1])
