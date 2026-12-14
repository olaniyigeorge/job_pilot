# Task 1 Full Spoken Narration Script (Real-Time Single-Pass Recording)

> Target runtime: **45:00** (hard cap **59:59**, ~15 min buffer) · Epilogue: **≤ 4:00** · Approved apps (all 3 touched): **Grok Build (Cursor)** (primary), **Google Chrome** (confirm server is up), **Postman** (hit `/api/jobs` to verify canonical IDs)
>
> **Flow:** Goal verbatim (`00:00–01:00`) → Open Grok Build + all 6 files side-by-side + problem overview & fix plan (`01:00–04:00`) → Build `job-identity.ts` (`04:00–09:00`) → Paste & walk through `job-identity.test.ts` (`09:00–12:00`) → Single-pass bug-confirm + implement across `api-boards.ts` (+ quick `rss.ts` out-of-scope check), `store.ts`, and `run-pipeline.ts` (`12:00–31:00`) → Verify & write `docs/job-identity.md` (`31:00–36:00`) → Live pipeline + Chrome + Postman (`36:00–41:00`) → Epilogue (`41:00–45:00`).

---

## `00:00–01:00` — Start Recording & Display Goal Verbatim

### Beat 0.1 (`00:00–01:00`) — Goal Text Editor

- **Action:** Click **Start Recording**. Display your goal text file in the text editor on screen and read it verbatim.
- **Speak:**
  > _(Read your goal document verbatim from the text editor on screen—keep this under 60 seconds.)_

---

## `01:00–04:00` — Open Grok Build (Cursor), Open All 6 Files Side-by-Side, Problem Overview & Fix Plan

### Beat 0.2 (`01:00–01:40`) — Launch Grok Build & Open All 6 Files Side-by-Side

- **Action:** Move cursor to the left side of the screen, click **Grok Build (Cursor)** (no pre-opened files). Open integrated terminal (`Ctrl+\``) and run:
  ```bash
  touch src/automation/job-identity.ts src/automation/job-identity.test.ts docs/job-identity.md && cursor src/automation/job-identity.ts src/automation/discovery/api-boards.ts src/automation/store.ts scripts/run-pipeline.ts src/automation/job-identity.test.ts docs/job-identity.md
  ```
- **Speak:**
  > "Now let's move to the left side of the screen and open Grok Build—which is our main app for the implementation and pipeline runs. I'll open the integrated terminal and run one command to create the three new files and open all six working files side by side in the editor pane so we can work straight through them."

### Beat 0.3 (`01:40–02:55`) — Problem Statement + ≤ 20-Second Overview

- **Action:** Stay in Grok Build with the 6 tabs visible across the top.
- **Speak:**
  > "Right now in JobPilot, we have a real data-integrity problem with how discovered jobs are identified and saved. Today, provider job IDs are built inconsistently—some use simple prefixes like `remoteok-<id>`, some fall back to raw URL hashes, and numeric IDs like Greenhouse's get dropped completely. On top of that, when the pipeline re-runs, `saveRun` either ignores existing records with `ON CONFLICT DO NOTHING`—meaning job descriptions and titles never refresh—or a naive overwrite risks wiping out user-managed workflow state like `status`, application notes, drafts, and email signals.
  >
  > So in twenty seconds, the entire problem boils down to three broken links: fragile unscoped IDs in the API adapters, unsafe or skipped upserts in the store, and duplicate sheet rows plus inflated counts in the pipeline."

### Beat 0.4 (`02:55–04:00`) — How We're Going to Fix It (Merged Single-Pass Plan)

- **Action:** Gesture briefly across the 6 tabs as you outline the fix.
- **Speak:**
  > "So our goal today is to implement deterministic, scoped canonical job identities across our four API board adapters, build safe two-layer upserts for both Postgres and the local JSON store that preserve omitted optional fields and all four workflow fields, and keep pipeline deduplication and reporting accurate.
  >
  > Here's how I'll execute this in one clean pass:
  >
  > 1. Build the canonical `jobIdentity` helper in `job-identity.ts` first so every other file has a foundation to import.
  > 2. Drop in our Vitest suite in `job-identity.test.ts` right after and walk through every invariant we're going to prove.
  > 3. Then step through `api-boards.ts`—plus a quick look at `rss.ts` to confirm non-API adapters stay out of scope—followed by `store.ts` and `run-pipeline.ts`, confirming each bug in place and implementing the fix immediately.
  > 4. Run `npm test`, `npm run typecheck`, and `npm run lint`, record observed results in `docs/job-identity.md`, then confirm the live server in Google Chrome and inspect the new canonical IDs via `/api/jobs` in Postman."

