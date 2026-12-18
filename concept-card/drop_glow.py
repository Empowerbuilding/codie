#!/usr/bin/env python3
"""Put an Inkscape drop shadow and glow on a transparent PNG, over a dark card background.

    python3 drop_glow.py --image cutout.png --out card.png [--width 1600]
                         [--background photo.jpg] [--glow 14] [--shadow 9]

The two effects are Inkscape's standard ones from Filters > Shadows and Glows:
- "Cutout Glow": a blurred copy of the picture placed underneath it. On a floor
  plan with a white edge this gives the soft white halo.
- "Drop Shadow": a blurred dark copy, shifted down and to the left.
`--glow` and `--shadow` are the blur strengths, given in pixels per 1000 pixels
of picture width, so the look stays the same at any size.
With `--background` the picture sits on a photo darkened towards the bottom,
like the bottom of the concept card. Without it a plain dark gradient is used.
"""

import argparse
import base64
import os
import subprocess
import sys
import tempfile

from PIL import Image


def data_uri(path):
    mime = "image/png" if path.lower().endswith(".png") else "image/jpeg"
    with open(path, "rb") as handle:
        return f"data:{mime};base64," + base64.b64encode(handle.read()).decode("ascii")


def build_svg(image_path, canvas_w, canvas_h, plan_w, plan_h, glow, shadow, background):
    plan_x = (canvas_w - plan_w) / 2
    plan_y = (canvas_h - plan_h) / 2
    k = plan_w / 1000.0
    href = data_uri(image_path)
    if background:
        bg = (f'<image xlink:href="{data_uri(background)}" x="0" y="0" width="{canvas_w}" height="{canvas_h}" '
              'preserveAspectRatio="xMidYMid slice"/>'
              '<rect width="100%" height="100%" fill="url(#card-shade)"/>')
    else:
        bg = '<rect width="100%" height="100%" fill="url(#card-bg)"/>'
    return f'''<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
  xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
  width="{canvas_w}" height="{canvas_h}" viewBox="0 0 {canvas_w} {canvas_h}">
  <defs>
    <linearGradient id="card-bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#3b3b41"/>
      <stop offset="1" stop-color="#0b0b0d"/>
    </linearGradient>
    <linearGradient id="card-shade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#000000" stop-opacity="0.30"/>
      <stop offset="1" stop-color="#000000" stop-opacity="0.88"/>
    </linearGradient>
    <filter id="plan-glow" inkscape:label="Cutout Glow" inkscape:menu="Shadows and Glows"
            style="color-interpolation-filters:sRGB;" x="-25%" y="-25%" width="150%" height="150%">
      <feGaussianBlur stdDeviation="{glow * k:.2f}" result="blur"/>
      <feComposite in="SourceGraphic" in2="blur" operator="over" result="composite"/>
    </filter>
    <filter id="plan-drop" inkscape:label="Drop Shadow" inkscape:menu="Shadows and Glows"
            style="color-interpolation-filters:sRGB;" x="-25%" y="-25%" width="150%" height="150%">
      <feFlood flood-opacity="0.8" flood-color="rgb(0,0,0)" result="flood"/>
      <feComposite in="flood" in2="SourceGraphic" operator="in" result="composite1"/>
      <feGaussianBlur in="composite1" stdDeviation="{shadow * k:.2f}" result="blur"/>
      <feOffset dx="{-1.5 * k:.2f}" dy="{1.5 * k:.2f}" result="offset"/>
      <feComposite in="SourceGraphic" in2="offset" operator="over" result="composite2"/>
    </filter>
  </defs>
  {bg}
  <image xlink:href="{href}" x="{plan_x:.2f}" y="{plan_y:.2f}" width="{plan_w:.2f}" height="{plan_h:.2f}"
         preserveAspectRatio="xMidYMid meet" filter="url(#plan-glow)"/>
  <image xlink:href="{href}" x="{plan_x:.2f}" y="{plan_y:.2f}" width="{plan_w:.2f}" height="{plan_h:.2f}"
         preserveAspectRatio="xMidYMid meet" filter="url(#plan-drop)"/>
</svg>
'''


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--image", required=True, help="transparent PNG of the floor plan")
    ap.add_argument("--out", required=True, help="output PNG")
    ap.add_argument("--width", type=int, default=1600, help="output width in px")
    ap.add_argument("--background", help="photo (JPG/PNG) to put behind the plan")
    ap.add_argument("--glow", type=float, default=14, help="glow blur per 1000 px of plan width (default 14)")
    ap.add_argument("--shadow", type=float, default=9, help="shadow blur per 1000 px of plan width (default 9)")
    args = ap.parse_args()

    plan_w_px, plan_h_px = Image.open(args.image).size
    canvas_w = args.width
    plan_w = round(canvas_w * 0.72)
    plan_h = round(plan_w * plan_h_px / plan_w_px)
    canvas_h = plan_h + round(plan_w * 0.22)

    svg = build_svg(args.image, canvas_w, canvas_h, plan_w, plan_h, args.glow, args.shadow, args.background)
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
    print(f"Saved {args.out} ({canvas_w}x{canvas_h}px)")


if __name__ == "__main__":
    main()
