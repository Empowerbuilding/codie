"""Draw the Stonebridge card with the Concept Card tool's own backend drawer
(concept-card/compose_server.compose -> card_mockup.build_svg -> Inkscape + Rockwell)."""
import base64, json, sys, tempfile, time
sys.path.insert(0, '/home/node/.openclaw/workspace/concept-card')
import card_mockup, compose_server

def data_url(path, mime):
    return f"data:{mime};base64," + base64.b64encode(open(path, 'rb').read()).decode()

request = {
    "hero": data_url('hero_mitch_tool_extended.jpg', 'image/jpeg'),
    "plans": [data_url('js_cut_L1.png', 'image/png'), data_url('js_cut_L2.png', 'image/png')],
    "title": "Stonebridge",
    "layout": "pair",
    "planWidth": 0.44,
    "zoom": 1.0,     # the page's default since 2026-12-18 (Michael: start at 1.0)
    "roofAt": 0.18,
}
out = sys.argv[1]
size = int(sys.argv[2])
if size != card_mockup.CARD_W:
    # Same rules, scaled to the bigger card (as the page's 2048 download does). Nothing on disk is changed.
    unit = size / card_mockup.CARD_W
    compose_server.CARD_W = size
    card_mockup.CARD_W = size
    card_mockup.TITLE_SIZE *= unit
    card_mockup.GLOW_BLUR *= unit
    card_mockup.SHADOW_BLUR *= unit
    card_mockup.SHADOW_SHIFT *= unit
t0 = time.time()
with tempfile.TemporaryDirectory() as folder:
    png = compose_server.compose(request, folder)
open(out, 'wb').write(png)
print(out, len(png), 'bytes', f'{time.time() - t0:.1f}s')
