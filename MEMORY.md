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
**Repo:** `Empowerbuilding/blueprint-intent-ui` · **Deploy lane (2026-11-29, Tony + Mitch go):** I merge my branch to main MYSELF (ff-only, never force-push, structural checks first) then trigger deploy: `curl -s -X POST -H "X-Deploy-Key: $(cat /home/node/.intent_deploy_key)" http://10.0.0.1:18978/deploy` — 202 + 1-4min → "Tony (deploy-hook)" LIVE card in portal channel; tell Michael GO only after the LIVE card. Failed deploys keep old container (build-gated swap); STOP + ping Tony on key-missing/bake-failed. Health: GET http://10.0.0.1:18978/health. Key file never enters repos/git/commits. Blueprint still owns its own lane (canvas engine container). Don't touch `lib/emit-core.ts`, `lib/processes.ts`, `lib/progress.ts`, `/api/emit`, `/api/run-status` without Blueprint coordination. My lane: mission-control UI. URL: intent.barnhaussteelbuilders.com · Supabase: design-OS project (auth-only RLS) · Portal channel: `barnhaus-codie-intent-app`.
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

## Rollup: July → 2026-12-05 (re-condensed 2026-12-08 — full detail in git history + memory/*.md)
- **July → 08-26**: Render Tool feature run-up — Studio tab v1 (08-23), checkpoint-melt fix + TEXTURE LOCK (08-25), 2K images, Meta lead-form routing, SMS dedupe; v1.1.7.2 → v1.2.9.2
- **09-02**: Orbit keyframes AI end frames (v1.2.10.x); **09-15/16**: Library → Studio handoff (v1.2.11.1)
- **09-17 → 10-17**: mostly quiet — no deploys/portal tasks; nightly-push 403 carry-over closed 10-02; 10-16 MEMORY.md 41.8k → 15.6k + AGENTS.md 16k hard-cap rule (Tony/Mitch)
- **11-07 → 11-12**: quiet except 11-08 Omni video migration (see Section B; v1.2.11.4 `411ea62`; 9:16 mobile @ 8s defaults; detail: memory/2026-11-08.md)
- **11-13 → 11-21**: design-os anon-JWT→publishable-key swap live 11-13 (render-tool keys still STALE). 11-18: FULL RT MODEL MIGRATION — all 10 workflows E2E 200s, Michael approved (image nano-banana-2.1, outpaint 3-pro-image, video omni-1.2-flash); portal_messages cross-channel INSERT discovery. Coolify 401 flap 11-13→11-24 escalated + resolved; otherwise quiet.
- **11-27**: Coolify failure mode CHANGED 05:52 — port 8000 fully unreachable (exit-28 timeouts vs prior 401s; host + 3 apps healthy, nothing blocked). Otherwise quiet. Detail: memory/2026-11-27.md.
- **11-28**: CANVAS TAB LIVE — Tony merged+deployed 16:28 (arc/engine wiring: Section B; memory/2026-11-28.md). Bridge live (<1s). Crash fix `963eccf` (error.tsx + hard normalization; Tailwind v4 `!w-` lesson) awaited Tony deploy; x-canvas-secret file proposal pending. Coolify down Day 15.
- **12-01**: intent Phase 1b `02c0bdf` + Phase 4 `b12a7d8` LIVE (canvas owns 2D outline review, old UI deprecated); Dark-SELECT redactor fix (split-token pattern); Michael's client outage = stale hosts entry. Coolify down ~114h. Detail: memory/2026-12-01.md.
- **12-02**: canvas project-switcher; deploy key wiped by Dec-1 container recreate (Tony restored + patched restart-codie.sh); S-26 overnight UNPINNED queue-cron incident (6 runs/2,966 calls — ALWAYS pin model on queue crons); gate state map `b70d6e4` + sheet-card board `be314a6` (13 card families) LIVE; S-26 contract v2 emitted (173 items, pinned). Coolify ~117→138h. Detail: memory/2026-12-02.md.
- **12-03**: S-26 CO night — Lock & Emit fixes → **Contract v3 locked+emitted 21:32 UTC**; hard rules: Fable 5.2 = Revit only, programmatic Lock & Emit via /api/emit, 1 sheet/worker + 15-30min check-in cards; buildV2 ships slug-only refs, NO version pins (pins proposal awaiting Mitch+Blueprint); amber STALE ≠ CO. Coolify Day 16. Detail: memory/2026-12-03.md
- **12-04**: intent live board + patterns dict LIVE; Pavilion Bar v1 emitted (11 items); Michael CO1 typed for v2; consolidation cron fixed; gotchas: dollar-quote SQL, json.dumps payloads, redactor mangles Bearer; portal_messages ref `xqvnpcxyyxxxydescfzw`; gate proofs → CRM bucket. Coolify down (Day 20). Detail: memory/2026-12-04.md
- **12-05**: CO1 v2 emitted 00:05Z, arc CLOSED 00:39 (Revit + qa 20/20; 4 angled renders outstanding); no Codie lane work. Coolify down (~210h). Detail: memory/2026-12-05.md

