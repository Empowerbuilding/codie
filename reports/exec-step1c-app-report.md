# Work order of 14 December 2026, third part of step 1 — report (ref exec-step1c-20261214-2335; change 9 on Mitch's yes, 05:32 UTC 15 December)

**Before this is deployed: `d1_build` and `custom` have no pack in the repository (`stages/`), so the migration leaves their pack version empty. From then on Lock & Emit refuses their contracts, with that reason, until Blueprint syncs those packs and a migration records their versions. One project uses `custom` today (Conway, emitted once); none uses `d1_build`.**

Nothing is held. Branch `exec-step1c-app`, off `main` at `61caf4f`, eight commits, HEAD `0697c92`, pushed. `main` is untouched, nothing is deployed, no production build.

## Migration file added (one)
`supabase/migrations/20261215054500_process_pack_version.sql` — adds `intent_processes.pack_version` (integer, empty until recorded) and records the repository's pack version for the processes that are live now: d1_to_d2 1, d2_to_d3 1, eng_frame 2, eng_frame_lite 1, study_set 4.

## Changes and test results (test first; "before" = the new test against the old code)
1. Room lock message + missing board row → error. `defects.test.mjs`: 43/46 → 46/46.
2. Failure notice: clearing runs for each failure in a row. `action-notice.test.mjs`: 3/6 → 6/6 (changes 2 and 3 together).
3. Dismiss hides through state; each failure gets its own banner (`action-notice.tsx` gives it a key). Same file: 3/6 → 6/6.
4. Rulebook editor sends the version it opened on; an older version is a conflict. `defects.test.mjs`: 47/49 → 50/50. An editor that does not say its version is refused and told to reload.
5. Two pushes that create the same document: the second is a conflict (409). `defects.test.mjs`: 51/53 → 53/53.
6. The stand-in file is removed when the test ends. `npm-test.test.mjs`: 4/5 → 5/5.
7. No test reads inside a dependency's folder. `npm-test.test.mjs`: 5/6 → 6/6; `next-config.test.mjs` now reads the configuration only (5 checks → 1).
8. Guarded files listed in the repository: `src/lib/guarded-files.ts` (the list) and a README section. New `guarded-files.test.mjs`: could not load before → 3/3. The files: `src/lib/emit-core.ts`, `src/lib/processes.ts`, `src/lib/progress.ts`, `src/app/api/emit/route.ts`, `src/app/api/run-status/route.ts`.
9. Pack version: migration above; `ProcessRow.pack_version` (`src/lib/processes.ts`); `buildAndEmit` refuses a live process without one (`src/lib/emit-core.ts`); the Lock & Emit button is disabled with the same reason. `emit-refusal.test.mjs`: 20/25 → 25/25.

## Whole branch
`npm test` exit 0: 373 library checks and 129 app checks in 9 files, none failed. `tsc` clean. Whole-project lint: 19 problems, none in a file this branch touches. Full output: `reports/exec-step1c-app-npm-test.txt`; each before and after: `reports/exec-step1c-app-item{1,2-3,4,5,6,7,8,9}-{before,after}.txt`.

## Note to Blueprint (rule file, line 6 — guarded files changed with tests: emit-core.ts, processes.ts)
Lock & Emit and `POST /api/emit` now refuse a contract whose live process has no `pack_version` recorded. `intent_processes.pack_version` is new (migration 20261215054500). `d1_build` and `custom` have none recorded: their contracts are refused until `stages/d1_build/pack.json` and `stages/custom/pack.json` exist and a migration records the versions. `/api/processes` and the contract's shape are unchanged. I have no direct line to Blueprint's channel from this session; this note is for Tony to pass on.

## Not verified
- Nothing ran against the live database or in a browser; the migration was not applied anywhere.
- A canvas room with no board row now gets a 500 on lock. I did not check whether such rooms exist.
- The app still has no way to record a pack version from a page or a route; that takes a migration or an UPDATE by hand.
