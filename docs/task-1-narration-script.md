# Task 1 Full Spoken Narration Script (Real-Time Recording)

> Target runtime: **55:00** (hard cap **59:59**, ~5 min buffer) · Intro + Walkthrough + Plan: **00:00–07:00** · Live Implementation: **07:00–46:00** · Live Demo (Chrome + Postman): **46:00–51:00** · Epilogue: **51:00–55:00 (≤ 4:00)**
>
> **How to read this script while recording:** Each beat pairs a short **Speak** line (natural first-person narration) with the exact **Action / Type** block you execute _while_ saying it. Speak calmly, don't narrate punctuation, and hit each timestamp gate.

---

## `00:00–02:00` — Start Recording, Read Goal & Open Grok Build (Cursor)

### Beat 0.1 (`00:00–01:20`) — Goal File on Screen

- **Action:** Click **Start Recording**. Open your goal text file on screen so the viewer can see it.
- **Speak:**
  > "Hi everyone. Let's start by looking at the goal for this session. Right now in JobPilot, we have a real data-integrity problem with how discovered jobs are identified and saved. Today, provider job IDs are built inconsistently—some use simple prefixes like `remoteok-<id>`, some fall back to raw URL hashes, and numeric IDs like Greenhouse's get dropped completely. On top of that, when the pipeline re-runs, `saveRun` either ignores existing records with `ON CONFLICT DO NOTHING`—meaning job descriptions and titles never refresh—or a naive overwrite risks wiping out user-managed workflow state like `status`, application notes, drafts, and email signals.
  >
  > So our goal today is to implement deterministic, scoped canonical job identities across our four API board adapters, build safe two-layer upserts for both Postgres and the local JSON store that preserve omitted optional fields and all four workflow fields, fix pipeline deduplication and reporting, prove it with automated tests, and confirm the new canonical IDs live through the `/api/jobs` endpoint."

### Beat 0.2 (`01:20–02:00`) — Launch Cursor

- **Action:** Move cursor to the left side of the screen, click **Grok Build (Cursor)** to open the workspace (no files pre-opened).
- **Speak:**
  > "Let's jump right into the editor. I'm moving over to the left side of my screen and opening Grok Build. As you can see, we're starting clean with no files pre-opened."

---

## `02:00–05:00` — Open All 6 Files Side-by-Side & Point Out the Bugs

### Beat 0.3 (`02:00–02:30`) — Open All 6 Files from Integrated Terminal

- **Action:** Open integrated terminal (`Ctrl+\``) and run:
  ```bash
  touch src/automation/job-identity.ts src/automation/job-identity.test.ts docs/job-identity.md && cursor src/automation/job-identity.ts src/automation/discovery/api-boards.ts src/automation/store.ts scripts/run-pipeline.ts src/automation/job-identity.test.ts docs/job-identity.md
  ```
- **Speak:**
  > "I'll open the integrated terminal and run a single command to create the three new files we need—`job-identity.ts`, `job-identity.test.ts`, and `docs/job-identity.md`—and open all six target files side by side in tabs so we can step straight through them."

### Beat 0.4 (`02:30–03:30`) — Point to Bug #1 in `src/automation/discovery/api-boards.ts`

- **Action:** Click the `api-boards.ts` tab. Scroll briefly past `string`, `idFor`, `normalize`, and the Greenhouse/RemoteOK/Ashby/Lever `id:` lines.
- **Speak:**
  > "First, let's look at `api-boards.ts` to see where the identity bugs live. Look at line 6: `string(value)` only returns a string when `typeof value === 'string'`, otherwise it returns an empty string. Now scroll down to Greenhouse—Greenhouse returns numeric job IDs in JSON, so `string(item.id)` returns empty string and silently collapses into `greenhouse-` or a raw URL hash. Also notice there's no employer scope in the ID: two different Greenhouse boards with the same numeric ID would collide."

### Beat 0.5 (`03:30–04:15`) — Point to Bug #2 in `src/automation/store.ts`

- **Action:** Click the `store.ts` tab. Highlight `writeStore` (`ON CONFLICT DO UPDATE SET data=EXCLUDED.data`) and `saveRun` (`ON CONFLICT DO NOTHING` and the local `known` filter).
- **Speak:**
  > "Next, over in `store.ts`, look at `saveRun`. In Postgres, it runs `ON CONFLICT(id) DO NOTHING`, and in the local JSON store it filters out any ID already in `known`. That means repeat imports never refresh updated titles or descriptions. Meanwhile, `writeStore` does a blunt `SET data = EXCLUDED.data`, which would wipe out user-managed fields like `status` or `applicationDraft` if reused. And local `saveRun` has no write queue, so concurrent retries can race and drop updates."

### Beat 0.6 (`04:15–05:00`) — Point to Bug #3 in `scripts/run-pipeline.ts`