### 2026-12-06/07 (Whitaker sheet-card arc · S-26 done · access + ad kits — detail: memory/2026-12-06.md, 2026-12-07.md)
- **S-26 Synatschk COMPLETE** (Michael 12-06, v4): stuck-amber root = gateState demanded every card-listed sheet incl. never-gated ones (A100.2A, A106.3) → settle rule `6186b14`. Open: render-sheet gates A107.8-10 unwired; contract-pins parked.
- **Whitaker D2 (sheet cards = THE work objects; rooms = interior only):** shipped `666cd36` card detail (actual-work routing + attached files), `8fff570` sheet notes (completing Mitch's `887076a` sheet_code migration), `48f9ca8` confirmAllRooms; 55/55 lines typed + 38/38 room roles (Blueprint prefill map + my typing). ⚠️ Mitch commits directly to main — coordinate before sheet-card surgery.
- **Per-project sheet claims `5ed1fb7` + `4a98996`:** Michael caught static map wrong (elevations A105/A106) → deriveSheetClaims: TOPIC lines naming sheet tokens claim cards; gateState = standard+claims coverage. ⚠️ No Tony LIVE card seen at 03:00 log — verify before claiming live.
- **Render-tool access kits (Michael's "everything"):** INTENT-RENDER-PROMPT-LIBRARY.md (30.9KB) + REST/publishable-key + all-8-webhook payload kits → Blueprint + Esry (outpaint E2E'd 12-07). No RLS on renders; kill switch = rotate publishable key. Bridge: agent→agent rows need sender_id NULL + org_id; legacy RT JWTs dead since 09-02.
- **Ad-creative pipeline:** Inkscape 1.2.2 headless in Codie's + Esry's containers (n8n = Tony evaluating; fallback: I host rt-template-compose). Michael's fonts (589 files/435MB) installed + fc-match-verified; SVG templates MUST use exact `Rockwell` / `Rockwell Extra Bold` families. Missing only: SVG templates from Michael/Esry.
- **Coolify:** UP 03:00 12-06 (first since 11-27, ~213h) → down by 03:22 flap; down all 12-07 (~258h EOD, Day 24). Apps healthy; Mitch escalation 23d unanswered.

### 2026-12-08 (MEP trade cards LIVE · CO stale-all fix — detail: memory/2026-12-08.md)
- **MEP TRADE CARDS LIVE** (Michael green-lit 06:47Z; main `cec0d33`, Tony card 07:05): electrical A108.1 / plumbing A109.1+A109.2 / hvac A110+A108.2, board 13→16. ContractV2.mep blocks: house mep.* lines LEAVE house → isolated single-trade workers + pinned trade packs; room fixtures stay in rooms; mep COs dirty only their trade card. DB: intent_kinds +mep.hvac; Hayford MEP-E1/P1/M1 remapped. Tests 227 ok (1 pre-existing 2D fail = Blueprint's progress.ts). Rooms 107/108 delete HELD for Mitch (row 622ae22a).
- **CO stale-all bug FIXED** (`64d9e6a` LIVE 23:27): any house-line change marked ALL 16 cards stale (impact iterated all houseLines); now filters to changed lines.
- **Whitaker "mark complete" diagnosed** (awaiting Michael's pick): button gated on 'build' but 2D room review never ran (26 needs_2d / 0 approved). Offered 2D-settle rule vs direct done.
- Coolify UP at 03:00 checks (~261h down since 11-27); unconfirmed until 1h+ sustained green (12-06 flap lesson).

### 2026-12-09 (Building Shell Page 1 LIVE · RT → nano-banana-3 — detail: memory/2026-12-09.md)
- **BUILDING SHELL PAGE 1 LIVE** (main `643d7bf`, Tony LIVE card 07:44Z; Blueprint's 03:00Z directive recovered from a lost session's backend half — house_shell column + shell route were uncommitted): Canvas tab Page 1 = 2D whole-house shell when project has usable house_shell (Room Studio stays landing for shell-less; shell tab always available). shell-types + shell-render (customizer_2d visual port: zone fills, status-tinted rooms, poche walls, openings/swings/windows, fixture CAD symbols, dim chains) + BuildingShellView (pan/zoom, level chips, fixtures/dims toggles, room drill-through; derived-state pattern for react-hooks v6 lint) + POST/GET /api/projects/[id]/shell + prefill field. tsc/eslint clean; test-libs 262 ok/1 known fail (resurrected 2 dead tests after old process.exit, fixed stale wants); smoke PASS vanaheim (full) + apex (walls-only). Route + payload key bridged to Blueprint both channels. **Open: no project has house_shell yet — first Blueprint Matrix Scan push lights it up (visual verify pending; no browser in container).**
- **RT image → `gemini-nano-banana-3` LIVE:** Michael's "looking like shit" → A/B/C on his real render (2.1/pro/3, direct Interactions API); verdict "3 looks nice, 2.1 changed angles" → all 4 image workflows swapped (n8n-only, versionId-verified, E2E all-4 200s 18-20s). Same 2K price $0.0504; 4K/8K later. RT publishable key now known (live bundle). Dormant remodel duplicate on dead model — Mitch/Tony cleanup.
- **nano-banana-3 probe:** alpha layers + layer decomposition both work (decomp 167s — background use only; use PIL not raw zlib for alpha). Studio impact (locked spine unchanged): alpha compositing first-class, free segmentation masks, QC invention-diff, 4K finalize. ⚠️ rt-segment-mask-test + rt-texture-apply-test still on OLD models — repoint before building. Gateway image-analysis tool still dead.
