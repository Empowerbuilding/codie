# Render Tool Prompt Library — Reference for Blueprint
**Extracted 2026-12-06 by Codie, at Michael's request.** Source: Michael's live render library (2,419 renders, 2026 → present) + the render tool frontend source (`render-tool/src/checkboxOptions.js`, `projectStyleOptions.js`, `Home.jsx`). Use this to study and adapt his prompt style for intent-lane renders.

## How the render tool composes a prompt (exact formula)

```
[BASE_PROMPT_START], [selected toggle phrases joined by ', '], [projectStyle phrases], [BASE_PROMPT_END], [GEOMETRY_PROMPTS[level 1-5]], [REALISM_PROMPTS[level]], [user free-text]
```

- Exterior base: `Transform this 3D render into a photorealistic architectural photograph`
- Exterior tail: `high quality, sharp focus, 8k resolution, professional photography`
- Interior base: `Transform this 3D interior render into a photorealistic interior photograph` (tail adds "professional interior photography")
- Geometry adherence levels (slider 1-5):
  1. `creative interpretation, flexible geometry, allow structural changes`
  2. `loose geometry adherence, minor structural variations allowed`
  3. `maintain basic geometry and camera angle`
  4. `strict geometry adherence, preserve exact camera angle, maintain structural lines`
  5. `strictly maintain exact architectural geometry, preserve exact camera angle, zero structural changes, absolute geometric fidelity`
- Video options (separate structure): `aspectRatio` (16:9 / 9:16), `cameraMovement` (e.g. zoom-in), `lifeElements` (e.g. birds), `durationSeconds` (8), optional `endImageUrl` (last-frame keyframe), `keyframeAssist`.

**Blueprint relevance:** for Enscape cam-snap → AI passes, the geometry slider language (levels 4-5) is the discipline that keeps the model faithful to the Revit model — worth reusing verbatim.

## Michael's free-text voice (the layer you should imitate + edit)

Patterns seen across his most-used prompts (exterior avg ~370 chars, interior ~315):

1. **Location + type opener** — "Industrial modern home in Utah" / "modern barndominium in Auberry, California in the Sierra Nevada Foothills"
2. **Material stack, casually listed** — "vertical charcoal metal panels, steel beams with wood look soffits, tongue and groove ceilings"
3. **Site/grading realism notes** — "small retaining wall holding up topography cut behind home", "walkout basement with stone walls", "make driveway big and circular"
4. **Vibe words** — "make it sexy", "make it fresh", "refined and that just-built look", "make it feel grounded"
5. **Hard rules in CAPS** — "NO STAIRS", "do not add windows to bottom basement, leave as stone"
6. **Camera direction in plain words** — "view is of the front of the home with drive through porte corche"
7. Lowercase, stream-of-consciousness, no prompt-engineering jargon — the toggles already carry the photography vocabulary, so his text layer is almost purely **site, layout, materials, and rules**.

### Verbatim exemplars (recent, from his library)

**Exterior (barndominium, Auberry CA):**
> industrial Modern barndominium in Auberry, California in the Sierra Nevada Foothills. Large windows, vertical charcoal metal panels. steel beams with wood look soffits. small retaining wall holding up topography cut behind home. add natural plants. wood accent only on front door entrance walls. make ground slowly slope into natural topography, no steps no retaining wall on front of home. make it feel refined and that just-built look. Exposed Beams are steel I Beams. NO STAIRS

**Exterior (walkout, Utah):**
> Industrial modern home in Utah. Home sits on a sloped hill. Walkout basement on bottom with stone walls and columns. Main floor above with lots of glass. Build natural looking retaining wall on side where fill is present. tongue and groove soffts and wood accents. Vertical architectural metal panels. Cable wire railing. make it sexy add some creativity on material mixes and grounding the building. view is of the front of the home with drive through porte corche. do not add windows to bottom basement, leave as stone. make driveway big and circular

**Interior (master closet):**
> modern barndiminium interior. view is of the master closet. make it sexy make it fresh. her side on left of laundry with makeup vanit. his side on right of laundry.

**Interior (kitchen):**
> modern barndiminium interior. view is of the kitchen. cieling beam running over opening. make it sexy make it fresh

**Interior (master bedroom, NC):**
> modern home in north carolina. lots of glass. tongue and groove ceiling. beautiful organic modern master bedroom. view off to backyard and lake in way distance with walkout balcony