- **Action:** Click the `run-pipeline.ts` tab. Scroll to lines 161–245 (`fresh`, `syncSheet`, `saveRun`, `sendTelegram`, `log.info`).
- **Speak:**
  > "Finally, in `scripts/run-pipeline.ts`, two things happen. First, it filters out `known` jobs before saving, so refreshes never reach `saveRun`. Second, once we start passing known jobs through `deduped` for refresh, look at `syncSheet`: passing `[...storedJobs.values(), ...deduped]` would send duplicate rows to Google Sheets, and using `deduped.length` in run metadata, Telegram, and logs would over-report refreshed jobs as brand-new jobs."

---

## `05:00–07:00` — Explain the 6-File Fix Plan Before Coding

- **Action:** Stay on the editor (briefly gesture across the 6 open tabs as you name each one).
- **Speak:**
  > "So here's our plan before we write a single line of code, covering all six files:
  >
  > 1. In `src/automation/job-identity.ts`, we'll build a canonical `jobIdentity` helper that hashes a JSON tuple of `[provider, scope, "native"|"url", value]` with SHA-256. JSON tuple encoding prevents delimiter collisions, and SHA-256 gives the database a fixed-length key without ever hashing mutable fields like title or company.
  > 2. In `src/automation/discovery/api-boards.ts`, we'll add a `rawId` helper that accepts both strings and numbers, and wire all four API adapters—RemoteOK, Greenhouse, Ashby, and Lever—with their proper tenant scopes. Non-API adapters like RSS, Hacker News, manual URL, and Gmail stay untouched and out of scope.
  > 3. In `src/automation/store.ts`, we'll implement a two-layer `mergeProviderJob` function: first strip `undefined` keys so omitted optional fields like `salary` and `publishedAt` survive while explicit empty strings overwrite; second, always re-apply the four user-managed workflow fields—`status`, `application`, `applicationDraft`, and `emailSignal`. We'll mirror that exact logic atomically in Postgres with `upsertJobSql`, and serialize local JSON writes with a `localSaveQueue`.
  > 4. In `scripts/run-pipeline.ts`, we'll deduplicate in-run entries with a `Map`, merge `deduped` into `storedJobs` right before `syncSheet` so Sheets gets one row per canonical job, persist `deduped` to `saveRun` for refreshes, and report `newJobs.length` everywhere.
  > 5. In `src/automation/job-identity.test.ts`, we'll prove determinism, scope separation, URL fallback and validation, repeat `saveRun` preservation, and concurrent local retries.
  > 6. Then we'll run `npm test`, `npm run typecheck`, and `npm run lint`, document the architecture and observed results in `docs/job-identity.md`, run the live pipeline, verify the server in Chrome, and inspect the canonical IDs in Postman.
  >
  > We're right at minute seven—let's start coding."

---

## `07:00–12:00` — File 1: `src/automation/job-identity.ts` (5 min)

### Beat 1.1 (`07:00–08:00`) — Imports & Input Type

- **Action:** Click `src/automation/job-identity.ts`. Type:
  ```ts
  import { createHash } from "node:crypto";

  export type JobIdentityInput = {
    provider: string;
    scope: string;
    nativeId?: string | number | null;
    url?: string | null;
  };
  ```
- **Speak while typing:**
  > "Starting with `job-identity.ts`. I'll import `createHash` from `node:crypto` and export a `JobIdentityInput` type containing `provider`, `scope`, an optional `nativeId` that accepts either a string or a number, and an optional fallback `url`."

### Beat 1.2 (`08:00–09:15`) — Function Signature & Namespace Normalization

- **Action:** Type:
  ```ts
  /**
   * Derive a deterministic, fixed-length primary key from stable source identity.
   * Never hashes mutable fields (title, company, location, description).
   */
  export function jobIdentity({ provider, scope, nativeId, url }: JobIdentityInput): string {
    // Normalize namespace fields so casing/whitespace drift never splits one employer board.
    const p = provider.trim().toLowerCase();
    const s = scope.trim().toLowerCase();
    if (!p) throw new Error("provider must not be blank");
    if (!s) throw new Error("scope must not be blank");
  ```
- **Speak while typing:**
  > "Now I'll create the `jobIdentity` function to derive a deterministic, fixed-length primary key from stable source identity—never hashing mutable fields like title, company, or description. First, I normalize the namespace fields `provider` and `scope` by trimming and lowercasing them, and throw immediately if either one is blank so we never produce an unscoped key."

### Beat 1.3 (`09:15–11:15`) — Native ID vs. Exact HTTP(S) URL Fallback

