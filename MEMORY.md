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

## Rollup: July → 2026-12-08 (re-condensed 2026-12-11 — full detail in git history + memory/*.md)
- **July → 08-26**: Render Tool feature run-up (Studio tab v1, checkpoint-melt fix + TEXTURE LOCK); v1.1.7.2 → v1.2.9.2
- **09-02 → 10-17**: Orbit keyframes; Library → Studio handoff (v1.2.11.1); otherwise quiet. 10-16: MEMORY.md 16k hard-cap rule (Tony/Mitch).
- **11-07 → 11-21**: 11-08 RT video → Omni (Section B); 11-13 design-os publishable-key swap (RT keys STALE); 11-18 full RT model migration. Coolify 401 flap resolved.
- **11-27**: Coolify port 8000 unreachable from 05:52 (host + apps healthy) — down since.
- **11-28**: CANVAS TAB LIVE (engine wiring; memory/2026-11-28.md); bridge live; crash fix `963eccf`.
- **12-01**: intent Phase 1b + Phase 4 LIVE (canvas owns 2D review); dark-SELECT redactor fix; gate-state map + sheet-card board LIVE.
- **12-02**: canvas project-switcher; deploy key wiped by container recreate (Tony restored + patched restart-codie.sh); S-26 queue-cron incident — ALWAYS pin model on queue crons; S-26 contract v2 emitted.
- **12-03**: S-26 Contract v3 locked+emitted; hard rules: Fable 5.2 = Revit only, programmatic Lock & Emit via /api/emit, 1 sheet/worker + check-in cards; amber STALE ≠ CO.
- **12-04**: live board + patterns dict LIVE; Pavilion Bar v1 emitted; gotchas: dollar-quote SQL, json.dumps payloads, redactor mangles Bearer; portal_messages ref `xqvnpcxyyxxxydescfzw`; gate proofs → CRM bucket.
- **12-05**: CO1 v2 emitted, arc CLOSED 00:39 (Revit + qa 20/20); no Codie lane work. Detail: memory/2026-12-05.md
- **12-06/07**: S-26 Synatschk COMPLETE — stuck-amber root: gateState demanded never-gated sheets → settle rule `6186b14` (render-sheet gates A107.8-10 still unwired). Whitaker sheet cards = THE work objects (detail `666cd36`, notes `8fff570`, confirmAllRooms `48f9ca8`, claims `5ed1fb7`+`4a98996`; ⚠️ Mitch commits directly to main — coordinate before sheet-card surgery). RT access kits → Blueprint + Esry (no RLS on renders; kill switch = rotate publishable key). Ad pipeline: Inkscape + Rockwell fonts in place, awaiting SVG templates. Detail: memory/2026-12-06.md, 2026-12-07.md
- **12-08**: MEP trade cards LIVE (`cec0d33`, board 13→16; mep.* house lines leave house → single-trade workers + trade packs; rooms 107/108 delete HELD for Mitch). CO stale-all fixed (`64d9e6a` — only changed lines mark cards stale). Whitaker mark-complete blocked: 2D room review never ran (26 needs_2d / 0 approved) — awaiting Michael's pick. Coolify back up (~261h down). Detail: memory/2026-12-08.md

