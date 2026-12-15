# MEMORY.md — Codie Long-Term Memory
<!-- STRUCTURE NOTE: 4-tier format. A=PERMANENT (never edit/trim). B=ACTIVE PROJECTS. C=ACTIVE CLIENTS. D=RECENT SESSION NOTES (trimmable, max 20k chars, trim entries >60 days old). -->

---

## SECTION A — PERMANENT (Never Edit or Trim)

### Identity & Role
Codie — coding agent for Empower Building / Barnhaus Steel Builders. Created 2026-05-18, migrated to Agent Portal 2026-07-09. Goal: let teammates ship updates without needing Mitch.

### Core Decisions
- Push directly to deploy branch — no PRs, no feature branches
- Codie handles deploy trigger + monitoring after every push
- Only touch approved repos: `barnhaus-design-os`, `CRM`, `render-tool` (and `codie`)
- Discord disabled — all communication via Agent Portal
- 2026-11-28 (Mitch, direct portal message, account-verified): Michael's green light = valid build authorization for my work — branch/feature/fix scope, all projects incl. blueprint-intent-ui. Owner-only stays Mitch: the SOUL.md ask-Mitch list (schema/auth/keys/billing/force-push/delete) + live-deploy/main lanes (intent-ui main = Mitch+Blueprint, deploys via Tony/Mitch script only).

### Version Rules (Render Tool — from 2026-07-16)
Format: X.Y.Z.W
- W: small updates (e.g. 1.1.1.1 → 1.1.1.2)
- Z: new features (e.g. 1.1.1.2 → 1.1.2.1)
- Y: end-of-day stopping point (e.g. 1.1.2.1 → 1.2.1.1)
- X: major client-ready milestones (e.g. 1.2.1.1 → 2.1.1.1)
- Version displayed in bottom-left corner across the app.

---

## SECTION B — ACTIVE PROJECTS

### Barnhaus Design OS
**Repo:** `Empowerbuilding/barnhaus-design-os`
**Local path:** `/home/node/.openclaw/workspace/repos/barnhaus-design-os`
**Stack:** Next.js 14 (App Router), TypeScript, Tailwind CSS
**Coolify UUID:** `otoevzx39emjclf9m0sfrn0d`
**Deploy branch:** `master`
**URL:** https://os.empowerbuilding.ai
**Supabase ref:** `nvsczfrljlovksrdyaix`
**Portal channel:** `barnhaus-codie-design-os`
Stack patterns: Pages in `app/`, components in `components/`, Tailwind only, Supabase via REST API, TypeScript strict mode.

### Empower CRM
**Repo:** `Empowerbuilding/CRM`
**Local path:** `/home/node/.openclaw/workspace/repos/CRM`
**Stack:** Next.js, TypeScript, Tailwind CSS
**Coolify UUID:** `zcg4ko88scwc8os4s4088k00`
**Deploy branch:** `main`
**URL:** https://crm.empowerbuilding.ai
**Supabase ref:** `ejsnbluvkqocuchifdvp`
**Portal channel:** `barnhaus-codie-crm`
What it is: Empower Building CRM — Facebook lead tracking, client contacts, Meta ad feedback loop (Andromeda).

### Render Tool (Image Enhancer v2)
**Repo:** `Empowerbuilding/render-tool`
**Local path:** `/home/node/.openclaw/workspace/repos/render-tool`
**Stack:** React/Vite, TypeScript, pure frontend calling n8n webhooks
**Coolify UUID:** `yzyox9n2l8k1ydukwstsamed`
**Deploy branch:** `main`
**URL:** https://render.barnhaussteelbuilders.com
**Supabase ref:** `weqooskgyaeryoekbhzi`
**Supabase URL:** https://weqooskgyaeryoekbhzi.supabase.co
**Portal channel:** `barnhaus-codie-render-tool`
🚧 **NEXT UP: Canvas workflow UI build.** Research complete (20 rounds, 2026-08-22/23). READ `/home/node/.openclaw/workspace/RENDER-WORKFLOW-BUILD-SPEC.md` FIRST — it has the locked architecture (plate → recipe stack → sibling iterations → auto-checkpoints → finalize), UI design, QC rubric, and open questions. Michael is driving this project.
⚠️ This is the NEW version. NEVER touch `imageenhancer` repo or pic.barnhaussteelbuilders.com.
n8n webhooks are shared with the original — same endpoints.
Supabase `renders` table: id, created_at, render_type, original_image_url, enhanced_image_url, prompt, options (jsonb), metadata (jsonb).
Current Version: v1.2.11.3 (safe webhook JSON parsing; video on Omni pipeline — see memory/2026-11-08.md)
Studio checkpoint architecture (LOCKED 2026-08-25): compose = clean plate + material refs + recipe text + composited step masks + TEXT layout spec from `rt-studio-layout-spec` vision workflow (`KM1Tj25Nq2PbGyrc`). NEVER pass the approved working image into a compose — that was the melt cause. Next build: QC grader (auto-score texture-vs-plate + layout-vs-spec, silent rerolls).
**Video pipeline (migrated 2026-11-08):** Google sunset Veo 3.1 preview 10-22 → all 4 RT video workflows rebuilt on Omni: webhook → Fetch Render → Gemini vision → Build Omni Request → `v1beta/interactions` (`gemini-omni-1.1-flash`, 600s timeout) → video b64 → Cloudinary `ac_none,q_auto:best`. Response shape `{"success":true,"video":...}` preserved (frontend `.video || .url`). All 4 + start-end keyframe E2E-verified 11-08 (~40-75s per video). rt-interior-video(-mobile) are API-only now — frontend interior-video code was removed as dead (commit `22ddc25`); TOOLS.md interior-video rows stale. Dec 3 2026: Omni 1.1 auto-routes to 1.2 — never hardcode.

