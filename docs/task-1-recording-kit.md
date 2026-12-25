# JobPilot recording kit

Use [the spoken script](task-1-narration-script.md) for rehearsal. Keep both guides outside the recording inputs. Aim for **55 minutes** including a two-minute close. The hard stop is **59:59**. Reserve 4:59 for unexpected fixes. Finish early if the evidence is complete.

## Ready for this take

Open `~/jobpilot-take-1/job_pilot` in Cursor. The baseline and dependencies are already prepared. The sibling inputs folder contains only support materials. The older task branch in the original workspace already has a solution. Keep that workspace and the PR closed during the take.

## Prepare another take

Open a separate, clean copy of the main baseline at 407b683. The preparation script creates a new directory, a local task branch and a sibling inputs folder. It leaves your existing branches alone. From the original repo, use a fresh path for each take.

```sh
sh docs/prepare-task-1.sh "$HOME/jobpilot-take-2"
cd "$HOME/jobpilot-take-2/job_pilot"
npm ci
npm test && npm run typecheck && npm run lint
git status --short --branch
```

Use Node 22 or newer. Open only the new job_pilot folder in Cursor. Check that the three new output files are absent, the plan ends with the roadmap, and Git shows no changes. Close tabs, clear terminal history from view and disable AI, autocomplete and inline suggestions. Keep the approved goal available. Use a local Postman request with a masked Bearer variable set to the disposable value `demo-only`. No personal .env, production integrations or real credentials are needed.

## Input boundary

Declare the following support alongside the starting repo if permitted by the approved input list. The helpers live **outside** the six outputs. Explain them when first used. If the input list is fixed, use only approved materials. A real configured RemoteOK feed can vary, so rely on the controlled store test for changed-field evidence in that case.

- `../inputs/fixtures.ts.txt` contains plain job and run builders, temporary storage and cleanup. Bring it into the new test file on camera. There are no assertions, expected outcomes or production changes in it.
- `retry.ts.txt` supplies two deferred saves. Choose their order and write every assertion on screen.
- `identity.ts.txt` supplies an input type and digest. Write the namespace, validation, fallback, tuple and key format live.
- `adapter.ts.txt` supplies a primitive value check. Choose and wire all four scopes and native IDs live.
- `store.ts.txt` supplies a field filter and INSERT prefix. Implement ownership, SQL conflict handling and serialization live.
- `../inputs/feed.mjs` supplies a synthetic RemoteOK response to the CLI. Both enabled RemoteOK filters accept the listing. The same URL can carry different IDs. You choose titles and IDs on screen.
- `../inputs/session.sh` selects disposable JSON storage, disables external integrations and provides commands to run the real pipeline and display stored rows. Each time you source it you get a fresh data directory. Use the same terminal for the post-change runs and dev server.

If using clipboard transfer, copy only the listed support blocks or reuse lines you just wrote in the editor. Leave all decisions and executable assertions for the recording. Do not bring in a completed solution with artificial gaps. If fixtures are unavailable, build one minimal job and run inline using the existing types.

## Rehearsal budget

At 59:59 the 35% limit allows **20:59** of whole-second typing. At 55 minutes the limit is **19:15**. Aim for 17 minutes of active typing, including commands and fixes. These are allocations, not measured results. Measure a practice take and divide typing time by actual runtime. At 40 minutes the ceiling drops to 14 minutes. Speaking while typing still counts.

| Clock | Visible work | Typing budget |
|---|---|---|
| 00–07 | Goal, inspect inputs, reproduce stale title | 0:45 |
| 07–12 | Create test, show meaningful failure | 1:45 |
| 12–20 | Identity helper and boundary tests | 3:30 |
| 20–25 | Wire four API adapters | 1:30 |
| 25–38 | Merge, local queue, SQL and retry test | 5:30 |
| 38–43 | Pipeline counts and refresh path | 1:45 |
| 43–50 | Checks, repeat, dry run, repost and API | 1:00 |
| 50–53 | Write decision note and inspect changes | 1:15 |
| 53–55 | Close on evidence | 0:00 |

If rehearsal runs long, reuse the existing INSERT and transaction, select repeated expressions together, and duplicate your own test setup for the overlapping calls. Cut repeated explanation first. Keep the failing test, real edits, reruns and documentation. Avoid padding the clock.

## Six-file handoff

Run `git status --short` to include new files. Inspect tracked edits with `git diff` and open each new file. Check for incidental changes from tooling before packaging.

| Output | Evidence to leave visible |
|---|---|
| src/automation/job-identity.ts | Key components, validation, fallback |
| src/automation/discovery/api-boards.ts | Four source mappings and numeric IDs |
| src/automation/store.ts | Both database job inserts, local serialization, unchanged updateJob |
| scripts/run-pipeline.ts | All unique jobs saved, only new ones counted, dry-run guard |
| src/automation/job-identity.test.ts | Assertions written and executed on screen |
| docs/job-identity.md | Decisions, observed results and limits |

The synthetic feed exercises the real CLI and local JSON path. Chrome shows liveness. Postman shows the persisted rows. None of these demonstrates a live provider request or PostgreSQL locking.
