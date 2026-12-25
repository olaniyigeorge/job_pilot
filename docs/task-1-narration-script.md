# JobPilot recording script · 55 minutes · hard stop 59:59

Rehearse with the recording kit. Read the approved goal exactly as displayed in Studio. The wording below comes from the idea transcript. Use the rest as speaking cues and describe the results you actually see.

**Typing target is 17 minutes total.** At 55 minutes, 35% is 19:15. Even at 59:59 keep typing under 21 minutes (20:59 in whole seconds). Count commands and corrections. Check the actual ratio in rehearsal. All blocks below also exist separately under ../inputs. Use only the support files on camera, keeping these prompts outside the inputs.

## 00:00–02:00 · Open with the goal

> I will extend on existing job-ingestion codebase by defining and implementing how provider records map to canonical jobs. I will produce an implementation that makes writes safe under concurrent retries, preserves legitimate updates and enforces a chosen identity rule across updates and job reposts.

Open Cursor and run `git status --short --branch` and `git log -1 --oneline`. Show the empty change list and the task branch based on main. Open the discovery phase of docs/implementation_plan.md.

> Imagine I've applied for a role. Tomorrow the employer changes its title. I want to see the new title and keep my application. If the employer posts another opening under a different ID, I want to see both. I'll use those two cases to check the result.

## 02:00–07:00 · Make the stale title visible

Show the sibling inputs folder, briefly open feed.mjs and session.sh, then use Cursor's terminal in the new repo.

> I've supplied a small synthetic feed and a disposable local store. I control the listing ID and title. The existing adapter, scoring, pipeline and persistence code all run here. Both RemoteOK filters can return this listing.

```sh
source ../inputs/session.sh
replay Engineer 42
inspect_store
replay Senior 42
inspect_store
```

Compare the two titles and counts. On the baseline, remoteok-42 still says Engineer after the second run. If errors are nonzero, inspect the error first.

> Zero new jobs is the right count. The stale title is the bug. Let's see where the update disappears.

In scripts/run-pipeline.ts find `known.has`. Follow `fresh` to `saveRun`. In store.ts point to the local filter, the database DO NOTHING and the full replacement in writeStore. In types.ts select the workflow fields.

> The pipeline drops known IDs, and the store has its own filter. Fixing one leaves the other in place. Replacing the whole row would also lose my application. I'll capture the desired behavior before changing either path.

## 07:00–12:00 · Write the failing test

Create src/automation/job-identity.test.ts. Open ../inputs/fixtures.ts.txt and transfer only its contents. Show richJob and useTempStore.

> I prepared the sample records and temporary directory cleanup. I'm going to define what we expect from two imports now.

Add `it` and `expect` to the Vitest import and import readStore and saveRun from ./store. Copy the run setup from retry.ts.txt. It returns two functions without executing either one.

```ts
async function loadPair(first: DiscoveredJob, second: DiscoveredJob) {
  await useTempStore();
  const start = () => saveRun(makeRun("r1"), [first]);
  const refresh = () => saveRun({ ...makeRun("r2"), discovered: 0 }, [second]);
  return { start, refresh };
}
```

Write the test and decide the execution order live.

1. Set first to richJob("42"). Inspect its applied status, notes, draft, salary and interview signal.
2. Build second using makeJob with the same id, title "Senior", status "discovered", salary undefined and conflicting application notes. Destructure start and refresh from await loadPair(first, second). Await start(), then await refresh().
3. Read the store. Assert one job and two runs. Match the saved job against the relevant properties from first, changing only the expected title. With these fixtures, `toMatchObject({ ...first, title: "Senior" })` works because the other source values agree.
4. Run `npm test -- job-identity`. Locate the title mismatch. A missing import or syntax error needs fixing before this demonstrates the bug.

> The test calls storage directly. That isolates the second filter even while the pipeline still drops updates. I'll keep this failure visible while I define what the same ID means.

## 12:00–20:00 · Decide identity one rule at a time

