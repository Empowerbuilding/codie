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

## Rollup: July → 2026-11-28 (re-condensed 2026-12-06 — full detail in git history + memory/*.md)
- **July → 08-26**: Render Tool feature run-up — Studio tab v1 (08-23), checkpoint-melt fix + TEXTURE LOCK (08-25), 2K images, Meta lead-form routing, SMS dedupe; v1.1.7.2 → v1.2.9.2
- **09-02**: Orbit keyframes AI end frames (v1.2.10.x); **09-15/16**: Library → Studio handoff (v1.2.11.1)
- **09-17 → 10-17**: mostly quiet — no deploys/portal tasks; nightly-push 403 carry-over closed 10-02; 10-16 MEMORY.md 41.8k → 15.6k + AGENTS.md 16k hard-cap rule (Tony/Mitch)
- **11-07 → 11-12**: quiet — no commits/deploys/portal tasks; only consolidation commits (`80b8aa0`, `073573a`)
- **11-08**: Omni video migration — 4 RT video workflows rebuilt on Interactions API (see Section B), E2E-verified; v1.2.11.4 (`411ea62`); 9:16 mobile @ 8s defaults locked (detail: memory/2026-11-08.md)
- **11-13 → 11-17**: design-os anon-JWT→publishable-key swap auto-deployed 11-13 (closed design-os side of key-rotation carry-over; render-tool keys still STALE). Coolify 401 flapping from 11-13 ~16:00 → continuous 11-14 04:22, escalated to Mitch 11-15 — RESOLVED ~11-24/25. Otherwise quiet.
- **11-18**: FULL RT MODEL MIGRATION — all 10 workflows (image→`gemini-nano-banana-2.1`, outpaint→`gemini-3-pro-image`, videos→`gemini-omni-1.2-flash`), all E2E 200s, Michael approved. Portal discovery: `portal_messages` cross-channel INSERT works.
- **11-19 → 11-21**: quiet — Coolify 401 Days 6-8 (~203h, resolved ~11-24/25); Tony model-swap pending. Standing carry-overs unchanged.
- **11-27**: Coolify failure mode CHANGED 05:52 — port 8000 fully unreachable (exit-28 timeouts vs prior 401s; host + 3 apps healthy, nothing blocked). Otherwise quiet. Detail: memory/2026-11-27.md.
- **11-28**: CANVAS TAB LIVE — Tony merged+deployed 16:28 (arc/engine wiring: Section B; memory/2026-11-28.md). Bridge live (<1s). Crash fix `963eccf` (error.tsx + hard normalization; Tailwind v4 `!w-` lesson) awaited Tony deploy; x-canvas-secret file proposal pending. Coolify down Day 15.

### 2026-12-01 (Phases 1b & 4 LIVE · Dark-SELECTs solved)
- blueprint-intent-ui: Phase 1b `02c0bdf` (project-scoped canvas + matrix persistence) + Phase 4 `b12a7d8` (old-UI deprecation, canvas owns 2D outline review) both LIVE. Dark-SELECTs: tool-layer redactor mangled literal `'Bearer '` strings → hardened all tools to split-token pattern. Michael client outage: stale hosts entry bypassing Cloudflare → removed, resolved. Coolify port 8000 unreachable all day (~114h down; standing Mitch escalation).

### 2026-12-02 (Sheet-card board arc · S-26 model-pinning incident — detail in memory/2026-12-02.md)
- Canvas project-switcher `4e7af8d`+`ab8e2e0`; deploy key wiped by Dec-1 container recreate — Tony restored + patched restart-codie.sh to re-inject. S-26 overnight garbage: D2 queue cron created UNPINNED → 6 runs / 2,966 tool calls on `gemini-3.8-flash` (pure routing failure, not provider). Lesson: ALWAYS pin model on queue crons.
- Shipped `b70d6e4` (LIVE 19:41): gate state map, emit-v2 room context_packs + worker_model, `/api/standards` pin resolver (404 = hard stop). Shipped `be314a6` (LIVE 21:23): sheet-card board — 13 card families, dependency encoding + open-space disposition, Tony-approved. Dec-3 early (in 12-02 file): routing fix `fc275ac`, Juanito specs `3fad606`, S-26 contract v2 emitted 00:38:47Z (173 items, pinned). Coolify ~117→138h.

