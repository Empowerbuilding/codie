# Second correction to the third work order (ref exec-step1c-fix2-20261215-0003) — report

Branch `exec-step1c-app`, HEAD `8c5a324`, ten commits, pushed. `main` is untouched (`61caf4f`), nothing is deployed, no production build. The migration file is still the only one: `supabase/migrations/20261215054500_process_pack_version.sql`.

## What changed
1. **The migration ends with a check.** After its seven updates it stops with an error when a process that is live still has no pack version, and names the processes. The comment says so. The paragraph "WHAT THIS LEAVES OPEN" was already gone with the first correction; the comment now has "WHAT IT DOES NOT DO", which is still true.
2. **The pack version could not be read** (`src/lib/processes.ts`, guarded, with tests; `src/lib/emit-refusals.ts`; `src/lib/emit-core.ts`, guarded, with tests; the Lock & Emit page). When the read that asks for the column fails, the processes are still read without it, so no page breaks. Every row then says that the pack version was not read, and an emit or a dry run is refused with: "Nothing was emitted: the pack version could not be read; try again. The process "<title>" was being checked, and the app could not read just now whether a pack version is recorded on it." That message appears in that case only.
3. **Room lock** (`src/app/api/canvas/rooms/[id]/lock/route.ts`). A lock of a room with no board row (such as A400) is answered as before: 200 with the engine's answer. The 500 stays for a real error of the update, with the "Press it again" sentence.
4. **Wording of the pack-version refusal** (`src/lib/emit-refusals.ts`): "The process "<title>" has no pack version recorded, so nothing was emitted. Ask Tony or Codie to record the version of its stage pack on the process, then try again." It no longer names `stages/<key>/pack.json`.

## Test results (tests first)
- `scripts/tests/emit-refusal.test.mjs`: 22/28 before, 28/28 after (points 1, 2 and 4).
- `scripts/tests/defects.test.mjs`: 52/53 before, 53/53 after (point 3).

## Test output
`npm test` exit 0: 373 library checks and 132 app checks in 9 files, none failed. `tsc` clean. Whole-project lint: 19 problems, none in a file this branch touches. Full output: `reports/exec-step1c-fix2-npm-test.txt`; before and after: `reports/exec-step1c-fix2{,b}-{before,after}.txt`.

## Not verified
The migration, with its check, was not run against any database. It follows the form of the `do $$ … $$;` blocks in the repository's earlier migrations.