**Remodel (full style paragraph — this is the style-transfer pattern, not tied to a model):**
> Modern Hill Country contemporary style featuring warm cream limestone masonry paired with off-white vertical board-and-batten siding. Dark charcoal standing-seam metal gabled roofs and black-trimmed oversized windows provide bold contrast. Key features include a covered two-story terrace with industrial metal railings, stepped limestone retaining walls, and a geometric pool with an integrated raised spa framed by pale concrete and wood decking.

## How to adapt for intent-lane renders (suggested rules)

1. Keep his toggle vocabulary (below) as the photography/material layer — it's battle-tested against Gemini image models.
2. Replace the site/location layer with the actual project site (e.g. Hayford), and keep his realism notes for grading, driveways, retaining walls.
3. Keep the constraint discipline: hard rules short and uppercase, one rule per clause.
4. For Revit/Enscape-derived passes, append geometry level 4-5 language.
5. His toggles map to booleans stored per-render — if you want the exact combination from a specific old render, ask Codie to pull it from the library (render id + date is enough).
## Exterior toggle dictionary (10 categories)

### Siding & Cladding
- Board & Batten (`board-batten`): board and batten siding, vertical wood planks with battens, farmhouse modern, dimensional texture
- Horizontal Lap Siding (`horizontal-lap`): horizontal lap siding, clapboard style, classic wood siding, overlapping planks
- Cedar Shingles (`cedar-shingle`): cedar shingle siding, natural wood shakes, coastal craftsman, textured exterior
- Stone Veneer (`stone-veneer`): stone veneer siding, natural stone cladding, stacked stone exterior, rustic elegance
- Limestone Cladding (`limestone-cladding`): limestone exterior cladding, cut limestone blocks, Texas limestone, warm natural stone
- Stucco (`stucco`): stucco exterior finish, smooth or textured stucco, Mediterranean influence, seamless walls
- Brick (`brick`): brick exterior, traditional brick siding, classic masonry, timeless red or painted brick
- Mixed Materials (`mixed-materials`): mixed material facade, combination of wood stone and metal, layered textures, architectural interest
- Concrete Panels (`concrete-panels`): concrete panel siding, modern precast concrete, industrial contemporary, smooth gray finish
- Fiber Cement (`fiber-cement`): fiber cement siding, HardiePlank style, durable modern siding, clean lines
- Metal Panels (`metal-panels-siding`): metal panel siding, standing seam metal cladding, modern industrial exterior, architectural metal
- Tongue & Groove Wood (`tongue-groove-siding`): tongue and groove wood siding, tight-fitting wood planks, seamless wood exterior, natural wood cladding

### Metal Panel Colors
- Black (`metal-black`): black metal panel siding, dark charcoal metal cladding, modern matte black exterior
- Charcoal Gray (`metal-charcoal`): charcoal gray metal panels, dark gray metal siding, sophisticated gunmetal finish
- Bronze (`metal-bronze`): bronze metal panel siding, warm bronze metal cladding, copper-toned exterior
- Corten / Weathered Steel (`metal-corten`): Corten steel panels, weathered rust patina, oxidized metal siding, industrial orange-brown
- Zinc Gray (`metal-zinc`): zinc metal panels, natural zinc cladding, blue-gray patina, European modern
- Copper (`metal-copper`): copper metal panels, warm copper cladding, patina potential, premium metal siding
- Silver / Natural Aluminum (`metal-silver`): silver aluminum panels, natural metal finish, bright metallic siding, industrial modern
- White (`metal-white`): white metal panel siding, bright clean metal cladding, crisp modern exterior
- Navy Blue (`metal-navy`): navy blue metal panels, deep blue metal siding, bold contemporary color
- Forest Green (`metal-green`): forest green metal panels, dark green metal siding, natural earth tone, cabin modern
- Rust Red (`metal-rust-red`): rust red metal panels, barn red metal siding, warm terracotta metal, southwestern modern
- Champagne / Tan (`metal-champagne`): champagne metal panels, warm tan metal siding, soft gold metallic, desert modern

