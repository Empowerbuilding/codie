# Concept Card Rules

Measured on Barnhaus's 15 top-performing concept card posts (Esry's list, 2026-12-18) and on
`CCTemplate.svg`. All sizes are fractions of the card. The card tool should apply these by default.

Reference copies: `tmp/cc-refs/ref_01.jpg` … `ref_15.jpg` (list in `tmp/cc-refs/items.json`).
Working mockup tool: `concept-card/card_mockup.py`.

## 1. Card

- Always square. Published sizes are 1280×1280 and 2048×2048.
- Layers, back to front: hero picture, dark fade, floor plan(s) with glow, title, logo.

## 2. Hero picture

- The house sits in the top 55%. Roof line about 18% to 30% down, ground line about 45% to 55% down.
  Nothing important below 55%.
- **Default (Michael, 2026-12-20): the house sits low, its base just above the floor plans.** The roof line is
  whatever puts it there (26% to 33% down, depending on how tall the house is in its picture).
  Measure from the house's base line: the ground in front of the house (driveway, lawn) gets no space of
  its own and is not part of the calculation. The floor plans sit just under the house base (about 3% of
  the card between them on the 1280 card).
- **Never enlarge the house picture to move the roof line down (Michael, 2026-12-20: "you broke a rule and
  zoomed in too much").** Zoom stays 1.0: the whole house is visible with its margins, as in the picture.
  When the house has to sit lower and there is not enough sky above it, add sky without AI: clip the top
  5% of the picture, stretch it down over the extra height, blur it a little, and feather it into the
  picture's own top so the real sky shows through (`tmp/stonebridge/extend_sky.py`).
- In the published cards the house is about 45% to 75% of the card width, with landscaping around it.
  A wider house is fine when Michael asks for it (The Spur: about 96%, zoom 1.18).
- If the house sits too low or the picture is not square, extend the bottom with AI first
  (Render Tool outpaint step, bottom fill; a 9:16 result gives room to place the house anywhere).
- **Use the AI result as it comes. Do not stitch the original picture onto it.** The outpaint
  step redraws the whole picture, and Michael prefers that redrawn version (2026-12-18): the new
  Nano Banana does this kind of photoshopping well in one step. A hand-stitched join (original on
  top, AI below) showed a visible seam and was rejected.
  The step is the Render Tool's Edit / Outpaint workflow (`rt-image-edit`), which already runs
  `gemini-nano-banana-3`. Ask for bottom fill; a 9:16 result leaves room to place the house anywhere.
- Nothing else on the card goes through AI. The floor plan cutout is a plain pixel-rule script.
- Then zoom and move the picture until the roof and ground lines land where they should.

## 3. Dark fade

- Transparent down to about 40%, then darkens to nearly black by about 80%.

## 4. Floor plans

- Floor plans are cut from the "simple floor plan" sheets with the background removed and a thin
  white edge left outside the walls. The white edge is what makes the glow.
- Plans end at **88% down by default** (Michael, 2026-12-20: they do not need to sit as low as possible),
  so a dark strip stays under them for the logo. The published cards measured for the first rules ended
  at about 91%; that is still a fine choice when the house sits higher.
- One-story house: one plan, centered, about 46% of the card width (published range 35% to 50%).
  A tall plan can be wider, a wide plan should be narrower.
- Two-story house: two plans side by side, Level 1 on the left, each about 44% of the card width
  (published range 38% to 46%), with a gap of about 3% between them and at least 4% at each side.
- Two wide plans cannot fill the bottom from 60% down the way one tall plan can. Starting at about
  65% is normal for two wide plans.
- Glow: the template's "Dark and Glow" blur of 19 px on a 1280 card (a standard deviation, the same unit as SVG
  `feGaussianBlur`). It must not be cut off at the edges of the plan's box. The page has four sliders for the dark
  fade and the glow (2026-12-20, Michael): glow size 0-60 px (default 19), glow strength 0-200 % (default 100),
  dark starts at 20-60 % (default 40), darkness 50-100 % (default 97).

## 5. Title

- Top left, about 5.5% in from the left. It may be centered on top when the house leaves clear sky
  there, and is rarely top right.
- **Default (Michael, 2026-12-20): the title sits high.** About 2% (26 px on a 1280 card) of space above
  the capital letters, so the house can sit lower without a big gap under the title.
- Keep the template's own size: Rockwell Bold Italic at 122 px on a 1280 card (about 9.5% of the
  card tall). Do not shrink it to match the smaller titles on the published cards. Michael, 2026-12-18:
  "you didn't need to shrink the title". The real problem on that card was the logo covering the plans.