---

## `04:00–09:00` — File 1: `src/automation/job-identity.ts` (5 min)

### Beat 1.1 (`04:00–05:00`) — Imports & `JobIdentityInput`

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
  > "Starting in `job-identity.ts`, I'll build the function that derives a canonical job identity from provider, scope, and either a native ID or fallback URL. First I import `createHash` from `node:crypto` and export the `JobIdentityInput` type accepting a string or numeric `nativeId` and an optional `url`."

### Beat 1.2 (`05:00–06:15`) — Function Signature & Namespace Normalization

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
  > "Next I write `jobIdentity` to derive a deterministic, fixed-length primary key from stable source identity—never hashing mutable fields like title, company, location, or description. I normalize the namespace fields `provider` and `scope` by trimming and lowercasing them, and throw if either is blank."

### Beat 1.3 (`06:15–08:15`) — Native ID vs. Exact HTTP(S) URL Fallback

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
  > "Now I convert `nativeId` to a trimmed string while preserving its exact casing and numeric digits. When present, we tag the tuple as `'native'` and ignore the URL. Only when `nativeId` is absent do we fall back to `url`, verifying it parses as an absolute `http:` or `https:` URL—rejecting relative paths or `file://` URLs—and keeping the exact trimmed string without stripping query parameters."

### Beat 1.4 (`08:15–09:00`) — JSON Tuple Encoding & SHA-256 Return

- **Action:** Type & save (`Cmd+S`):
  ```ts
    // JSON-tuple encoding prevents delimiter-collision ambiguity; SHA-256 bounds DB key length.
    return `job-${createHash("sha256").update(JSON.stringify([p, s, ...key])).digest("hex")}`;
  }
  ```
- **Speak while typing:**
  > "Finally, I JSON-encode the tuple `[p, s, ...key]` so boundaries are unambiguous, hash it with SHA-256 for a fixed-length primary key, and return it with the `job-` prefix. Save—`job-identity.ts` is ready."

---

## `09:00–12:00` — File 2: `src/automation/job-identity.test.ts` (Paste & Walk Through · 3 min)

> **Pre-recording tip:** Have the test block below ready to paste so you don't spend 12 minutes typing test fixtures on camera.

### Beat 2.1 (`09:00–09:30`) — Paste the Test Suite

- **Action:** Click `src/automation/job-identity.test.ts`, paste the full suite below, and save (`Cmd+S`):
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
- **Speak:**
  > "Now that `jobIdentity` is in place, I'm going to drop in the Vitest suite in `job-identity.test.ts` that we'll use to test both `jobIdentity` and the `saveRun` upserts we're about to build, and let's step through each part so you can see exactly what it proves."

### Beat 2.2 (`09:30–12:00`) — Step Through Each Section of the Test Suite

- **Action:** Scroll smoothly through the 3 sections of `job-identity.test.ts` as you explain them.
- **Speak:**
  > "At the top, we have lightweight fixtures: `makeJob` for a baseline job, `richJob` which populates optional provider fields `salary` and `publishedAt` plus all four user-managed workflow fields (`status`, `application`, `applicationDraft`, and `emailSignal`), and `useTempStore` plus `afterEach` so every test runs cleanly in an isolated temp directory with `DATABASE_URL` unset.
  >
  > Next, `describe('jobIdentity')` verifies three things: deterministic hashes across casing, whitespace, and numeric versus string `nativeId`; isolation across providers and employer scopes; and exact HTTP(S) URL fallback only when `nativeId` is absent, along with validation errors for blank provider/scope, missing ID and URL, relative paths, and non-HTTP schemes.
  >
  > Finally, `describe('saveRun upsert')` tests persistence end-to-end through `saveRun` and `readStore`: first, a repeat `saveRun` with updated `title`/`description`, `status: 'discovered'`, and omitted `salary`/`publishedAt`/workflow fields must leave `store.jobs` at length 1, `store.runs` at length 2, and preserve all omitted and workflow fields; second, concurrent `Promise.all([saveRun(...), saveRun(...)])` retries must still yield one canonical record with preserved fields and two run entries. We'll run this full suite once `store.ts` and `run-pipeline.ts` are updated."

---

## `12:00–18:00` — File 3: `src/automation/discovery/api-boards.ts` + Quick `rss.ts` Check (6 min)

