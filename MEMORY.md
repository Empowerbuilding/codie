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
🚧 **Studio canvas workflow UI (paused since 08-23):** spec in `RENDER-WORKFLOW-BUILD-SPEC.md` (locked architecture, UI, QC rubric).
⚠️ This is the NEW version. NEVER touch `imageenhancer` repo or pic.barnhaussteelbuilders.com.
n8n webhooks are shared with the original — same endpoints.
Supabase `renders` table: id, created_at, render_type, original_image_url, enhanced_image_url, prompt, options (jsonb), metadata (jsonb).
Current Version: v1.2.13.33 (live 2026-12-22; earlier versions: memory/*.md)
**Concept card floor plan cutout (2026-12-18):** reference tools live in workspace `concept-card/`: `extract_floorplan.py` (plan sheet → transparent floor plan PNG), `drop_glow.py` (Inkscape drop shadow + glow) and `share_upload.py` (uploads previews and prints links). The Render Tool page `/concept-card` runs the cut-out in the browser (`src/lib/floorplanCutout.js`); it needs full-size sheets (about 5400 px wide) or unfilled rooms leak. For any concept card work read `CONCEPT-CARD-RULES.md` first (measured on Esry's 15 top cards, copies in `tmp/cc-refs/`). Open with Michael: whether attached outdoor areas (porches, "RUN") stay in the cutout, and n8n `rt-template-compose` routing (Tony). **Rule (Mitch, 2026-12-20):** cards made in chat use Michael's own pre-Tony pipeline (`CONCEPT-CARD-RULES.md` + `concept-card/extract_floorplan.py` + `concept-card/card_mockup.py` + plain `rt-image-edit` outpaint with `prompt: ""` as before). Tony's chat pipeline (`concept-card/page-draw/`, `ai-step.mjs`, `ZOOMOUT_PROMPT` / `EXTEND_PROMPT` chat rules) has been removed.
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

## SECTION D — RECENT SESSION NOTES (Trimmable — HARD CAP 16k; condense >14d entries; detail in git history + memory/*.md)

## Rollup: 2026-10-17 → 2026-12-08 (condensed 12-23; detail: git history + memory/*.md)
- **Pre-12-01:** RT Studio v1 + melt fix + Orbit keyframes; video → Omni; key swap; model migration; CANVAS TAB LIVE + bridge.
- **12-01→12-08:** intent Phase 1b/4 + sheet-card board + patterns dict LIVE; S-26 v3 + Synatschk COMPLETE; CO1 v2 CLOSED; RT access kits; MEP trade cards LIVE. Gotchas: pin model on queue crons; deploy-key wipe patched.

### 2026-12-09 → 12-12 (condensed 12-23 · detail: memory/2026-12-09.md … 2026-12-12.md)
- **BUILDING SHELL PAGE 1 LIVE** (`643d7bf`+`2e08977`): client 2D whole-house shell from `house_shell`; openings 1:1 with `customizer_2d.js` (McGee).
- **RT image workflows → `gemini-nano-banana-3`** (12-09, Michael): 4 swapped, E2E 200s. ⚠️ `rt-segment-mask-test`+`rt-texture-apply-test` still OLD models.
- **Juanito intent access — HELD FOR MITCH** (prefill+run-status secrets, NO emit); ⚠️ `intent_project_matrices` RLS OFF + anon full CRUD.
- **12-11 NO-STOP RULE LIVE** (`c237c1f`): room steps board→review→lock→build; runner never waits on drawings. **Drawing Contract tab LIVE** (McGee 22→13 agents; plan-only).
- **12-12 ops:** `repos/barnhaus-design-os` for OS work; nightly-log cron 3 steps; `memory/` daily logs local unless force-added.

### 2026-12-13 → 12-18 (condensed 12-22 · detail: memory/2026-12-13…18.md)
- 12-13 D1: Package Picker + tracker `package` flow + Contract Inspector LIVE (`41f6005`, `b386949`, `dd88fad`); `d1_build` ↔ `custom` post-lock; Conway D1 v2 postmortem. 12-14: `concept-card/compose.py` proven. 12-15: intent audit 1/1b/1c with tests; `pack_version` migration done. 12-16/17: quiet (open: `exec-step1c-app` deploy).
- 12-18: **Concept Card Maker v1.2.13.1 first live** — page `/concept-card`: AI bottom-extend via `rt-image-edit`, in-browser cut-outs, sliders, PNG 1280/2048, `?hero&plan1&plan2&title` preloads. CRM funnel: blueprint only (custom stack, no GHL/HubSpot; active next-step engine).

### 2026-12-20 (RT card v1.2.13.1 → 13.18 · detail: memory/2026-12-20.md)
- Card rules §10 (CONCEPT-CARD-RULES.md): title high, house base just above the plans, plans end 88%, zoom 1.0 (house ~88% wide), sky from the picture's own sky. Ladder: 13.2 sliders + sky · 13.3 title moves · 13.4 (Tony) address settings + Spacing · 13.5 dark/glow sliders · 13.6 Save to Library (`renders` row, `options.kind` "concept-card", reopen `?render=<id>`) · 13.9 real Inkscape PNG via the `renders` queue (worker `concept-card/compose_worker.py`, drawer `card_recipe.py`; restart the worker if a download is named "-browser") · 13.11 auto-cut keeps the spotless cut with most of the plan · 13.18 hand boxes/outline (`floorplanBoxCut.js`, `box_cut.sh` / `outline_cut.sh`).
- Tony's `concept-card/page-draw/` chat drawer retired (07:37Z, Mitch); the card page is Michael's and mine — post in the RT channel before changing it. Open: AI button run twice sends a `blob:` address; QA on every AI step still wanted (never stitch an AI redraw onto the original, §2).

### 2026-12-21 → 12-22 (v1.2.13.33 LIVE · detail: memory/2026-12-21.md, 2026-12-22.md)
- **12-21 (Michael's 01:52Z complaint → 9 live deploys):** first push `8e8f9be` (4 min later, no tests, `git add .` swept WIP) broke 26 checks → reverted `46dedc3`. Lesson: run `rt-card-test/run.sh`, LOOK at a real picture, add files by name, before pushing.
- v1.2.13.20 `af26ee2`: hollowRooms 'paper' — nothing inside the plan is ever removed (rules §11); `boxesFitPlan` guards. v1.2.13.21 `bf68f69`: intake back to automatic find-FP + BG-removal, no box guesses.
- **v1.2.13.22 `2a70f9b` — Tony's knockout ported to JS = the default cut (rules §13):** `src/lib/floorplanKnockout.js` (paper test incl. light hatching + catalog frames, border rule, keep the plan only, Tony's finishing; page code == Python reference pixel-for-pixel on 5 sheets; 13.23 `f7ecac5`: WORK_SIDE 2800 + exact-area shrink). Hand tools under "Cut by hand (optional)".
- v1.2.13.24 `fadd950`+`5ac914b`: one process, house Remove/replace, Library "🎴 Concept Card ↻". v1.2.13.25 `1935ddc`: layout QA (`src/lib/conceptCardQa.js`, 5 checks, rules §14). v1.2.13.27 `ae155a5`: plan Remove per level, "Start a new card", AI steps saved with the card.
- **v1.2.13.26 `ea0776d` — Michael's defaults:** darkness 75, dark start fixed 40, title Left/Center/Right + 3% down, house zoom "Fit the house" (roof run, trusted only when ≥30% wide), glow 19, Spacing block on top. v1.2.13.28 `331799b`: "Stack the floor plans" (equal widths, centred, stack ends 84-96%).
- Built with him: Stonebridge + Silverton cards, approved and saved (rows `9b8a33e7`, `db434c51`, `7f8fcc52`; stack, plans 95%); Palisades card saved 12-22 (row `67653f56`, Level 2 left @ 65%). His practice: glow 15 / strength 90, darkness 78, fade 43.
- Lessons: post a progress note when a task runs >15 min; never move the house when showing a layout option; the portal drops messages — read portal_messages when he asks "did u get my message"; amendments sent to a running sub-agent may not land — apply at review. Known gaps: a screenshot of a sheet keeps outside marks (get the original file); Extend button still stitches vs §2 (undecided).
- 12-22: v1.2.13.29 transparent plan sheets = white paper; v1.2.13.30 "Level 2 size" (usual 100 = old look); v1.2.13.31 smaller Level 2 starts level with Level 1 + "Level 2 on the left"; v1.2.13.32 "Floor plan spacing" (overlap below 25) + "Floor plans up/down". v1.2.13.33: half a pixel of tolerance on the least gaps.
- Workspace repo: commit only with `git commit -- <paths>` (staged leftovers).
- **Portal bridge delivers only replies to turns Michael's messages start.** Results finished in an event-started turn are NOT announced: send them in his next turn; check `portal_messages` after an important notice (12-22: three lost). Render-tool WIP (box-cut grid lines) sits in `git stash`.