- **Action:** Type:
  ```ts
  // Preserve string or numeric native IDs verbatim (trimmed only) before falling back to URL.
  const id = nativeId == null ? "" : String(nativeId).trim();
  let key: ["native", string] | ["url", string];
  if (id) {
    key = ["native", id];
  } else {
    // Keep the exact HTTP(S) URL: stripping query params or rewriting hosts can merge distinct jobs.
    const raw = typeof url === "string" ? url.trim() : "";
    if (!raw) throw new Error("requires nativeId or HTTP(S) url");
    let parsed: URL;
    try {
      parsed = new URL(raw);
    } catch {
      throw new Error("url must be absolute HTTP(S)");
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:")
      throw new Error("url must be absolute HTTP(S)");
    key = ["url", raw];
  }
  ```
- **Speak while typing:**
  > "Next, I coerce `nativeId` to a trimmed string while preserving its exact casing and numeric digits. If a non-blank native ID is present, we tag the tuple with `'native'` and ignore the URL completely. Only when `nativeId` is absent do we fall back to `url`. We validate that it parses as an absolute `http:` or `https:` URL—rejecting relative paths or `file://` URLs—and we intentionally keep the exact trimmed URL string rather than stripping query parameters, because query parameters can identify distinct postings."

### Beat 1.4 (`11:15–12:00`) — JSON Tuple Encoding & SHA-256 Return

- **Action:** Type & save (`Cmd+S`):
  ```ts
    // JSON-tuple encoding prevents delimiter-collision ambiguity; SHA-256 bounds DB key length.
    return `job-${createHash("sha256").update(JSON.stringify([p, s, ...key])).digest("hex")}`;
  }
  ```
- **Speak while typing:**
  > "Finally, I serialize `[p, s, ...key]` with `JSON.stringify` so tuple boundaries are unambiguous, hash it with SHA-256, and prefix it with `job-`. Save that—`job-identity.ts` is done."

---

## `12:00–17:00` — File 2: `src/automation/discovery/api-boards.ts` (5 min)

### Beat 2.1 (`12:00–13:15`) — Replace Hash Helper with `jobIdentity` & Add `rawId`

- **Action:** Click `api-boards.ts`. Replace line 1 `createHash` import with `jobIdentity`, remove `idFor`, and add `rawId`:
  ```ts
  import type { Board } from "../../config";
  import { jobIdentity } from "../job-identity";
  import type { DiscoveredJob } from "../types";
  ```
  ```ts
  // Accept numeric JSON IDs (e.g. Greenhouse) so they do not silently fall back to URL hashes.
  const rawId = (v: unknown) => (typeof v === "string" || typeof v === "number" ? v : undefined);
  ```
- **Speak while typing:**
  > "Moving to `api-boards.ts`. I'll drop the local `createHash` import and `idFor` helper, and import `jobIdentity` instead. Right under `string`, I'm adding `rawId`, which preserves both string and number values. This directly fixes the Greenhouse bug where numeric JSON IDs were being turned into empty strings."

### Beat 2.2 (`13:15–14:30`) — Update `normalize` Signature & ID Generation

- **Action:** In `normalize`, replace `id: string;` with `provider`, `scope`, `nativeId`, and replace `id: fields.id || idFor(fields.url),` with `jobIdentity(...)`:
  ```ts
    fields: {
      provider: string;
      scope: string;
      nativeId?: string | number;
      title: string;
      company: string;
      location: string;
      url: string;
      description: string;
      published?: string;
    },
  ```
  ```ts
      // Scoped canonical key across API adapters (RSS/HN/URL/Gmail stay out of scope).
      id: jobIdentity({
        provider: fields.provider,
        scope: fields.scope,
        nativeId: fields.nativeId,
        url: fields.url,
      }),
  ```
- **Speak while typing:**
  > "In `normalize`, instead of accepting a pre-formatted `id` string, I'll accept `provider`, `scope`, and an optional `nativeId` of type `string | number`. Then when constructing the `DiscoveredJob`, I delegate directly to `jobIdentity`, passing `fields.url` as the fallback when `nativeId` is missing."

### Beat 2.3 (`14:30–17:00`) — Wire All 4 Scoped API Adapters

- **Action:** Replace the four `id:` lines in RemoteOK, Greenhouse, Ashby, and Lever, then save (`Cmd+S`):
  - RemoteOK:
    ```ts
            provider: "remoteok",
            scope: "global",
            nativeId: rawId(item.id),
    ```
  - Greenhouse:
    ```ts
            provider: "greenhouse",
            scope: token,
            nativeId: rawId(item.id),
    ```
  - Ashby:
    ```ts
            provider: "ashby",
            scope: org,
            nativeId: rawId(item.jobId),
    ```
  - Lever:
    ```ts
            provider: "lever",
            scope: site,
            nativeId: rawId(item.id),
    ```
