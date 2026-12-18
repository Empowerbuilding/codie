# Extra check: random sheets to prove the JS distance transform matches scipy
# pixel for pixel. Shapes keep a clear margin from the border so the comparison
# is not affected by the one deliberate difference (how the image edge is treated).
import json, random
from PIL import Image, ImageDraw

random.seed(7)
DIR = "/home/node/.openclaw/workspace/concept-card/rt-cutout-test/random"
cases = []
for n in range(12):
    w, h = 400, 300
    rgba = Image.new("RGBA", (w, h), (255, 255, 255, 255))
    d = ImageDraw.Draw(rgba)
    margin = 20
    for _ in range(60):
        x0 = random.randint(margin, w - margin - 5); y0 = random.randint(margin, h - margin - 5)
        x1 = min(x0 + random.randint(1, 150), w - margin); y1 = min(y0 + random.randint(1, 120), h - margin)
        kind = random.choice(["rect", "ellipse", "line", "rect", "rect"])
        shade = random.choice([0, 0, 40, 120, 180, 220, 240, 245, 246, 250])
        alpha = random.choice([255, 255, 255, 255, 0])  # a few shapes fully transparent
        colour = (shade, shade, shade, alpha)
        if kind == "rect":
            d.rectangle([x0, y0, x1, y1], fill=colour if random.random() < 0.6 else None, outline=colour, width=random.randint(1, 6))
        elif kind == "ellipse":
            d.ellipse([x0, y0, x1, y1], fill=colour, outline=colour)
        else:
            d.line([x0, y0, x1, y1], fill=colour, width=random.randint(1, 4))
    if n % 3 == 0:
        # one big blob so there is a clear "largest component"
        d.rectangle([60, 60, 260, 220], fill=(200, 200, 200, 255), outline=(0, 0, 0, 255), width=8)
    if n % 4 == 3:
        # a sheet with no floor plan at all: only thin lines
        rgba = Image.new("RGBA", (w, h), (255, 255, 255, 255))
        d = ImageDraw.Draw(rgba)
        for i in range(30):
            d.line([random.randint(30, 370), random.randint(30, 270), random.randint(30, 370), random.randint(30, 270)], fill=(0, 0, 0, 255), width=1)
    name = f"case{n:02d}"
    rgba.save(f"{DIR}/{name}.png")
    with open(f"{DIR}/{name}.rgba", "wb") as fh:
        fh.write(rgba.tobytes())
    cases.append({"name": name, "width": w, "height": h})
json.dump(cases, open(f"{DIR}/cases.json", "w"))
print("wrote", len(cases), "random sheets")
