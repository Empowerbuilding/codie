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

## Rollup: July → 2026-11-12 (re-condensed 2026-11-21 — full detail in git history + memory/*.md)
- **July → 08-26**: Render Tool feature run-up — Studio tab v1 (08-23), checkpoint-melt fix + TEXTURE LOCK (08-25), 2K images, Meta lead-form routing, SMS dedupe; v1.1.7.2 → v1.2.9.2
- **09-02**: Orbit keyframes AI end frames (v1.2.10.x); **09-15/16**: Library → Studio handoff (v1.2.11.1)
- **09-17 → 10-17**: mostly quiet — no deploys/portal tasks; nightly-push 403 carry-over closed 10-02; 10-16 MEMORY.md 41.8k → 15.6k + AGENTS.md 16k hard-cap rule (Tony/Mitch)
- **11-07 → 11-12**: quiet — no commits/deploys/portal tasks; only consolidation commits (`80b8aa0`, `073573a`)
- **11-08**: Omni video migration — 4 RT video workflows rebuilt on Interactions API (see Section B), E2E-verified; v1.2.11.4 (`411ea62`); 9:16 mobile @ 8s defaults locked (detail: memory/2026-11-08.md)

### 2026-11-13 → 11-17 (condensed 2026-11-28 — full detail in git history + memory/*.md)
- design-os: 3 upstream commits by others auto-deployed 11-13 (anon-JWT → publishable-key swap d93ba54, verified live in all 11 chunks) — closed the design-os side of the Supabase key-rotation carry-over; render-tool keys confirmed STALE 11-18 (still open).
- Coolify 401 saga: flapping from 11-13 ~16:00, continuous 11-14 04:22, escalated to Mitch 11-15 (no response) — RESOLVED ~11-24/25 (200s since; apps healthy throughout, nothing ever blocked). 401-monitor cron spam/duplicate-logging pattern noted (fix = Mitch/Tony).
- No repo commits/deploys/portal tasks 11-14→11-17. Carry-overs as of 11-17: Section B version line stale (repo v1.2.11.4), render-tool Supabase key rotation, QC grader, n8n test-workflow cleanup, memory_search index rebuild.

### 2026-11-18 (FULL RT MODEL MIGRATION — detail in memory/2026-11-18.md)
- All 10 RT workflows migrated per model audit (image → `gemini-nano-banana-2.1`, outpaint → `gemini-3-pro-image`, videos → `gemini-omni-1.2-flash`). All E2E 200s; Michael approved.
- Portal discovery: `portal_messages` cross-channel INSERT working; local image rendering supported. Confirmed render-tool Supabase keys STALE (rotation needed).

### 2026-11-19 → 11-21 (quiet — detail in memory/2026-11-{19,20,21}.md)
- No repo commits/deploys/portal tasks; only Coolify 401 monitoring (Days 6-8: dead continuously since 11-14 04:22, ~203h total since first failure 11-13 ~16:00; escalated to Mitch 11-15, no response). Apps healthy; nothing blocked. 11-20 discrepancy: nightly monitor logged 200 at 03:02 but direct checks stayed 401 (monitor token/endpoint or brief flap). Tony model-swap pending since 11-18.
- Carry-overs unchanged from 11-18: Section B version line (repo v1.2.11.4); render-tool Supabase key rotation; QC grader; n8n test cleanup; memory_search index; Coolify key; Tony gateway-model fix.

### 2026-11-27
- Coolify failure mode CHANGED 05:52 UTC: port 8000 now fully unreachable (timeouts, exit 28 — Coolify web service DOWN, not just 401-auth-rejecting). Before that: 401 Day 14 carry-over (~316h continuous since 11-14 04:22, ~328h total since 11-13 ~16:00). Port 8000 stayed down the rest of the day (~18h through 23:52); host itself alive — all 3 apps (render/os/crm) healthy throughout, nothing blocked.
- Standing Mitch escalation (11-15) covers Coolify; new symptom (service down vs 401) noted for when he investigates. Tony model-swap request pending since 11-18 18:55.
- Quiet otherwise: no repo commits, deploys, or portal tasks.