- Rockwell Bold Italic, white, with the template's drop shadow (blur 18 px, offset 7.6 px down and
  left, 79% opaque).

## 6. Logo

- Bottom left or bottom right, about 10% of the card wide, in the dark strip below the plans.
  Never on top of a floor plan.

## 7. What the tool should do by itself

1. Take a hero picture and one or two floor plan sheets.
2. Find and cut out each floor plan (`extract_floorplan.py`).
3. Place the hero, fade, plans, title and logo by the rules above. The house band (roof line to house
   base) and the floor plan band are kept about the same height ("even proportions between FP and house",
   Michael, 2026-12-20).
4. Let the user nudge four things with simple controls: house zoom, house height, plan size,
   plan height. Show the result immediately.

## 8. What to ask the user

- How many floor plans, and which sheet is which level.
- The title text.
- Anything they want different from the defaults (for example a bigger house or a centered title).

## 9. Still open

- Whether outdoor areas attached to the house (porches, "RUN", patio outlines) stay in the cutout.
- A two-story house with one very tall and one very wide plan: no published example yet.
- The drawer centers the house picture, not the house. A render whose house sits off center (Stonebridge
  three-quarter view: about 100 px right of center) comes out slightly right of center on the card.

## 10. Changes on 2026-12-20 (Michael)

- Title up: space above the capital letters 45 px -> 26 px on a 1280 card.
- House down: the house base sits just above the floor plans (roof line 18% -> about 26% to 33% down).
- Floor plans up: they end at 91% -> 88%.
- Reason given: even proportions between the floor plans and the house, no big gap under the title, no big
  strip of yard between the house and the plans; the driveway in front of the house is not part of the
  calculation.
- Example made with these numbers: Stonebridge card, `tmp/stonebridge/stonebridge-card-v4-1280.png`
  (house 100% of the card wide, house base 54.8%, plans 57.9%-88%).
- Second correction the same day: v4 had enlarged the picture to reach the roof line. Zoom goes back to 1.0
  and the sky above the house is extended by stretching and blurring a clip of the top of the picture.
  Example: `tmp/stonebridge/stonebridge-card-v5-1280.png` (zoom 1.0, house 76% of the width, roof 32%,
  house base 54%, plans 57.9%-88%).
- Built in the Render Tool page the same day (v1.2.13.2): `houseBox` in `src/lib/conceptCardLayout.js` no
  longer enlarges the picture, and the page adds sky from the top of the picture itself (`drawSky` in
  `src/lib/conceptCardPaint.js`).

## 11. Straight cuts of the floor plan (2026-12-20, Michael)

The floor plan is cut out of its sheet with straight lines: boxes, or one outline with straight
sides. On the page these are the box tool and the Outline tool; for a program they are
`concept-card/box_cut.sh` and `concept-card/outline_cut.sh`. Michael approved this kind of cut on
two sheets on 2026-12-20 (a house with a shop, and a barndominium with a porte-cochere).

1. **Draw loose.** The lines sit well outside the outermost lines of the plan (about 30 to 40 px on a
   sheet 1300 px wide; scale with the sheet), never tight on a wall. The paper inside becomes
   see-through, so extra room costs nothing. A tight line clips a wall.
2. **One figure for joined parts.** Parts of the building that touch (a house and its attached shop or
   garage) go in one box or one outline. A line between them cuts through the building.
3. **Include what is attached outdoors:** patios, covered porches, a porte-cochere, decks. Their
   outermost line is the edge of the plan ("patios or exterior walls, whichever is furthest").
4. **Step the outline in and out.** Where the plan has steps (a porte-cochere hanging below a patio, a
   patio that sticks out, an L-shaped house with a shop), use the Outline tool and follow those steps.
   One big rectangle around parts that do not line up leaves empty space inside the cut.
5. **Overlap figures that must join.** Boxes that should read as one part overlap by a few pixels, so
   that no white edge is drawn between them.
6. **Blue dimension strings are left out** ("Leave out blue dimension lines", on by default). This is
   why the lines may be drawn loose even where blue measurements cross the plan.
7. **A little dark space, then the white edge.** The straight white edge lies a few pixels outside the
   lines; the tool does this by itself.
8. **Look before showing a cut.** Check it part by part (each side, the shop, the patios, the
   porte-cochere) with vision or by measuring, before it is sent.

Finding the lines: the thick black walls show up as rows and columns of dark pixels. Read the
outermost walls on each side, then the outline lines of the patios and the other outdoor parts, and
place each line about 30 to 40 px outside them (scaled with the sheet).