- **Speak while typing:**
  > "Now let's update each of the four API adapters with its real tenant scope. For RemoteOK, it's a single global feed, so provider `'remoteok'`, scope `'global'`, and `nativeId: rawId(item.id)`. For Greenhouse, we scope by the employer's `board_token` and pass `rawId(item.id)` so numeric job IDs stay intact. For Ashby, we scope by the organization slug `org` and pass `rawId(item.jobId)`. And for Lever, we scope by the company `site` slug and pass `rawId(item.id)`. Other adapters like RSS, Hacker News, manual URL, and Gmail are intentionally out of scope. Save—`api-boards.ts` is complete."

---

## `17:00–25:00` — File 3: `src/automation/store.ts` (8 min)

### Beat 3.1 (`17:00–19:30`) — `workflowFields`, `localSaveQueue`, and `mergeProviderJob`

- **Action:** Click `store.ts`. Directly below `storePath`, type:
  ```ts
  const workflowFields = ["status", "application", "applicationDraft", "emailSignal"] as const;
  // Serializes local JSON saveRun writes within one Node process (use Postgres for multi-process).
  let localSaveQueue: Promise<void> = Promise.resolve();

  /**
   * Two-layer merge for provider refreshes:
   * 1) Overlay defined incoming keys onto existing (omitted/undefined keys survive; explicit "" overwrites).
   * 2) Re-apply user-managed workflow fields so refreshes never regress application progress.
   */
  export function mergeProviderJob(
    existing: DiscoveredJob | undefined,
    incoming: DiscoveredJob,
  ): DiscoveredJob {
    if (!existing) return incoming;
    const defined = Object.fromEntries(Object.entries(incoming).filter(([, v]) => v !== undefined));
    const kept = Object.fromEntries(
      workflowFields.flatMap((k) => (existing[k] === undefined ? [] : [[k, existing[k]]])),
    );
    return { ...existing, ...defined, ...kept } as DiscoveredJob;
  }
  ```
- **Speak while typing:**
  > "Now over to `store.ts`, which is the heart of safe upserts. First, I'll define the four user-managed `workflowFields`—`status`, `application`, `applicationDraft`, and `emailSignal`—plus a `localSaveQueue` promise chain so concurrent local `saveRun` calls serialize safely within a single Node process.
  >
  > Next, I'll export `mergeProviderJob`. If there's no existing record, we just return `incoming`. Otherwise, we do a two-layer merge: first, I filter out `undefined` entries from `incoming` so that spreading `defined` onto `existing` preserves omitted optional fields like `salary` and `publishedAt`—while an explicit empty string still overwrites. Second, I collect any defined `workflowFields` from `existing` and spread them last so a provider refresh sending `status: 'discovered'` can never wipe out an `'applied'` or `'interviewing'` state."

### Beat 3.2 (`19:30–22:00`) — Atomic Postgres `upsertJobSql`

- **Action:** Right below `mergeProviderJob`, type:
  ```ts
  // Atomic Postgres upsert: merge incoming onto locked row first, then restore existing workflow keys.
  const upsertJobSql = `
    INSERT INTO jobpilot_jobs(id,data) VALUES($1,$2)
    ON CONFLICT(id) DO UPDATE SET
      data = (jobpilot_jobs.data || EXCLUDED.data) || COALESCE(
        (SELECT jsonb_object_agg(key, value)
         FROM jsonb_each(jobpilot_jobs.data)
         WHERE key = ANY(ARRAY['status','application','applicationDraft','emailSignal'])),
        '{}'::jsonb
      ),
      updated_at = now()`;
  ```
- **Speak while typing:**
  > "Now I'll write `upsertJobSql` to enforce that exact same two-layer rule atomically inside PostgreSQL. On primary-key conflict, we first compute `jobpilot_jobs.data || EXCLUDED.data`. Because `pg` strips `undefined` keys during JSON serialization, merging onto `jobpilot_jobs.data` preserves omitted optional fields like `salary` and `publishedAt` while letting defined fields overwrite. Then we overlay `COALESCE` of `jsonb_object_agg` over `jobpilot_jobs.data` filtered to our four workflow keys, reading directly from the locked row to avoid any read-before-write race."

### Beat 3.3 (`22:00–25:00`) — Wire `upsertJobSql` & Serialized Local `saveRun`

- **Action:**
  1. In `writeStore` (Postgres loop), replace the inline SQL with:
     ```ts
     for (const job of store.jobs) await client.query(upsertJobSql, [job.id, job]);
     ```
  2. In `saveRun` (Postgres loop), replace `ON CONFLICT(id) DO NOTHING` with:
     ```ts
     for (const job of jobs) await client.query(upsertJobSql, [job.id, job]);
     ```
  3. Replace the local JSON body of `saveRun` with:
     ```ts
     const saveLocal = async () => {
       const store = await readStore();
       const byId = new Map(store.jobs.map((j) => [j.id, j]));
       for (const j of jobs) byId.set(j.id, mergeProviderJob(byId.get(j.id), j));
       store.jobs = [...byId.values()];
       store.runs = [...store.runs, run].slice(-500);
       await writeStore(store);
     };
     const next = localSaveQueue.then(saveLocal, saveLocal);
     localSaveQueue = next.catch(() => undefined);
     await next;
     ```
  4. Save (`Cmd+S`).
