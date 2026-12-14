#!/usr/bin/env python3
"""Compose a templated image (concept card) with Inkscape, headless.

    template.svg --(fill image + text slots by element id)--> filled.svg --inkscape--> out.png

Nothing here redraws or re-encodes the render: the pixels go into the SVG untouched and
Inkscape rasterises the template once. That is the whole point - no AI pass over the render.

Slot conventions inside the template:
  <image id="hero-image" data-fit="cover"   x y width height>   fills the box, no distortion, clipped
  <image id="plan-1"     data-fit="contain" x y width height>   fits inside the box, no distortion
  <text  id="title">Placeholder</text>                            text replaced

Usage:
  compose.py --template card.svg --out card.png --width 2048 \
             --image hero-image=https://.../render.jpg \
             --image plan-1=https://.../plan.jpg \
             --text title=Silverton

Exit codes: 0 ok - 2 a font in the template is not installed (Inkscape would silently
substitute) - 3 Inkscape export failed - 4 a slot id was not found in the template.
"""
import argparse
import base64
import re
import struct
import subprocess
import sys
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

GENERIC_FONTS = {"serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui", "inherit"}


SVG_NS = "http://www.w3.org/2000/svg"
XLINK_NS = "http://www.w3.org/1999/xlink"


def register_namespaces(raw):
    # ElementTree renames prefixes (ns0, ns1 ...) unless they are registered first,
    # and Inkscape does not treat an "ns0:svg" root as an SVG at all.
    ET.register_namespace("", SVG_NS)
    ET.register_namespace("xlink", XLINK_NS)
    for prefix, uri in re.findall(r'xmlns:([A-Za-z0-9_.-]+)="([^"]+)"', raw):
        ET.register_namespace(prefix, uri)


def find_by_id(root, slot_id):
    for el in root.iter():
        if el.get("id") == slot_id:
            return el
    return None