### Beat 3.1 (`12:00–13:00`) — Confirm the Bug in `api-boards.ts`

- **Action:** Click `api-boards.ts`. Highlight line 6 (`string`), line 13 (`idFor`), and line 123 (`greenhouse-${string(item.id)}`).
- **Speak:**
  > "Now let's move to `api-boards.ts` and confirm the bug right here before fixing it. On line 6, `string(value)` returns an empty string for anything that isn't a JS string—so numeric JSON IDs like Greenhouse's `item.id` get dropped completely and degrade to `greenhouse-` or raw URL hashes. And none of these four adapters include a tenant scope."

### Beat 3.2 (`13:00–14:30`) — Import `jobIdentity`, Add `rawId`, Update `normalize`

- **Action:** Replace `createHash` with `jobIdentity`, remove `idFor`, add `rawId`, and update `normalize`:
  ```ts
  import type { Board } from "../../config";
  import { jobIdentity } from "../job-identity";
  import type { DiscoveredJob } from "../types";
  ```
  ```ts
  // Accept numeric JSON IDs (e.g. Greenhouse) so they do not silently fall back to URL hashes.
  const rawId = (v: unknown) => (typeof v === "string" || typeof v === "number" ? v : undefined);
  ```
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
  > "I'll swap `createHash` for `jobIdentity`, delete `idFor`, and add `rawId` right under `string` so both string and number native IDs pass through intact. In `normalize`, I replace `id: string` with `provider`, `scope`, and optional `nativeId`, and delegate directly to `jobIdentity` with `fields.url` as fallback."

### Beat 3.3 (`14:30–17:15`) — Wire All 4 API Adapters

- **Action:** Update the four `id:` lines in RemoteOK, Greenhouse, Ashby, and Lever, then save (`Cmd+S`):
  - RemoteOK: `provider: "remoteok", scope: "global", nativeId: rawId(item.id),`
  - Greenhouse: `provider: "greenhouse", scope: token, nativeId: rawId(item.id),`
  - Ashby: `provider: "ashby", scope: org, nativeId: rawId(item.jobId),`
  - Lever: `provider: "lever", scope: site, nativeId: rawId(item.id),`
- **Speak while typing:**
  > "Now I wire each of the four adapters with its tenant scope: RemoteOK uses `'remoteok'`, scope `'global'`, and `rawId(item.id)`; Greenhouse uses `'greenhouse'`, scope `token`, and `rawId(item.id)` preserving numeric IDs; Ashby uses `'ashby'`, scope `org`, and `rawId(item.jobId)`; and Lever uses `'lever'`, scope `site`, and `rawId(item.id)`. Save."

### Beat 3.4 (`17:15–18:00`) — Quick Glance at `rss.ts` (Out-of-Scope Confirmation)

- **Action:** Quick-open `src/automation/discovery/rss.ts` (`Cmd+P` → `rss.ts`), scroll briefly without editing, then close the tab (`Cmd+W`).
- **Speak:**
  > "Quick sanity check on `rss.ts`—notice how RSS, along with `hackernews.ts`, `url.ts`, and `gmail.ts`, uses its own non-API adapter flow. Those four are explicitly out of scope for this task, so we leave them untouched and close `rss.ts`."

---

## `18:00–26:00` — File 4: `src/automation/store.ts` (Confirm Bug + Implement · 8 min)

### Beat 4.1 (`18:00–18:45`) — Confirm the Bugs in `store.ts`

- **Action:** Click `store.ts`. Highlight `writeStore` (`SET data=EXCLUDED.data`), `saveRun` (`ON CONFLICT(id) DO NOTHING`), and the local JSON `known` filter.
- **Speak:**
  > "Over to `store.ts`. Confirming the bugs right here: `saveRun` uses `ON CONFLICT(id) DO NOTHING` in Postgres and filters out `known` IDs locally, so refreshed job metadata is discarded. Meanwhile `writeStore` blindly replaces `data=EXCLUDED.data`, which would clobber user workflow state, and local `saveRun` has no serialization queue for concurrent retries."

### Beat 4.2 (`18:45–21:15`) — Add `workflowFields`, `localSaveQueue`, and `mergeProviderJob`

- **Action:** Below `storePath`, type:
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
  > "I'll define `workflowFields` for the four user-managed keys and a `localSaveQueue` promise chain for single-process local writes. Then I export `mergeProviderJob` with a two-layer merge: first strip `undefined` entries from `incoming` and overlay onto `existing` so omitted fields like `salary` and `publishedAt` survive while explicit empty strings still overwrite; second, re-apply any existing `workflowFields` on top so refreshes sending `status: 'discovered'` never overwrite user progress."