### Roof Type
- Standing Seam Metal (`roof-metal-standing`): standing seam metal roof, clean vertical lines, modern metal roofing, low profile
- Corrugated Metal (`roof-metal-corrugated`): corrugated metal roof, industrial style roofing, ribbed metal panels
- Asphalt Shingle (`roof-shingle-asphalt`): asphalt shingle roof, traditional dimensional shingles, classic roofing
- Cedar Shake (`roof-shingle-cedar`): cedar shake roof, natural wood shingles, rustic texture, weathered charm
- Clay Tile (`roof-tile-clay`): clay tile roof, terracotta Spanish tiles, Mediterranean style, warm red tones
- Slate (`roof-tile-slate`): slate roof, natural stone tiles, premium roofing, gray slate shingles
- Flat Modern (`roof-flat-modern`): flat roof, modern contemporary, clean horizontal lines, rooftop potential
- Green Living Roof (`roof-green`): green living roof, planted rooftop, eco-friendly, sedum and grass coverage

### Photography Style
- Real Estate (`real-estate`): professional real estate photography, HDR, wide angle lens, property listing quality
- Magazine Editorial (`magazine`): architectural digest style, luxury magazine, editorial photography, high-end publication
- Aerial / Drone View (`aerial-view`): drone aerial view, bird's eye perspective, elevated angle, property overview
- Eye Level (`eye-level`): eye level perspective, human viewpoint, natural standing height, approachable angle
- Corner View (`corner-view`): corner angle view, showing two facades, dimensional perspective, architectural depth
- Lifestyle (`lifestyle`): cozy lifestyle photography, lived-in feel, warm and inviting, approachable
- Cinematic (`cinematic`): cinematic photography, dramatic composition, movie still, film grain, widescreen aspect
- Fine Art (`fine-art`): fine art architectural photography, artistic composition, gallery quality, dramatic shadows

### Driveway & Entry
- Concrete (`concrete-driveway`): concrete driveway, clean modern concrete, smooth finish, contemporary
- Gravel (`gravel-driveway`): gravel driveway, crushed stone, rustic appeal, permeable surface
- Pavers (`paver-driveway`): paver driveway, brick or stone pavers, elegant pattern, upscale entry
- Stamped Concrete (`stamped-concrete`): stamped concrete driveway, decorative pattern, stone texture imprint
- Asphalt (`asphalt-driveway`): asphalt driveway, blacktop, classic residential, clean edges
- Circular Drive (`circular-drive`): circular driveway, grand entry, loop drive, elegant approach

### Outdoor Features
- Patio Furniture (`patio-furniture`): outdoor patio furniture, comfortable seating area, entertainment space, outdoor living
- Swimming Pool (`pool`): swimming pool, pool deck, crystal clear water, luxury pool area
- Luxury Car (`luxury-car`): luxury car in driveway, high-end vehicle, prestigious automobile
- Landscape Lighting (`outdoor-lighting`): outdoor landscape lighting, pathway lights, uplighting on trees, warm evening glow
- Soffit Lighting (`soffit-lighting`): soffit lighting, recessed eave lights, architectural accent lighting, warm downlights
- Outdoor Kitchen (`outdoor-kitchen`): outdoor kitchen, built-in grill, covered cooking area, entertainment space
- Fire Pit (`fire-pit`): fire pit area, outdoor fire feature, seating circle, cozy gathering space
- Pergola (`pergola`): pergola structure, covered patio, outdoor shade structure, climbing vines
- Water Feature (`water-feature`): water feature, fountain, pond, tranquil water element, garden focal point
- Hot Tub / Spa (`hot-tub`): hot tub spa, outdoor jacuzzi, luxury spa area, relaxation retreat

### Fencing & Privacy
- Wood Privacy Fence (`wood-privacy`): wood privacy fence, cedar fence panels, horizontal slat fence, natural wood
- Wrought Iron (`wrought-iron`): wrought iron fence, ornamental metal, elegant entry gate, classic black iron
- Stone Wall (`stone-wall`): stone retaining wall, stacked stone boundary, natural stone, dry stack
- Privacy Hedge (`hedge-privacy`): privacy hedge, tall boxwood hedge, green living fence, natural privacy screen
- Ranch Fence (`ranch-fence`): ranch style fence, split rail fence, rustic post and rail, country aesthetic
- Modern Metal Panels (`modern-metal`): modern metal fence panels, horizontal slat metal, contemporary privacy, dark steel

