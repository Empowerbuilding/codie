# Work order of 14 December 2026, second part of step 1 — report (ref exec-step1b-20261214-2245)

**Change 5, the rule file, is done** — go-ahead from Mitch's own account, 15 December 2026, 05:01 UTC (portal row: sender "Mitchell", sender_type user, account id present).

## Branch
`exec-step1b-app`, off `main` at `8483821`, six commits, HEAD `89850ef`, pushed. `main` is untouched (`8483821`), nothing deployed, no production build, no migration file.

## Changes and test results
Each test was written first. "Before" is the new test against the old code.

1. **Failure notice** — `src/components/action-notice-banner.tsx`. The notice clears its cookie as soon as it is shown, so it does not come back on a refresh or after a later save that worked. "Dismiss" only takes the box down. New `scripts/tests/action-notice.test.mjs`: **2/5 before → 5/5 after**.
   - The clearing is done by the banner in the browser. `action-notice.tsx` is unchanged: Next does not let a page change cookies while it renders, and its comment ("the banner clears the cookie as soon as it has shown it") is now true.
   - To collect the banner's effect, the tests gained one helper (`scripts/test-support/own.mjs`: a test file may stand in for one module).
2. **Room lock** — `src/app/api/canvas/rooms/[id]/lock/route.ts`. The board's error is read. The route answers 500 with `The engine locked room B3, but the board could not record it: <reason>`. `scripts/tests/defects.test.mjs`: **36/38 before → 38/38 after**.
3. **Two pushes of one standard** — `src/lib/standards-history.ts`, `src/app/api/standards/route.ts`. The document is updated only while it is still at the version the push read. Otherwise nothing is written and the answer is a conflict: `/api/standards` answers 409, the Rulebook page shows the message. `defects.test.mjs`: **38/44 before → 44/44 after**.
   - One step beyond the letter: the put-back (used when the history row fails) is held to the same rule, so it cannot write over a later save. One test.
   - Found on the way: the function sent several queries through one database builder. A builder keeps its filters, so the put-back would have carried the first update's filters. Each query now starts its own builder.
4. **Notice channel** — `src/lib/notify.ts`, `src/lib/notify-channel.ts`. The rule is two steps in the code and the comments: the owner's channel, else the server's channel. Where a notice goes is unchanged. `emissionChannel` is renamed `serverChannel`. `scripts/tests/notify-channel.test.mjs`: **18/19 before → 19/19 after**. The new test reads both files and fails while they mention a last-emission channel; a test of behavior cannot fail here, because the behavior did not change.
5. **Rule file** — `AGENTS.md`, lines 1 and 2, now say what the app checks: `An emit is refused unless the process is live.` and `An emit is refused unless the typed contract is built.` `scripts/tests/rule-file.test.mjs`: **3/4 before → 4/4 after**.
6. **`next dev`** — `next.config.ts`: `agentRules: false`. New `scripts/tests/next-config.test.mjs`: **4/5 before → 5/5 after**. The tests use the installed Next (16.4.5) to check that the option exists and that, with it off, the development server's cleanup leaves the seven-line file as it is.

## Whole branch
- `npm test`: exit 0 — 373 library checks and 112 app checks in 8 files, 0 failed.
- `tsc --noEmit`: clean.
- Whole-project lint: 19 problems, none in a file this branch touches.
- Full output: `reports/exec-step1b-app-npm-test.txt`. Each before and after run: `reports/exec-step1b-app-item{1,2,3,4,5,6}-{before,after}.txt`.

## Not done, or not verified
- The room-lock and standards changes were tested on the test stand-in only. They were not run against the live database, and the failure notice was not tried in a browser.
- The canvas treats a lock answer as a success only when it carries `ok` and `room` (`src/components/canvas/live/CanvasStudio.tsx`). The route's success answer is the engine's answer as it is. I did not change that and did not check what the engine sends. A lock that worked may therefore show as "Lock change failed (200)".
- `agentRules: false` also makes `next dev` remove a Next block when it finds one. On the present rule file it changes nothing (tested).

## Follow-up with a date: the pack version check
It needs a table change, so it needs Mitch's word. Proposed date: 17 December 2026.
- **Column:** `intent_processes.pack_version` (text, empty until a process goes live), filled for the processes that are live now by the same migration. If a contract is to say which pack it was built for: `intent_emissions.pack_version` as well.
- **Check:** in `buildAndEmit` (`src/lib/emit-core.ts`, a guarded file: with a test and a note to Blueprint), beside the check that the process is live: refuse the emit when the live process has no pack version. The app cannot stop a process from going live without one; it can only refuse to emit from it.
- After that, lines 1 and 2 of the rule file change again to say it.