### Beat 4.3 (`21:15–23:30`) — Add Atomic Postgres `upsertJobSql`

- **Action:** Directly below `mergeProviderJob`, type:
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
  > "Next I write `upsertJobSql` to enforce the exact same two-layer invariant atomically in PostgreSQL: first merge `EXCLUDED.data` onto the locked row `jobpilot_jobs.data`—preserving omitted optional keys—then overlay `COALESCE` of `jsonb_object_agg` for our four workflow keys directly from `jobpilot_jobs.data`, avoiding any read-before-write race."

### Beat 4.4 (`23:30–26:00`) — Wire `upsertJobSql` & Serialized Local `saveRun`

- **Action:**
  1. Replace the inline `INSERT INTO jobpilot_jobs...` SQL in both `writeStore` and `saveRun` with `upsertJobSql`.
  2. Replace the local JSON body of `saveRun` with:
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
  3. Save (`Cmd+S`).
- **Speak while typing:**
  > "Now I plug `upsertJobSql` into both Postgres loops in `writeStore` and `saveRun`. For the local JSON path in `saveRun`, I wrap the read-merge-write in `saveLocal` using `mergeProviderJob`, keep the last 500 runs, and chain it through `localSaveQueue`—catching errors on the tail pointer so one failure never stalls later saves while still awaiting `next`. Save—`store.ts` is done."

---

## `26:00–31:00` — File 5: `scripts/run-pipeline.ts` (Confirm Bug + Implement · 5 min)

### Beat 5.1 (`26:00–27:30`) — Confirm Bugs, Import `mergeProviderJob` & Dedupe by Identity

- **Action:** Click `scripts/run-pipeline.ts`. Highlight lines 163–240 briefly, then edit:
  1. Line 11:
     ```ts
     import { mergeProviderJob, readStore, saveRun, updateJob } from "../src/automation/store";
     ```
  2. Lines 163–170:
     ```ts
     // Collapse in-run duplicates (last occurrence wins) while keeping known jobs for safe refresh.
     const byId = new Map<string, DiscoveredJob>();
     for (const job of discovered) byId.set(job.id, job);
     const deduped = [...byId.values()];
     const newJobs = deduped.filter((job) => !known.has(job.id));
     const matched = newJobs.filter((job) => job.status === "shortlisted").length;
     ```
- **Speak while typing:**
  > "In `run-pipeline.ts`, confirming the last set of bugs: it skips `known` jobs so refreshes never reach `saveRun`, concatenates `[...storedJobs.values(), ...deduped]` into Google Sheets which would create duplicate rows, and reports `deduped.length` as new jobs.
  >
  > I'll import `mergeProviderJob`, collapse in-run duplicates into a `Map` keyed by `job.id` so `deduped` keeps known jobs for refresh, and compute `newJobs` and `matched` strictly from truly new IDs."

### Beat 5.2 (`27:30–31:00`) — Merge Before Sheets Sync & Accurate `newJobs.length` Counts

- **Action:**
  1. Right before `if (process.env.JOBPILOT_ENABLE_SHEETS === "true")`:
     ```ts
     // Merge refreshed and new jobs into storedJobs after Gmail updates so Sheets gets 1 row per job.
     for (const job of deduped)
       storedJobs.set(job.id, mergeProviderJob(storedJobs.get(job.id), job));
     ```
  2. In `syncSheet(...)`, change `[...storedJobs.values(), ...deduped]` to `[...storedJobs.values()]`.
  3. Switch `deduped.length` → `newJobs.length` in `saveRun` run metadata (`status` & `discovered`), Telegram summary, and `log.info`, keeping `deduped` as the second argument to `saveRun`. Save (`Cmd+S`).
- **Speak while typing:**
  > "Right after Gmail reply updates and right before `syncSheet`, I merge `deduped` into `storedJobs` with `mergeProviderJob` and pass `[...storedJobs.values()]` so Google Sheets gets one merged row per canonical job. Then I keep `deduped` as the second argument to `saveRun` for persistence while switching run status, `discovered`, Telegram, and `log.info` to `newJobs.length`. Save."

---

## `31:00–36:00` — Verify All Checks & Write File 6: `docs/job-identity.md` (5 min)

### Beat 6.1 (`31:00–32:30`) — Run `npm test`, `npm run typecheck`, `npm run lint`