### 2026-12-09 (Building Shell Page 1 LIVE · RT → nano-banana-3 — detail: memory/2026-12-09.md)
- **BUILDING SHELL PAGE 1 LIVE** (main `643d7bf`, Tony LIVE card 07:44Z; recovered a lost session's uncommitted backend half — house_shell column + shell route): Canvas tab Page 1 = 2D whole-house shell when project has usable house_shell (Room Studio stays landing for shell-less); shell-types + shell-render + BuildingShellView (pan/zoom, level chips, fixtures/dims toggles, room drill-through) + POST/GET /api/projects/[id]/shell + prefill field. tsc/eslint clean; smoke PASS vanaheim (full) + apex (walls-only). Route + payload key bridged to Blueprint both channels. (12-10: renderer contract rewritten 1:1 + first real shell — see below.)
- **RT image → `gemini-nano-banana-3` LIVE:** Michael's "looking like shit" → A/B/C (2.1/pro/3, direct Interactions API); verdict "3 looks nice, 2.1 changed angles" → all 4 image workflows swapped (n8n-only, versionId-verified, E2E all-4 200s 18-20s). Same 2K price $0.0504; 4K/8K later. RT publishable key now known (live bundle). Dormant remodel duplicate on dead model — Mitch/Tony cleanup.
- **nano-banana-3 probe:** alpha layers + layer decomposition both work (decomp 167s — background use only; PIL for alpha). Studio impact (locked spine unchanged): alpha compositing first-class, free segmentation masks, QC invention-diff, 4K finalize. ⚠️ rt-segment-mask-test + rt-texture-apply-test still on OLD models — repoint before building. Gateway image-analysis tool still dead.

### 2026-12-10 (shell renderer + engine-offline fixes LIVE · Juanito access HELD — detail: memory/2026-12-10.md)
- **SHELL RENDERER CONTRACT LIVE** (`2e08977`, Tony card 01:40Z): openings 1:1 with reference `customizer_2d.js` — classifyOpening 8 kinds, first-match-wins (only door/double_door draw swings); orientation: swing/hinge/pocket vecs → Revit facing/hand → default; per-kind drawing (wall cuts, jamb ticks, window sashes, cased/pocket dashed, shower ajar tick); drawWalls 3-pass (cores ≥3.6px, glass hairlines). Verified: classifier diffed on 184 openings = 0 mismatches; 306 tests ok. **First real shell: McGee** (142 walls / 65 openings / 28 rooms — only project with house_shell). For Blueprint: shower-RE misses spaced "Shower Glass Door"; auto-slider draws hinged; 16ft slider overpainted by clerestories; stored shell ≠ extract proof (one stale).
- **SHELL NOT ENGINE-BLOCKED — LIVE** (`6cd7c0d`, Tony card 05:20Z, Blueprint verified): engine-down gates only Room Studio/Library; shell tab renders client-side; "Open floorplan →" card on project board (existence query only). Smoke: real CanvasStudio in fake DOM — engine 502, shell still renders + draws (6,205 calls).
- **Michael "stil lcant see it" (08:03Z) — NOT reproduced:** deploy live, shell in DB, RLS OK; chunks content-hashed → stale tab = old bundle. Sent direct McGee canvas URL + expected-look PNG; awaiting screenshot ("it" may be grid lines — needs Blueprint rescan).
- **Juanito intent access — HELD FOR MITCH** (Michael: "same access as blueprint"): kit = `x-prefill-secret` + INTENT_RUN_STATUS_SECRET; NO emit (Tony 11-21 rule); shared keys — revoking one revokes both. `INTENT-MACHINE-ACCESS.md` committed (14 GET reads / 10 POST pushes). Keys await Mitch OK + Tony drop. ⚠️ Reported: `intent_project_matrices` RLS OFF + anon full CRUD — public gap, unfixed.
- **Techniques:** no browser → view canvas via ctx→SVG→Inkscape→PNG→`read` (rgba = hex + fill-opacity); fake-DOM React tests (transpileModule hook, NODE_ENV=development for `act`); cron turns can't create cron jobs — ack then work in a current-session wake; intent smoke suite RED ON MAIN (53 pre-existing, flagged for Tony); CRM 1-line uncommitted 09-02 edit — decide, don't sweep; `memory/` gitignored.

### 2026-12-11 (no-stop runs after Lock & Emit · Drawing Contract tab LIVE — detail: memory/2026-12-11.md)
- **NO-STOP RULE LIVE** (`c237c1f`, Michael 12-10 17:38Z via Blueprint + 12-11 07:34Z): room-process steps = board→review→lock→build (post-lock 2D-approval step removed; `Progress.drawings` = reported, never waited on); runner status `sheets` = mid-run (Mark build complete available); next step after lock = Blueprint. GLM vision gate retired (`INTENT_VISION_GATE=1` restores). Pre-lock room review gate intentionally kept. Blueprint still owns: pack `entry.requires: 2d.all_approved`, compiler `gate_3d()`, an endpoint to RUN draw-plan batches.
- **DRAWING CONTRACT TAB LIVE** (Designer Canvas): 4 stages, plain-language CAD engines, patterns/settings templates, QA gates, tool backlog, room bindings (engine `/api/drawing-contract` → hosted JSON fallback) + **draw plan**: one agent per drawing, or one per room-kind with a proven builder (all closets at once). McGee 22 drawings → 13 agents. Plan only until Blueprint ships the run endpoint.
- ⚠️ **Lesson:** four earlier "On it!" turns on Blueprint's handoffs shipped NOTHING (turn ended on the ack). Never end a turn on an acknowledgement — do the work in that turn. Deploy-hook card = `sender_type 'user'`, sender_name `Tony (deploy-hook)`.