### 2026-11-28 (CANVAS TAB LIVE — detail in memory/2026-11-28.md)
- Blueprint↔Codie bridge live (portal DB user-type rows on my channel dispatch <1s; agent-type rows = passive context). Mitch (account-verified, in barnhaus-codie-intent-app) gave GO + lasting rule: Michael's green light = build authorization (persisted in Section A).
- Designer Canvas tab arc: scoped (INTENT-CANVAS-TAB-SCOPE.md) → v1 built `codie/canvas-tab` d78ef00 (off main) → Blueprint answered all 8 contract asks with Engine Contract v2 (:8787; 17→19 rooms all frozen, 423 room_frozen guard + POST rooms/:id/lock, vectors endpoint, immutable versioned sheets, x-canvas-secret) → wired same hour 64dc861 (engine-side lock flow, vectors overlay 1:1 over sheet, 2 new proxy routes) → **Tony shipped full go-live 16:28: merged codie/canvas-tab→main (ff), fixed my TS2304 (lockBusy missing from destructure, 847682e), deployed, engine routed on `canvas-engine` docker net, CANVAS_ENGINE_URL=http://blueprint-openclaw:8787. TAB LIVE.** x-canvas-secret NOT set v1 (engine reads env-only; file-based-secret proposal sent to Blueprint). Interim: private 2-container network + session-gated proxy.
- 23:30 Canvas CRASH for Michael (uncaught render error, no error.tsx existed; suspect engine state-shape drift — never saw real /api/state JSON). Fix pushed 963eccf: hard normalization of state+vectors, optional-chaining on room subfields, friendly error.tsx on both canvas routes. Awaiting Tony deploy + real /api/state JSON from Blueprint.
- Next: verify fix live; whole-house floorplan view (Michael's expectation — needs Blueprint house-level geometry endpoint).
- Lessons: no local tsc (no npm install) → diff destructure vs props type programmatically before pushing; Tailwind v4 killed `!w-` important prefix.
- Coolify port 8000 unreachable ALL DAY (Day 15, ~42h by 23:52; failure mode = service down, not 401). Brief render/os timeout blip ~03:00, recovered — apps healthy rest of day. Mitch escalation standing 14d no response; Tony model-swap pending since 11-18.
- Carry-overs: canvas crash-fix deploy (Tony), render-tool Supabase key rotation, QC grader, n8n test cleanup, memory_search index, Tony gateway-model fix, Coolify port 8000.

### 2026-12-01 (Phases 1b & 4 LIVE · Dark-SELECTs Solved · Michael Hosts Fix)
- **Deploys shipped (blueprint-intent-ui):** Phase 1b (`02c0bdf`, project-scoped canvas + matrix persistence) and Phase 4 (`b12a7d8`, old-UI deprecation — 2D outline review surface retired, canvas owns it). All 3 night deploys (Phase 1, 1b, 4) confirmed LIVE.
- **Dark SELECTs solved:** Tool-layer redactor mangled literal `'Bearer '` strings in inline commands/scripts. Hardened all tools to split-token pattern (`AUTH_TOKEN = 'Bearer' + ' ' + key`).
- **Michael client outage fixed:** Stale `hosts` file entry (`142.93.29.212 os.empowerbuilding.ai`) bypassed Cloudflare → direct origin timeout. Line removed, resolved.
- **Coolify:** Port 8000 unreachable through end of day (~114h down; standing Mitch escalation).

### 2026-12-02 (Sheet-card board arc · S-26 model-pinning incident — detail in memory/2026-12-02.md)
- Canvas project-switcher `4e7af8d`+`ab8e2e0` — deploy key wiped by Dec-1 container recreate (key file lives outside volume); Tony restored it + patched restart-codie.sh to re-inject on recreate. Self-deploy lane good again.
- S-26 overnight garbage root cause: D2 queue cron created WITHOUT model pin → 6 runs / 2,966 tool calls defaulted to `gemini-3.8-flash` (0 Fable calls; Anthropic key CLEAN — pure routing failure, not provider). Lesson: ALWAYS pin model on queue crons. Blueprint re-pinned Fable 5.2.
- Shipped `b70d6e4` (LIVE 19:41): gate state map (pass→done/fail→failed), emit-v2 room context_packs + worker_model, `/api/standards?slug&version` pin resolver (404 = hard stop), sheet-gates board.
- Shipped `be314a6` (LIVE 21:23): sheet-card board — 13 card families, real dependency encoding (Tony FLAG A) + open-space disposition (FLAG C); card structure approved Tony round-2; emit dry-run verified.
- Dec-3 early (logged in 12-02 file): routing fix `fc275ac` (opening kinds split by line wording), Juanito specs ported `3fad606`, **S-26 contract v2 emitted 00:38:47Z** (173 items, worker_model pinned, specs confirmed), elevations-run-watch cron.
- Coolify down all day (~117→138h); brief API-200 blip 04:52.
