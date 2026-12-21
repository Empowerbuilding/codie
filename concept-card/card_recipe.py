#!/usr/bin/env python3
"""Draw a concept card in Inkscape from the card's own numbers (used by compose_server.py).

The Render Tool page works out where everything goes on the card
(src/lib/conceptCardLayout.js in the repo) and draws the preview with those
numbers. For the finished PNG the page hands the same numbers to the Inkscape
worker, and this file turns them into an SVG: the same layers in the same
places as the preview. Inkscape then draws it with the template's own filters,
the "Dark and Glow" filter around each floor plan and the drop shadow of the
title, which a browser canvas cannot copy.

Every number is in pixels on the reference card (1280 px wide). "size" says how
wide the PNG has to be; everything is drawn in proportion to it.

The request, as the page sends it (see renderJob in src/lib/conceptCardRender.js):
    {
      "hero": "<picture address>", "plans": ["<picture address>", ...], "title": "The Spur",
      "size": 1280,
      "card": {
        "cardSize": 1280,
        "house": {"x", "y", "width", "height", "skyTop"} or null,
        "fade": [{"at": 0.4, "opacity": 0}, ...],
        "glowBlur": 19, "glowStrength": 1,
        "plans": [{"x", "y", "width", "height"}, ...],
        "title": {"x", "align", "baseline", "fontSize", "outlineWidth", "shadow": {...}, "lines": ["The Spur"]},
        "logo": {"x", "y", "width", "height"} or null
      }
    }

The place of the title from left to right is "align" in "title": "left" (every
line starts at x), "center" (every line has its middle at x) or "right" (every
line ends at x). It becomes the text anchor of the <text> elements. A job
without "align" (from a page before v1.2.13.26) keeps the anchor "start", so
its title is drawn from x to the right, as before.
"""

import base64
import html
import os
import re
import subprocess

CARD_W = 1280  # the reference card; the page's numbers are pixels on this card
SKY_STRIP = 0.05  # the sky above the house picture is the top 5% of the picture, stretched
SKY_BLUR = 0.012  # blurred by this share of the card
TITLE_FONT = "Rockwell"  # the template's title font
# The SVG text anchor for each place of the title. Anything else, including a job without a place, starts the title at x.
TITLE_ANCHORS = {"left": "start", "center": "middle", "right": "end"}


def data_uri(path):
    with open(path, "rb") as handle:
        return "data:image/png;base64," + base64.b64encode(handle.read()).decode("ascii")


def image_size(path):
    """The width and height in pixels of a picture file."""
    from PIL import Image

    with Image.open(path) as picture:
        return picture.size


def number(value, default, lowest=None, highest=None):
    """A number from the request, kept within sensible bounds so that a wrong value cannot break the drawing."""
    try:
        result = float(value)
    except (TypeError, ValueError):
        return default
    if lowest is not None:
        result = max(lowest, result)
    if highest is not None:
        result = min(highest, result)
    return result


def box(value):
    """A box {x, y, width, height} from the request, in pixels."""
    return {name: number(value.get(name), 0) for name in ("x", "y", "width", "height")}


def glow_filter(blur, strength):
    """The template's "Dark and Glow" filter. The glow is the plan, blurred, and the template blends it in
    twice, which makes its soft edge reach further. "strength" is the opacity of that glow."""
    return f'''    <filter id="plan-glow" style="color-interpolation-filters:sRGB;" x="-25%" y="-25%" width="150%" height="150%">
      <feGaussianBlur stdDeviation="{blur:.4g}" result="blur"/>
      <feComponentTransfer in="blur" result="glow"><feFuncA type="linear" slope="{strength:.4g}"/></feComponentTransfer>
      <feComposite in="SourceGraphic" operator="atop" in2="glow" result="sharp-on-glow"/>
      <feComposite in="sharp-on-glow" operator="over" in2="SourceAlpha" result="with-edge"/>
      <feBlend in="with-edge" mode="normal" in2="glow"/>
    </filter>'''