- **Speak while typing:**
  > "I'll swap `upsertJobSql` into both `writeStore` and `saveRun` so both Postgres paths use the same safe conflict behavior. Then in the local JSON branch of `saveRun`, I wrap the read-merge-write inside `saveLocal`, merging each incoming job into a `Map` via `mergeProviderJob`, keeping the latest 500 run records, and chaining it onto `localSaveQueue`. Note that we catch errors when updating the queue tail so one failed write never permanently stalls subsequent saves, while still awaiting `next` so the caller receives any error. Save—`store.ts` is ready."

---

## `25:00–30:00` — File 4: `scripts/run-pipeline.ts` (5 min)

### Beat 4.1 (`25:00–26:30`) — Import `mergeProviderJob` & Dedupe by Identity

- **Action:** Click `scripts/run-pipeline.ts`.
  1. Update line 11:
     ```ts
     import { mergeProviderJob, readStore, saveRun, updateJob } from "../src/automation/store";
     ```
  2. Replace `seenThisRun` / `fresh` / `deduped` / `matched` (lines 163–170) with:
     ```ts
     // Collapse in-run duplicates (last occurrence wins) while keeping known jobs for safe refresh.
     const byId = new Map<string, DiscoveredJob>();
     for (const job of discovered) byId.set(job.id, job);
     const deduped = [...byId.values()];
     const newJobs = deduped.filter((job) => !known.has(job.id));
     const matched = newJobs.filter((job) => job.status === "shortlisted").length;
     ```
- **Speak while typing:**
  > "Next is `scripts/run-pipeline.ts`. First I'll import `mergeProviderJob` from `store`. Down where we deduplicate discovered jobs, instead of throwing away already-known IDs, I collapse in-run duplicates into a `Map` keyed by `job.id` so the last occurrence wins, giving us `deduped` for persistence and refresh. Then I compute `newJobs` by filtering out IDs already in `known`, and compute `matched` from `newJobs` so counts stay accurate."

### Beat 4.2 (`26:30–30:00`) — Merge Before Sheets Sync & Fix All Counts

- **Action:**
  1. Right before `if (process.env.JOBPILOT_ENABLE_SHEETS === "true")`, add:
     ```ts
     // Merge refreshed and new jobs into storedJobs after Gmail updates so Sheets gets 1 row per job.
     for (const job of deduped)
       storedJobs.set(job.id, mergeProviderJob(storedJobs.get(job.id), job));
     ```
  2. In `syncSheet(...)`, change `[...storedJobs.values(), ...deduped]` to `[...storedJobs.values()]`.
  3. Update `saveRun` run metadata (`status` & `discovered`), Telegram message, and `log.info` to use `newJobs.length` (keep `deduped` as the second argument to `saveRun`). Save (`Cmd+S`).
- **Speak while typing:**
  > "Right after Gmail reply monitoring updates `storedJobs`—and right before `syncSheet`—I merge every job in `deduped` into `storedJobs` using `mergeProviderJob`. That preserves any newly detected `emailSignal` while refreshing provider metadata, and now we pass `[...storedJobs.values()]` to `syncSheet` instead of concatenating `deduped`, eliminating duplicate rows in Google Sheets.
  >
  > Finally, in `saveRun`, I still pass `deduped` as the second argument so all discovered jobs are safely upserted, while switching the run status check, `discovered` count, Telegram summary, and final `log.info` to report `newJobs.length`. Save—pipeline is done."

---

## `30:00–41:00` — File 5: `src/automation/job-identity.test.ts` (11 min)

### Beat 5.1 (`30:00–33:30`) — Imports, Fixtures & Temp Store Teardown

