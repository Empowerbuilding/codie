# Intent Contract Loop — Exact Plan (v1, 2026-11-30)

**Goal:** Michael's canvas room approvals feed the emitted contract → the work order → Blueprint's Revit build, so the whole-house scale-out runs through one versioned, gated system instead of ad-hoc file reads.

**Status: PLANNING — no code written yet. Nothing below is built until Mitch green-lights phases.**

---

## Current state (verified 2026-11-30)

- **Canvas (my lane, live):** engine `blueprint-openclaw:8787` serves rooms with `status` / `roomVersion` / sheet URLs; freeze locks enforced engine-side (HTTP 423). App reaches the engine server-side via `CANVAS_ENGINE_URL` (canvas-engine docker net) — **the emit path can pull engine state at emission time with zero new infra.**
- **Emit (live):** "Lock & Emit" page → `buildAndEmit` → contract v1 + v2 (work items: kind, room, params, acceptance, depends_on, provenance) → `intent_emissions` (versioned) → project `locked` → auto-post handoff to blueprint-mitch.
- **The gap (verified line-by-line):** `emit-core.ts` reads zero canvas state. Blueprint's Revit build consumes its own local intent JSONs/matrices — the emitted contract is not in the loop.
- **Alignment hook:** Blueprint already locked its 6-step room build order to `stages/d1_to_d2/pack.json` (P1–P12).
- **⚠️ Semantics problem:** all engine rooms ship **frozen by default** — frozen ≠ approved. A real approval signal does not exist yet.

## Lane rules honored

- `lib/emit-core.ts`, `lib/emit-v2.ts`, `lib/processes.ts`, `/api/emit` are **Blueprint-coordination files** — Phase 1 changes there are drafted by me, merged only with Blueprint's sign-off.
- Engine schema changes = Blueprint's lane. Revit consumption = Blueprint's lane. Deploys = my self-serve lane.

---

## Decisions needed from Mitch (before any build)

| # | Decision | Options | My recommendation |
|---|---|---|---|
| D1 | What counts as "design-approved"? | (a) new engine room status `approved`, set explicitly from the UI; (b) treat `frozen` as approved | **(a)** — frozen is the default state of every room; it can't mean Michael signed off |
| D2 | How Blueprint reads the emission | (a) full v2 JSON inlined in the existing portal handoff post; (b) `GET /api/emissions/latest` + read secret; (c) direct Supabase key | **(a)** — zero new secrets, uses the channel that already works |
| D3 | Cutover | new projects contract-driven immediately, S-26 after the current proving run; or hard cutover now | **soft cutover** — do not disturb the live A401/A402 runs; flip S-26 at whole-house scale-out |

---

## Phase 0 — Alignment (no code, ~1 day of coordination)

1. **Room identity join:** engine room code ↔ `intent_rooms.section_code`. Blueprint confirms the engine codes are stable per project and pastes one sample `/api/rooms/:id` row (id, code, name, status, roomVersion, sheetFile, editableSpec) for schema lock.
2. **Status vocabulary:** confirm the engine lock endpoint accepts `status: 'approved'` (D1a) — my existing lock flow posts `draft`/`frozen` already.
3. **Schema bump agreed:** `intent-contract/2.0` → `2.1`, additive only (v1 untouched, v2 consumers tolerant).

**Exit:** join key + status semantics + sample row confirmed in-channel by Blueprint.

## Phase 1 — Canvas → contract bridge (my lane + Blueprint sign-off, ~1 build session)

**New (pure mine):**
- `src/lib/canvas-intent.ts` — server-side engine fetch at emit time: rooms (code, status, roomVersion, sheet URL, spec values) with the same hard normalization that fixed the shape-drift crashes; timeout-guarded, fail-open (engine down = contract emits as today, no canvas block, warning in result).
- UI: per-room **Approve** action (engine `status=approved` via existing lock route), approval badges in the room navigator; emit page shows per-room canvas state (✓ approved vX / ✗ open / — engine down) + "ready to emit" pill when all rooms approved.

**Drafted, merged with Blueprint sign-off:**
- `buildV2` room extension (additive): `canvas: { approved, roomVersion, sheet_url, spec } | null`
- Work-item change: canvas-approved rooms carry acceptance reference `match_locked_sheet vX` + sheet URL (2D work items stop asking for 2D generation; the locked sheet IS the 2D).
- Handoff post (D2a): include the full v2.1 JSON inline.

**Verification:** local `tsc` + `next build` (established gates) → self-serve deploy → **dry-run emit** on S-26 (`dry_run: true`, writes nothing) → inspect contract JSON: every room shows its canvas block and sheet reference. No real emission without Mitch/Michael go.

## Phase 2 — Revit consumes the work order (Blueprint's lane, its estimate)

- `room_matrix_compiler` / `RoomMatrixBuilder.cs` input switches from local intent JSONs to the **emitted v2.1 contract** (via the handoff post).
- The 6-step room process keyed off work items + acceptance criteria; locked sheet = the reference the Revit sheet must match.
- Sheet-set items run against the Deubner-standard templates (already its direction).

**Exit (the real proof):** next room (Master Bath A402 or the room after it) built from the emission, not local files — same or better quality vs. A401.

## Phase 3 — Status write-back + close-out (small, both lanes)

- Blueprint posts Revit completion per room → app progress tracker shows it (run-status path exists).
- Project page: full loop visible — board → canvas approvals → emission vX → Revit per-room status → sheets done.
- Full-house scale-out (Michael's current ask) runs on this loop.

---

## Sequencing

Phase 0 → Phase 1 (parallel with the A401/A402 proving runs, no disruption) → Phase 2 at the next room boundary → Phase 3 with the whole-house run. Phase 1 is fully reversible (additive contract fields, fail-open fetch).

## Risks

- **Engine schema drift** (burned 3 times) → hard normalization + dry-run inspection before any live emission.
- **Room join mismatches** → Phase 0 explicit confirmation; emit reports unmapped rooms as warnings, never guesses.
- **Two sources of truth during transition** → D3 soft cutover; after cutover the emission is the only input.
- **Emit-core is coordination-locked** → I draft, Blueprint approves the merge; no silent changes to the contract path.
