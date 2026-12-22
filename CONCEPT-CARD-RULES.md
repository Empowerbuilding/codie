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
  zoomed in too much").** When the house has to sit lower and there is not enough sky above it, add sky
  without AI: clip the top 5% of the picture, stretch it down over the extra height, blur it a little, and
  feather it into the picture's own top so the real sky shows through (`tmp/stonebridge/extend_sky.py`).
  (Until v1.2.13.25 the zoom stayed at 1.0 for this reason: the whole house was visible with its margins,
  as in the picture.)
- **Default zoom since v1.2.13.26 (Michael, 2026-12-21: "using house zoom to get it taking up 90% left to
  right too is important"): the roof of the house is about 90% of the card wide.** Until the user moves
  "House zoom", the zoom is 0.90 divided by the width of the roof as a share of the picture, kept between
  1.00 and 1.60. So a roof wider than 90% of the picture, and a picture without a roof line, get zoom 1.00;
  a roof 85% of the picture wide gets 1.06; a roof 60% wide gets 1.50; a narrower roof gets 1.60. The width
  of the roof is the span from the left to the right end of the roof on the roof line (the rule of
  `findRoofRow`; since v1.2.13.27 the roof is the longest dark run of that row, so dark trees at the sides
  of the house do not count: section 14, check 4). Moving the slider fixes the zoom; the small button
  "Fit the house" makes it follow the roof again. The ends of the roof are only used when the roof line is solid
  (section 14, check 4); with a broken roof line the zoom stays at its usual 1.00. The picture is still never enlarged to move the roof line
  down: that is what the added sky is for.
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

- Transparent down to about 40%, then darkens to nearly black by about 80%. (The shape of the template's
  own fade.)
- **Defaults since v1.2.13.26 (Michael, 2026-12-21: "darkness around 75% is a good default"):** the fade
  begins at 40% of the card and the bottom of the card is 75% dark. The start is a fixed number and does
  not follow the house base line: the first build of v1.2.13.26 started the fade 3% of the card below that
  line (55% until the line was placed, with a button "Follow the house base line"), and Michael corrected
  it the same day ("keep dark default what u have is good"), so that was taken out. Before v1.2.13.26 the
  fade began at 40% and the bottom of the card was 97% dark.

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
- **Two wide plans can be stacked instead (v1.2.13.28, Michael, 2026-12-21: "this a rare case and maybe we can check mark
  it.... Where floorplans can kinda stack can you do that and see how that would be").** Step 3 has a check mark, "Stack the
  floor plans", under the floor plan sliders. It is shown only while two plans are loaded and is off by default. With it on,
  Level 1 lies above Level 2: **both plans have the same width** and keep their own shape (the card Michael approved,
  2026-12-21; the first build gave them the same height, which made a 3:1 plan and a 2.7:1 plan 48% and 43% wide), so both
  are centred, with 2% of the card between them. Level 2 ends where "Floor plan height" says (88% by default). The stack
  fills the room from there up to **2% below the house base line**: the line placed with "House base", or 52% of the card
  (assumed) until it is placed. So the top of the stack is at 54% until the line is placed, and also with the line placed at
  52%. The common width is that room without the gap, divided by the height the two plans have together for one pixel of
  their width (1 ÷ shape of each plan, shape = width ÷ height). The width is never more than 80% of the card (the stack
  then starts lower than the top of its room), and never less than what keeps the flatter plan 4% of the card tall.
  "Floor plans left/right" still moves both plans sideways. "Floor plan size" has no effect while the plans are stacked
  (its hint says so). The page address keeps the choice as `stack=1`, and a card saved to the library stores it with its
  other settings. Example, Michael's approved stacked card on a 1280 card, with the base line not placed and the plans
  ending at 95% ("Floor plan height" at 95): plans of 3:1 and 2.7:1 are both 709 px wide (55% of the card); Level 1 is
  236 px tall, from 54% to 72.5%; Level 2 is 263 px tall, from 74.5% to 95%.
- **Level 2 can be drawn smaller than Level 1 (v1.2.13.30, Michael, 2026-12-22: "is there a way to make level 1 and level 2 floorplan
  proportional cuz typically level 2 is smaller than level 1").** Until v1.2.13.29 both plans always had the same width, so a small upper
  floor looked as large as the main floor. Step 3 has a slider, "Level 2 size", from 20 to 100. It sits next to the check mark "Stack the
  floor plans" and is shown only while two plans are loaded. The usual value is 100: both plans are the same width, as before. At 40,
  Level 2 is drawn at 40% of the size of Level 1 (its width is 40% of the width of Level 1) and keeps its own shape.
  Side by side, both plans start at the same line (since v1.2.13.31; Michael, 2026-12-22: "can u make same palisades basically but flip
  bottom and top and then make second bit smaller"). The taller plan ends where "Floor plan height" says, and the other plan ends
  higher. Usually Level 1 is the taller plan. A tall Level 2 drawn small can be the taller one: it then ends where "Floor plan height"
  says, and Level 1 ends higher. (Until v1.2.13.30 both plans ended at the same line.) The pair (Level 1, the gap of
  3%, Level 2) is centred as one group and moved by "Floor plans left/right". Until "Floor plan size" is moved, the pair stays as wide as
  it always was (44% + 3% + 44% = 91% of the card): Level 1 is then 88% ÷ (1 + the size of Level 2) of the card wide, which is 44% at
  100 and 63% at 40. The wider Level 1 is also taller, so below 100 it is never wider than what lets it start 2% below the house base
  line (as one plan is; at 100 nothing changes). Once it is moved, "Floor plan size" sets the width of Level 1; its range stays 30 to
  85, as before.
  Stacked, one scale is used for both plans: Level 1 is W wide and Level 2 is the size of Level 2 times W. W fills the room as in the
  paragraph above, divided by (1 ÷ shape of Level 1 + the size of Level 2 ÷ shape of Level 2). The caps stay: W at most 80% of the card
  and Level 1 at least 4% of the card tall. Level 2 is kept at least 2% of the card tall.
  The slider does nothing with one plan. The page address keeps the setting as `plan2Scale=40` and leaves it out at 100. A card saved to
  the library stores it with its other settings, and "Start a new card" puts it back to 100. Example on a 1280 card, two wide plans of
  the same shape (about 3:1), "Floor plan size" not moved, Level 2 at 40: Level 1 is 804.6 px wide (62.9% of the card) and Level 2
  321.8 px (25.1%), with 38.4 px between them. Both start at 67.0% of the card (858.2 px). Level 1 ends at 88% (1126.4 px) and Level 2
  at 76.4% (977.4 px).
  With plans of a less wide shape (1622 × 886 px) Level 1 is 796.7 px wide (62.2%) instead, so that both plans start at 54% of the card,
  2% below the house base line; Level 2 is then 318.7 px wide and ends at 67.6%.
- **Level 2 can be put on the left (v1.2.13.31, Michael, 2026-12-22: "floorplans flip locations basically left to right").** Step 3 has a
  check mark, "Level 2 on the left", under the check mark "Stack the floor plans". It is shown only while two plans are loaded and is off
  by default. With it on, the two plans swap places side by side: Level 2 on the left and Level 1 on the right. Sizes, heights and the top
  line stay as they are. It does nothing with one plan and while the plans are stacked. The page address keeps the choice as `plan2Left=1`
  and leaves it out while it is off. A card saved to the library stores it with its other settings, and "Start a new card" puts it off.
  Example, the card Michael chose on 2026-12-22, on a 1280 card: plans of 1393 × 1011 px and 843 × 578 px, Level 2 at 65. Level 1 is
  599.7 px wide and 435.2 px tall; Level 2 is 389.8 px wide and 267.3 px tall. Both start at 691.2 px (54.0% of the card). Without the
  check mark Level 1 is at x 126.1 and Level 2 at x 764.1. With it on, Level 2 is at x 126.1 and Level 1 at x 554.3.
- **The room between the two plans and their heights can be set with two sliders (v1.2.13.32, Michael, 2026-12-22: "can u also make a
  floorplan spacing slider sometimes nice to push away or get closer and an offset slider for up / down of both of them (one would go up
  other goes down) both default to 50% where it is now").** Step 3 has two sliders under "Floor plans left/right". Both go from 0 to 100,
  both start at 50, and both are shown only while two plans are loaded.
  "Floor plan spacing" sets the room between the two plans. At 50 it is the usual room: 3% of the card side by side, 2% stacked. At 100 it
  is twice as wide. From 50 down to 25 the room shrinks evenly to 0. Below 25 the two plans overlap (Michael, 2026-12-22: "no not touch like
  some u can overlap and bring over each other so 0 would be like 50% overlap"): at 0 the overlap is half of the narrower plan, its width
  side by side and the height of the shorter plan stacked. Where they overlap, Level 2 is drawn over Level 1. The pair (Level 1, the room,
  Level 2) stays centred, so both plans move by half of a change. Sizes and heights do not change. Stacked, the stack still fills its room
  from 2% below the house base line down to where the plans end, so the plans get a little narrower as the room grows and a little wider
  as they overlap.
  "Floor plans up/down" moves the two plans in opposite directions. Above 50, Level 2 goes up and Level 1 goes down. Below 50, it is the
  other way round. Each plan moves by 6% × (the value − 50) ÷ 50 of the card, so by up to 6%. The move comes after the usual places are
  worked out (tops level with a smaller Level 2, bottoms level at the same width). It does nothing while the plans are stacked, and its line
  says so. With one plan neither slider is shown and neither does anything.
  The page address keeps the values as `planGap=70` and `planOffset=25` and leaves them out at 50. A card saved to the library stores them
  with its other settings, and "Start a new card" puts both back to 50. Example, the card Michael chose (plans of 1393 × 1011 px and
  843 × 578 px, Level 2 at 65), on a 1280 card: at "Floor plan spacing" 50 the room is 38.4 px and Level 1 starts at x 126.1. At 100 the room
  is 76.8 px and Level 1 starts at x 106.9. At 25 the plans touch and Level 1 starts at x 145.3. At 0 Level 2 lies half over Level 1 (194.9 px) and Level 1 starts at x 242.7.
  At "Floor plans up/down" 75 each plan has
  moved 3% of the card (38.4 px): Level 1 from y 691.2 to y 729.6, and Level 2 to y 652.8. At 25 it is the other way round.
- Two wide plans cannot fill the bottom from 60% down the way one tall plan can. Starting at about
  65% is normal for two wide plans.
- Glow: the template's "Dark and Glow" blur of 19 px on a 1280 card (a standard deviation, the same unit as SVG
  `feGaussianBlur`). It must not be cut off at the edges of the plan's box. The page has four sliders for the dark
  fade and the glow (2026-12-20, Michael): glow size 0-60 px, glow strength 0-200 %, dark starts at 20-60 %,
  darkness 50-100 %.
- **Defaults of the four sliders since v1.2.13.26 (Michael, 2026-12-21):** glow size 19 px (it was 34 px from
  v1.2.13.7 to v1.2.13.25, and 19 before that), glow strength 100 %, dark starts at 40 % (a fixed number, as
  before: it does not follow the house base line), darkness 75 % (it was 97%).

## 5. Title

- Left by default, about 5.6% in from the left (72 px on a 1280 card). It may be centered on top when
  the house leaves clear sky there, and is rarely top right.
- **Three places since v1.2.13.26 (Michael, 2026-12-21): Left, Center and Right.** The page has three
  buttons for it. Left is where the title always was: every line starts 72 px from the left edge. Center
  puts every line in the middle of the card. Right ends every line 72 px from the right edge. The "Title
  left/right" slider then shifts the title a little from the place chosen. Before v1.2.13.26 the title
  was always at the left.
- **Default (Michael, 2026-12-20): the title sits high. Its usual place is 3% lower than the place it had
  before 2026-12-21.** The "Title up/down" slider starts at 3 (3% of the card down; Michael, 2026-12-21:
  "i would default the title to 2-3% down", and his own saved card has the slider at 3). The layout keeps
  56 px (4.4% of a 1280 card) of space above the capital letters, as before v1.2.13.26; with the usual 3%
  down the capitals start 94.4 px, 7.4% of the card, below the top edge. (The first build of v1.2.13.26 put
  them at 32 px, 2.5%; that was replaced the same day.) The title sits low enough for the house to sit low
  without a big gap under the title.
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

**Changed again on 2026-12-21 (v1.2.13.26), Michael:** eight changes to the defaults and the places.
- House base on top: the Spacing block, with the "House base" slider, sits directly under the card preview
  and above the layout check ("pull this house base thing up to the top").
- Darkness: 97 % -> 75 % at the bottom of the card.
- Dark starts at: stays at 40 %, a fixed number. The first build made the fade follow the house base line
  (3 % below it, 55 % until the line was placed); Michael corrected that the same day: "keep dark default
  what u have is good".
- Title place: Left, Center or Right with three buttons. Left (the usual place) is where the title was;
  Center puts every line in the middle of the card; Right ends every line 72 px from the right edge.
- Title place: 3 % lower than before. "Title up/down" starts at 3 % down, so the capitals of the title start
  at 7.4 % of the card (94.4 px on a 1280 card; 4.4 % before). The first build put them at 2.5 %; Michael:
  "i would default the title to 2-3% down".
- House zoom: 1.00 -> the zoom that makes the roof about 90 % of the card wide (between 1.00 and 1.60),
  until the slider is moved.
- Glow size: 34 px -> 19 px (the blur of the template's own glow).
- Layout check: until the "House base" line is placed, its first check works from the same first guess as
  the Spacing numbers, so the page can no longer show a warning and no warning for the same gap.

## 11. Straight cuts of the floor plan (2026-12-20, Michael)

The floor plan is kept as it is drawn, and the paper around it is taken away. The lines that decide what
is kept are straight: boxes, or one outline with straight sides. On the page these are the box tool and
the Outline tool; for a program they are `concept-card/box_cut.sh` and `concept-card/outline_cut.sh`.
Michael approved this kind of cut on three sheets on 2026-12-20 (a house with a shop, a barndominium
with a porte-cochere, and a plan with coloured rooms).

**What the finished floor plan looks like**
- The plan keeps its own colours: black walls, white or coloured rooms, labels. It is not turned into
  white line art.
- The paper that joins the edge of the figure is taken away. The paper inside rooms, patios and porches
  stays as it was drawn (the plan is grown a little and shrunk back first, so that a room does not count
  as joined to the outside through its door openings).
- The lines of the figure itself are not part of the finished floor plan. There is no white edge drawn
  along them.
- Nothing inside the plan is ever taken away, and the card never shows through it (Michael,
  2026-12-21: the background is taken away only outside the edge walls). The page does not fall back to
  the automatic cut-out, which can leave part of a room out: when its first guess of boxes cannot be
  used, it cuts with one loose box around the whole plan.
- Blue dimension strings are left out ("Leave out blue dimension lines", on by default).

**How the lines are placed**
1. **A first guess is made when the sheet comes in.** The page guesses up to four boxes from what it
   finds of the plan and shows them on the sheet, already cut. Drag the lines from there.
2. **Draw loose.** The lines sit well outside the outermost lines of the plan (about 30 to 40 px on a
   sheet 1300 px wide; scale with the sheet), never tight on a wall.
3. **One figure for joined parts.** Parts of the building that touch (a house and its attached shop or
   garage) go in one box or one outline. A line between them cuts through the building.
4. **Include what is attached outdoors:** patios, covered porches, a porte-cochere, decks.
5. **Step the outline in and out.** Where the plan has steps (a porte-cochere hanging below a patio, a
   patio that sticks out, an L-shaped house with a shop), use the Outline tool and follow those steps.
   One big rectangle around parts that do not line up leaves empty space inside the cut.
6. **Overlap figures that must join**, so that they read as one part.
7. **Leave out what is not the plan:** grid bubbles, dimension strings, notes, a key plan, a schedule,
   a title block, arrows with words. Place the lines so that these fall outside.

**On the card:** one plan is 55% of the card wide by default, ending 88% down; the sliders adjust it.

**Look before showing a cut.** Check it part by part (each side, the shop, the patios, the
porte-cochere) with vision or by measuring, before it is sent.

Finding the lines (for a person or an AI): the thick black walls show up as rows and columns of dark
pixels. Read the outermost walls on each side, then the outline lines of the patios and the other outdoor
parts, and place each line about 30 to 40 px outside them (scaled with the sheet).

## 12. The steps of a concept card (2026-12-20, Michael: "consistently get out concept cards for posting")

1. **House picture.** Start from a render. If the house fills the picture, use "Add room around the house
   with AI". If the house has to sit lower, use "Extend the bottom with AI". Look at the result before
   going on: the AI sometimes sends the same picture back, or redraws the whole picture.
   **The AI steps are saved with the card (since v1.2.13.27).** The page notes each step: which button, its
   order (1, 2, ...), the picture it started from and the picture it made. Step 1 shows the list in one line:
   "AI steps used: 1. Extend the bottom with AI, 2. Add room around the house with AI". "Save to Library"
   stores the list with the card (`options.aiSteps`: a list of `{ step: "extend-bottom" | "add-room", order,
   from, result }`), and a card opened from the library shows the line again (Michael, 2026-12-21: "you need
   to start saving the AI steps with the card for data cuz they are important"). The page address keeps only
   the names of the steps, in order (`aiSteps=extend-bottom,add-room`). "Start a new card" clears the list.
   Removing or replacing the house picture starts it again, because the steps belonged to the old picture.
2. **Floor plans.** Load one plan sheet per level. The page guesses boxes and cuts the plan; drag the
   lines where the guess is off, following section 11. The plan keeps its own colours.
   **Every level has a "Remove" button (since v1.2.13.27; before, only Level 2 had one, "Remove Level 2").**
   It takes the plan off the page and the card, and its empty drop zone comes back. With one plan left, that
   plan is Level 1. The page address forgets the plan that was removed (`plan1`, `plan2`, `cut1` or `cut2`).
   A plan saved with a card as a finished cut-out is removed the same way.
3. **Card.** House at the zoom that makes the roof about 90% of the card wide (zoom 1.00 before
   v1.2.13.26), one plan 55% of the card wide ending 88% down (two plans 44% each), title at the left in
   Rockwell (or in the middle or at the right, since v1.2.13.26). Adjust with the sliders only when the plan
   asks for it.
4. **Check before download:** no line of the boxes in the plan, the paper around the plan gone, the
   plan not covering the house, the title clear of the house.
5. **Download PNG 2048.** The file must be named `concept-card-2048.png`. A name ending in
   `-browser.png` means Inkscape did not answer and the browser drew it: try again, and tell Codie.
6. **Save to Library** when the card is final. The AI steps used are saved with it (step 1).
7. **Start a new card** (since v1.2.13.27). One button at the top of the page, next to the intro text. It
   asks first: "Start a new card? The house picture, the floor plans and the title on this page will be
   removed." It then clears the house picture, every floor plan, the title, the house base line, the AI steps
   and the pictures they made, and puts every setting back to its usual value (the house zoom back to
   following the roof). The page address loses every setting. A card saved in the library is not touched.

## 13. Background removal of the sheet (2026-12-21, Michael: "make this the default tool in the render page")

Since v1.2.13.22 a plan sheet comes in through one tool: the background removal in
`src/lib/floorplanKnockout.js` (Python reference with the same steps:
`concept-card/rt-card-test/plan_knockout_ref.py`). It starts from Tony's knockout and keeps the plan as
whole areas.

- **The plan is kept whole.** The building is found by its thick walls; every enclosed area that touches it is
  kept (rooms, patios, porches, the porte-cochere), and nothing inside a kept area is ever taken away.
- **Everything else on the sheet goes:** the paper, the frame, title blocks, tables, key plans, north arrows
  and text outside the house.
- **Paper is more than white.** Neutral light grey counts as paper (pages with a grey drawing area), and light
  blue or lavender stripes count as paper when "Take away light hatching" is on (the Apex sheet).
- **Edge:** a soft edge, near-white half-transparent pixels made opaque, and a white backing a little wider
  than the plan.
- **Sliders (Adjust), every usual value in the middle:** Gap to close 0.1 to 0.7% of the sheet width (usual
  0.4%), Space around plan 0 to 2.4% (usual 1.2%), Edge softness 0 to 4 px (usual 2), Wall thickness 1 to
  3 px (usual 2). Plus the hatching switch, on by default.
- **Checked on:** Michael's white sheet (two sizes), the hatched Apex sheet, and three catalog pages with a
  frame and a title block. A pool box joined to the plan by long lines stays on the catalog pages; the box
  and outline tools (section 11) remain for cutting such things off by hand.
- **A picture that is already cut out works too (v1.2.13.29; Michael, 2026-12-22: a floor plan "thats already
  transparent ... is coming in with black background and including it").** A transparent pixel counts as white paper, in the
  finding of the plan and in the colours of the finished cut-out. Until v1.2.13.28 only the colours were read, and a browser
  stores black under transparency: the transparent surround counted as something drawn, and the rooms filled with light grey
  (a garage, the porches) were not kept and came out black. Now the same plan comes out of the cut-out picture as out of the
  sheet on white paper, and a room that is transparent on the picture comes out white.
- **Sheets up to 2800 px are used at their own size** (v1.2.13.23). A larger sheet is made smaller first, and
  every pixel of the small copy is the average of all the pixels of the sheet under it, so thin lines survive.
  Until v1.2.13.22 the small copy was at most 2200 px and made of single picked pixels: on the catalog page
  "Kitchen level 1" that lost the porch lines, and the plan came out narrower than in the picture Michael
  approved. The page's code now gives the same cut-out as the reference, pixel for pixel, on all five sheets
  at their own size.

## 14. Layout check (2026-12-21, Michael: "maybe a qa step for the layout of the card")

Since v1.2.13.25 Step 3 shows a "Layout check" under the card preview: five checks, each with a check mark or a
plain warning that names the slider to move. The maths is in `src/lib/conceptCardQa.js` (plain maths, tested by
`concept-card/rt-card-test/qa.test.mjs`). Every share below is of the card. The two gaps the page also shows
under "Spacing" are measured the same way and with the same least gaps, so the two never disagree.

1. **The floor plans start below the house base line.** At least 2% of room from the base line to the top of the
   floor plans. The base line is the "House base" line the user places; until then the check works from the same
   first guess as the Spacing numbers (halfway between the roof line and the top of the floor plans), so the two
   never disagree, and the check says which guess it used (since v1.2.13.26; before, it assumed 52% of the card and
   could warn while the Spacing numbers did not). Without a house picture, 52% is assumed (the same value the page
   uses to size one floor plan).
   **Since v1.2.13.32 the warning names "Floor plans up/down" too when that slider moved up the plan that starts highest** (section 4):
   "Move 'Floor plans up/down' towards 50, 'Floor plan height' down or make the plans smaller." In every other case the warning is as before.
2. **The floor plans end at about 88% and stay clear of the logo.** The bottom of the lowest plan lies between
   84% and 92% (the rule is 88%, section 4), and no plan comes within 1% of the logo.
   **With stacked plans (v1.2.13.28) the check accepts a lower end: anywhere from 84% to 96%.** The plans are then
   centred, so the logo at the bottom left is not in their way, and Michael had them end at 95% on the stacked card he
   approved (2026-12-21). The plans still have to keep clear of the logo, 88% stays the usual value of "Floor plan height",
   and for plans side by side nothing changes (95% is still warned about).
   **Since v1.2.13.32 the warnings name "Floor plans up/down" too when that slider moved the plan that ends lowest** (section 4).
   When the slider moved that plan down and the plans end too low or come too close to the logo: "Move 'Floor plans up/down' towards 50 or
   'Floor plan height' up." When it moved that plan up and the plans end too high: "Move 'Floor plans up/down' towards 50 or 'Floor plan
   height' down." In every other case the warnings are as before.
3. **The title stays clear of the roof and the chimney.** At least 2% from the bottom of the title (the baseline of
   its last line plus 0.22 x its size) to the roof line. The 2% stands for a chimney.
4. **Nothing runs off the card: house, plans and title.** Every plan lies inside the card; the title keeps to its
   place (Left, Center or Right, section 5): at the left it starts at its left margin and keeps room up to the same
   margin on the right, in the middle its middle stays on the card, at the right it is the same as at the left, the
   other way round; the house picture reaches both side edges of the card; and the roof keeps at least 1% of the card
   from each side. The ends of the roof are the first and the last dark pixel of the **longest dark run** of the roof
   line of the picture (the rule of `findRoofRow` for the row and of `roofSides` for the ends), read when the picture
   is loaded. A gap of light pixels up to 1% of the width of the picture does not break a run. A dark row in the top
   4% of a picture is a sky or a border, not a roof, and is skipped.
   **Since v1.2.13.27 dark trees and bushes at the sides of the house are left out.** They stand on the roof row as
   well, and until v1.2.13.26 the ends of the roof were the leftmost and the rightmost dark pixel of the whole row.
   On real house pictures (Stonebridge front entry, Silverton) the check then said "The roof reaches both edges
   of the card", which was wrong, and the zoom that follows the roof was useless (the roof seemed as wide as the
   picture). The same ends are used by that zoom (section 2). When two runs are equally long, the one on the left is taken.
   **The ends are only used when the roof line is solid (v1.2.13.27).** The run must be at least 30% of the width of
   the picture, and at least 60% of its pixels must be dark. On the real Stonebridge and Silverton pictures the roof row
   is split by gables, skylights and trees into pieces of under 13%, so there the ends are not trusted: this part of the
   check is skipped, and the zoom stays at 1.00 (after "Add room around the house with AI" the house already fills
   about 90% of the width).
5. **Two floor plans sit level with an even gap.** With two plans, their tops are within **4%** of each other
   (since v1.2.13.27; 1.5% before) and there is at least 2% of the card between them (the layout keeps 3%).
   Two plans of different shapes end level at the bottom and start at different heights: Michael's Live Oak card
   starts its two plans 3% apart, and he accepted it. Above 4% the check says: "The two floor plans start 6% apart
   because they have different heights. That is normal." It is worded as a
   fact, so that nobody takes it for a mistake. (The page has one "Floor plan size" for both plans; making one
   of them smaller on its own is not possible with the sliders as they are.)
   **With stacked plans (v1.2.13.28) the fifth check is another one: "Two stacked floor plans sit centred with room between
   them."** It no longer looks for level tops, since the plans lie one above the other on purpose. It checks that the two
   stacked plans are centred: the middle of each within 1% of the card's middle, or within 1% of each other once "Floor plans
   left/right" was moved; and that they keep at least 2% of the card between them. The first check stays as it is and measures
   from the top plan. The stack always starts 2% below the base line of the house, the line placed with "House base" as well
   as the assumed 52% (so at 54% until the line is placed). That is exactly the room the first check and the Spacing numbers
   ask for, so both pass with a placed line too. (The first build of v1.2.13.28 started the stack right at a placed line, so
   the first check and the Spacing numbers always warned there.)
   **With "Level 2 size" below 100 (v1.2.13.30) the fifth check is another one: "Two floor plans start level with an even gap".** Level 2
   is then drawn smaller than Level 1 (section 4). Since v1.2.13.31 both plans start at the same line, so they end at different heights
   on purpose and their ends are not compared. (Until v1.2.13.30 the plans ended at the same line, and the check compared their ends:
   "Two floor plans end level with an even gap".) The check is that the top edges of the two plans lie within 1% of the card of each
   other, and that there is at least 2% of the card between the plans, as before. The gap is measured between whichever plan lies on the
   left and the other one, so it is right with "Level 2 on the left" too. The note states the fact: "Level 2 is drawn at 65% of the size
   of Level 1, so the two plans end 13% apart. That is normal. They start level, with 3% of the card between them." When the two plans
   are as tall as each other: "Level 2 is drawn at 65% of the size of Level 1. The two floor plans start level and end level, with 3% of
   the card between them." At 100 the check is exactly the one for two plans of the same width, and stacked plans keep their own check
   whatever the size of Level 2. The other checks keep their meaning: the first check reads the top of the highest plan, which is now the
   line both plans start at, and the second check reads where the lowest plan ends, which is still where "Floor plan height" says.
   **With "Floor plans up/down" not at 50 (v1.2.13.32) the fifth check is another one: "Two floor plans sit at the heights of 'Floor plans
   up/down'".** The slider moves Level 2 up and Level 1 down, or the other way round, so the tops are apart on purpose (section 4). The check
   passes when the tops lie apart by what the layout makes of the slider: twice the move of one plan (6% of the card at 75, 12% at 100), added
   to the distance the tops have without the slider (none with a smaller Level 2; at the same width the difference of the heights, because both
   plans end at the same line), within 1% of the card. The plans must have room between them, as below. The note says how far each plan moved
   and how far the tops lie apart: "'Floor plans up/down' moves Level 2 up by 3% of the card and Level 1 down by as much. Their top edges lie 6%
   apart, with 3% of the card between them." At 50 the check is exactly the one for the size of Level 2.
   **"Floor plan spacing" (v1.2.13.32) may set less room between the plans than the usual 3% (2% stacked).** A room under 2% is then no
   warning: the fifth check accepts the room the slider sets, down to 0 and on into an overlap (side by side and stacked), as far as the
   slider sets it; plans that overlap further still get a warning. The note says the room or the overlap: "The two floor plans start level,
   with 0% of the card between them." or "The two floor plans start level, overlapping by 22% of the card, as 'Floor plan spacing' says."
   With "Floor plan spacing" at 50 a room under 2% is still a
   warning, as before. With both sliders at 50 every check is exactly as in v1.2.13.31.

A check that cannot be made yet is left out (the title check without a title, the check of two plans with one).
The first line of the block counts the result: "Layout check: 5 of 5 pass" or "Layout check: 2 warnings".

Since v1.2.13.26 (Michael, 2026-12-21) the block does not sit alone under the card preview: the Spacing block,
with the three gaps and the "House base" slider, comes first, directly under the preview, and the layout check
lies under it. So the line that check 1 works from is at hand without scrolling for it.

Changed on 2026-12-21 (v1.2.13.27), Michael, while testing: the roof ends are those of the roof itself, not of
dark trees at the sides (check 4), and two floor plans may start up to 4% apart (check 5). The same day the page
got a "Remove" button on every floor plan, "Start a new card" at the top of the page, and the list of AI steps
that is saved with the card (section 12).

Changed on 2026-12-21 (v1.2.13.28), Michael: two floor plans can be stacked with a check mark, "Stack the floor plans"
(section 4), for two very wide plans that are tiny side by side. With it on, the fifth check of the layout check is the one for
stacked plans.

Corrected the same day on the card Michael approved, in three points (still v1.2.13.28): the two stacked plans get the same
**width**, not the same height (section 4); the stack starts 2% below the house base line also when the line is placed, so the
first check and the Spacing numbers pass (section 4 and section 14, check 5); and the second check accepts stacked plans that end
anywhere from 84% to 96% (section 14, check 2). The hint of "Floor plan size" now says that one plan starts at 55% of the card
(it said 70%).

Changed on 2026-12-22 (v1.2.13.30), Michael: Level 2 can be drawn smaller than Level 1, in proportion, with the slider "Level 2 size"
(section 4). While it is below 100 and the plans are side by side, the fifth check compares the ends of the plans instead of their
tops (section 14, check 5). At 100 nothing changes.

Changed on 2026-12-22 (v1.2.13.31), Michael ("can u make same palisades basically but flip bottom and top and then make second bit
smaller"; "floorplans flip locations basically left to right and number 2 is right sizing"): with "Level 2 size" below 100 and the plans
side by side, the two plans now start at the same line, and the taller plan ends where "Floor plan height" says (section 4). Until
v1.2.13.30 both plans ended at the same line. Step 3 has a check mark, "Level 2 on the left", that swaps the two places (section 4).
The fifth check of the layout check compares the starts of the plans (section 14, check 5). Cards with Level 2 at 100 and the check
mark off are as before.
Changed on 2026-12-22 (v1.2.13.32), Michael ("can u also make a floorplan spacing slider sometimes nice to push away or get closer and an
offset slider for up / down of both of them (one would go up other goes down) both default to 50% where it is now"): Step 3 has two sliders
for two floor plans, both from 0 to 100 and both at 50 until they are moved (section 4). "Floor plan spacing" sets the room between the
plans; below 25 the plans overlap, by up to half of the narrower plan at 0 (Michael, the same day: "no not touch like some u can overlap
and bring over each other so 0 would be like 50% overlap"). "Floor plans up/down" moves Level 2 up and Level 1 down, the other way round
below 50; it does nothing while the plans are stacked.
While "Floor plans up/down" is moved, the fifth check of the layout check is "Two floor plans sit at the heights of 'Floor plans up/down'",
and "Floor plan spacing" may set less room between the plans without a warning (section 14). The warnings of the first and the second check
name "Floor plans up/down" when the slider moved the plan they are about (section 14). Cards with both sliders at 50 are as before.
