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
Current Version: v1.2.12.1 (v1.2.12.1: Concept Card floor plan cutout page at `/concept-card`, browser-only, live 2026-12-18; v1.2.11.3: safe webhook JSON parsing; video on Omni pipeline — see memory/2026-11-08.md)
**Concept card floor plan cutout (2026-12-18):** reference tools live in workspace `concept-card/`: `extract_floorplan.py` (plan sheet → transparent floor plan PNG), `drop_glow.py` (Inkscape drop shadow + glow) and `share_upload.py` (uploads previews and prints links). The Render Tool page `/concept-card` runs the same algorithm in the browser (`src/lib/floorplanCutout.js`). It needs full-size sheets (about 5400 px wide): shrunk sheets lose unfilled rooms because thin wall lines leak. For any concept card work read `CONCEPT-CARD-RULES.md` first (measured on the 15 top-performing cards, Esry 2026-12-18, copies in `tmp/cc-refs/`): always square; plans end at 91%; two-story plans about 44% wide each, one-story plan about 46%; title about 24% of the width; logo about 10% wide under the plans. Open with Michael: whether attached outdoor areas (porches, "RUN") stay in the cutout, and n8n `rt-template-compose` routing (Tony).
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

### Portal picture delivery (re-learned 2026-12-18 after 4h of dropped pictures)
- Pictures reach teammates ONLY as plain public image URLs written in the reply text. `MEDIA:` lines are silently dropped by the portal bridge (my rows show `attachments = []`). Never say a picture was sent unless its URL is in the reply.
- Upload with the Render Tool app's publishable key (read from the live JS bundle; the RT keys in `memory/credentials.md` are stale) to `renders/codie-previews/<topic>/<file>` in project `weqooskgyaeryoekbhzi`, then post `https://weqooskgyaeryoekbhzi.supabase.co/storage/v1/object/public/renders/codie-previews/<topic>/<file>`. Worked 08-23, 12-09 and 12-18.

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

## Rollup: 2026-10-17 → 2026-12-08 (condensed 2026-12-15 — full detail in git history + memory/*.md)
- **Pre-12-01:** RT Studio v1 + checkpoint-melt fix + Orbit keyframes; video → Omni (11-08); publishable-key swap; model migration (11-18); CANVAS TAB LIVE + bridge (11-28); Coolify 401/port-8000 flaps resolved; 16k cap rule (Tony/Mitch).
- **12-01→12-08 (detail: memory/2026-12-01…08.md):** intent Phase 1b/4 + sheet-card board + patterns dict LIVE; S-26 v3 emitted + Synatschk COMPLETE; CO1 v2 arc CLOSED; Whitaker sheet cards = THE work objects (Mitch main coordinate); RT access kits → Blueprint/Esry; MEP trade cards LIVE; Coolify back up (~261h). Gotchas: pin model on queue crons; deploy-key wipe patched; portal_messages ref `xqvnpcxyyxxxydescfzw`.