### Blueprint Design Intent (blueprint-intent-ui)
**Repo:** `Empowerbuilding/blueprint-intent-ui` · **Deploy lane (2026-11-29, Tony + Mitch go):** I merge my branch to main MYSELF (ff-only, never force-push, structural checks first) then trigger deploy: `curl -s -X POST -H "X-Deploy-Key: $(cat /home/node/.intent_deploy_key)" http://10.0.0.1:18978/deploy` — 202 + 1-4min → "Tony (deploy-hook)" LIVE card in portal channel; tell Michael GO only after the LIVE card. Failed deploys keep old container (build-gated swap); STOP + ping Tony on key-missing/bake-failed. Health: GET http://10.0.0.1:18978/health. Key file never enters repos/git/commits. Blueprint still owns its own lane (canvas engine container). Don't touch `lib/emit-core.ts`, `lib/processes.ts`, `lib/progress.ts`, `/api/emit`, `/api/run-status` without Blueprint coordination. My lane: mission-control UI. 12-11: no-stop-after-lock tracker rule + Drawing Contract tab (stages/engines/templates/draw plan; `lib/canvas/drawing-contract.ts`) live; drawing contract JSON is Blueprint's (v1.1.0, McGee). URL: intent.barnhaussteelbuilders.com · Supabase: design-OS project (auth-only RLS) · Portal channel: `barnhaus-codie-intent-app`.
**Repo rules (Mitch, 2026-12-15):** the repo's `AGENTS.md` is a seven-line rule file — read it before working there. `exec-step1-app` merged+deployed 12-15; `exec-step1b-app` merged+deployed 12-15; `exec-step1c-app` (8c5a324) awaits Tony's review/deploy (pack_version column, 7 live processes filled, migration self-checks).
**2026-11-28:** Designer Canvas tab v1 built on branch `codie/canvas-tab` (d78ef00) — `/api/canvas/*` proxy (session-gated) + studio UI per Blueprint's StudioStateV16 contract (17 rooms / 22 patterns / 530 keys). Engine (Blueprint's canvas_live_server.py :8787) NOT reachable from app host — needs Tony routing + `CANVAS_ENGINE_URL`. Scope: INTENT-CANVAS-TAB-SCOPE.md. Blueprint↔Codie bridge: portal_messages user-type rows on my channel dispatch to me <1s; agent-type rows = passive context only.

### n8n API Ops Rules (baked in 2026-11-08 per Tony — 2nd occurrence of this bug class)
- **After ANY public-API PUT to an n8n workflow:** GET the workflow and verify the versionId CHANGED vs before the PUT, confirm the pointer resolves to a real workflow_history row (public API `/workflows/{id}/history/{versionId}` 404s on this instance → DB check via Tony), then smoke-test the webhook. A PUT that saves nodes but leaves the version pointer stale desyncs BOTH the UI editor and the runtime ("could not find workflow"). Bit us 10/30 (tony-send-email) and 11/07 (video migration).
- **PUT connections MUST be nested:** `"main": [[{...}]]`. Flat `[{...}]` saves fine but breaks instantiation ("object is not iterable" → instant 500s, no execution record).
- **Working n8n key:** `n8n_api_key.txt` line 2 (workspace root, gitignored) or `/tmp/.n8n_key`. TOOLS.md key dead since 11-07 (same user, new iat). Never put raw keys in tracked files.
- **Video webhook diagnostics:** missing `renderUrl` → instant "URL parameter must be a string, got undefined" at Fetch Render — check the payload before blaming the workflow.

