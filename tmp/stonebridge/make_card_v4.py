"""Concept card via the tool's backend drawer with the spacing chosen per call.
usage: make_card_v4.py <out.png> <size> <houseWidthShare> <roofAt> <planBottom> <titleTopShare> <fadeStart>
Same drawer as the worker (card_mockup.build_svg -> Inkscape + Rockwell); only numbers are passed in."""
import base64, subprocess, sys, tempfile, time
from PIL import Image
sys.path.insert(0, '/home/node/.openclaw/workspace/concept-card')
import card_mockup
out, size = sys.argv[1], int(sys.argv[2])
share, roof_at, plan_bottom, title_top, fade_start = map(float, sys.argv[3:8])
HERO, HOUSE_L, HOUSE_R, ROOF_ROW, BASE_ROW, CHIMNEY_ROW = 'hero_tool_extended.jpg', 419, 2507, 470, 1071, 400
LOGO = '/home/node/.openclaw/workspace/concept-card/templates/logo.png'
unit = size / 1280
saved = (card_mockup.CARD_W, card_mockup.TITLE_SIZE, card_mockup.GLOW_BLUR, card_mockup.SHADOW_BLUR, card_mockup.SHADOW_SHIFT, card_mockup.FADE_START, card_mockup.PLAN_BOTTOM)
try:
    if size != card_mockup.CARD_W:      # same rules on the bigger card; nothing on disk is changed
        card_mockup.CARD_W = size; card_mockup.TITLE_SIZE *= unit; card_mockup.GLOW_BLUR *= unit
        card_mockup.SHADOW_BLUR *= unit; card_mockup.SHADOW_SHIFT *= unit
    card_mockup.FADE_START, card_mockup.PLAN_BOTTOM = fade_start, plan_bottom
    hero = Image.open(HERO).convert('RGB'); hw, hh = hero.size
    shift = (HOUSE_L + HOUSE_R) / 2 - hw / 2                      # the house sits right of the picture's middle
    trimmed = hero.crop((round(2 * shift), 0, hw, hh)); tw = trimmed.size[0]
    s = share * size / (HOUSE_R - HOUSE_L)                        # picture pixels -> card pixels
    zoom = s * tw / size
    with tempfile.TemporaryDirectory() as folder:
        hp = folder + '/hero.jpg'; trimmed.save(hp, quality=95)
        svg = card_mockup.build_svg(hp, ['js_cut_L1.png', 'js_cut_L2.png'], 'Stonebridge', 'pair', size, zoom, roof_at, LOGO, 0.44)
        old_y = 0.035 * size + card_mockup.TITLE_SIZE               # the drawer's usual title line
        new_y = title_top * size + card_mockup.TITLE_SIZE * 0.70   # `title_top` = space above the capital letters
        assert f'y="{old_y:.1f}"' in svg, 'title line not found'
        svg = svg.replace(f'y="{old_y:.1f}"', f'y="{new_y:.1f}"')
        sp = folder + '/card.svg'; open(sp, 'w').write(svg)
        r = subprocess.run(['inkscape', sp, '--export-type=png', f'--export-filename={out}'], capture_output=True, text=True)
        if r.returncode != 0: raise SystemExit('Inkscape failed: ' + (r.stderr or r.stdout)[-300:])
finally:
    (card_mockup.CARD_W, card_mockup.TITLE_SIZE, card_mockup.GLOW_BLUR, card_mockup.SHADOW_BLUR, card_mockup.SHADOW_SHIFT, card_mockup.FADE_START, card_mockup.PLAN_BOTTOM) = saved
top = roof_at * size - ROOF_ROW * s
pc = lambda x: round(x / size * 100, 1)
print('%s %dx%d | title cap top %.1f%% | chimney top %s%% | roof %s%% | house base %s%% | plans %.1f%%-%.1f%% | lawn between house and plans %.1f%% | house %.0f%% of width' % (
    out, size, size, title_top * 100 + 0.0, pc(top + CHIMNEY_ROW * s), pc(top + ROOF_ROW * s), pc(top + BASE_ROW * s), plan_bottom * 100 - 30.1, plan_bottom * 100,
    plan_bottom * 100 - 30.1 - pc(top + BASE_ROW * s), share * 100))
