#!/usr/bin/env python3
"""Lay out a concept card from a tall hero picture and one or two floor plan cutouts.

    python3 card_mockup.py --hero tall.jpg --title "The Spur" \
        --plans level1.png level2.png --layout stack --height 1600 --out card.png

A plain rebuild of the idea behind CCTemplate.svg, in pixels, so the layout can
be changed quickly:
- the hero picture fills the card; `--zoom` enlarges it and `--roof-at` sets how
  far down the roof line sits, so the house sits above the floor plan area
- a dark fade covers the lower part of the card
- floor plans sit in that lower area with the template's glow:
    single  one plan, about 80% of the width (the Rim Rock layout)
    pair    two plans side by side, each about 48% of the width
    stack   two plans one above the other, each about 67% of the width
            (needs a taller card, for example --height 1600)
- title top left and logo bottom left, both with the template's exact effects
"""

import argparse
import base64
import os
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image

CARD_W = 1280
FADE_START = 0.40   # the dark fade starts here (fraction of the card height); the same as the Render Tool page
GLOW_BLUR = 18.9    # template "Dark and Glow" blur, in px on this card size
TITLE_SIZE = 122    # title size in px, the template's own size (Michael wants it kept)
TITLE_TOP = 26      # space above the capital letters of the title, in px (Michael, 2026-12-20: the title sits higher)
PLAN_BOTTOM = 0.88  # floor plans end here (Michael, 2026-12-20: they do not need to sit as low as possible); dark strip below for the logo
LOGO_WIDTH = 0.10    # logo width as a fraction of the card width
SHADOW_BLUR = 18.1  # template title "Drop Shadow" blur, in px
SHADOW_SHIFT = 7.6  # template title "Drop Shadow" offset, in px


def data_uri(path):
    ext = os.path.splitext(path)[1].lower()
    mime = "image/png" if ext == ".png" else "image/jpeg"
    with open(path, "rb") as handle:
        return f"data:{mime};base64," + base64.b64encode(handle.read()).decode("ascii")


def size_of(path):
    return Image.open(path).size


def roof_line(path):
    """Row of the roof top: the first row where a good share of the middle of the
    picture turns dark (the roof), ignoring a few dark pixels such as trees."""
    pixels = np.asarray(Image.open(path).convert("L"), dtype=float)
    height, width = pixels.shape
    middle = pixels[:, int(width * 0.2):int(width * 0.8)]
    dark_share = (middle < 75).mean(axis=1)
    rows = np.where(dark_share > 0.10)[0]
    return int(rows[0]) if len(rows) else 0


def title_font_size(title, target_width):
    """Font size in px that makes the title about `target_width` px wide.
    Measured with the same Rockwell Bold Italic file that Inkscape uses."""
    from PIL import ImageFont
    font_path = "/home/node/.local/share/fonts/ROCKBI.TTF"
    probe = ImageFont.truetype(font_path, 100)
    width_at_100 = probe.getlength(title)
    return 100 * target_width / width_at_100 if width_at_100 else TITLE_SIZE


def plan_boxes(plan_paths, card_h, layout, plan_width=0.80, plan_bottom=PLAN_BOTTOM, plan_shift=0):
    """Boxes (x, y, width, height) for the plans, in px."""
    shift_px = (plan_shift / 100.0) * CARD_W
    if layout == "single":
        width = plan_width * CARD_W
        w, h = size_of(plan_paths[0])
        height = min(width * h / w, 0.40 * card_h)
        return [(0.5 * (CARD_W - width) + shift_px, plan_bottom * card_h - height, width, height)]
    if layout == "pair":
        # Like the top-performing two-story cards: two plans side by side, each
        # `plan_width` of the card wide, ending above the dark strip at the bottom.
        column, gap = plan_width * CARD_W, 0.03 * CARD_W
        total = len(plan_paths) * column + (len(plan_paths) - 1) * gap
        boxes, x = [], 0.5 * (CARD_W - total) + shift_px
        for path in plan_paths:
            w, h = size_of(path)
            height = column * h / w
            boxes.append((x, plan_bottom * card_h - height, column, height))
            x += column + gap
        return boxes
    if layout == "stack":
        width = 0.67 * CARD_W
        gap, y = 0.012 * card_h, 0.38 * card_h
        boxes = []
        for path in plan_paths:
            w, h = size_of(path)
            height = width * h / w
            boxes.append((0.5 * (CARD_W - width) + shift_px, y, width, height))
            y += height + gap
        return boxes
    raise ValueError(f"Unknown layout {layout!r}")