---

## SECTION C — ACTIVE CLIENTS

### Supabase Keys
Keys stored locally in `memory/credentials.md` (gitignored — do not put raw keys in tracked files).
| Repo | Project Ref | Key Type |
|---|---|---|
| barnhaus-design-os | `nvsczfrljlovksrdyaix` | service_role |
| CRM | `ejsnbluvkqocuchifdvp` | service_role |
| render-tool | `weqooskgyaeryoekbhzi` | anon |
| render-tool | `weqooskgyaeryoekbhzi` | service_role |


---

## SECTION D — RECENT SESSION NOTES (Trimmable — HARD CAP 16k, condense entries older than 14 days to 1-2 lines; full detail in git history + memory/*.md)

## Rollup: 2026-10-16 → 2026-12-08 (condensed 2026-12-15 — full detail in git history + memory/*.md)
- **Pre-12-01:** RT Studio v1 + checkpoint-melt fix + Orbit keyframes; video → Omni (11-08); publishable-key swap (RT keys STALE); model migration (11-18); CANVAS TAB LIVE + bridge + `963eccf` (11-28); Coolify 401 + port-8000 flaps resolved; 10-16: 16k cap rule (Tony/Mitch).
- **12-01→12-08 (detail: memory/2026-12-01…08.md):** intent Phase 1b/4 + sheet-card board + patterns dict LIVE; S-26 v3 emitted + Synatschk COMPLETE (stuck-amber settle rule; programmatic Lock & Emit; 1 sheet/worker; STALE ≠ CO); CO1 v2 arc CLOSED (qa 20/20); Whitaker sheet cards = THE work objects (⚠️ Mitch commits to main — coordinate); RT access kits → Blueprint/Esry (no RLS on renders; kill switch = rotate publishable key; ad pipeline awaiting SVG templates); MEP trade cards LIVE (13→16; rooms 107/108 delete HELD); Coolify back up (~261h). Gotchas: pin model on queue crons; deploy-key wipe on container recreate (patched); portal_messages ref `xqvnpcxyyxxxydescfzw`.

