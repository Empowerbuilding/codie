#!/bin/sh
# Straight outline cut of a floor plan sheet: keep the plan as it is drawn inside one outline made of straight
# lines; take away the paper around it. The same cut as the Outline tool on the Render Tool's Concept Card page
# (src/lib/floorplanBoxCut.js), for a person or an AI working from the command line.
#
#   sh concept-card/outline_cut.sh <sheet.png|jpg|webp> <out.png> '<corners json>' [seal]
#
#   corners json   [[x, y], [x, y], ...] in pixels of the sheet, in order; the last corner is joined to the first
#   edge           width in pixels of the straight white band around the outline (default: scaled with the sheet)
#   gap            space in pixels between the outline and its band (default: a small share of its size)
#
# Prints the size of the cut-out. Example (a house with its patios, and a shop below its left side):
#   sh concept-card/outline_cut.sh sheet.png cut.png '[[258,78],[1068,78],[1068,562],[500,562],[500,1090],[160,1090],[160,557],[258,557]]'
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
SHEET=$1
OUT=$2
CORNERS=$3
SEAL=$4
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

SIZE=$(python3 - "$SHEET" "$WORK/sheet.rgba" <<'PY'
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert("RGBA")
open(sys.argv[2], "wb").write(im.tobytes())
print(im.width, im.height)
PY
)
if [ -n "$EDGE" ]; then
  node "$HERE/outline_cut.mjs" "$WORK/sheet.rgba" $SIZE "$WORK/cut.rgba" "$CORNERS" "$SEAL"
else
  node "$HERE/outline_cut.mjs" "$WORK/sheet.rgba" $SIZE "$WORK/cut.rgba" "$CORNERS"
fi
python3 - "$WORK/cut.rgba" "$WORK/cut.rgba.json" "$OUT" <<'PY'
import json, sys
from PIL import Image
info = json.load(open(sys.argv[2]))
Image.frombytes("RGBA", (info["width"], info["height"]), open(sys.argv[1], "rb").read()).save(sys.argv[3])
PY
echo "saved $OUT"