- **Action:** Click `src/automation/job-identity.test.ts`. Type:
  ```ts
  import { mkdtemp, rm } from "node:fs/promises";
  import { tmpdir } from "node:os";
  import { join } from "node:path";
  import { afterEach, describe, expect, it } from "vitest";
  import { jobIdentity } from "./job-identity";
  import { readStore, saveRun } from "./store";
  import type { DiscoveredJob, RunRecord } from "./types";

  const origDir = process.env.JOBPILOT_DATA_DIR;
  const origDb = process.env.DATABASE_URL;
  let dir: string | undefined;

  const makeJob = (over: Partial<DiscoveredJob> = {}): DiscoveredJob => ({
    id: "job-test",
    source: "Board",
    company: "Acme",
    title: "Engineer",
    location: "Remote",
    url: "https://acme.test/jobs/1",
    description: "Build",
    dateFound: "2026-01-01T00:00:00.000Z",
    fitScore: 50,
    matchedSkills: [],
    missingSkills: [],
    excluded: false,
    status: "discovered",
    ...over,
  });

  // Shared fixture with optional provider fields and all four user-managed workflow fields populated.
  const richJob = (id: string, over: Partial<DiscoveredJob> = {}): DiscoveredJob =>
    makeJob({
      id,
      title: "Old",
      salary: "$150k",
      publishedAt: "2026-01-01T00:00:00.000Z",
      status: "applied",
      application: { notes: "Follow up", excitement: 4 },
      applicationDraft: {
        screenshotPath: "s.png",
        coverLetterPath: "c.docx",
        tailoredCvPath: "cv.docx",
        resumeAttached: true,
        createdAt: "2026-01-01T00:00:00.000Z",
        missingRequiredFields: [],
      },
      emailSignal: {
        messageId: "m1",
        subject: "Interview",
        snippet: "Talk soon",
        category: "interview",
        detectedAt: "2026-01-02T00:00:00.000Z",
      },
      ...over,
    });

  const makeRun = (id: string): RunRecord => ({
    id,
    startedAt: "2026-01-01T00:00:00.000Z",
    completedAt: "2026-01-01T00:01:00.000Z",
    status: "success",
    discovered: 1,
    matched: 0,
    skipped: 0,
    errors: [],
  });

  async function useTempStore() {
    dir = await mkdtemp(join(tmpdir(), "jp-id-"));
    process.env.JOBPILOT_DATA_DIR = dir;
    delete process.env.DATABASE_URL;
  }

  afterEach(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
    dir = undefined;
    if (origDir === undefined) delete process.env.JOBPILOT_DATA_DIR;
    else process.env.JOBPILOT_DATA_DIR = origDir;
    if (origDb === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = origDb;
  });
  ```
- **Speak while typing:**
  > "Now let's write our Vitest suite in `job-identity.test.ts`. To keep the tests readable and avoid duplicating big objects, I'll start with compact shared helpers: `makeJob` for a baseline job, `richJob` with optional provider fields `salary` and `publishedAt` plus all four workflow fields populated, `makeRun`, and `useTempStore` to isolate each test in a temporary `JOBPILOT_DATA_DIR` with `DATABASE_URL` unset. In `afterEach`, we clean up the temp folder and restore environment variables."

### Beat 5.2 (`33:30–36:30`) — `jobIdentity` Unit Tests

- **Action:** Type:
  ```ts
  describe("jobIdentity", () => {
    it("is deterministic across casing and string/number nativeId", () => {
      expect(jobIdentity({ provider: "Greenhouse", scope: "Acme", nativeId: 42 })).toBe(
        jobIdentity({ provider: " greenhouse ", scope: "ACME", nativeId: "42" }),
      );
    });

    it("separates provider and account scope", () => {
      const a = jobIdentity({ provider: "p1", scope: "acct", nativeId: "42" });
      expect(a).not.toBe(jobIdentity({ provider: "p2", scope: "acct", nativeId: "42" }));
      expect(a).not.toBe(jobIdentity({ provider: "p1", scope: "other", nativeId: "42" }));
    });

    it("uses exact URL fallback only when nativeId is absent and validates inputs", () => {
      const u1 = jobIdentity({ provider: "p", scope: "s", url: "https://e.test/j?x=1" });
      expect(u1).toBe(jobIdentity({ provider: "p", scope: "s", url: "https://e.test/j?x=1" }));
      expect(u1).not.toBe(jobIdentity({ provider: "p", scope: "s", url: "https://e.test/j?x=2" }));
      expect(jobIdentity({ provider: "p", scope: "s", nativeId: "k", url: "bad" })).toBe(
        jobIdentity({ provider: "p", scope: "s", nativeId: "k" }),
      );
      expect(() => jobIdentity({ provider: " ", scope: "s", nativeId: "1" })).toThrow();
      expect(() => jobIdentity({ provider: "p", scope: " ", nativeId: "1" })).toThrow();
      expect(() => jobIdentity({ provider: "p", scope: "s" })).toThrow();
      expect(() => jobIdentity({ provider: "p", scope: "s", url: "/rel" })).toThrow();
      expect(() => jobIdentity({ provider: "p", scope: "s", url: "file:///tmp/x" })).toThrow();
    });
  });
  ```
- **Speak while typing:**
  > "First `describe` block verifies `jobIdentity`: determinism across casing, whitespace, and numeric versus string `nativeId`; isolation between different providers and different account scopes; exact HTTP(S) URL fallback only when `nativeId` is missing—proving query string differences stay distinct and an invalid URL is ignored when `nativeId` exists—and validation errors for blank provider/scope, missing ID and URL, relative paths, and non-HTTP schemes."

### Beat 5.3 (`36:30–41:00`) — `saveRun` Repeat & Concurrent Retry Tests

