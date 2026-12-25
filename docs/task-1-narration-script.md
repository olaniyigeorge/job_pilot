# JobPilot · PR #2 · 17-minute narration

Read only the quoted lines. The times track cumulative speaking and demonstration time. Pause this clock for coding. The [recording kit](task-1-recording-kit.md) budgets 55 minutes overall, including 17 minutes of typing. Keep typing below 35% of the actual take.

## 00:00–01:00 · Open the clean branch

Read the approved goal from Studio, then open the pipeline.

> I will extend on existing job-ingestion codebase by defining and implementing how provider records map to canonical jobs. I will produce an implementation that makes writes safe under concurrent retries, preserves legitimate updates and enforces a chosen identity rule across updates and job reposts.

> I'll follow one listing through two imports. The employer changes the title after I've applied. I want the new title and my original application.

## 01:00–02:30 · Show the stale title

Run from the prepared recording repo. For a regular develop checkout, replace both occurrences of `source ../inputs/session.sh` with `source ./docs/task-1-inputs/session.sh`. Keep both replays in the same terminal. Sourcing again starts a fresh store.

```sh
source ../inputs/session.sh
replay Engineer 42
inspect_store
replay Senior 42
inspect_store
```

> This is a synthetic RemoteOK response going through the real pipeline. I changed the title to Senior and kept ID 42. The second run reports zero new jobs, which makes sense. But the stored title still says Engineer.

Point to `known.has` in scripts/run-pipeline.ts and the local filter in src/automation/store.ts.

> The pipeline drops known IDs before saving. The store also skips them. Both paths need to let the update through.

## 02:30–04:00 · Write the failing test

Create `src/automation/job-identity.test.ts` from `../inputs/fixtures.ts.txt`. Add the Vitest and store imports. Start with a shared literal ID. Use the retry setup below or call saveRun directly.

> I've prepared the sample records and temporary store. I'll write the assertions now. The first job is applied. The second payload changes the title and description, omits salary and sends conflicting notes.

Use title `New`, description `Updated`, salary `undefined` and notes `Incoming`. Assert one job, two runs, updated fields and the original salary, publication date and workflow. Run `npm test -- job-identity`.

> The old title survived. This test calls storage directly, so I've isolated the failure from the pipeline.

## 04:00–06:00 · Define the key

Create `src/automation/job-identity.ts`. Use the identity input below. Write validation, native and URL branches, then the tuple and prefix.

> Two employers can both have a job numbered 42. I'll include the provider and board in the key. I trim and lowercase those names, reject blanks and keep the native ID case-sensitive. Numeric zero is valid.

> If there's no usable ID, I'll accept an absolute HTTP or HTTPS URL. I'll keep the query string because it can identify the opening. I tag the value as native or URL, encode all four parts as JSON and hash them into a fixed-length key.

Write three helper tests for normalization, namespace separation, and URL fallback with invalid inputs. Replace the literal store IDs with Greenhouse/Acme/42 and greenhouse/acme/"42". Run `npm test -- job-identity -t jobIdentity` under a matching describe block.

## 06:00–07:30 · Wire the adapters

In `src/automation/discovery/api-boards.ts`, remove idFor and the crypto import. Add rawId. Pass provider, scope, nativeId and URL to jobIdentity in normalize.

> The old string helper turns a number into an empty string. Two numeric Greenhouse IDs could both become the same bare prefix. I'll preserve numbers and choose the scope from each board's configuration.

Edit each mapping as you say it.

> RemoteOK uses global scope. Greenhouse uses the board token, Ashby uses the organization and Lever uses the site. Ashby supplies jobId. The others supply id.

## 07:30–09:00 · Merge the local record

In `src/automation/store.ts`, write mergeProviderJob. Seed a Map from stored jobs. Merge each incoming job against its current entry and retain the last 500 runs. Rerun the failing test.

> On insert, I keep the incoming job. On refresh, I copy defined fields over the existing row. An omitted salary survives, while an explicit empty string can clear a value.

> I restore the existing status, application, draft and email signal last. That keeps the provider's discovery status from undoing an application.

## 09:00–10:30 · Exercise retries and reposts

Queue the whole local read, merge and write. Await the operation and recover the queue tail. Write the overlapping test using ID 99, interviewing, Refreshed and Promise.all.