In api-boards.ts show the string helper and the Greenhouse ID expression. A numeric 42 becomes an empty suffix in the prefixed ID. The prefix is truthy, so the generic URL fallback never runs for that value.

> Board A and board B can both send 42. A provider prefix alone leaves those records indistinguishable. Titles can change and two openings can have the same title.

Create src/automation/job-identity.ts. Copy the input type and generic digest from identity.ts.txt.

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

Write the exported jobIdentity function live, pausing at each decision.

- Accept provider, scope, optional string or numeric nativeId and optional URL. Trim and lowercase the two namespace fields and reject either blank.
- Convert the ID with `String(nativeId ?? "").trim()`. Explain why numeric zero survives. Keep ID case. When present, choose the native tag and skip URL parsing.
- Otherwise trim the URL, parse with new URL and require http: or https:. Use the trimmed original as the value. Show how two query values could identify different jobs.
- Choose the tuple order live. Pass provider, scope, kind and value to digest as one array. Prefix the result with job-.

> The scope separates accounts. The kind separates IDs from URLs. JSON keeps the component boundaries clear even when values contain punctuation. The digest keeps the key a fixed size.

Import jobIdentity in the test. Write a small base input for Greenhouse, Acme, 42. Use object spreads to vary one field per assertion. Show equality for whitespace, namespace case and "42", inequality for another account, provider and native ID. Test equal trimmed fallback URLs, different queries, and a bad URL ignored with a native ID. Check blank namespaces, missing identity, relative and file URLs throw. Run the helper tests by name using `npm test -- job-identity -t jobIdentity` if their titles include jobIdentity. Keep the store test separate.

## 20:00–25:00 · Connect the four adapters

Replace idFor and the crypto import in api-boards.ts. Copy the narrow conversion from adapter.ts.txt and explain which numeric case it fixes.

```ts
const rawId = (value: unknown) =>
  typeof value === "string" || typeof value === "number" ? value : undefined;
```

Choose how each adapter will call it. Leave the text helper alone. Change normalize's fields.id to provider, scope and optional nativeId. Call jobIdentity with those fields and the listing URL. If the input shape matches, `jobIdentity(fields)` is sufficient.

> I'll choose the scope from the same board configuration used to request the listing. That way changing the board's display name won't split the record.

Edit the first mapping, duplicate that structure within the editor, then choose the other three scopes and ID fields while pointing at their request URLs.

| Provider | Scope expression | Value passed to rawId |
|---|---|---|
| remoteok | "global" | item.id |
| greenhouse | token | item.id |
| ashby | org | item.jobId |
| lever | site | item.id |

Search for idFor and the old prefixes. Check for an unused URL variable. Keep RSS, Hacker News, direct URL and Gmail adapters unchanged.

## 25:00–38:00 · Make both persistence paths safe

**25–30 · Local merge.** In store.ts copy the generic field filter and existing INSERT prefix from store.ts.txt.

```ts
const definedFields = (job: DiscoveredJob) =>
  Object.fromEntries(Object.entries(job).filter(([, value]) => value !== undefined));

const jobInsert = "INSERT INTO jobpilot_jobs(id,data) VALUES($1,$2)";
```

Write mergeProviderJob live. Return the incoming job on first insert. Use definedFields on incoming, overlay defined values on the stored job, then restore existing status, application, applicationDraft and emailSignal when present. Use the type definition to select those names.

> An omitted salary tells me nothing. An explicit empty string is a value. The incoming status is a discovery default, and the existing applied status belongs to the user.

Replace the local known filter with a Map seeded from store.jobs. For each incoming job merge against the current map entry and set it by ID. Keep the run history cap and existing writeStore call. Rerun `npm test -- job-identity` and inspect the original failing test.

**30–34 · Overlap.** Duplicate your own sequential test. Change the name, use two distinct run IDs and replace the sequential awaits with Promise.all over start() and refresh(). Keep the one-row, two-run, title and workflow checks. Wrap the whole local read, merge and write in an async function. Chain it to a module-level resolved promise. Await the actual operation and give the queue a recovered tail so later saves can proceed after a failure. Run the tests again.