def shadow_filter(shadow):
    """The template's "Drop Shadow" filter for the title: dark, soft, a little to the left and down."""
    color = str(shadow.get("color", "rgba(16, 17, 29, 0.79)"))
    parts = [float(part) for part in re.findall(r"[\d.]+", color)] or [16, 17, 29, 0.79]
    red, green, blue = parts[:3] if len(parts) >= 3 else (16, 17, 29)
    opacity = parts[3] if len(parts) >= 4 else 1
    return f'''    <filter id="title-shadow" style="color-interpolation-filters:sRGB;" x="-20%" y="-60%" width="140%" height="260%">
      <feFlood flood-opacity="{number(opacity, 0.79, 0, 1):.6f}" flood-color="rgb({int(red)},{int(green)},{int(blue)})" result="flood"/>
      <feComposite in="flood" in2="SourceGraphic" operator="in" result="shadow-shape"/>
      <feGaussianBlur in="shadow-shape" stdDeviation="{number(shadow.get('blur'), 18.1, 0, 400):.4g}" result="blur"/>
      <feOffset dx="{number(shadow.get('offsetX'), -7.6):.4g}" dy="{number(shadow.get('offsetY'), 7.6):.4g}" result="offset"/>
      <feComposite in="SourceGraphic" in2="offset" operator="over"/>
    </filter>'''


def sky_layer(house, hero_uri, hero_size, card):
    """The sky above the house picture, as the page draws it: the top of the picture stretched down over
    the gap above it and a little way over the picture itself, blurred, and thinned out over that overlap.
    Returns the definitions and the layer, both empty when no sky is needed.

    The picture is drawn stretched, so large that its top strip covers the place of the sky, and is cut to
    that strip. (A nested <svg> with its own viewBox would do the same in a browser, but Inkscape 1.2
    draws nothing of it.)"""
    sky_top = number(house.get("skyTop"), 0, 0)
    if sky_top <= 0:
        return "", ""
    hero_width, hero_height = hero_size
    overlap = min(sky_top, 0.06 * number(house.get("height"), 0))
    width = max(1.0, number(house.get("width"), 0))
    height = sky_top + overlap
    x = number(house.get("x"), 0)
    blur = SKY_BLUR * card
    margin = 3 * blur  # the blur is soft at its edges: the strip is drawn this much larger, so the soft edges fall outside
    strip_x, strip_y = x - margin, -margin  # where the stretched strip is drawn
    strip_width, strip_height = width + 2 * margin, height + 2 * margin
    return (
        f'''    <clipPath id="sky-window"><rect x="{x:.2f}" y="0" width="{width:.2f}" height="{height:.2f}"/></clipPath>
    <clipPath id="strip-window"><rect x="{strip_x:.2f}" y="{strip_y:.2f}" width="{strip_width:.2f}" height="{strip_height:.2f}"/></clipPath>
    <linearGradient id="sky-fade" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="{height:.2f}">
      <stop offset="0" stop-color="#ffffff" stop-opacity="1"/>
      <stop offset="{sky_top / height:.4f}" stop-color="#ffffff" stop-opacity="1"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <mask id="sky-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="{card:.0f}" height="{card:.0f}">
      <rect x="0" y="0" width="{card:.0f}" height="{card:.0f}" fill="url(#sky-fade)"/>
    </mask>
    <filter id="sky-blur" filterUnits="userSpaceOnUse" x="{strip_x - blur:.2f}" y="{strip_y - blur:.2f}"
            width="{strip_width + 2 * blur:.2f}" height="{strip_height + 2 * blur:.2f}" style="color-interpolation-filters:sRGB;">
      <feGaussianBlur stdDeviation="{blur:.4g}"/>
    </filter>''',
        # The picture stretched so that its top strip (SKY_STRIP of its height) covers the strip window
        f'''  <g clip-path="url(#sky-window)"><g mask="url(#sky-mask)"><g clip-path="url(#strip-window)" filter="url(#sky-blur)">
    <image xlink:href="{hero_uri}" x="{strip_x:.2f}" y="{strip_y:.2f}" width="{strip_width:.2f}"
           height="{strip_height / SKY_STRIP:.2f}" preserveAspectRatio="none"/>
  </g></g></g>''',
    )


