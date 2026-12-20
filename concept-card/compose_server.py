#!/usr/bin/env python3
"""Concept Card compose service: draws a finished card with Inkscape and the installed fonts.

    python3 compose_server.py [--port 18980]

The Render Tool sends the pieces to this service (through an n8n webhook) and
gets a PNG back, so the card is drawn exactly like the hand-made ones: Inkscape,
Rockwell, the template's glow and title shadow.

    GET  /health                -> {"ok": true, "inkscape": "1.2.2"}
    POST /compose               -> image/png
         {
           "hero": "<https URL or data URL>",          house picture
           "plans": ["<data URL or https URL>", ...],  one or two floor plan cutouts
           "title": "The Spur",
           "layout": "single" | "pair",                default: single for 1 plan, pair for 2
           "planWidth": 0.46,                          fraction of the card width (optional)
           "zoom": 1.0, "roofAt": 0.26                 house picture placement (optional; the defaults are the
                                                       Render Tool page's, Michael 2026-12-20)
         }

Only Cloudinary and Supabase picture URLs are fetched, so the service cannot be
used to reach other addresses. If the file named by COMPOSE_KEY_FILE exists, the
request must carry its content in the "X-Compose-Key" header.
"""

import argparse
import base64
import binascii
import io
import json
import os
import subprocess
import sys
import tempfile
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import card_mockup  # noqa: E402  (builds the card's SVG from the layout rules)
import card_recipe  # noqa: E402  (builds it from the card's own numbers, as the Render Tool page sends them)

CARD_W = card_mockup.CARD_W
ALLOWED_HOSTS = ("res.cloudinary.com", "supabase.co")
KEY_FILE = os.environ.get("COMPOSE_KEY_FILE", "/home/node/.compose_key")
LOGO = os.path.join(os.path.dirname(os.path.abspath(__file__)), "templates", "logo.png")
MAX_BODY = 60 * 1024 * 1024


def fetch_image(value, name, folder):
    """Save a picture given as a data URL or an allowed https URL. Returns the file path."""
    if value.startswith("data:"):
        try:
            head, payload = value.split(",", 1)
            data = base64.b64decode(payload)
        except (ValueError, binascii.Error):
            raise ValueError(f"{name} is not a valid data URL")
    elif value.startswith("https://"):
        host = urllib.parse.urlparse(value).hostname or ""
        if not any(host == h or host.endswith("." + h) for h in ALLOWED_HOSTS):
            raise ValueError(f"{name} must come from Cloudinary or Supabase")
        data = urllib.request.urlopen(value, timeout=60).read(MAX_BODY + 1)
    else:
        raise ValueError(f"{name} must be a data URL or an https URL")
    if len(data) > MAX_BODY:
        raise ValueError(f"{name} is too large")
    path = os.path.join(folder, name)
    with open(path, "wb") as handle:
        handle.write(data)
    Image.open(path).verify()  # rejects anything that is not a picture
    return path


def compose(request, folder):
    plans = request.get("plans") or []
    if not request.get("hero") or not 1 <= len(plans) <= 2:
        raise ValueError("Need a house picture and one or two floor plans")
    layout = request.get("layout") or ("single" if len(plans) == 1 else "pair")
    if layout not in ("single", "pair"):
        raise ValueError("layout must be single or pair")
    hero = fetch_image(request["hero"], "hero", folder)
    plan_paths = [fetch_image(p, f"plan{i}", folder) for i, p in enumerate(plans)]
    if request.get("card"):
        # The page has worked out the card itself (the download buttons do): its numbers decide everything
        return card_recipe.draw(request, hero, plan_paths, LOGO, folder)
    plan_width = request.get("planWidth") or {"single": 0.46, "pair": 0.44}[layout]
    svg = card_mockup.build_svg(
        hero, plan_paths, request.get("title") or "", layout, CARD_W,
        float(request.get("zoom", 1.0)), float(request.get("roofAt", 0.26)), LOGO, float(plan_width),
        glow_blur=float(request.get("glowBlur", request.get("glowSize", card_mockup.GLOW_BLUR))),
        title_shift_x=float(request.get("titleShiftX", 0)),
        title_shift_y=float(request.get("titleShiftY", 0)),
        house_shift=float(request.get("houseShift", 0)),
        plan_bottom=float(request.get("planBottom", card_mockup.PLAN_BOTTOM)),
        plan_shift=float(request.get("planShift", 0)),
        fade_start=float(request.get("fadeStart", card_mockup.FADE_START)),
        darkness=float(request.get("darkness", 0.97)),
    )
    svg_path = os.path.join(folder, "card.svg")
    with open(svg_path, "w") as handle:
        handle.write(svg)
    out = os.path.join(folder, "card.png")
    result = subprocess.run(
        ["inkscape", svg_path, "--export-type=png", f"--export-filename={out}"],
        capture_output=True, text=True,
    )
    if result.returncode != 0 or not os.path.exists(out):
        raise RuntimeError(f"Inkscape failed: {(result.stderr or result.stdout)[-300:]}")
    with open(out, "rb") as handle:
        return handle.read()


class Handler(BaseHTTPRequestHandler):
    def send(self, status, body, content_type):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path != "/health":
            self.send(404, b'{"error": "not found"}', "application/json")
            return
        version = subprocess.run(["inkscape", "--version"], capture_output=True, text=True).stdout.strip()
        self.send(200, json.dumps({"ok": True, "inkscape": version}).encode(), "application/json")

    def do_POST(self):
        if self.path != "/compose":
            self.send(404, b'{"error": "not found"}', "application/json")
            return
        if os.path.exists(KEY_FILE) and self.headers.get("X-Compose-Key") != open(KEY_FILE).read().strip():
            self.send(403, b'{"error": "wrong or missing X-Compose-Key"}', "application/json")
            return
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > MAX_BODY:
            self.send(400, b'{"error": "empty or too large request"}', "application/json")
            return
        try:
            request = json.loads(self.rfile.read(length))
            with tempfile.TemporaryDirectory() as folder:
                png = compose(request, folder)
            self.send(200, png, "image/png")
        except (ValueError, KeyError, RuntimeError, OSError) as error:
            self.send(400, json.dumps({"error": str(error)}).encode(), "application/json")

    def log_message(self, fmt, *args):
        sys.stderr.write("%s %s\n" % (self.log_date_time_string(), fmt % args))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--port", type=int, default=int(os.environ.get("COMPOSE_PORT", 18980)))
    args = ap.parse_args()
    server = ThreadingHTTPServer(("0.0.0.0", args.port), Handler)
    print(f"Concept Card compose service listening on port {args.port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