- **Action:** Type & save (`Cmd+S`):
  ```ts
  describe("saveRun upsert", () => {
    // Proves repeat writes update in place and preserve omitted optional fields + workflow state.
    it("dedupes repeat writes and preserves omitted and workflow fields", async () => {
      await useTempStore();
      const id = jobIdentity({ provider: "Greenhouse", scope: "Acme", nativeId: 42 });
      const same = jobIdentity({ provider: "greenhouse", scope: "acme", nativeId: "42" });
      const first = richJob(id);

      await saveRun(makeRun("r1"), [first]);
      await saveRun(makeRun("r2"), [
        makeJob({ id: same, title: "New", description: "Updated", status: "discovered" }),
      ]);

      const store = await readStore();
      expect(store.jobs).toHaveLength(1);
      expect(store.runs).toHaveLength(2);
      expect(store.jobs[0]).toMatchObject({
        id,
        title: "New",
        description: "Updated",
        status: "applied",
        salary: "$150k",
        publishedAt: "2026-01-01T00:00:00.000Z",
        application: first.application,
        applicationDraft: first.applicationDraft,
        emailSignal: first.emailSignal,
      });
    });

    // Proves localSaveQueue serializes concurrent local retries without duplicating or losing fields.
    it("handles concurrent local saveRun retries with one canonical record", async () => {
      await useTempStore();
      const id = jobIdentity({ provider: "greenhouse", scope: "acme", nativeId: 99 });
      const first = richJob(id, { status: "interviewing" });

      await Promise.all([
        saveRun(makeRun("r1"), [first]),
        saveRun(makeRun("r2"), [makeJob({ id, title: "Refreshed", status: "discovered" })]),
      ]);

      const store = await readStore();
      expect(store.jobs).toHaveLength(1);
      expect(store.runs).toHaveLength(2);
      expect(store.jobs[0]).toMatchObject({
        id,
        title: "Refreshed",
        status: "interviewing",
        salary: "$150k",
        publishedAt: "2026-01-01T00:00:00.000Z",
        application: first.application,
        applicationDraft: first.applicationDraft,
        emailSignal: first.emailSignal,
      });
    });
  });
  ```
- **Speak while typing:**
  > "Second `describe` block tests persistence end-to-end through `saveRun` and `readStore`. First, we save a `richJob`, then run a second `saveRun` for the same canonical identity that updates `title` and `description`, sends `status: 'discovered'`, and omits `salary`, `publishedAt`, and all workflow fields. We assert `store.jobs` has length 1, `store.runs` has length 2, the new title and description landed, and `status`, `salary`, `publishedAt`, `application`, `applicationDraft`, and `emailSignal` all survived.
  >
  > Finally, we fire two concurrent `saveRun` calls with `Promise.all` for the same canonical ID and confirm `localSaveQueue` keeps one canonical record, two run entries, the refreshed title, and all preserved fields. Save."

---

## `41:00–46:00` — Run Verification & Write `docs/job-identity.md` (5 min)

### Beat 6.1 (`41:00–42:30`) — Run Tests, Typecheck & Lint

- **Action:** In Cursor integrated terminal, run:
  ```bash
  npm test && npm run typecheck && npm run lint
  ```
- **Speak:**
  > "Before writing the doc, let's run the full verification suite—`npm test`, `npm run typecheck`, and `npm run lint`—so the results we document are directly observed. Great: 2 test files, 16 tests passed, `tsc --noEmit` exited with zero errors, and `eslint` exited with zero errors."

### Beat 6.2 (`42:30–46:00`) — Write `docs/job-identity.md`

- **Action:** Click `docs/job-identity.md`, type & save (`Cmd+S`):
  ```markdown
  # Provider Job Identity & Safe Upserts

  ## Canonical Key

  - Format: `job-<sha256(JSON([provider, scope, "native"|"url", value]))>` stored in `jobpilot_jobs.id`.
  - `provider`/`scope` are trimmed & lowercased; string/number `nativeId` is trimmed intact. Mutable fields (`title`, `company`, `location`, `description`) are never hashed.
  - API scopes (`src/automation/discovery/api-boards.ts`): RemoteOK (`remoteok`/`global`/`item.id`), Greenhouse (`greenhouse`/`board_token`/`item.id`), Ashby (`ashby`/`organization`/`item.jobId`), Lever (`lever`/`site`/`item.id`).
  - Out of scope: `rss.ts`, `hackernews.ts`, `url.ts`, `gmail.ts`.
  - Fallback: exact trimmed HTTP(S) URL only when `nativeId` is absent (no query stripping or host rewriting).

  ## Upsert & Concurrency Rules

  - Defined incoming fields overwrite existing values (explicit `""` overwrites).
  - Omitted/`undefined` keys (`salary`, `publishedAt`) and the 4 workflow fields (`status`, `application`, `applicationDraft`, `emailSignal`) are preserved from the existing row.
  - Postgres: atomic `INSERT ... ON CONFLICT(id) DO UPDATE` via `(jobpilot_jobs.data || EXCLUDED.data) || COALESCE(...)` inside the run transaction.
  - Local JSON: single-process serialization via `localSaveQueue` (use Postgres for multi-process concurrency).
  - Pipeline merges `deduped` into `storedJobs` before Sheets sync, persists `deduped`, and reports `newJobs.length`.

  ## Limitations

  - Legacy IDs (`remoteok-<id>`, raw URL hashes) are not migrated and may coexist with canonical keys.
  - Reposts with a new native ID create a new record; reused provider IDs are treated as updates.

  ## Verification (Local Store Only — No Live Postgres)

  - `npm test` — passed (2 files, 16 tests).
  - `npm run typecheck` — passed (0 errors).
  - `npm run lint` — passed (0 errors).
  ```