### Architectural Details
- Large Windows (`large-windows`): large floor-to-ceiling windows, expansive glass, abundant natural light, window walls
- Exposed Beams (`exposed-beams`): exposed wood beams, timber frame details, structural wood accents, cathedral ceiling
- Covered Porch (`covered-porch`): covered front porch, welcoming entry, porch columns, outdoor seating area
- Balcony (`balcony`): second floor balcony, outdoor deck, railing detail, elevated outdoor space
- Clerestory Windows (`clerestory-windows`): clerestory windows, high windows, natural light from above, architectural interest
- Attached Garage (`garage-carport`): attached garage, modern garage door, integrated carport, vehicle storage
- Chimney (`chimney`): exterior chimney, stone or metal flue, fireplace chimney, architectural accent
- Metal Accents (`metal-accents`): metal architectural accents, steel beam details, industrial modern touches
- Porte Cochere (`porte-cochere`): porte cochere, covered drive-through entrance, grand vehicle canopy, elegant arrival
- Rooftop Deck (`rooftop-deck`): rooftop deck, accessible roof terrace, outdoor living space on roof, modern flat roof feature

### Landscaping Details
- Native Plants (`native-plants`): native plant landscaping, indigenous species, low-maintenance natural garden, regional flora
- Ornamental Grasses (`ornamental-grasses`): ornamental grasses, swaying grass beds, textural landscape, fountain grass and muhly
- Flowering Gardens (`flowering-gardens`): colorful flowering gardens, blooming perennials, vibrant flower beds, seasonal color
- Succulent Garden (`succulent-garden`): succulent garden, drought-tolerant plants, agave and cactus, modern xeriscape
- Mature Trees (`mature-trees`): mature shade trees, established canopy, large oak or maple trees, dappled shade
- Palm Trees (`palm-trees`): palm trees, tropical palms, coastal landscape, resort feel, swaying fronds
- Evergreen Screening (`evergreen-screening`): evergreen screening trees, privacy planting, year-round green, conifer hedge
- Rock Garden (`rock-garden`): rock garden, boulder placement, decorative gravel, natural stone landscape
- Raised Garden Beds (`garden-beds`): raised garden beds, edible garden, vegetable planters, kitchen garden
- Pristine Lawn (`lawn-pristine`): pristine green lawn, perfectly manicured grass, lush turf, carpet-like lawn
- Wildflower Meadow (`wildflower-meadow`): wildflower meadow, naturalistic planting, pollinator garden, meadow flowers
- Formal Topiary (`topiary-formal`): formal topiary, sculpted shrubs, geometric hedges, classic European garden

### Exterior Lighting
- Landscape Lighting (`landscape-lighting`): landscape lighting, pathway lights, garden spotlights, warm outdoor illumination, lit walkways
- Soffit Downlights (`soffit-downlights`): soffit recessed lighting, eave downlights, warm architectural lighting under overhangs
- Facade Uplighting (`facade-uplighting`): facade uplighting, ground-mounted spotlights on walls, dramatic upward illumination on exterior
- Tree Uplighting (`tree-uplighting`): tree uplighting, spotlights on trees, illuminated canopy, dramatic landscape trees at night
- Step & Stair Lights (`step-lights`): step lighting, recessed stair lights, illuminated risers, safe pathway lighting
- Wall Sconces (`wall-sconces`): exterior wall sconces, decorative outdoor wall lights, warm entry lighting, flanking fixtures
- Entry Pendant Lights (`pendant-entry`): hanging entry pendant lights, porch chandelier, statement entry lighting, covered patio pendants
- String Lights (`string-lights`): outdoor string lights, festoon lighting, patio bistro lights, warm ambiance, entertaining lighting
- Pool & Water Lighting (`pool-lighting`): pool lighting, underwater lights, illuminated water features, glowing pool at night
- Garage & Driveway Lights (`garage-lights`): garage door lighting, driveway lights, carport illumination, welcoming arrival lighting
- Column & Post Lights (`column-lights`): column-mounted lights, pillar lanterns, driveway post lights, gate entry lighting
- Under-Rail Lighting (`under-rail-lighting`): under-rail LED lighting, deck railing lights, balcony rail illumination, subtle accent lighting

## Interior toggle dictionary (10 categories)

### Lighting Mood
- Warm Ambient (`warm-ambient`): warm ambient lighting, soft glow, cozy atmosphere, warm color temperature
- Dramatic Contrast (`dramatic-contrast`): dramatic lighting contrast, strong shadows, moody interior, architectural shadows
- Bright & Airy (`bright-airy`): bright and airy, well-lit space, light and fresh, open feeling
- Accent Lighting (`accent-lighting`): accent lighting, spotlights on features, layered lighting design, highlighted focal points
- Soft Diffused (`soft-diffused`): soft diffused lighting, gentle illumination, no harsh shadows, even light distribution

