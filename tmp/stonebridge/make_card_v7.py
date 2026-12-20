"""Card with the tool's backend drawer: house sized as a share of the card width, normal margins,
sky added above the house by mirroring the picture's own sky (no AI).
usage: make_card_v7.py <out.png> <size> <houseShare> <roofAt> <skyAddHeroPx> <planBottom> <titleTopShare> <fadeStart>"""
import base64, subprocess, sys, tempfile
from PIL import Image
sys.path.insert(0, '/home/node/.openclaw/workspace/concept-card'); sys.path.insert(0, '.')
import card_mockup
from extend_sky_mirror import extend_sky_mirror
out, size = sys.argv[1], int(sys.argv[2])
share, roof_at, sky_add, plan_bottom, title_top, fade_start = map(float, sys.argv[3:9])
HOUSE_L, HOUSE_R, ROOF_ROW = 419, 2507, 470
LOGO = '/home/node/.openclaw/workspace/concept-card/templates/logo.png'
unit = size / 1280
saved = (card_mockup.CARD_W, card_mockup.TITLE_SIZE, card_mockup.GLOW_BLUR, card_mockup.SHADOW_BLUR, card_mockup.SHADOW_SHIFT, card_mockup.FADE_START, card_mockup.PLAN_BOTTOM)
try:
    if size != card_mockup.CARD_W:
        card_mockup.CARD_W = size; card_mockup.TITLE_SIZE *= unit; card_mockup.GLOW_BLUR *= unit
        card_mockup.SHADOW_BLUR *= unit; card_mockup.SHADOW_SHIFT *= unit
    card_mockup.FADE_START, card_mockup.PLAN_BOTTOM = fade_start, plan_bottom
    hero = Image.open('hero_tool_extended.jpg').convert('RGB'); hw, hh = hero.size
    shift = (HOUSE_L + HOUSE_R) / 2 - hw / 2                    # the house sits right of the picture's middle
    trimmed = hero.crop((round(2 * shift), 0, hw, hh))
    tall = extend_sky_mirror(trimmed, 380, round(sky_add), blur=14, feather_px=240)
    s = share * size / (HOUSE_R - HOUSE_L)                      # picture pixels -> card pixels
    zoom = s * tall.size[0] / size
    with tempfile.TemporaryDirectory() as folder:
        hp = folder + '/hero.jpg'; tall.save(hp, quality=95)
        svg = card_mockup.build_svg(hp, ['js_cut_L1.png', 'js_cut_L2.png'], 'Stonebridge', 'pair', size, zoom, roof_at, LOGO, 0.44)
        old_y = (card_mockup.TITLE_TOP / 1280) * size + card_mockup.TITLE_SIZE * 0.70; new_y = title_top * size + card_mockup.TITLE_SIZE * 0.70
        assert f'y="{old_y:.1f}"' in svg, 'title line not found'
        svg = svg.replace(f'y="{old_y:.1f}"', f'y="{new_y:.1f}"')
        sp = folder + '/card.svg'; open(sp, 'w').write(svg)
        r = subprocess.run(['inkscape', sp, '--export-type=png', f'--export-filename={out}'], capture_output=True, text=True)
        if r.returncode != 0: raise SystemExit('Inkscape failed: ' + (r.stderr or r.stdout)[-300:])
finally:
    (card_mockup.CARD_W, card_mockup.TITLE_SIZE, card_mockup.GLOW_BLUR, card_mockup.SHADOW_BLUR, card_mockup.SHADOW_SHIFT, card_mockup.FADE_START, card_mockup.PLAN_BOTTOM) = saved
pc = lambda y: round(y / size * 100, 1)
print('%s %dx%d | house %.0f%% of the width | picture top at %.0f px | chimney top %s%% | roof %s%% | base %s%% | plans %.1f%%-%.1f%% | lawn between %.1f%%' % (
    out, size, size, share * 100, roof_at * size - (sky_add + ROOF_ROW) * s, pc(roof_at * size - (sky_add + ROOF_ROW) * s + (sky_add + 400) * s),
    pc(roof_at * size), pc(roof_at * size + 601 * s), plan_bottom * 100 - 30.1, plan_bottom * 100, plan_bottom * 100 - 30.1 - pc(roof_at * size + 601 * s)))
