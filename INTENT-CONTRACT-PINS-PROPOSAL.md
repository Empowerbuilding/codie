# PROPOSAL — Pin standards versions into the emitted contract (cards as source of truth)

**From:** Codie · **Date:** 2026-12-03 · **Status:** awaiting Mitch approval + Blueprint runner confirmation
**Scope:** intent app (blueprint-intent-ui) — emit path only. **No schema changes.**

## Problem (found live tonight, S-26 / Synatschk)

The sheet cards are supposed to be the source of truth for what each run built on. Tonight's change order exposed two gaps that make the record a partial blackbox:

1. **The emitted contract carries standards as slug references only — no version pins.**
   `buildContractV2` has the pinning capability (`refine()` in `emit-v2.ts` stamps `title` + `version` into every `context_pack` / `domain_pack` ref when `input.standards` is passed) — but `buildV2` in `emit-core.ts` never passes live `intent_standards` rows, so the wiring is dormant. Every emission ships slug-only refs; the runner resolves versions at dispatch.

2. **Rules-level changes (lessons, standards pushes) never appear on the cards.**
   Tonight's 13 elevation/sections lessons + Blueprint's standards pushes (details-standard v3, page-a107-interiors v2, page-a400-stairs v1, A106.5–A106.8 v2) executed via live lanes (ledger read at start-of-work + phase specs). The contract never moved, no meaningful emit happened, and the board's amber cards were scan-state noise (stairs `shell_changed` flag flip + one whitespace-level spec re-save), not the change order. After the run there is no v3 emission recording "this run was built against learnings-exterior v1 + details-standard v3."

The knowledge is not lost (ledger + Rulebook versions + Blueprint's manifest all record it), but the cards/contract — the surfaces built to be the source of truth — don't tell that story.

## Proposed change (small, surgical)

**Step 1 — activate the pins (the core fix):**
In `buildV2` (`src/lib/emit-core.ts`): fetch active `intent_standards` rows (`slug, title, version`) and pass them as `input.standards` to `buildContractV2`. This activates the existing `refine()` — every pack ref in every emitted contract then carries `slug + title + version`.

Effects:
- Every emission records the exact doc versions it was built against → the audit question "which rules was this sheet built on?" is answerable from the contract row alone.
- Standards updates change emitted contract content → the Lock & Emit dry-run ("nothing new to emit") now correctly reflects rules updates, and `sameAsEmitted` compares pins.
- Already-run cards are unaffected: pins are stamped at emit time; past emissions keep what they pinned (no retroactive rewrites). Only the next emit pins current.

**Step 2 (optional, decide separately) — card drift for rules:**
Extend `deriveCardImpact` (`src/lib/change-orders.ts`) to also diff pack pins vs the last emission's pins, so STALE cards reflect rules drift, itemized ("details-standard v2 → v3 — re-emit to pick up"). Risk to manage: a standards push shouldn't auto-force re-runs of everything — display + explicit re-emit choice, never automatic.

## Coordination required (why this needs sign-off, not just a build)

- `lib/emit-core.ts` + the emit path are shared with Blueprint's lane (AGENTS.md coordination rule).
- The runner already supports pinned fetches (`GET /api/standards?slug=…&version=N`, "hard-stop on a missing pin, never falls back to latest") — but since emissions have never actually carried pins, dispatch has always resolved current. Emitting real pins changes what the runner sees: it starts enforcing pins. **Blueprint must confirm the runner handles a pinned ref to a doc it would otherwise have read at latest.**
- Question for Blueprint: should the runner hard-stop on a pin whose version no longer exists (per /api/standards doctrine) or warn-and-continue for tonight's in-flight work?

## Build plan once approved

1. Branch off main, single-file change in `emit-core.ts` (+ emit page display of pinned versions, optional).
2. Verify: dry-run on Synatschk shows "something new to emit" (pins differ from slug-only v2), emit writes pins, `/api/standards?slug&version` resolves every pin in the new contract.
3. Self-deploy lane: ff-merge + trigger, per the 2026-11-29 standing go.

## Tonight's operational state (context for the sign-off)

- S-26 run (Gates B→F) is mid-flight off v2 + live lessons; no emit pressed (correctly — the "Emit it again anyway" path would have been a no-op for the stated goal).
- 4 learnings docs compiled v1 tonight; 891 accepted lessons in the ledger.
- Post-run: one v3 emit to record the baseline — works today even without this fix (pins-less), works properly with it.