def build_svg(hero, plans, title, layout, card_h, zoom, roof_at, logo, plan_width,
              glow_blur=GLOW_BLUR, title_shift_x=0, title_shift_y=0, house_shift=0,
              plan_bottom=PLAN_BOTTOM, plan_shift=0, fade_start=FADE_START, darkness=0.97):
    hero_px_w, hero_px_h = size_of(hero)
    scale = (CARD_W * zoom) / hero_px_w
    rf_row = roof_line(hero)
    if rf_row > 0:
        scale = max(scale, (roof_at * card_h) / rf_row)
    scale = max(scale, (card_h - roof_at * card_h) / max(1, hero_px_h - rf_row))
    hero_w = hero_px_w * scale
    hero_h = hero_px_h * scale
    hero_x = 0.5 * (CARD_W - hero_w) + (house_shift / 100.0) * CARD_W
    hero_y = roof_at * card_h - rf_row * scale

    stop1 = f"{fade_start:.2f}"
    stop2 = f"{(fade_start + (1.0 - fade_start) * 0.33):.2f}"
    stop3 = f"{(fade_start + (1.0 - fade_start) * 0.75):.2f}"
    op1 = f"{(darkness * 0.76):.2f}"
    op2 = f"{(darkness * 0.95):.2f}"
    op3 = f"{darkness:.2f}"

    title_x = 0.056 * CARD_W + (title_shift_x / 100.0) * CARD_W
    title_y = (TITLE_TOP / 1280) * CARD_W + 0.7 * TITLE_SIZE + (title_shift_y / 100.0) * card_h

    pieces = [f'''
  <defs>
    <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="{stop1}" stop-color="#000000" stop-opacity="0"/>
      <stop offset="{stop2}" stop-color="#000000" stop-opacity="{op1}"/>
      <stop offset="{stop3}" stop-color="#000000" stop-opacity="{op2}"/>
      <stop offset="1" stop-color="#000000" stop-opacity="{op3}"/>
    </linearGradient>
    <filter id="plan-glow" inkscape:label="Dark and Glow" inkscape:menu="Shadows and Glows"
            style="color-interpolation-filters:sRGB;" x="-25%" y="-25%" width="150%" height="150%">
      <feGaussianBlur stdDeviation="{glow_blur:.2f}" result="result6"/>
      <feComposite result="result8" in="SourceGraphic" operator="atop" in2="result6"/>
      <feComposite result="result9" operator="over" in2="SourceAlpha" in="result8"/>
      <feColorMatrix values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0 " result="result10"/>
      <feBlend in="result10" mode="normal" in2="result6"/>
    </filter>
    <filter id="title-shadow" inkscape:label="Drop Shadow" inkscape:menu="Shadows and Glows"
            style="color-interpolation-filters:sRGB;" x="-20%" y="-60%" width="140%" height="260%">
      <feFlood flood-opacity="0.788235" flood-color="rgb(16,17,29)" result="flood"/>
      <feComposite in="flood" in2="SourceGraphic" operator="in" result="composite1"/>
      <feGaussianBlur in="composite1" stdDeviation="{SHADOW_BLUR}" result="blur"/>
      <feOffset dx="{-SHADOW_SHIFT}" dy="{SHADOW_SHIFT}" result="offset"/>
      <feComposite in="SourceGraphic" in2="offset" operator="over" result="composite2"/>
    </filter>
  </defs>''',
        f'<image xlink:href="{data_uri(hero)}" x="{hero_x:.1f}" y="{hero_y:.1f}" width="{hero_w:.1f}" height="{hero_h:.1f}" preserveAspectRatio="xMidYMid slice"/>',
        f'<rect width="{CARD_W}" height="{card_h}" fill="url(#fade)"/>',
    ]
    for (x, y, w, h), path in zip(plan_boxes(plans, card_h, layout, plan_width, plan_bottom, plan_shift), plans):
        pieces.append(f'<image xlink:href="{data_uri(path)}" x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" '
                      'preserveAspectRatio="xMidYMid meet" filter="url(#plan-glow)"/>')
    if logo:
        logo_w = LOGO_WIDTH * CARD_W
        lw, lh = size_of(logo)
        pieces.append(f'<image xlink:href="{data_uri(logo)}" x="{0.025 * CARD_W:.1f}" y="{0.988 * card_h - logo_w * lh / lw:.1f}" '
                      f'width="{logo_w:.1f}" height="{logo_w * lh / lw:.1f}"/>')
    pieces.append(
        f'<text x="{title_x:.1f}" y="{title_y:.1f}" style="font-style:italic;font-weight:bold;font-size:{TITLE_SIZE}px;'
        f'font-family:Rockwell;fill:#ffffff;stroke:#ffffff;stroke-width:1.9;paint-order:markers stroke fill" '
        f'filter="url(#title-shadow)">{title}</text>'
    )
    body = "\n  ".join(pieces)
    return f'''<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
  xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="{CARD_W}" height="{card_h}" viewBox="0 0 {CARD_W} {card_h}">
  {body}
</svg>
'''


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--hero", required=True)
    ap.add_argument("--plans", nargs="+", required=True)
    ap.add_argument("--title", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--layout", choices=["single", "pair", "stack"], default="single")
    ap.add_argument("--height", type=int, default=1280, help="card height in px (width is always 1280)")
    ap.add_argument("--zoom", type=float, default=1.0, help="hero picture width as a multiple of the card width")
    ap.add_argument("--roof-at", type=float, default=None,
                    help="roof line as a fraction of the card height (default 0.26 for a square card, 0.10 for taller)")
    ap.add_argument("--logo", help="logo picture for the bottom left corner")
    ap.add_argument("--plan-width", type=float, default=None,
                    help="plan width as a fraction of the card width (defaults: single 0.46, pair 0.44)")
    args = ap.parse_args()
    roof_at = args.roof_at if args.roof_at is not None else (0.26 if args.height <= 1280 else 0.10)
    plan_width = args.plan_width if args.plan_width is not None else {"single": 0.46, "pair": 0.44, "stack": 0.67}[args.layout]
    if args.layout == "stack" and len(args.plans) != 2:
        sys.exit("ERROR: --layout stack needs exactly two plans")

    svg = build_svg(args.hero, args.plans, args.title, args.layout, args.height, args.zoom, roof_at, args.logo, plan_width)
    with tempfile.NamedTemporaryFile("w", suffix=".svg", delete=False) as handle:
        handle.write(svg)
        svg_path = handle.name
    try:
        result = subprocess.run(
            ["inkscape", svg_path, "--export-type=png", f"--export-filename={args.out}"],
            capture_output=True, text=True,
        )
        if result.returncode != 0 or not os.path.exists(args.out):
            sys.exit(f"ERROR: inkscape exit {result.returncode}\n{(result.stderr or result.stdout)[-1500:]}")
    finally:
        os.remove(svg_path)
    boxes = plan_boxes(args.plans, args.height, args.layout, plan_width)
    for (x, y, w, h), path in zip(boxes, args.plans):
        print(f"{os.path.basename(path)}: top {100 * y / args.height:.0f}% bottom {100 * (y + h) / args.height:.0f}% width {100 * w / CARD_W:.0f}%")
    print(f"Saved {args.out} ({CARD_W}x{args.height})")


if __name__ == "__main__":
    main()