### 2026-12-03 (S-26 change-order night · Contract v3 emitted — detail in memory/2026-12-03.md)
- Michael drove full change-order loop (ext elevations + sections): 13 lessons accepted 04:27–05:31; he compiled ALL 4 learnings docs himself (~188-278KB each, all over the 40KB alarm — graduation queue is real, Blueprint's lane). Run phases: v2 emitted → CO1 waves 06:20 → Gates B→F queue (interiors/sections/details/site/energy) self-driving overnight.
- Amber STALE noise resolved: 8 STALE cards = room-108 shell_changed runner/scan state + specs whitespace re-save — NOT a CO; advised no mid-run re-emit. Emit dry-run "nothing new to emit" was correct (lessons/standards ≠ contract content).
- **Dormant wiring finding (verified code+DB):** buildContractV2's refine() can stamp title+version into pack refs, but buildV2 never passes input.standards → contracts ship slug-only refs, NO version pins; actual pinning lives in Blueprint's runner manifest. Wrote INTENT-CONTRACT-PINS-PROPOSAL.md (activate pins in emit-core.ts buildV2; Blueprint-lane coordination required). Awaiting Mitch + Blueprint.
- 21:40: Gemini Carbon vs Fable 5.2 model-drift on Gate D1 handled; Lock & Emit page fixes (`ab17a00` v3 button permanently visible, `167e45d`/`1a20bcf` channel routing + `4b7f209` missing-variable fix) → **Contract v3 locked + emitted 21:32 UTC.** 4 hard rules: Fable 5.2 strictly for Revit, programmatic Lock & Emit via /api/emit, 1 sheet per worker + 15-30min check-in cards, contract-gated execution. Blueprint confirmed standards in library (details-standard v3, d2-playbook v2, a107-interiors v2, a400-stairs v1, a106-5–8 v2).
- Coolify port 8000 down all day (~148→162h, Day 16); apps healthy; standing Mitch escalation. Carry-overs: render-tool Supabase key rotation, QC grader, n8n test cleanup, memory_search index, Coolify port 8000.

### 2026-12-04 (Pavilion Bar v1 EMITTED · intent live board · cron fixed — detail in memory/2026-12-04.md)
- **Intent live board (Michael's ask):** `3f74383` LIVE 08:12 — VisionPoller 15s auto-refresh, staleness header, gates render on carried passes, carried-dedupe newer-emission wins; `70428dd` LIVE 09:39 — /blueprint/patterns live pattern dictionary from engine state. Runner @v4 rows flowing after 08:14 bridge ping.
- **Pavilion Bar (Hayford 29d531a2, room 101):** 14 decision lines verified 14/14 vs COMMERCIAL_BARS.md v1 → GATES VERIFIED → Tony dry-run caught v2 kind-gate fail (lines untyped) → typed all 14 via REST PATCH (existing kinds only, zero vocab changes) → **v1 EMITTED 11:06:27Z, 11 work items.** Blueprint modeled/sheeted/rendered from real contract; 4 commercial stencils live (28 patterns/669 keys).
- **Michael CO1 (12-05 00:10, direct order "run a change order and emit"):** 5 typed lines (pendants, underbar wrap + ADA wing, millwork, canopy fascia, 36" bar top); old canopy line superseded via app semantics; GATES VERIFIED for v2 (expect 15 items + 3 context) → Tony. Watch cron on v2 + CO waves.
- Coolify flapped 11:06–11:40 then down (~186h, Day 20); daily-consolidation cron FIXED (timeout + model pin; tsc 5.9.3 local). Lessons: dollar-quote SQL INSERTs; python json.dumps payloads; redactor mangles Bearer strings — vary on 401s. portal_messages = portal ref `xqvnpcxyyxxxydescfzw` (col `channel_id`); gate proofs → CRM bucket `docs/blueprint/`.

### 2026-12-05 (CO1 v2 arc closed · Coolify flap — detail in memory/2026-12-05.md)
- **CO1 v2 EMITTED 00:05:17Z (15 work items), arc CLOSED by 00:39** (closes 12-04 carry): dry run matched prediction; Revit + qa 20/20 + A106.1 v2 sheet done; only 4 angled 2K renders outstanding (Enscape/Blueprint lane). Main + Tony + Blueprint closed it in ~25 min; Michael watched live. No Codie lane work — no commits/deploys/portal tasks.
- **Coolify FLAP:** up 00:40 → down 01:10–02:52 → up 03:00 → down rest of day (~210h since 11-27 05:52; apps healthy; standing Mitch escalation, 21d). No recovery confirmation until 1h+ sustained green.

### 2026-12-06 (Blueprint render-tool access granted)
- Michael's go: access kit via bridge (blueprint-michael; **sender_id NULL** required) — publishable key (renders has NO RLS = full CRUD), webhook payloads, `maca`=Michael's profile_id. Blueprint confirmed 06:15, key in its .secrets. No service key; no deletes. Legacy render-tool JWTs dead since 09-02; live app uses publishable key.