### Design Style
- Modern Contemporary (`modern-contemporary`): modern contemporary interior, clean lines, minimalist decor, sleek furniture
- Modern Farmhouse (`modern-farmhouse`): modern farmhouse style, shiplap walls, barn doors, rustic wood accents, cozy charm
- Industrial Loft (`industrial-loft`): industrial loft style, exposed brick, metal accents, ductwork visible, urban aesthetic
- Scandinavian (`scandinavian`): Scandinavian design, hygge style, light wood, white walls, cozy textiles, minimal clutter
- Traditional Classic (`traditional-classic`): traditional classic interior, elegant moldings, timeless furniture, refined decor
- Mid-Century Modern (`mid-century-modern`): mid-century modern, retro furniture, organic shapes, vintage 1950s-60s aesthetic
- Coastal Beach (`coastal-beach`): coastal beach house style, light blues and whites, nautical accents, relaxed vibe
- Bohemian (`bohemian`): bohemian eclectic style, layered textiles, global accents, plants, artistic decor
- Luxury Glam (`luxury-glam`): luxury glamorous interior, metallic accents, plush velvet, crystal chandelier, high-end finishes
- Rustic Cabin (`rustic-cabin`): rustic cabin interior, log walls, stone fireplace, cozy lodge aesthetic, natural materials

### Room Type
- Living Room (`living-room`): living room setting, comfortable seating area, entertainment space, social gathering area
- Kitchen (`kitchen`): kitchen interior, cooking space, countertops and appliances, culinary workspace
- Master Bedroom (`master-bedroom`): master bedroom suite, luxury bed, relaxing retreat, peaceful sleeping space
- Bathroom / Spa (`bathroom-spa`): spa-like bathroom, luxury bath, clean tiles, relaxing oasis, wellness space
- Dining Room (`dining-room`): dining room, elegant dining table, formal eating space, entertaining area
- Home Office (`home-office`): home office, productive workspace, desk setup, professional work environment
- Great Room / Open Concept (`great-room`): open concept great room, combined living dining kitchen, spacious floor plan, flowing space

### Flooring
- Large Format Tile (`tile-large-format`): large format tile flooring, minimal grout lines, modern tiles, seamless look
- Marble Tile (`tile-marble`): marble tile flooring, luxury stone, veined marble, elegant high-end floors
- Plush Carpet (`carpet-plush`): plush carpet flooring, soft underfoot, cozy bedroom carpet, comfortable
- Herringbone Pattern (`herringbone`): herringbone wood floor pattern, chevron design, classic parquet, sophisticated pattern
- Terrazzo (`terrazzo`): terrazzo flooring, speckled composite, retro modern, colorful chips in concrete
- Area Rug Layered (`area-rug`): layered area rugs, textured floor covering, decorative rug, defined spaces
- Hardwood Flooring (`hardwood-flooring`): hardwood wood flooring, natural wood planks, warm wood grain, classic hardwood floors
- Engineered Wood (`engineered-wood`): engineered wood flooring, wide plank wood floors, modern wood finish, durable wood surface
- Polished Concrete (`polished-concrete-floor`): polished concrete flooring, smooth concrete finish, industrial modern floors, sleek gray concrete
- Stained Concrete (`stained-concrete`): stained concrete flooring, acid-stained concrete, decorative concrete finish, colored concrete floors

### Walls & Ceiling
- Clean White Walls (`white-walls`): clean white walls, bright crisp paint, fresh modern, gallery-like
- Warm Neutrals (`warm-neutral`): warm neutral wall colors, beige and greige tones, inviting warm palette
- Bold Accent Wall (`accent-wall`): bold accent wall, feature wall color, dramatic contrast, focal point
- Exposed Brick (`exposed-brick`): exposed brick wall, industrial texture, red brick or whitewashed, urban character
- Shiplap (`shiplap`): shiplap wall paneling, horizontal wood planks, farmhouse style, texture interest
- Wood Paneling (`wood-paneling`): wood wall paneling, vertical slat wood, warm natural walls, contemporary wood accent
- Vaulted Ceiling (`vaulted-ceiling`): vaulted ceiling, high ceilings, volume and grandeur, dramatic height
- Exposed Ceiling Beams (`exposed-beams-interior`): exposed ceiling beams, wood beam rafters, architectural character, rustic elegance
- Coffered Ceiling (`coffered-ceiling`): coffered ceiling, recessed panels, traditional elegance, architectural detail

