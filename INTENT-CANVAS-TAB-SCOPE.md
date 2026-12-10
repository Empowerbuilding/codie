# Intent App — Designer Canvas Tab — BUILD SCOPE
**Status: SCOPED 2026-11-28. All repo code edits HELD until Mitch's green light (per Blueprint handoff + Tony's 11-22 brief).**
Source: Blueprint handoff via portal channel `barnhaus-codie-intent-app` (2026-11-28 07:22 UTC). This doc = my build scope. Repo untouched.

---

## 1. Verified state (2026-11-28)

### Repo — `Empowerbuilding/blueprint-intent-ui`
- `main` = `c9dede5` (unchanged since 11-22). NEVER push main — Tony/Mitch deploy only.
- Prototype branch `blueprint/designer-canvas` — tip `500a114` (canvas-v8, Nov 24), **12 commits ahead of main** (handoff referenced `52603b3`; branch has since added whole-house plan, L1/L2 switcher, meeting-transcript decisions, inspo gallery, D1 notes/leader arrows, drawing tools, mobile touch UI, 4 solved baths).
- Existing components (reusable shell, data is BAKED TS — not engine-fed):
  - `src/components/canvas/DesignerCanvasApp.tsx` (803L) — shell: project picker, undo stack, room/wall/bay state, theme, L1/L2, mobile tabs, modals
  - `src/components/canvas/ArchitecturalStageSvg.tsx` (3137L) + `WholeHouseStageSvg.tsx` — native SVG stage
  - `src/components/canvas/BayInspector.tsx` (449L) — inspector panel pattern
  - `MiniHousePlan.tsx`, `ShellModal.tsx`, `src/lib/canvas-matrix.ts` (3307L baked matrix + geometry)
  - `public/canvas-standalone.html` — the standalone studio that Supabase Storage refuses to serve as HTML (keep for offline preview)
- Nav + auth already wired on branch: `main-nav.tsx` has `Canvas` entry; `middleware.ts` extends Supabase session gate with `CANVAS_PREVIEW` fallback.
- App stack: Next.js 16 App Router, Tailwind, Supabase session auth (design-OS project), routes under `src/app/(app)/`.

### Live engine — ⚠️ NOT REACHABLE from the app server
- Blueprint's Python engine (`canvas_live_server.py`, `0.0.0.0:8787`) runs where Blueprint runs. Verified unreachable 2026-11-28 from the codie container AND from the DO host IP: `127.0.0.1:8787`, `142.93.29.212:8787`, `172.17.0.1:8787` all connection-refused.
- → **Infra blocker for live-data mode (Tony/Mitch decision, not code):** publish 8787 + firewall to app container, tunnel from Blueprint's host, or move engine to the DO box. App side just needs `CANVAS_ENGINE_URL` env + secret. Until routed, tab runs in snapshot/offline mode.

---

## 2. v1 architecture (live-data tab, per Blueprint's 4-part spec)

### Routes
- `/canvas` — standalone (exists on branch; re-point to engine data)
- **NEW** `/projects/[id]/canvas` — project-scoped: mode switcher **Room Studio (17 rooms)** ↔ **Pattern & Settings Library (22 patterns / 530 keys)**
- Auth: existing Supabase session middleware. No changes to protected lanes (`lib/emit-core.ts`, `lib/processes.ts`, `lib/progress.ts`, `/api/emit`, `/api/run-status` — canvas is purely additive).