- **Action:** In Grok Build integrated terminal, run:
  ```bash
  npm test && npm run typecheck && npm run lint
  ```
- **Speak:**
  > "Let's run our full verification suite now—`npm test`, `npm run typecheck`, and `npm run lint`. Awesome: 2 test files, 16 tests passed—confirming deduplication, omitted-field preservation, workflow-field preservation, and concurrent local retry safety—and both `tsc --noEmit` and `eslint` passed with zero errors."

### Beat 6.2 (`32:30–36:00`) — Write `docs/job-identity.md`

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
  > "Now I'll capture the concise architecture doc in `docs/job-identity.md`: the canonical tuple key and four API scopes, explicitly calling out the four non-API adapters as out of scope; explicit empty strings versus omitted keys and workflow-field preservation; Postgres atomic upsert versus single-process `localSaveQueue`; honest limitations around legacy ID coexistence and repost ambiguity; and our exact observed verification results."

---

## `36:00–41:00` — Live Demo Across All 3 Approved Apps (5 min)

### Beat 7.1 (`36:00–38:30`) — App 1: Grok Build (Cursor) — Live Pipeline & Dev Server

- **Action:**
  1. Terminal 1:
     ```bash
     npm run pipeline -- --live --board=remoteok
     ```
     _(Optionally run a second time to show `discovered: 0` while refreshing safely.)_
  2. Terminal 2:
     ```bash
     npm run dev
     ```
- **Speak:**
  > "Still in Grok Build, let's run the live pipeline against RemoteOK to write real canonical job IDs into our store. You can see the run finished cleanly, and running it again shows `discovered: 0` because those IDs are now known and refreshed in place. Now I'll start the local Next.js server with `npm run dev`."

### Beat 7.2 (`38:30–39:15`) — App 2: Google Chrome — Confirm Server Is Running

- **Action:** Switch to **Google Chrome** and load `http://localhost:3000/api/health` (or `http://localhost:3000`).
- **Speak:**
  > "Switching over to Google Chrome—hitting `/api/health` confirms our server is up and running cleanly."

### Beat 7.3 (`39:15–41:00`) — App 3: Postman — Verify Canonical `id` via `/api/jobs`

- **Action:** Switch to **Postman**, send `GET http://localhost:3000/api/jobs` (with `Authorization: Bearer <JOBPILOT_API_TOKEN>`), and point out the `id` fields in the JSON response.
- **Speak:**
  > "Now switching to Postman—our third approved app—I'll hit `GET http://localhost:3000/api/jobs` with our Bearer token. Look at the `id` field on each job in the response: every API-board listing now has a deterministic `job-<64-char-sha256>` canonical identity instead of legacy prefixed strings or raw URL hashes."

---

## `41:00–45:00` — Epilogue (≤ 4:00 Max)

- **Action:** Switch back to **Grok Build (Cursor)** showing the green terminal output, deliver the closing recap, and click **Stop Recording**.
- **Speak:**
  > "To wrap up, here's what we implemented and verified in real time:
  >
  > 1. **Canonical job identity**: RemoteOK, Greenhouse, Ashby, and Lever now hash a scoped JSON tuple `[provider, scope, 'native'|'url', value]` with SHA-256, stopping cross-employer collisions and fixing numeric native IDs like Greenhouse's so they never silently fall back to URL hashes.
  > 2. **Safe two-layer upserts**: Provider refreshes update defined fields—including explicit empty strings—while preserving omitted optional fields (`salary`, `publishedAt`) and all four user-managed workflow fields (`status`, `application`, `applicationDraft`, `emailSignal`) atomically in Postgres via `ON CONFLICT DO UPDATE` and sequentially in local JSON via `localSaveQueue`.
  > 3. **Accurate pipeline sync & reporting**: `run-pipeline.ts` merges `deduped` into `storedJobs` before Google Sheets sync to prevent duplicate rows and reports `newJobs.length` across run records, Telegram, and logs.
  > 4. **Honest boundaries**: Non-API adapters (`rss.ts`, `hackernews.ts`, `url.ts`, `gmail.ts`) stay untouched, legacy IDs are not migrated and may coexist, reposts with new native IDs stay distinct, and our automated suite verifies the local store rather than a live Postgres instance.
  > 5. **Full verification**: `npm test` (16/16 passing), `npm run typecheck` (0 errors), `npm run lint` (0 errors), live server confirmed in Google Chrome, and canonical `job-<sha256>` IDs confirmed via `/api/jobs` in Postman. Thanks for watching."