- **Speak while typing:**
  > "Now I'll document the design concisely in `docs/job-identity.md`: the canonical tuple format and four API scopes—explicitly noting RSS, Hacker News, URL, and Gmail are out of scope; the upsert rules distinguishing explicit empty strings from omitted `undefined` keys and the four workflow fields; Postgres atomic conflict resolution versus single-process `localSaveQueue`; the honest limitations around legacy ID coexistence and repost ambiguity; and our exact local-store verification results."

---

## `46:00–51:00` — Live Pipeline + Chrome + Postman Demo (5 min)

### Beat 7.1 (`46:00–48:30`) — Live Pipeline & Dev Server in Cursor

- **Action:**
  1. Terminal 1:
     ```bash
     npm run pipeline -- --live --board=remoteok
     ```
     _(Optionally run a second time to show `discovered: 0` on repeat import!)_
  2. Terminal 2:
     ```bash
     npm run dev
     ```
- **Speak:**
  > "Now let's run the live pipeline against RemoteOK to populate real canonical IDs into the store. You can see the run completed cleanly. If we run it a second time, `discovered` is zero because those canonical IDs are already known, while their provider fields safely refresh in place. Now I'll spin up the Next.js server with `npm run dev` in a split terminal."

### Beat 7.2 (`48:30–49:15`) — Chrome Server Check

- **Action:** Switch to **Chrome** and open `http://localhost:3000/api/health` (or `http://localhost:3000`).
- **Speak:**
  > "Switching quickly to Chrome—hitting `/api/health` confirms our local server is up and responding."

### Beat 7.3 (`49:15–51:00`) — Postman `/api/jobs` Verification

- **Action:** Switch to **Postman**, send `GET http://localhost:3000/api/jobs` (with `Authorization: Bearer <JOBPILOT_API_TOKEN>`), and scroll briefly through the `jobs` array highlighting the `id` field.
- **Speak:**
  > "Now over in Postman, I'll send a `GET` request to `http://localhost:3000/api/jobs` with our Bearer token. Look at the `id` field on each returned job—every single API-board record now carries a deterministic `job-<64-char-sha256>` canonical identity rather than legacy prefixed strings or raw URL hashes."

---

## `51:00–55:00` — Epilogue (≤ 4:00 Max)

- **Action:** Switch back to Cursor showing the clean green test terminal (or stay concise on screen), deliver the closing summary, and click **Stop Recording**.
- **Speak:**
  > "To wrap up, let's recap what we delivered in this session:
  >
  > First, **canonical provider identity**: every job from RemoteOK, Greenhouse, Ashby, and Lever is now keyed by a scoped JSON-tuple SHA-256 hash—stopping cross-employer collisions and fixing the bug where numeric native IDs like Greenhouse's fell back to URL hashes.
  >
  > Second, **safe two-layer upserts**: repeat imports refresh provider metadata—including explicit empty strings—while preserving omitted optional fields like `salary` and `publishedAt` and protecting all four user-managed workflow fields (`status`, `application`, `applicationDraft`, and `emailSignal`). That guarantee holds both atomically in PostgreSQL via `ON CONFLICT DO UPDATE` and sequentially in local JSON via `localSaveQueue`.
  >
  > Third, **clean downstream pipeline behavior**: `run-pipeline.ts` merges refreshed jobs into `storedJobs` before Google Sheets sync to prevent duplicate rows, and reports accurate `newJobs.length` across run records, Telegram notifications, and structured logs.
  >
  > Fourth, **clear operational boundaries**: non-API adapters remain out of scope, legacy IDs are not migrated and may coexist with canonical keys, reposts issued under a new native ID create distinct records while reused IDs update in place, and our automated suite verifies the local store rather than a live PostgreSQL instance.
  >
  > Everything is verified with `npm test`, `npm run typecheck`, `npm run lint`, and live canonical IDs confirmed via `/api/jobs` in Postman. Thanks for watching."
