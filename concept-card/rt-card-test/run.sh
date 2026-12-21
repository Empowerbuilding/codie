#!/bin/sh
# Runs every check of the Concept Card page that works without a browser.
#   sh run.sh            all of them
#   sh run.sh <step>     one step: layout | defaults | qa | paint | cut | boxcut | knockout | smoke | library | flow | syntax
TEST=/home/node/.openclaw/workspace/concept-card/rt-card-test
REPO=/home/node/.openclaw/workspace/repos/render-tool
cd "$TEST"
step="${1:-all}"
# The page test loads React and the router through this link
[ -e node_modules ] || ln -s "$REPO/node_modules" node_modules
status=0
want() { [ "$step" = "$1" ] || [ "$step" = all ]; }

if want layout; then
  echo "== layout maths of the card (plan and house boxes, title, logo) =="
  node layout.test.mjs || status=1
  echo
fi
if want qa; then
  echo "== the layout check: five checks of the card's layout, each with a plain warning (v1.2.13.25) =="
  node qa.test.mjs || status=1
  echo
fi
if want defaults; then
  echo "== the defaults of v1.2.13.26 in the job for Inkscape and in the Inkscape drawing (title place, fade, glow), through python3 =="
  node defaults.test.mjs || status=1
  echo
fi
if want paint; then
  echo "== drawing order and numbers, on a pretend canvas =="
  node paint.test.mjs || status=1
  echo
fi
if want cut; then
  echo "== cutting the floor plan again by itself when the usual cut leaves spots == "
  node cut.test.mjs || status=1
  echo
fi
if want boxcut; then
  echo "== the box cut: straight boxes drawn on the sheet == "
  node boxcut.test.mjs || status=1
  echo
fi
if want knockout; then
  echo "== the background removal of a floor plan sheet (the default tool of the page since v1.2.13.22) =="
  node knockout.test.mjs || status=1
  echo
fi
if want smoke; then
  echo "== first drawing of the page (server-side, no browser) =="
  node smoke.mjs || status=1
  echo
fi
if want library; then
  echo "== the Library's Concept Card button: the picture of a render becomes the house picture of a card =="
  NODE_ENV=development node library-to-card.test.mjs || status=1
  echo
fi
if want flow; then
  echo "== the whole page in a stand-in document: uploading, sliders, AI step, downloads =="
  NODE_ENV=development node flow.test.mjs || status=1
  echo
fi
if want syntax; then
  echo "== syntax check of the files of the feature =="
  for f in src/pages/ConceptCard.jsx src/pages/Library.jsx src/App.jsx; do
    "$REPO/node_modules/.bin/esbuild" "$REPO/$f" --loader:.jsx=jsx --jsx=automatic --outfile=/dev/null > /dev/null && echo "OK $f"
  done
  for f in src/lib/conceptCardLayout.js src/lib/conceptCardQa.js src/lib/conceptCardPaint.js src/lib/conceptCardRender.js src/lib/conceptCardCut.js src/lib/floorplanBoxCut.js src/lib/floorplanKnockout.js src/lib/floorplanCutout.worker.js; do
    node --check "$REPO/$f" && echo "OK $f"
  done
fi

case "$step" in
  layout|defaults|qa|paint|cut|boxcut|knockout|smoke|library|flow|syntax|all) ;;
  *) echo "unknown step: $step"; exit 1 ;;
esac
exit $status