def fetch_data_uri(url):
    # Images are embedded, not linked: the export then never depends on Inkscape's
    # network access and the same filled.svg always renders the same.
    if url.startswith("data:"):
        return url
    if re.match(r"^[a-z][a-z0-9+.-]*://", url, re.I):
        with urllib.request.urlopen(url, timeout=90) as resp:
            ctype = (resp.headers.get("Content-Type") or "image/jpeg").split(";")[0].strip()
            return "data:%s;base64,%s" % (ctype, base64.b64encode(resp.read()).decode())
    # no scheme = a local file
    ext = Path(url).suffix.lower().lstrip(".")
    ctype = {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp"}.get(ext, "image/jpeg")
    return "data:%s;base64,%s" % (ctype, base64.b64encode(Path(url).read_bytes()).decode())


def set_image(el, data_uri):
    for attr in list(el.attrib):
        if attr == "href" or attr.endswith("}href"):
            del el.attrib[attr]
    # Inkscape 1.2 ignores the SVG2 "href" on <image> (tested 2026-12-14) - xlink:href is required.
    el.set("{%s}href" % XLINK_NS, data_uri)
    el.set("preserveAspectRatio", "xMidYMid slice" if el.get("data-fit") == "cover" else "xMidYMid meet")


def has_image(el):
    return any((v or "").strip() for k, v in el.attrib.items() if k == "href" or k.endswith("}href"))


def set_text(el, value):
    tspan = next((c for c in el if c.tag.endswith("tspan")), None)
    if tspan is not None:
        tspan.text = value
        for extra in list(el):
            if extra is not tspan:
                el.remove(extra)
        el.text = None
    else:
        for child in list(el):
            el.remove(child)
        el.text = value


def font_families(root):
    fams = set()

    def add(value):
        for name in (value or "").split(","):
            name = name.strip().strip("'\"")
            if name and not name.lower().startswith("var("):
                fams.add(name)

    for el in root.iter():
        add(el.get("font-family"))
        match = re.search(r"font-family\s*:\s*([^;]+)", el.get("style") or "")
        if match:
            add(match.group(1))
        if el.tag.endswith("style") and el.text:
            for match in re.finditer(r"font-family\s*:\s*([^;}]+)", el.text):
                add(match.group(1))
    return fams


def missing_fonts(families):
    missing = []
    for name in sorted(families):
        if name.lower() in GENERIC_FONTS:
            continue
        resolved = subprocess.run(["fc-match", "-f", "%{family}", name], capture_output=True, text=True).stdout
        if name.lower() not in [part.strip().lower() for part in resolved.split(",")]:
            missing.append((name, resolved))
    return missing


def png_size(path):
    with open(path, "rb") as fh:
        head = fh.read(24)
    if head[:8] != b"\x89PNG\r\n\x1a\n":
        return None
    return struct.unpack(">II", head[16:24])


def parse_slots(items, kind):
    slots = {}
    for item in items:
        if "=" not in item:
            sys.exit("bad --%s %r, expected id=value" % (kind, item))
        key, value = item.split("=", 1)
        slots[key.strip()] = value
    return slots


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--template", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--width", type=int, default=0, help="export width in px (0 = template size)")
    ap.add_argument("--image", action="append", default=[], help="id=url (repeatable)")
    ap.add_argument("--text", action="append", default=[], help="id=text (repeatable)")
    ap.add_argument("--drop-prefixes", default="", help="remove unfilled <image> slots whose id starts with any of these (comma list)")
    ap.add_argument("--keep-svg", action="store_true", help="keep the filled svg next to the output")
    args = ap.parse_args()

    template = Path(args.template)
    out = Path(args.out)
    raw = template.read_text(encoding="utf-8")
    register_namespaces(raw)
    root = ET.fromstring(raw)
    problems = []

    images = parse_slots(args.image, "image")
    texts = parse_slots(args.text, "text")
    prefixes = [p.strip() for p in args.drop_prefixes.split(",") if p.strip()]

    for slot_id, url in images.items():
        el = find_by_id(root, slot_id)
        if el is None:
            problems.append("image slot %r not found in template" % slot_id)
            continue
        set_image(el, fetch_data_uri(url))

    for slot_id, value in texts.items():
        el = find_by_id(root, slot_id)
        if el is None:
            problems.append("text slot %r not found in template" % slot_id)
            continue
        set_text(el, value)

    if prefixes:
        for el in list(root.iter()):
            tag = el.tag.rsplit("}", 1)[-1]
            if tag == "image" and not has_image(el):
                if any((el.get("id") or "").startswith(p) for p in prefixes):
                    for parent in root.iter():
                        if el in list(parent):
                            parent.remove(el)
                            break

    if problems:
        for line in problems:
            print("ERROR: " + line)
        return 4

    absent = missing_fonts(font_families(root))
    if absent:
        # Inkscape swaps a missing font without a word - the card would look right and be wrong.
        for name, resolved in absent:
            print("ERROR: font %r is not installed (would render as %r)" % (name, resolved))
        return 2

    out.parent.mkdir(parents=True, exist_ok=True)
    filled = out.with_suffix(".filled.svg")
    ET.ElementTree(root).write(str(filled), encoding="utf-8", xml_declaration=True)

    cmd = ["inkscape", str(filled), "--export-type=png", "--export-filename=%s" % out]
    if args.width:
        cmd.append("--export-width=%d" % args.width)
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
    if proc.returncode != 0 or not out.exists():
        print("ERROR: inkscape exit %s\n%s" % (proc.returncode, (proc.stderr or proc.stdout)[-1500:]))
        return 3

    if not args.keep_svg:
        filled.unlink(missing_ok=True)
    width, height = png_size(out) or ("?", "?")
    print("ok %s %sx%s%s" % (out, width, height, ("  (filled svg kept at %s)" % filled) if args.keep_svg else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
