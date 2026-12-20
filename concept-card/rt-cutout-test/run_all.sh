#!/bin/sh
# Runs every check for the Concept Card floor plan cut-out port.
#
#   sh run_all.sh            everything (the full-size sheets take a few minutes)
#   sh run_all.sh <step>     one step: edge | random | synth | sheets | big | full |
#                            outline | masks | worker | outline-sheets | render | syntax
#
# The JS port runs with its own default settings for the sheet width; the
# Python reference (concept-card/extract_floorplan.py) runs on the same image
# with the matching settings, so both see the same problem.
#
# The steps that compare the port with the Python reference (random, synth, sheets, big,
# full) run the port with hollowRooms = 'paper', the rule for the inside of the thin-line
# rooms that the reference has too. The usual rule of the page ('outline', since v1.2.13.7)
# has no counterpart in the reference; it is checked by the steps "outline" (small sheets
# with a known answer) and "outline-sheets" (the catalog sheets of five houses).
set -u
TEST=/home/node/.openclaw/workspace/concept-card/rt-cutout-test
REPO=/home/node/.openclaw/workspace/repos/render-tool
SRC_DEUBNER=/home/node/.openclaw/workspace/media-out/concept-card-steps/step1_raw_page.png
SRC_KITCHEN=/home/node/.openclaw/workspace/tmp/kitchen-final
ESBUILD="$REPO/node_modules/.bin/esbuild"
cd "$TEST"
mkdir -p sheets out py
step="${1:-all}"
PAPER_RULE='{"hollowRooms":"paper"}' # the rule of the Python reference for the inside of the thin-line rooms

# make_sheet <source> <name> <width> <height>: downscale and save as PNG and raw RGBA
make_sheet() {
  python3 make_sheet.py "$1" "$2" "$3" "$4" 2>&1 | grep -v Deprecat
}

# check_sheet <name>: run the JS port, then the Python reference with matching settings
check_sheet() {
  name="$1"
  width="$(python3 -c "import json; print(json.load(open('sheets/$name.json'))['width'])")"
  node run_js.mjs "$name" "$PAPER_RULE" > /dev/null 2>&1 || echo "JS run failed for $name"
  python3 compare_sheet.py "$name" "$(node matched_params.mjs "$width")" 2>&1 | grep -v -e Deprecat -e "JS stats"
}

run_step() {
case "$1" in
edge)
  echo "== blank, tiny and fully transparent images (and a comparison with the version before this change) =="
  node edge_cases_compare.mjs
  echo ;;
outline)
  echo "== the rule for the inside of the thin-line rooms: small sheets with a known answer =="
  node outline_test.mjs
  echo ;;
random)
  echo "== random sheets vs Python reference (pixel exact) =="
  python3 random_gen.py 2>&1 | grep -v Deprecat
  node random_run_js.mjs > /dev/null
  python3 random_compare.py 2>&1 | grep -v Deprecat
  echo ;;
synth)
  echo "== synthetic sheets with hollow rooms, a sheet frame and faint lines =="
  python3 hollow_gen.py 2>&1 | grep -v Deprecat
  for s in $(python3 -c "import json; print(' '.join(json.load(open('sheets/synthetic_cases.json'))))"); do node run_js.mjs "$s" "$PAPER_RULE" > /dev/null 2>&1; done
  python3 hollow_compare.py 2>&1 | grep -v Deprecat
  echo ;;
sheets)
  echo "== the three plan sheets at 2700x1800 =="
  make_sheet "$SRC_DEUBNER" deubner 2700 1800
  make_sheet "$SRC_KITCHEN/p5_150dpi.png" kitchen_l1 2700 1800
  make_sheet "$SRC_KITCHEN/p6_150dpi.png" kitchen_l2 2700 1800
  check_sheet deubner
  check_sheet kitchen_l1
  check_sheet kitchen_l2
  echo ;;
big)
  echo "== the three plan sheets at 3600x2400 (the largest size the page processes) =="
  make_sheet "$SRC_DEUBNER" deubner_3600 3600 2400
  make_sheet "$SRC_KITCHEN/p5_150dpi.png" kitchen_l1_3600 3600 2400
  make_sheet "$SRC_KITCHEN/p6_150dpi.png" kitchen_l2_3600 3600 2400
  check_sheet deubner_3600
  check_sheet kitchen_l1_3600
  check_sheet kitchen_l2_3600
  echo ;;
full)
  echo "== the three plan sheets at full size 5400x3600 (the size the Python defaults were tuned for) =="
  make_sheet "$SRC_DEUBNER" deubner_5400 5400 3600
  make_sheet "$SRC_KITCHEN/p5_150dpi.png" kitchen_l1_5400 5400 3600
  make_sheet "$SRC_KITCHEN/p6_150dpi.png" kitchen_l2_5400 5400 3600
  check_sheet deubner_5400
  check_sheet kitchen_l1_5400
  check_sheet kitchen_l2_5400
  echo ;;
masks)
  echo "== step-by-step masks (lines, frame cleared, enclosed areas) vs the Python functions =="
  for s in deubner kitchen_l1 kitchen_l2; do
    node debug_masks.mjs "$s"
    python3 debug_masks.py "$s" 2>&1 | grep -v Deprecat | grep -v "line pixels"
  done
  echo ;;
worker)
  echo "== worker message paths (success, no floor plan, bad input) =="
  node worker_sim.mjs
  echo ;;
render)
  echo "== first render of the page (server-side, no browser) =="
  "$ESBUILD" "$REPO/src/pages/ConceptCard.jsx" --loader:.jsx=jsx --jsx=automatic --format=esm --outfile="$TEST/render/ConceptCard.mjs" > /dev/null
  sed -i -e '/import "..\/App.css";/d' -e '/import ".\/ConceptCard.css";/d' -e "s#from \"../lib/floorplanCutout\"#from \"$REPO/src/lib/floorplanCutout.js\"#" render/ConceptCard.mjs
  ln -sfn "$REPO/node_modules" render/node_modules
  node render/smoke.mjs
  rm -f render/node_modules
  echo ;;
syntax)
  echo "== syntax check of the JSX files of the feature and the algorithm files =="
  for f in src/pages/ConceptCard.jsx src/App.jsx src/pages/Home.jsx; do
    "$ESBUILD" "$REPO/$f" --loader:.jsx=jsx --jsx=automatic --outfile=/dev/null > /dev/null && echo "OK $f"
  done
  "$ESBUILD" "$REPO/src/lib/floorplanCutout.worker.js" --outfile=/dev/null > /dev/null && echo "OK src/lib/floorplanCutout.worker.js"
  node --check "$REPO/src/lib/floorplanCutout.js" && echo "OK src/lib/floorplanCutout.js"
  ;;
outline-sheets)
  echo "== the same rule on the catalog sheets of five houses (Vanaheim, Laiken, The Canyon Ridge, The Spur, The Highland) =="
  node outline_sheets.mjs
  echo ;;
*) echo "unknown step: $1"; exit 1 ;;
esac
}

if [ "$step" = all ]; then
  for step in edge random synth sheets big full outline masks worker outline-sheets render syntax; do
    run_step "$step"
  done
else
  run_step "$step"
fi
