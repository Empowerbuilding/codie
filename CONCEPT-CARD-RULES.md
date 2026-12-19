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
- Plans end at about 91% down, so a dark strip stays under them for the logo.
- One-story house: one plan, centered, about 46% of the card width (published range 35% to 50%).
  A tall plan can be wider, a wide plan should be narrower.
- Two-story house: two plans side by side, Level 1 on the left, each about 44% of the card width
  (published range 38% to 46%), with a gap of about 3% between them and at least 4% at each side.
- Two wide plans cannot fill the bottom from 60% down the way one tall plan can. Starting at about
  65% is normal for two wide plans.
- Glow: the template's "Dark and Glow" filter. Blur about 19 px on a 1280 card.

## 5. Title

- Top left, about 5.5% in from the left. It may be centered on top when the house leaves clear sky
  there, and is rarely top right.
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
3. Place the hero, fade, plans, title and logo by the rules above.
4. Let the user nudge four things with simple controls: house zoom, house height, plan size,
   plan height. Show the result immediately.

## 8. What to ask the user

- How many floor plans, and which sheet is which level.
- The title text.
- Anything they want different from the defaults (for example a bigger house or a centered title).

## 9. Still open

- Whether outdoor areas attached to the house (porches, "RUN", patio outlines) stay in the cutout.
- A two-story house with one very tall and one very wide plan: no published example yet.