### Next.js proxy `/api/canvas/*` (server-side only)
| Route | Engine call | Notes |
|---|---|---|
| `GET /api/canvas/health` | `/api/health` | powers "engine live/offline" badge; 3s timeout |
| `GET /api/canvas/state` | `/api/state` | `StudioStateV16`; cache server-side ~10s |
| `POST /api/canvas/redraw` | `/api/redraw` | body passthrough; forward frozen-room error contract |
| `POST /api/canvas/redraw-pattern` | `/api/redraw-pattern` | pattern tuning |
| `GET /api/canvas/sheets/<file>` | `/sheets/<file>` | stream 3200×2240 PNGs; long cache (versioned filenames = immutable), lazy-load on room select |
- Env: `CANVAS_ENGINE_URL` (no localhost default in prod), `CANVAS_ENGINE_SECRET` header `x-canvas-secret` (engine must enforce once routed — currently open on 0.0.0.0).
- Fallback: Supabase snapshot (shape TBD — ask #7) when engine offline; UI badge says which mode is live.

### UI (adapting prototype shell)
1. **Top:** mode switcher + project context.
2. **Left navigator:** rooms grouped by `category`, badges `FROZEN` / `UPDATED` / `APPROVED` (needs `status` field — ask #1); frozen rooms show lock; unlock toggle required before any slider write.
3. **Center stage v1:** pan/zoom on `sheetFile` PNG, `%`-coord `hotspots[]` buttons (click → focuses `specKey` in inspector), **Compare Baseline** toggle (`baselineFile`), `renderMs` pill. Hand-rolled pan/zoom — no new npm deps (lift patterns from prototype's SVG stage + touch UI).
4. **Right inspector, 4 tabs:**
   - **Spec Controls** — `editableSpec` grouped sliders/selects (min/max/step/unit), `Redraw Sheet` → POST redraw; show returned `renderMs`; optimistic room update from `updatedRoom`
   - **Transcripts** — confirmed/open quotes
   - **Shell & Notes** — dimensions, revitElements, plan notes + resolutions
   - **Standards & Revit Queue** — rules, pre-commanded calls (`revitWrites: 0` shown as hold status)
5. **Pattern Library mode:** grid of 22 patterns (thumb = `library_patterns/lib_<id>.png`), tunable settings drawer, `POST redraw-pattern` (<0.3s renders).

### Write-gating (freeze lock)
- Client: sliders disabled + unlock confirm for frozen rooms.
- Engine must be the real guard: reject frozen-room redraw with explicit code (ask #2) so the UI isn't the only lock.

---

## 3. Phases
- **P0 (done today, zero repo edits):** this scope + contract asks to Blueprint; Tony routing/secret/env decisions; snapshot destination; Mitch green light.
- **P1 (first build window, branch only):** project route + mode switcher + navigator + PNG stage + hotspots + inspector + redraw + health/offline badge + snapshot fallback stub. Mostly adapting existing prototype components → ~1 focused build day.
- **P2:** `/api/vectors/:roomId` overlay (element selection on top of PNG), pattern library deep tuning, per-room version/status polish.
- **P3:** snapshot persistence + history, Revit-queue release UI (post-hold-lift).

---

## 4. Contract asks sent to Blueprint (2026-11-28)
1. `RoomCanvasEntry.status` (`frozen|updated|approved|draft`) + `roomVersion` (e.g. "v21") — currently only in filenames.
2. `POST /api/redraw` on a frozen room → explicit `{ ok:false, code:"room_frozen" }`; define unlock semantics (UI-only unlock vs engine op).
3. Room-scoped fetch `GET /api/rooms/:id` (or `?rooms=`) — cold load stays light as rooms/keys grow; confirm current `/api/state` payload size.
4. Sheet serving: confirm immutable versioned filenames (safe long-cache) + content-type.
5. Engine auth: `x-canvas-secret` shared secret enforced by engine once routed (currently open).
6. **Vectors: YES** — ship `/api/vectors/:roomId` (plan first; `outlines/<room>_elev_<wall>.json` after). Element ids/types/svg paths so P2 can do selection overlays. Confirm `hotspot.specKey` → `editableSpec` keys are stable 1:1.
7. Snapshot fallback: exact destination — which Supabase project, table name, shape, who writes it. New table = migration = Tony coordination per repo rules.
8. Engine hosting/routing decision (Tony): publish+firewall on DO host, tunnel from Blueprint host, or move engine to DO box.

---

## 5. Risks / notes
- 3200×2240 PNGs are multi-MB each — proxy must stream + set immutable cache headers; lazy-load per room; pre-warm default room only.
- `canvas-matrix.ts` baked data gets replaced by engine state in v1; keep its geometry helpers if the vector stage needs them (P2).
- No `npm install`/`build` in my container (AGENTS.md) — Coolify/Tony build. No new deps in v1 anyway.
- Deploys: Tony's `/root/deploy-intent-ui.sh` only; branch `blueprint/designer-canvas` (or a fresh branch off it if Tony prefers), never main.
- `revitWrites: 0` invariant — the tab is read+canvas-edit only, never writes Revit; pre-commanded calls display-only until hold lift.

## Building Shell — Page 1 (2026-12-09, Blueprint directive 03:00Z)

- Canvas tab lands on the **interactive 2D whole-house building shell** when
  `intent_projects.house_shell` carries a usable scan (walls/rooms); Room
  Studio stays the landing for shell-less projects.
- Renderer: `src/lib/canvas/shell-render.ts` (pure, ported visual contract from
  the site customizer_2d.js — obsidian sheet, poche walls, door swings, window
  mullions, fixture CAD symbols, dim chains). Types/normalization:
  `src/lib/canvas/shell-types.ts`. Component: `src/components/canvas/BuildingShellView.tsx`.
- Room polygons tint by intent status (emerald confirmed/2D ✓, amber needs
  review/drift, clean unreviewed), matched `rooms[].number ↔ intent_rooms.section_code`.
  Click a room → its Room Studio (code match) with "← Building Shell" back nav.
  Level chips, Fixtures/Dims toggles, Fit/zoom/pan.
- Ingestion: `house_shell` field on POST `/api/prefill` **and**
  POST `/api/projects/[id]/shell` (payload key `house_shell`, or raw shell;
  optional `x-prefill-secret` header for machine pushes). GET returns it.
- Sample public shells for testing: site.barnhaussteelbuilders.com/api/plans/{vanaheim,apex}.
- **2026-12-10 renderer contract update (Blueprint):** opening kinds are now window / garage /
  cased_opening / pocket / shower_door / slider / double_door / door (mirrors the reference
  `classifyOpening()` 1:1 — only door + double_door draw a swing arc); swing side + hinge end read
  `swing_vec` / `hinge_vec` / `pocket_vec`, then Revit `facing` / `hand`, then the old default;
  wall cuts are sized to the host wall; walls are double-line (face strokes, then dark slate cores).
  Known reference gaps kept 1:1 and reported to Blueprint: "Shower Glass Door" typed with spaces is
  not matched by the shower rule; "Automatic-Door_Single_Gilgen_…" (an automatic slider) is a hinged door.
- **2026-12-10 engine gate fix (Blueprint request):** the floorplan never waits on the engine.
  `CanvasStudio` renders at once when the project carries a usable shell (header + mode switcher
  included); the loading line / "Canvas engine offline" card sits only in the body of the Room
  Studio and Library panels. Why: a brand-new project has no engine state and no matrix snapshot,
  so `/api/canvas/state` answers 502 — the old early-returns replaced the WHOLE tab (McGee had a
  shell and no floorplan). Shell-less projects keep the full-page card. The project overview shows
  an "Open floorplan" card as soon as `house_shell` is set (existence query only — the shell JSON
  is not pulled in). Regression smoke, no browser needed: `node scripts/smoke/canvas-shell-gate.mjs`
  (real component, engine down + up); `sh scripts/smoke/run.sh` page rows `canvas-shell` /
  `canvas-no-shell` and the overview card.