> Two calls can read the same starting file. Renaming a temporary file alone can't protect that whole sequence. I'm serializing saveRun inside one process. This test exercises overlapping calls with distinct runs. It doesn't establish exactly-once run logging or safety across processes.

**34–38 · Database.** Show jobpilot_jobs.id in migrations/001_jobpilot_store.sql and src/automation/database.ts. In store.ts start a template literal with `${jobInsert}` and use it to build the shared upsert statement. Type the conflict rule live.

> Two workers could both see an empty result before either inserts. The primary key will resolve that conflict. I'll merge against the row PostgreSQL has at write time.

Start with stored data concatenated with EXCLUDED.data. Use jsonb_each on the stored document, filter to the four workflow keys, aggregate with jsonb_object_agg and coalesce to an empty JSONB object. Concatenate that object last. Keep updated_at. Use the statement for both job inserts. Show BEGIN, the run insert, COMMIT and ROLLBACK. Leave updateJob alone so explicit workflow changes still work.

Before leaving the tests, add a repost case with a shared URL, IDs 0 and 1 and separate saves. Assert that numeric 0 and string "0" give the same key even with a changed URL. Check that the first row stays applied and the second starts discovered. Use separate runs reporting one new job each.

## 38:00–43:00 · Separate updates from counts

Return to the original known filter. Replace seenThisRun and fresh with a Map keyed by job.id. Keep the last occurrence, take the values as deduped and derive newJobs by excluding known IDs. Compute matched from newJobs.

> If two filters returned 42, I need one write. If yesterday's store already contains 42, I still need that write, but it adds zero to the new-job count.

Import mergeProviderJob. After Gmail updates, merge deduped into storedJobs before Sheets sync. Pass only storedJobs values to Sheets. Show the dry-run guard. Keep deduped as the saveRun payload. Inspect each count in run status, discovered, Telegram and terminal logging. Use newJobs.length where the value means new jobs.

## 43:00–50:00 · Prove the change

Run the checks and read the actual output. Resolve failures before claiming success.

```sh
npm test && npm run typecheck && npm run lint
```

Source the session once more for a clean store. Explain that legacy IDs have no migration. Repeat the same two calls from the opening. Keep this terminal and directory for the remaining steps.

```sh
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

Pause after each inspection. Look for one stable key with a changed title, counts 1 then 0, identical checksums around dry-run, then a second key and one new job. Check the errors column. If a result differs, trace the payload and rerun.

> The title is the evidence that the refresh reached storage. Changing only the native ID tests the repost rule, even though the URL stayed the same.

Use the actual server port. In Chrome open http://127.0.0.1:3000/api/health. In Postman send the masked Bearer GET to http://127.0.0.1:3000/api/jobs. Compare both IDs and titles with the terminal. For a 401 check the disposable Postman variable. For an empty list check the server inherited the same data directory. Stop the server with Ctrl+C.

## 50:00–53:00 · Write the handoff

Create docs/job-identity.md in your own words. Write a short paragraph each for the key and four scopes, refresh ownership, reposts and limitations, then add the actual commands and results. Include legacy coexistence, URL changes without IDs, ambiguous reused IDs, the local queue boundary and whether live PostgreSQL was exercised. Run `git status --short` and `git diff --check`. Show the three modified and three new files. Inspect any extra change separately.

## 53:00–55:00 · Close with the evidence

Keep the test output and API comparison visible. Adapt the following to what passed.

> At the start, changing Engineer to Senior left the old title in storage. Now I can point to the same key with the new title. The repeat counted zero new jobs. Changing the provider ID gave me a second record.
>
> The local tests cover overlapping saves and preservation of application state. I reviewed the PostgreSQL conflict path against the existing primary key. I haven't exercised competing database workers here. A provider that reuses an ID still looks like an update, and existing legacy rows would need a separate migration.

End on the six-file list and the results you recorded.
