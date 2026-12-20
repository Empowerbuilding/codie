"""Card with the tool's backend drawer from a sky-extended hero at zoom 1.0 (no trimming, no zoom).
usage: make_card_v5.py <hero> <out.png> <size> <roofAt> <planBottom> <titleTopShare> <fadeStart>"""
import base64, subprocess, sys, tempfile
from PIL import Image
sys.path.insert(0, '/home/node/.openclaw/workspace/concept-card')
import card_mockup
hero_path, out, size = sys.argv[1], sys.argv[2], int(sys.argv[3])
roof_at, plan_bottom, title_top, fade_start = map(float, sys.argv[4:8])
LOGO = '/home/node/.openclaw/workspace/concept-card/templates/logo.png'
unit = size / 1280
saved = (card_mockup.CARD_W, card_mockup.TITLE_SIZE, card_mockup.GLOW_BLUR, card_mockup.SHADOW_BLUR, card_mockup.SHADOW_SHIFT, card_mockup.FADE_START, card_mockup.PLAN_BOTTOM)
try:
    if size != card_mockup.CARD_W:
        card_mockup.CARD_W = size; card_mockup.TITLE_SIZE *= unit; card_mockup.GLOW_BLUR *= unit
        card_mockup.SHADOW_BLUR *= unit; card_mockup.SHADOW_SHIFT *= unit
    card_mockup.FADE_START, card_mockup.PLAN_BOTTOM = fade_start, plan_bottom
    with tempfile.TemporaryDirectory() as folder:
        svg = card_mockup.build_svg(hero_path, ['js_cut_L1.png', 'js_cut_L2.png'], 'Stonebridge', 'pair', size, 1.0, roof_at, LOGO, 0.44)
        sp = folder + '/card.svg'; open(sp, 'w').write(svg)
        r = subprocess.run(['inkscape', sp, '--export-type=png', f'--export-filename={out}'], capture_output=True, text=True)
        if r.returncode != 0: raise SystemExit('Inkscape failed: ' + (r.stderr or r.stdout)[-300:])
finally:
    (card_mockup.CARD_W, card_mockup.TITLE_SIZE, card_mockup.GLOW_BLUR, card_mockup.SHADOW_BLUR, card_mockup.SHADOW_SHIFT, card_mockup.FADE_START, card_mockup.PLAN_BOTTOM) = saved
h = Image.open(hero_path); hw, hh = h.size; s = size / hw           # zoom 1.0
rf = card_mockup.roof_line(hero_path); top = roof_at * size - rf * s
pc = lambda y: round(y / size * 100, 1)
print('%s %dx%d | picture %.0f px wide (zoom 1.0) | roof %s%% | house base %s%% | house %.0f%% of the width | plans %.1f%%-%.1f%%' % (
    out, size, size, hw * s, pc(top + rf * s), pc(top + (rf + 601) * s), 2088 * s / size * 100, plan_bottom * 100 - 30.1, plan_bottom * 100))
