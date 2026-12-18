# Extra check: small synthetic sheets that exercise the thin-line room step
# with a known answer. Each sheet is saved as PNG and raw RGBA like the real
# sheets. The expected results are checked by hollow_compare.py.
#   A  hollow rooms next to one filled room, a sheet frame, far-away boxes
#   B  a chain of hollow rooms (needs all three growing rounds)
#   C  a 2 px sheet frame further from the edge
#   D  only a thin-line box, nothing solid (no floor plan can be found)
#   E  a "room" outlined by a faint line (lighter than the line threshold)
#   F  a filled room only, as a control (the result grows by the wall reach)
import json
import random

from PIL import Image, ImageDraw

DIR = "/home/node/.openclaw/workspace/concept-card/rt-cutout-test/sheets"
W, H = 600, 400
cases = {}


def save(name, im):
    rgba = im.convert("RGBA")
    rgba.save(f"{DIR}/{name}.png")
    with open(f"{DIR}/{name}.rgba", "wb") as fh:
        fh.write(rgba.tobytes())
    json.dump({"width": W, "height": H, "source": "synthetic"}, open(f"{DIR}/{name}.json", "w"))
    cases[name] = True


def box(d, x0, y0, x1, y1, colour=(0, 0, 0), width=1):
    d.rectangle([x0, y0, x1, y1], outline=colour, width=width)


def frame(d, inset, colour=(0, 0, 0), width=1):
    box(d, inset, inset, W - 1 - inset, H - 1 - inset, colour, width)


def noise_lines(d, seed):
    rnd = random.Random(seed)
    for _ in range(40):  # text-like strokes, too short to enclose anything
        x, y = rnd.randint(20, W - 40), rnd.randint(20, H - 20)
        d.line([x, y, x + rnd.randint(3, 14), y], fill=(0, 0, 0), width=1)


# A: one filled room (light grey fill, black outline) and three hollow rooms
# sharing its walls; a frame 10 px from the edge; two unrelated boxes far away.
im = Image.new("RGB", (W, H), (255, 255, 255))
d = ImageDraw.Draw(im)
frame(d, 10)
d.rectangle([150, 150, 230, 230], fill=(225, 225, 225), outline=(0, 0, 0), width=2)
box(d, 230, 150, 330, 230)   # hollow room 2
box(d, 330, 150, 420, 230)   # hollow room 3
box(d, 330, 230, 420, 330)   # hollow room 4
box(d, 30, 40, 80, 90)       # unrelated hollow box (far away)
d.rectangle([60, 300, 80, 320], fill=(0, 0, 0))  # unrelated solid block (far away)
noise_lines(d, 1)
save("synth_a", im)

# B: a chain: filled room, then three hollow rooms, each only next to the previous one
im = Image.new("RGB", (W, H), (255, 255, 255))
d = ImageDraw.Draw(im)
d.rectangle([100, 100, 140, 140], fill=(200, 200, 200), outline=(0, 0, 0), width=2)
box(d, 140, 100, 200, 140)
box(d, 200, 100, 260, 140)
box(d, 260, 100, 320, 140)
save("synth_b", im)

# C: a 2 px frame 20 px from the edge around a single filled room. (A frame
# thicker than the "ignore lines thinner than" setting is a solid shape and
# fills the page; on real sheets the frame is a hairline, as here.)
im = Image.new("RGB", (W, H), (255, 255, 255))
d = ImageDraw.Draw(im)
frame(d, 20, width=2)
d.rectangle([250, 170, 350, 230], fill=(210, 210, 210), outline=(0, 0, 0), width=2)
save("synth_c", im)

# D: only a hollow box drawn with thin lines, nothing solid at all. Rooms are
# added next to a solid shape, so with no solid shape there is nothing to
# start from and no floor plan is found (the Python reference does the same).
im = Image.new("RGB", (W, H), (255, 255, 255))
d = ImageDraw.Draw(im)
box(d, 100, 100, 300, 300)
save("synth_d", im)

# E: a filled room next to a "room" outlined by a faint line (grey 230)
im = Image.new("RGB", (W, H), (255, 255, 255))
d = ImageDraw.Draw(im)
d.rectangle([100, 100, 160, 160], fill=(200, 200, 200), outline=(0, 0, 0), width=2)
box(d, 160, 100, 260, 160, colour=(230, 230, 230))
save("synth_e", im)

# F: control, a single filled room and nothing else
im = Image.new("RGB", (W, H), (255, 255, 255))
d = ImageDraw.Draw(im)
d.rectangle([250, 170, 350, 230], fill=(210, 210, 210), outline=(0, 0, 0), width=2)
save("synth_f", im)

json.dump(sorted(cases), open(f"{DIR}/synthetic_cases.json", "w"))
print("wrote", len(cases), "synthetic sheets")