def build_svg(recipe, hero, plans, logo):
    """The SVG of the card. `hero`, `plans` and `logo` are picture files; the numbers come from `recipe`."""
    card = recipe.get("card") or {}
    size = number(card.get("cardSize"), CARD_W, 200, 8000)
    house = {**box(card["house"]), "skyTop": card["house"].get("skyTop")} if card.get("house") else None
    fade = card.get("fade") or [{"at": 0.4, "opacity": 0}, {"at": 0.6, "opacity": 0.74}, {"at": 0.85, "opacity": 0.93}, {"at": 1, "opacity": 0.97}]
    blur = number(card.get("glowBlur"), 34, 0, 400)
    strength = number(card.get("glowStrength"), 1, 0, 20)
    title = card.get("title") or {}
    logo_box = box(card["logo"]) if card.get("logo") and logo else None

    hero_uri = data_uri(hero)
    sky_defs, sky_body = sky_layer(house, hero_uri, image_size(hero), size) if house else ("", "")

    defs = f'''  <defs>
    <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
{chr(10).join(f'      <stop offset="{number(stop.get("at"), 0, 0, 1):.4f}" stop-color="#000000" stop-opacity="{number(stop.get("opacity"), 0, 0, 1):.4f}"/>' for stop in fade)}
    </linearGradient>
{glow_filter(blur, strength) if blur > 0 and strength > 0 else ''}
{shadow_filter(title.get("shadow") or {}) if title.get("lines") else ''}
{sky_defs}
  </defs>'''

    layers = [f'  <rect x="0" y="0" width="{size:.0f}" height="{size:.0f}" fill="#000000"/>']
    if sky_body:
        layers.append(sky_body)
    if house:
        layers.append(f'  <image xlink:href="{hero_uri}" x="{house["x"]:.2f}" y="{house["y"]:.2f}" '
                      f'width="{house["width"]:.2f}" height="{house["height"]:.2f}" preserveAspectRatio="none"/>')
    layers.append(f'  <rect x="0" y="0" width="{size:.0f}" height="{size:.0f}" fill="url(#fade)"/>')

    plan_filter = ' filter="url(#plan-glow)"' if blur > 0 and strength > 0 else ""
    for plan_box, plan in zip(card.get("plans") or [], plans):
        plan_box = box(plan_box)
        layers.append(f'  <image xlink:href="{data_uri(plan)}" x="{plan_box["x"]:.2f}" y="{plan_box["y"]:.2f}" '
                      f'width="{plan_box["width"]:.2f}" height="{plan_box["height"]:.2f}" preserveAspectRatio="none"{plan_filter}/>')

    if title.get("lines"):
        font_size = number(title.get("fontSize"), 122, 4, 1000)
        x = number(title.get("x"), 72)
        anchor = TITLE_ANCHORS.get(str(title.get("align") or "left"), "start")
        baseline = number(title.get("baseline"), 111.4)
        for index, line in enumerate(title["lines"][:4]):
            layers.append(
                f'  <text x="{x:.2f}" y="{baseline + index * font_size * 1.1:.2f}" text-anchor="{anchor}" '
                f'style="font-style:italic;font-weight:bold;'
                f'font-size:{font_size:.4g}px;font-family:{TITLE_FONT};fill:#ffffff;stroke:#ffffff;'
                f'stroke-width:{number(title.get("outlineWidth"), 1.9, 0, 20):.4g};stroke-linejoin:round;'
                f'paint-order:markers stroke fill" filter="url(#title-shadow)">{html.escape(str(line))}</text>')
    if logo_box:
        layers.append(f'  <image xlink:href="{data_uri(logo)}" x="{logo_box["x"]:.2f}" y="{logo_box["y"]:.2f}" '
                      f'width="{logo_box["width"]:.2f}" height="{logo_box["height"]:.2f}" preserveAspectRatio="none"/>')

    return f'''<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
  width="{size:.0f}" height="{size:.0f}" viewBox="0 0 {size:.0f} {size:.0f}">
{defs}
{chr(10).join(layers)}
</svg>
'''


def draw(recipe, hero, plans, logo, folder):
    """Draw the card with Inkscape and return the PNG, `size` pixels wide (the reference size when not given)."""
    svg = build_svg(recipe, hero, plans, logo)
    svg_path = os.path.join(folder, "card.svg")
    with open(svg_path, "w") as handle:
        handle.write(svg)
    out = os.path.join(folder, "card.png")
    width = int(round(number(recipe.get("size"), CARD_W, 256, 4096)))
    result = subprocess.run(
        ["inkscape", svg_path, "--export-type=png", f"--export-width={width}", f"--export-height={width}",
         f"--export-filename={out}"],
        capture_output=True, text=True,
    )
    if result.returncode != 0 or not os.path.exists(out):
        raise RuntimeError(f"Inkscape failed: {(result.stderr or result.stdout)[-300:]}")
    with open(out, "rb") as handle:
        return handle.read()