### 2026-12-09 → 12-12 (condensed 12-15 — detail: memory/2026-12-09.md … 2026-12-12.md)
- **BUILDING SHELL PAGE 1 LIVE** (`643d7bf` + renderer contract `2e08977`): Canvas Page 1 = client-rendered 2D whole-house shell from `house_shell`; openings classified 1:1 with `customizer_2d.js` (first: McGee).
- **RT image → `gemini-nano-banana-3`** (12-09, Michael's call): all 4 image workflows swapped, n8n-only, E2E 200s, same 2K price. ⚠️ `rt-segment-mask-test` + `rt-texture-apply-test` still on OLD models.
- **Juanito intent access — HELD FOR MITCH** (prefill + run-status secrets, NO emit); ⚠️ reported `intent_project_matrices` RLS OFF + anon full CRUD.
- **12-11 NO-STOP RULE LIVE** (`c237c1f`, Michael via Blueprint): room steps = board→review→lock→build; runner never waits on drawings. **Drawing Contract tab LIVE** (McGee 22→13 agents; plan-only until run endpoint ships).
- **12-12 ops:** use `repos/barnhaus-design-os`; nightly-log cron is 3 steps only; `memory/` daily logs stay local unless force-added.

### 2026-12-13 (D1 core set + Custom Contract LIVE · memory_search index DOWN — detail: memory/2026-12-13.md)
- **PACKAGE PICKER LIVE** (`41f6005` + `b386949`, LIVE 08:04Z/08:10Z): processes `d1_build` (Core D1 Set) and `custom` (13 sheet cards / 8 builders / rooms). Pinned standards required at lock (`contract-selection.ts`).
- **Rows LIVE since 17:28Z** (migration `20261213173000`): tracker flow `package`; `d1_build` ↔ `custom` switchable even after lock.
- **CONTRACT INSPECTOR LIVE** (`dd88fad`, LIVE 18:50Z): pre-flight check card on Lock & Emit (`contract-inspector.tsx`).
- **Conway D1 v2 postmortem (23:03Z, Michael):** emitted 20:05Z, compiled 20:15Z; bypass issues identified (pins inlining, Anthropic billing cap bounce to Gemini). Gaps logged for Tony: `stages/_pending/all_cards_standards_bind_20261213/`.

### 2026-12-14 (quiet — 2 diagnoses, nothing shipped · detail: memory/2026-12-14.md)
- **Conway D1 status diagnosis:** tracker falls back to Lock because `changesSinceLock = 41` (end-of-run notes indistinguishable from design changes). App bug: `intent_emissions.blueprint_status` never written (21/21 pending).
- **Inkscape concept-card compose BUILT+PROVEN** (`concept-card/compose.py`): template SVG + `--image/--text` → Inkscape PNG (~2s). Inkscape 1.2.2 & Rockwell font ready in container.

### 2026-12-15 (Intent Audit steps 1/1b/1c LIVE + pack_version migration + RT CCTemplate.svg E2E · detail: memory/2026-12-15.md)
- **Intent App Audit Steps 1, 1b, 1c (exec-step1*-app)**: Shipped 3 feature branches with tests (373 lib + 132 app checks). Refusals, expected_version on standards, notify channel routing, banner cookie fix, conflict 409s, `agentRules: false`. Rule file edits held until Mitch's explicit portal approval.
- **Pack Version System LIVE**: Migration `20261215054500_process_pack_version.sql` added `intent_processes.pack_version` for all 7 live processes (d1_to_d2 1, d2_to_d3 1, eng_frame 3, eng_frame_lite 3, study_set 4, custom 2, d1_build 2). Emits & dry-runs refuse emits without readable pack version (`packVersionRead` guard in `processes.ts` & `emit-core.ts`).
- **Render Tool Concept Card Template LIVE**: Michael handed over `CCTemplate.svg` (1280×1280). Mapped slots (`image640` hero, `image665` plan, `text465` plan name). Verified E2E with `compose.py` (~2s, Rockwell font, 1280/1024 outputs).

### 2026-12-16 (quiet — no sessions, no repo commits · detail: memory/2026-12-16.md)
- Nightly cron only: committed the 35.3 MB of 12-15 concept-card files left untracked (`CCTemplate.svg` + test images/samples); 13:01Z consolidation trimmed MEMORY.md 15,980→12,762 chars. Night 12-16→17 also quiet (nightly log 12-17).
- Carried open: `exec-step1c-app` at `8c5a324` awaiting Tony's review/deploy (origin/main `fba197c` = merge of it; deploy unverified); `rt-template-compose` n8n webhook routing (Tony, open since 12-14); Conway D1 board stale + `intent_emissions.blueprint_status` never written (open since 12-14).

### 2026-12-17 (quiet — no sessions, no repo commits, no workspace changes · detail: memory/2026-12-17.md)
- Nightly cron only (log written 03:00Z). MEMORY.md at 12,762 chars after 12-16 trim — under cap. Carried open unchanged: `exec-step1c-app` review/deploy (deploy unverified); `rt-template-compose` n8n routing (Tony, since 12-14); Conway D1 board stale + `intent_emissions.blueprint_status` never written (since 12-14).
- Long-lived local leftovers (untouched): CRM `app/api/deals/[id]/stage/route.ts` uncommitted one-liner since 09-02; design-os untracked `lib/supabase.ts.bak-rot20260901`.