### Kitchen Features
- Marble Countertops (`marble-counters`): marble countertops, Carrara or Calacatta marble, luxury kitchen surfaces, veined stone
- Quartz Countertops (`quartz-counters`): quartz countertops, engineered stone, durable modern surfaces, clean look
- Butcher Block (`butcher-block`): butcher block counters, warm wood countertops, natural kitchen, farmhouse feel
- White Cabinets (`white-cabinets`): white kitchen cabinets, bright clean cabinetry, timeless white kitchen
- Dark/Navy Cabinets (`dark-cabinets`): dark kitchen cabinets, navy blue or charcoal, sophisticated moody kitchen
- Natural Wood Cabinets (`natural-wood-cabinets`): natural wood kitchen cabinets, warm wood grain, organic modern kitchen
- Subway Tile Backsplash (`subway-tile`): subway tile backsplash, classic white tiles, clean kitchen backdrop
- Statement Backsplash (`statement-backsplash`): statement backsplash, patterned tiles, bold kitchen focal point, designer tile
- Large Island (`kitchen-island`): large kitchen island, center island with seating, prep space, gathering spot
- Professional Appliances (`pro-appliances`): professional grade appliances, stainless steel, chef kitchen, high-end range
- Open Shelving (`open-shelving`): open kitchen shelving, floating shelves, displayed dishware, accessible storage

### Bathroom Features
- Freestanding Tub (`freestanding-tub`): freestanding soaking tub, sculptural bathtub, spa centerpiece, luxury bath
- Walk-In Shower (`walk-in-shower`): large walk-in shower, frameless glass, rain showerhead, spa shower
- Double Vanity (`double-vanity`): double vanity, his and hers sinks, spacious bathroom counter, large mirrors
- Floating Vanity (`floating-vanity`): floating vanity, wall-mounted cabinet, modern bathroom, clean lines
- Patterned Floor Tile (`patterned-floor-tile`): patterned bathroom floor tile, encaustic or moroccan tile, decorative flooring
- Vessel Sink (`vessel-sink`): vessel sink, above-counter basin, sculptural sink design, modern focal point

### Furniture & Decor
- Designer Furniture (`designer-furniture`): designer furniture pieces, iconic chairs, curated collection, investment pieces
- Large Sectional (`comfortable-sectional`): large comfortable sectional sofa, family seating, cozy gathering, plush upholstery
- Statement Lighting (`statement-lighting`): statement light fixture, sculptural chandelier, designer pendant, focal lighting
- Indoor Plants (`indoor-plants`): indoor plants, greenery, houseplants, fiddle leaf fig, living decor, biophilic
- Art Collection (`art-collection`): art on walls, curated art collection, gallery wall, framed artwork, sculptures
- Cozy Textiles (`cozy-textiles`): cozy textiles, throw blankets, plush pillows, layered rugs, warm fabrics
- Built-In Shelving (`built-in-shelving`): built-in bookshelves, custom cabinetry, integrated storage, styled shelves
- Fireplace Feature (`fireplace-feature`): fireplace focal point, modern fireplace, cozy hearth, fire feature, mantel styling

### Windows & Views
- Floor-to-Ceiling Windows (`floor-ceiling-windows`): floor-to-ceiling windows, wall of glass, maximum natural light, indoor-outdoor connection
- Window Seat / Nook (`window-seat`): window seat nook, built-in bench, reading spot, cozy window alcove
- Garden View (`garden-view`): garden view through windows, lush landscape visible, nature connection, green outlook
- City View (`city-view`): city skyline view, urban panorama, metropolitan outlook, city lights potential
- Sheer Curtains (`sheer-curtains`): sheer white curtains, flowing drapes, soft filtered light, elegant window treatment
- Minimal/No Treatment (`no-window-treatment`): minimal window treatment, clean window frames, unobstructed views, modern simplicity