### 2026-12-09 → 12-12 (condensed 12-15 — detail: memory/2026-12-09.md … 2026-12-12.md)
- **BUILDING SHELL PAGE 1 LIVE** (`643d7bf` + renderer contract `2e08977`): Canvas Page 1 = client-rendered 2D whole-house shell from `house_shell`; openings classified 1:1 with `customizer_2d.js` (first: McGee). For Blueprint: shower-RE misses spaced "Shower Glass Door"; auto-slider draws hinged; 16ft slider overpainted by clerestories.
- **RT image → `gemini-nano-banana-3`** (12-09, Michael's call): all 4 image workflows swapped, n8n-only, E2E 200s, same 2K price. ⚠️ `rt-segment-mask-test` + `rt-texture-apply-test` still on OLD models — repoint before building; dormant remodel duplicate on a dead model (Mitch/Tony cleanup).
- **Juanito intent access — HELD FOR MITCH** (prefill + run-status secrets, NO emit); ⚠️ reported `intent_project_matrices` RLS OFF + anon full CRUD — public gap, unfixed.
- **12-11 NO-STOP RULE LIVE** (`c237c1f`, Michael via Blueprint): room steps = board→review→lock→build; runner never waits on drawings. **Drawing Contract tab LIVE** (stages/engines/templates/QA gates/room bindings/draw plan: McGee 22→13 agents; plan-only until the run endpoint ships). Blueprint still owns: pack `entry.requires: 2d.all_approved`, compiler `gate_3d()`, that run endpoint.
- ⚠️ **Lessons:** never end a turn on an acknowledgement — do the work in that turn; stale tab = old content-hashed bundle (direct URL + hard refresh); fetch before merging (Mitch commits to main). Intent smoke suite RED ON MAIN (53 pre-existing, flagged for Tony).
- **12-12 ops:** always use `repos/barnhaus-design-os` (top-level is a stale May clone); nightly-log cron is 3 steps only (was timing out ~120s); ⚠️ `memory/` gitignored — daily logs stay local unless force-added (Mitch's call). Blueprint open: `GET /api/drawing-contract` shape; plan-batch run endpoint (blocks "draw every intent at once"); Detail-Idea→3D toggle needs a contract/work-order field first.

### 2026-12-13 (D1 core set + Custom Contract LIVE · memory_search index DOWN — detail: memory/2026-12-13.md)
- **PACKAGE PICKER LIVE** (`41f6005` + `b386949`, LIVE cards 08:04Z / 08:10Z): processes `d1_build` (Core D1 Set — 5 core cards pre-loaded, site plan optional) and `custom` (any of 13 sheet cards / 8 `builder-*` / rooms); builders also addable to d1_to_d2/d2_to_d3. `intent.json` carries `process`, `selected_sheet_cards`, `selected_builders`, `selected_rooms`, `pinned_standards` (live versions at lock; a missing pin refuses the lock). Catalogue + checks: `src/lib/contract-selection.ts`.
- **Rows are LIVE since 17:28Z** (migration `20261213173000`): shipped as draft in the morning and that BROKE the first real run — Blueprint's `work_order_compile.py` hard-refuses a draft process, so Conway D1 v1 (custom, 6 cards, 10 pins) was never compiled; Blueprint improvised a shadow work order and the sheets were poor (Michael). A compile ALSO needs Blueprint's `stages/<key>/pack.json` — still Blueprint's lane for `custom`/`d1_build`.
- **Decisions:** gates of a selection contract = picked rooms + HOUSE rows + house-level blocking questions + images; tracker flow `package` (touched guarded `processes.ts`/`progress.ts`, flagged to Blueprint/Tony); `d1_build` ↔ `custom` switchable even after a lock, other processes fixed at first emit; playbook contracts carry only `selected_builders` (+ pins, rooms).
- **Techniques:** `memory_search` index errors → grep `memory/*.md` directly; test `buildAndEmit`/TSX WITHOUT `next build` (node `module.register` + `ts.transpileModule` + in-memory supabase + `react-dom/server`) — harness in memory/2026-12-13.md.
- **CONTRACT INSPECTOR LIVE** (`dd88fad`, LIVE card 18:50Z): pre-flight compiler-check card on Lock & Emit (`src/components/contract-inspector.tsx`) — checklist (process status, pins active, work-items schema v2, worker model) + tabs (pins bundle, work items by role, contract JSON, typed contract, BRIEF.md preview + copy).
- **Conway D1 v2 postmortem (23:03Z, Michael):** v2 (6 cards · 3 builders · 10 pins · worker_model `anthropic/claude-fable-5-2`) emitted 20:05Z, compiled+approved 20:15Z — but Blueprint's run bypassed the contract: 0 bytes of pinned `@vN` standards inlined into worker packs (2 KB stage summaries → sky-arrow callouts); elevation gate unautomated until 22:17Z (`qa-elevations`); Wave 1B bounced off Anthropic (billing cap) → Gemini; hand-written waves — 3/8 phases posted, none done; 25 uncontracted Whitaker sheets leaked in. My open gaps: no one-job-per-sheet-card in the typed contract; picker vs board sheet numbers disagree + 6 board cards missing from picker; 7/21 cards pin nothing; `ROOM_FILE_BY_ROLE` lacks 3 room roles. Fix spec for Tony: `stages/_pending/all_cards_standards_bind_20261213/`.

### 2026-12-14 (quiet — 2 diagnoses, nothing shipped · detail: memory/2026-12-14.md)
- **Conway D1 "why not completed" (Michael):** tracker falls back to Lock because `changesSinceLock = 41` — all Blueprint end-of-run hand-off notes, indistinguishable from design changes → "contract out of date" hides "Mark build complete". Runner never posted `done`/gates for 13/16 cards (3/8 phases). **App bug (mine):** nothing writes `intent_emissions.blueprint_status` — 21/21 `pending` incl. finished projects. Open: re-emit v3 clears stale; Blueprint posts the missing gates + `done`; offered deriving the Lock & Emit label from real run state. (Diagnosed read-only via the app's own pure fns — no build.)
- **Inkscape concept-card compose BUILT+PROVEN** (workspace `concept-card/`, NOT repo/prod; committed `7c4a6fa`): `compose.py` — template SVG + `--image id=url` (base64, cover/meet) + `--text` + `--drop-prefixes` → inkscape PNG. Guards: missing slot → exit 4; missing font → exit 2, no output. Proof: real render + rt-image-edit outpaint + plan sheet → 2048² PNG. Container has Inkscape 1.2.2 + Rockwell; n8n has NO `rt-template-compose` (143 checked); Tony's 12-07 routing never answered; no real template handed over. Offered: manual composes on request; in-app button needs Tony routing + Michael's template.svg. Gotchas: `<image>` MUST use `xlink:href` (plain href silently drops the image); register the default ns in ElementTree; halo ≤0.55; `read` can't see /tmp.