> Two saves can read the same old file. I'll queue the entire operation so the second save sees the first one's changes. A failed save still reaches its caller, and later saves can continue. This queue covers one Node process.

Add the repost test using the same URL with IDs 0 and 1. Verify "0" with a moved URL still matches 0. Rerun the focused suite.

> Here I expect two jobs. The original stays applied and the repost starts as discovered. Changing the URL alone leaves a native ID intact.

## 10:30–12:00 · Handle PostgreSQL conflicts

Show the primary key in `migrations/001_jobpilot_store.sql`. Write upsertJobSql in store.ts. Use it in writeStore and saveRun. Keep updateJob and the transaction boundaries intact.

> Two workers can both think this job is new. The existing primary key settles that race. On conflict, I merge the incoming JSON into the stored row, then restore the four workflow fields from that row.

Build the preserved object with jsonb_each and jsonb_object_agg. Default to an empty JSON object with COALESCE and update updated_at.

> Both job inserts now use the same rule. The job and its run still commit together.

## 12:00–13:30 · Fix persistence and counts

In `scripts/run-pipeline.ts`, replace seenThisRun and fresh. Update matched, run status, discovered, Telegram and logging. Keep writes inside the live guard.

> I'll keep the last occurrence of each ID. Every unique listing goes to saveRun. Only IDs missing from the starting snapshot count as new or newly shortlisted.

Merge into storedJobs after Gmail monitoring. Pass only its values to syncSheet.

> This order keeps any reply we just detected and gives Sheets one row per job.

## 13:30–15:45 · Replay and inspect

Start a fresh local store to separate legacy IDs. Keep the same terminal through server startup.

```sh
npm test && npm run typecheck && npm run lint
source ../inputs/session.sh
replay Engineer 42
inspect_store
replay Senior 42
inspect_store
shasum "$JOBPILOT_DATA_DIR/jobpilot.json"
replay Senior 43 --dry-run
shasum "$JOBPILOT_DATA_DIR/jobpilot.json"
replay Senior 43
inspect_store
npm run dev -- --hostname 127.0.0.1
```

Use these lines only if the output agrees.

> The key stayed the same, the title changed to Senior and the second run counted zero new jobs. The checksums match across the dry run. Saving ID 43 created a second row at the same URL.

Open Chrome at `/api/health` and send the masked Bearer GET to `/api/jobs` in Postman using the displayed local port.

> The server is responding. I can match the two IDs in Postman to the two records in the local store.

## 15:45–17:00 · Document and close

Write `docs/job-identity.md` with the key, four scopes, merge rules, limitations and observed checks. Show `git status --short` and `git diff --check`. Point to the three new and three modified files.

> The same provider ID now refreshes the listing and keeps the application. A new ID creates a separate job. If a provider reuses an ID, we treat it as an update. Legacy keys still need migration.

> I tested overlapping local saves. I reviewed the PostgreSQL statement, but I didn't run competing database workers. Two workers could still count the same job as new from their starting snapshots.

---

## Copyable support · off the narration clock

These are the prepared input fragments. Write the business rules and assertions on camera. For the same structure as [PR #2](https://github.com/olaniyigeorge/job_pilot/pull/2), inline the small helpers at their call sites.

### retry.ts.txt

```ts
async function loadPair(first: DiscoveredJob, second: DiscoveredJob) {
  await useTempStore();
  const start = () => saveRun(makeRun("r1"), [first]);
  const refresh = () => saveRun({ ...makeRun("r2"), discovered: 0 }, [second]);
  return { start, refresh };
}
```

### identity.ts.txt

```ts
import { createHash } from "node:crypto";

export type JobIdentityInput = {
  provider: string;
  scope: string;
  nativeId?: string | number | null;
  url?: string | null;
};

const digest = (parts: readonly string[]) =>
  createHash("sha256").update(JSON.stringify(parts)).digest("hex");
```

### adapter.ts.txt

```ts
const rawId = (value: unknown) =>
  typeof value === "string" || typeof value === "number" ? value : undefined;
```

### store.ts.txt

```ts
const definedFields = (job: DiscoveredJob) =>
  Object.fromEntries(Object.entries(job).filter(([, value]) => value !== undefined));

const jobInsert = "INSERT INTO jobpilot_jobs(id,data) VALUES($1,$2)";
```