### Photography Style
- Real Estate (`interior-real-estate`): professional real estate interior photography, HDR, wide angle, property listing quality
- Magazine Editorial (`interior-magazine`): interior design magazine style, Architectural Digest quality, editorial photography, styled vignettes
- Lifestyle / Lived-In (`interior-lifestyle`): lifestyle interior photography, lived-in feel, casual styling, approachable warmth
- Minimal / Clean (`interior-minimal`): minimal interior photography, clean composition, uncluttered, architectural focus
- Moody / Dramatic (`interior-moody`): moody interior photography, dramatic shadows, cinematic feel, atmospheric
- Bright & Light (`interior-bright`): bright airy interior photography, light-filled, fresh and clean, optimistic

## Project style phrases

### timeOfDay
- golden-hour: golden hour lighting, warm sunset glow, long shadows
- morning: soft morning light, fresh atmosphere, gentle shadows
- midday: bright midday sun, clear crisp lighting, minimal shadows
- overcast: soft overcast lighting, diffused light, no harsh shadows
- dusk: dusk twilight, interior lights glowing, blue hour sky

### viewAngle
- front-view: front elevation, direct front view, street view
- side-view: side elevation, angled side view
- rear-view: rear elevation, backyard view, back of house
- aerial-view: aerial drone view, bird's eye view, elevated perspective
- angled-view: angled corner view, 3/4 perspective view
- close-up: close-up architectural detail, zoomed in view

### weather
- clear: clear blue sky, sunny
- dramatic-clouds: dramatic cloud formations, dynamic sky
- partly-cloudy: partly cloudy, scattered clouds
- overcast-sky: overcast sky, soft diffused daylight
- after-rain: after rain, wet surfaces, fresh clean atmosphere

### landscape
- texas-hill-country: Texas Hill Country setting, native grasses, oak trees, limestone outcrops
- desert-southwest: desert landscape, arid climate, succulents, sandy earth tones
- coastal: coastal setting, ocean views, sea grass, sandy terrain
- pacific-coast: Pacific coastline setting, dramatic cliffs, ocean waves, coastal fog, rugged shoreline
- pacific-northwest: Pacific Northwest setting, evergreen trees, misty atmosphere, lush green forest, mountain backdrop
- mountain: mountain setting, alpine environment, rocky terrain, distant peaks, high elevation
- rocky-mountains: Rocky Mountain setting, dramatic peaks, aspen trees, mountain meadows, crisp alpine air
- tropical: tropical setting, palm trees, lush vegetation, warm humid climate, vibrant greenery
- mediterranean: Mediterranean setting, olive trees, cypress, terracotta tones, warm coastal climate
- lakefront: lakefront setting, calm water views, dock, reflective water surface, serene atmosphere
- forest: wooded forest setting, mature trees, natural landscaping
- manicured: manicured lawn, formal landscaping, trimmed hedges
- rural-ranch: rural ranch land, open pastures, agricultural setting
- prairie: prairie grassland setting, open plains, tall native grasses, expansive sky views
- vineyard: wine country setting, rolling vineyard hills, grapevines, pastoral countryside
- urban-downtown: urban downtown setting, city skyline, high-rise buildings, metropolitan environment
- urban-residential: urban residential neighborhood, city street, established trees, sidewalks, neighboring homes
- suburban: suburban neighborhood, quiet residential street, manicured lawns, family neighborhood
- urban-infill: urban infill lot, modern home among older buildings, city density, mixed architecture
- industrial-district: converted industrial area, warehouse district, urban loft neighborhood, brick buildings
- historic-district: historic neighborhood, tree-lined streets, period architecture, established urban area
- waterfront-urban: urban waterfront setting, city harbor, marina views, waterside promenade
- rooftop-urban: urban rooftop setting, city views, skyline panorama, elevated urban perspective

### primaryWood
- white-oak: warm white oak wood tones, natural grain
- walnut: rich walnut wood, dark brown tones
- cedar: weathered cedar wood, rustic natural finish
- pine: light pine wood, pale natural tones
- reclaimed: reclaimed barnwood, aged patina, character marks

### metalFinish
- matte-black: matte black metal fixtures and accents
- oil-rubbed-bronze: oil-rubbed bronze metal finishes
- brushed-nickel: brushed nickel metal accents
- black-steel: industrial black steel, raw metal aesthetic
- brass: warm brass and gold metal accents

### stoneType
- limestone: native limestone, natural Texas stone
- granite: granite stone, speckled natural pattern
- stacked-stone: stacked stone veneer, layered texture
- concrete: polished concrete, modern industrial finish
- slate: natural slate stone, dark gray tones