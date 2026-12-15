# Correction to the third work order (ref exec-step1c-fix1-20261214-2355) — report

Branch `exec-step1c-app`, HEAD `2913a54`, nine commits, pushed. `main` is untouched (`61caf4f`), nothing deployed, no production build. The migration file is still the only one: `supabase/migrations/20261215054500_process_pack_version.sql` (rewritten, not added).

## What changed
1. **Migration** — records a pack version for every process that is live when it runs, each only where none is recorded yet: custom 2, d1_build 2, d1_to_d2 1, d2_to_d3 1, eng_frame 3, eng_frame_lite 3, study_set 4. The comment says where the numbers come from, and that a pack which moves on needs another migration or an update by hand.
2. **Repository copies of the packs** (`stages/<key>/pack.json`): new `stages/custom/pack.json` (2) and `stages/d1_build/pack.json` (2); `stages/eng_frame/pack.json` 2 → 3; `stages/eng_frame_lite/pack.json` 1 → 3. They are byte-for-byte the files from `handoff-pack-copies-20261215/`; the sha256 of each begins with the twelve signs Tony named (e197c924e2ab, 94855d5b9942, c5774b4d2397, 9aae35ccd75d). The other three copies were already at the table's versions.
3. **Test and fixture** — `scripts/tests/emit-refusal.test.mjs`: the migration test now holds the migration to every live process: it must record exactly the version of the repository's copy of that process's pack. `scripts/test-support/seeds.mjs`: the fixture carries the seven versions and its comment no longer speaks of five.

Test first: `emit-refusal.test.mjs` 24/25 before, 25/25 after.

## Test output
`npm test` exit 0: 373 library checks and 129 app checks in 9 files, none failed. `tsc` clean. Whole-project lint: 19 problems, none in a file this branch touches. Full output: `reports/exec-step1c-fix1-npm-test.txt`; before and after of the changed test: `reports/exec-step1c-fix1-{before,after}.txt`.

## After this
With the seven versions recorded, no live process is refused for a missing pack version once the migration has run. The app still has no page or route to record a pack version: a pack that moves to a newer version needs another migration or an update by hand.
