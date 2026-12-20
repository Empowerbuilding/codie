#!/bin/sh
# Straight box cut of a floor plan sheet: keep the plan as it is drawn inside one or more boxes; take away the paper around it.
# The same cut as the box tool on the Render Tool's Concept Card page (src/lib/floorplanBoxCut.js), for a
# person or an AI working from the command line.
#
#   sh concept-card/box_cut.sh <sheet.png|jpg|webp> <out.png> '<boxes json>' [seal]
#
#   boxes json   [[x, y, width, height], ...] in pixels of the sheet; one box per part of the plan
#   seal   the radius in pixels of the closing that keeps the paper of a room from counting as joined to the
#          outside through its door openings (default: 2% of the sheet's width)
#
# Prints the size of the cut-out. Example:
#   sh concept-card/box_cut.sh sheet.png cut.png '[[172,86,900,420],[168,505,325,580]]'
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
SHEET=$1
OUT=$2
BOXES=$3
SEAL=$4
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

# 1. The sheet as raw pixels
SIZE=$(python3 - "$SHEET" "$WORK/sheet.rgba" <<'PY'
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert("RGBA")
open(sys.argv[2], "wb").write(im.tobytes())
print(im.width, im.height)
PY
)
# 2. The cut, with the page's own code
if [ -n "$EDGE" ]; then
  node "$HERE/box_cut.mjs" "$WORK/sheet.rgba" $SIZE "$WORK/cut.rgba" "$BOXES" "$SEAL"
else
  node "$HERE/box_cut.mjs" "$WORK/sheet.rgba" $SIZE "$WORK/cut.rgba" "$BOXES"
fi
# 3. The cut-out as a PNG
python3 - "$WORK/cut.rgba" "$WORK/cut.rgba.json" "$OUT" <<'PY'
import json, sys
from PIL import Image
info = json.load(open(sys.argv[2]))
Image.frombytes("RGBA", (info["width"], info["height"]), open(sys.argv[1], "rb").read()).save(sys.argv[3])
PY
echo "saved $OUT"
