"""Concept card via the tool's backend drawer, with the house sized as a share of the card width.
usage: make_card_v3.py <hero> <out.png> <size> <houseWidthShare> <roofAt> <fadeStart> [planWidth]
The house picture is first trimmed so the house sits in the middle of the picture (the drawer centres the picture)."""
import base64, sys, tempfile, time
from PIL import Image
sys.path.insert(0, '/home/node/.openclaw/workspace/concept-card')
import card_mockup, compose_server
hero_path, out, size = sys.argv[1], sys.argv[2], int(sys.argv[3])
share, roof_at, fade_start = float(sys.argv[4]), float(sys.argv[5]), float(sys.argv[6])
plan_width = float(sys.argv[7]) if len(sys.argv) > 7 else 0.44
# measured on the three-quarter render: house columns and roof row in the square hero picture
HOUSE_L, HOUSE_R, ROOF_ROW = 419, 2507, 470
hero = Image.open(hero_path).convert('RGB')
hw, hh = hero.size
shift = (HOUSE_L + HOUSE_R) / 2 - hw / 2          # how far right of the middle the house sits
crop_l = max(0, round(2 * shift)); crop_r = min(hw, round(hw + 2 * shift))
trimmed = hero.crop((crop_l, 0, crop_r, hh))
with tempfile.TemporaryDirectory() as folder:
    tmp = folder + '/hero.jpg'; trimmed.save(tmp, quality=95)
    tw = trimmed.size[0]
    s = share * size / (HOUSE_R - HOUSE_L)        # picture pixels -> card pixels
    zoom = s * tw / size
    unit = size / 1280
    if size != card_mockup.CARD_W:                 # same rules on the bigger card, nothing on disk changed
        compose_server.CARD_W = size; card_mockup.CARD_W = size
        card_mockup.TITLE_SIZE *= unit; card_mockup.GLOW_BLUR *= unit
        card_mockup.SHADOW_BLUR *= unit; card_mockup.SHADOW_SHIFT *= unit
    card_mockup.FADE_START = fade_start
    req = {"hero": "data:image/jpeg;base64," + base64.b64encode(open(tmp, 'rb').read()).decode(),
           "plans": ["data:image/png;base64," + base64.b64encode(open(p, 'rb').read()).decode() for p in ('js_cut_L1.png', 'js_cut_L2.png')],
           "title": "Stonebridge", "layout": "pair", "planWidth": plan_width, "zoom": zoom, "roofAt": roof_at}
    png = compose_server.compose(req, folder)
open(out, 'wb').write(png)
top = roof_at * size - ROOF_ROW * s
print('%s %dx%d: house %.0f%% of the width, roof %.1f%%, base %.1f%%, chimney top %.1f%%, join %.1f%%' % (
    out, size, size, share * 100, (top + ROOF_ROW * s) / size * 100, (top + 1071 * s) / size * 100,
    (top + 400 * s) / size * 100, (top + 1536 * s) / size * 100))
