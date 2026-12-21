#!/usr/bin/env python3
"""What the Inkscape drawing writes for a card: run by defaults.test.mjs through python3.

The page hands the Inkscape worker the numbers of the card (renderJob in
src/lib/conceptCardRender.js), and card_recipe.py turns them into an SVG. This
script draws made-up cards with the real build_svg() and reports what it wrote,
so a test can compare the Inkscape card with the preview without Inkscape.

Input: a JSON list of jobs on stdin, each as the page sends it.
Output: one JSON object per job on stdout, with
    texts     the <text> elements of the title, one per line: {x, y, anchor, text}
    fade      the stops of the dark fade: [[place, opacity], ...]
    glowBlur  the blur written into the glow filter (None when there is no glow)
    plans     the boxes of the floor plans: {x, y, width, height} each, in order

    node defaults.test.mjs      (run.sh does this; it calls this script)
"""
import json
import os
import re
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))  # the concept-card folder
import card_recipe  # noqa: E402
from PIL import Image  # noqa: E402


def picture(folder, name, size):
    """A plain grey PNG of the given size, standing in for a picture of the card."""
    path = os.path.join(folder, name)
    Image.new("RGB", size, (128, 128, 128)).save(path, "PNG")
    return path


def title_texts(svg):
    """The <text> elements of the SVG: where each line is placed and how it is anchored."""
    texts = []
    for match in re.finditer(r"<text ([^>]*)>([^<]*)</text>", svg):
        attributes = dict(re.findall(r'([\w-]+)="([^"]*)"', match.group(1)))
        texts.append({
            "x": float(attributes["x"]),
            "y": float(attributes["y"]),
            "anchor": attributes.get("text-anchor"),
            "text": match.group(2),
        })
    return texts


def fade_stops(svg):
    """The stops of the dark fade: [place, opacity] for each, in order."""
    fade = re.search(r'<linearGradient id="fade".*?</linearGradient>', svg, re.S)
    if not fade:
        return []
    return [[float(place), float(opacity)] for place, opacity in re.findall(r'offset="([\d.]+)" stop-color="#000000" stop-opacity="([\d.]+)"', fade.group(0))]


def glow_blur(svg):
    """The blur written into the glow filter of the floor plans (None when the card has no glow)."""
    blur = re.search(r'<filter id="plan-glow".*?<feGaussianBlur stdDeviation="([\d.]+)"', svg, re.S)
    return None if blur is None else float(blur.group(1))


def plan_boxes(svg, count):
    """The boxes of the floor plans in the SVG: {x, y, width, height} for each, in order (Level 1 first).

    The floor plans are the first `count` pictures after the dark fade: the house picture
    comes before the fade and the logo after the plans.
    """
    start = svg.find('fill="url(#fade)"')
    boxes = []
    for match in re.finditer(r"<image ([^>]*)/>", svg[start:]):
        attributes = dict(re.findall(r'([\w-]+)="([^"]*)"', match.group(1)))
        boxes.append({name: float(attributes[name]) for name in ("x", "y", "width", "height")})
    return boxes[:count]


def main():
    jobs = json.load(sys.stdin)
    answers = []
    with tempfile.TemporaryDirectory() as folder:
        hero = picture(folder, "hero.png", (400, 400))
        plan = picture(folder, "plan.png", (400, 300))
        logo = picture(folder, "logo.png", (1031, 500))
        for job in jobs:
            plans = [plan] * len(job["plans"])
            svg = card_recipe.build_svg(job, hero, plans, logo)
            answers.append({
                "texts": title_texts(svg),
                "fade": fade_stops(svg),
                "glowBlur": glow_blur(svg),
                "plans": plan_boxes(svg, len(job["plans"])),
            })
    json.dump(answers, sys.stdout)
    sys.stdout.write("\n")


if __name__ == "__main__":
    main()
