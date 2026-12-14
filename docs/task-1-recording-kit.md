# Task 1 Recording Kit — Provider Job Identity & Safe Upserts

> Target runtime: **51:00** (max **59:59**, ~9 min buffer) · Epilogue: **≤ 4:00** · Branch: `main` · Approved apps: **Cursor**, **Chrome**, **Postman** · **No autocomplete / No AI / No pre-opened tabs**

## Pre-Recording Checklist (Off Camera)

- Close all open editor tabs in Cursor.
- Turn off AI, Tab autocomplete, and inline suggestions in Cursor settings.
- Confirm `which cursor` works in terminal (for the 1-command multi-file open at `00:15`).
- Confirm `.env` has `JOBPILOT_API_TOKEN` set and Postman has `GET http://localhost:3000/api/jobs` with `Authorization: Bearer <token>` ready.
- Run `rm -rf .next/dev/types && npm test && npm run typecheck && npm run lint` once on clean `main` so there are no stale cache surprises.

## Checkpoint Schedule

| Window        | Duration  | Deliverable                                                                                          |
| ------------- | --------- | ---------------------------------------------------------------------------------------------------- |
| `00:00–02:00` | 2 min     | Open all 6 files in Cursor via terminal, state problem & plan                                        |
| `02:00–07:00` | 5 min     | `src/automation/job-identity.ts`                                                                     |
| `07:00–12:00` | 5 min     | `src/automation/discovery/api-boards.ts`                                                             |
| `12:00–20:00` | 8 min     | `src/automation/store.ts`                                                                            |
| `20:00–25:00` | 5 min     | `scripts/run-pipeline.ts`                                                                            |
| `25:00–37:00` | 12 min    | `src/automation/job-identity.test.ts`                                                                |
| `37:00–42:00` | 5 min     | Run `npm test && npm run typecheck && npm run lint` + write `docs/job-identity.md`                   |
| `42:00–47:00` | 5 min     | Live `pipeline --live --board=remoteok`, `npm run dev`, Chrome health check, Postman `GET /api/jobs` |
| `47:00–51:00` | 4 min max | Epilogue                                                                                             |
| `51:00–59:59` | ~9 min    | Safety buffer                                                                                        |

---

## `00:00–02:00` — Intro & Open All 6 Files Side-by-Side

Open Cursor integrated terminal (`Ctrl+\``) and run:

```bash
touch src/automation/job-identity.ts src/automation/job-identity.test.ts docs/job-identity.md && cursor src/automation/job-identity.ts src/automation/discovery/api-boards.ts src/automation/store.ts scripts/run-pipeline.ts src/automation/job-identity.test.ts docs/job-identity.md
```

**Expert bullets:**

- Current IDs (`remoteok-<id>`, raw URL hashes) collide across employer boards, drop numeric JSON IDs (e.g., Greenhouse), and `saveRun` uses `ON CONFLICT DO NOTHING` (no refreshes) or risks clobbering user workflow state.
- Six-file implementation: canonical key helper → 4 API adapters → safe merge + atomic Postgres/local upsert → pipeline refresh & accurate counts → automated proof → concise architecture doc.

---

## `02:00–07:00` — 1. `src/automation/job-identity.ts`

**Expert bullets:**

- Hash a JSON tuple `[provider, scope, "native"|"url", value]` with SHA-256: JSON prevents delimiter-collision ambiguity; SHA-256 bounds primary-key length.
- Trim + lowercase `provider` and `scope`; accept `string | number` `nativeId` intact; fall back to exact trimmed HTTP(S) URL without canonicalizing query params (which can distinguish distinct jobs).
- Never hash mutable descriptive fields (`title`, `company`, `location`, `description`).

```ts
import { createHash } from "node:crypto";

export type JobIdentityInput = {
  provider: string;
  scope: string;
  nativeId?: string | number | null;
  url?: string | null;
};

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

  // JSON-tuple encoding prevents delimiter-collision ambiguity; SHA-256 bounds DB key length.
  return `job-${createHash("sha256")
    .update(JSON.stringify([p, s, ...key]))
    .digest("hex")}`;
}
```

---

## `07:00–12:00` — 2. `src/automation/discovery/api-boards.ts`

**Expert bullets:**

- Previously `string(item.id)` returned `""` for numeric JSON IDs (e.g., Greenhouse), silently degrading to URL hashes. `rawId` preserves both `string` and `number`.
- Each adapter scopes by tenant/board (`global`, `board_token`, `organization`, `site`) so identical native IDs across employers cannot collide.
- Non-API adapters (`rss.ts`, `hackernews.ts`, `url.ts`, `gmail.ts`) are out of scope and unchanged.

**Exact edits:**

1. Replace `import { createHash } from "node:crypto";` with `import { jobIdentity } from "../job-identity";`.
2. Delete `const idFor = ...` and add under `const string = ...`:
   ```ts
   // Accept numeric JSON IDs (e.g. Greenhouse) so they do not silently fall back to URL hashes.
   const rawId = (v: unknown) => (typeof v === "string" || typeof v === "number" ? v : undefined);
   ```
3. In `normalize`, replace `id: string;` with:
   ```ts
   provider: string;
   scope: string;
   nativeId?: string | number;
   ```
   and replace `id: fields.id || idFor(fields.url),` with:
   ```ts
   // Scoped canonical key across API adapters (RSS/HN/URL/Gmail stay out of scope).
   id: jobIdentity({
     provider: fields.provider,
     scope: fields.scope,
     nativeId: fields.nativeId,
     url: fields.url,
   }),
   ```
4. Replace the four `id:` lines in the 4 adapters:
   - RemoteOK: `provider: "remoteok", scope: "global", nativeId: rawId(item.id),`
   - Greenhouse: `provider: "greenhouse", scope: token, nativeId: rawId(item.id),`
   - Ashby: `provider: "ashby", scope: org, nativeId: rawId(item.jobId),`
   - Lever: `provider: "lever", scope: site, nativeId: rawId(item.id),`

---

## `12:00–20:00` — 3. `src/automation/store.ts`

**Expert bullets:**

- **Two-layer merge invariant**:
  1. Strip `undefined` keys from `incoming` and overlay onto `existing` so omitted optional fields (`salary`, `publishedAt`) survive, while explicit `""` overwrites.
  2. Re-apply the 4 user-managed workflow fields (`status`, `application`, `applicationDraft`, `emailSignal`) so a refresh sending `status: "discovered"` never regresses user progress.
- **Concurrency**: Postgres runs one atomic `INSERT ... ON CONFLICT(id) DO UPDATE` merging `(jobpilot_jobs.data || EXCLUDED.data) || COALESCE(...)` against the locked row; local JSON serializes single-process `saveRun` calls via `localSaveQueue` (multi-process requires Postgres).

**Exact edits:**

1. Below `storePath`, add:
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
     const defined = Object.fromEntries(
       Object.entries(incoming).filter(([, v]) => v !== undefined),
     );
     const kept = Object.fromEntries(
       workflowFields.flatMap((k) => (existing[k] === undefined ? [] : [[k, existing[k]]])),
     );
     return { ...existing, ...defined, ...kept } as DiscoveredJob;
   }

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
2. In `writeStore` and `saveRun` (Postgres branches), replace the inline `INSERT INTO jobpilot_jobs...` SQL with `upsertJobSql`.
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

---

## `20:00–25:00` — 4. `scripts/run-pipeline.ts`

**Expert bullets:**

- Deduplicate within a run using a `Map` (last occurrence wins), keeping both known and new identities in `deduped` so `saveRun` refreshes existing records.
- Merge `deduped` into `storedJobs` with `mergeProviderJob` _after_ Gmail reply monitoring and _before_ `syncSheet(...)`, preventing duplicate Google Sheets rows while preserving newly detected `emailSignal`s.
- Report `newJobs.length` in run metadata, Telegram summary, and `log.info` so refreshes never inflate new-job counts.

**Exact edits:**

1. Line 11: import `mergeProviderJob` alongside `readStore, saveRun, updateJob`.
2. Replace `seenThisRun` / `fresh` / `deduped` / `matched` with:
   ```ts
   // Collapse in-run duplicates (last occurrence wins) while keeping known jobs for safe refresh.
   const byId = new Map<string, DiscoveredJob>();
   for (const job of discovered) byId.set(job.id, job);
   const deduped = [...byId.values()];
   const newJobs = deduped.filter((job) => !known.has(job.id));
   const matched = newJobs.filter((job) => job.status === "shortlisted").length;
   ```
3. Immediately before `if (process.env.JOBPILOT_ENABLE_SHEETS === "true")`:
   ```ts
   // Merge refreshed and new jobs into storedJobs after Gmail updates so Sheets gets 1 row per job.
   for (const job of deduped) storedJobs.set(job.id, mergeProviderJob(storedJobs.get(job.id), job));
   ```
4. In `syncSheet(...)`, change `[...storedJobs.values(), ...deduped]` to `[...storedJobs.values()]`.
5. In `saveRun` metadata (`status` & `discovered`), Telegram summary, and `log.info`, replace `deduped.length` with `newJobs.length` (keep `deduped` as the 2nd argument to `saveRun`).

---

## `25:00–37:00` — 5. `src/automation/job-identity.test.ts`

**Expert bullets:**

- Shared `makeJob`, `richJob`, and `useTempStore` helpers keep the suite tight and eliminate duplicated fixture blocks.
- Exercises `saveRun` + `readStore` end-to-end: repeat writes and concurrent `Promise.all` local retries yield **1 canonical record**, **2 run entries**, refreshed provider fields, and zero loss of omitted optional or workflow fields.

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

---

## `37:00–42:00` — Verify & 6. `docs/job-identity.md`

Run verification first so observed numbers are real:

```bash
npm test && npm run typecheck && npm run lint
```

Write `docs/job-identity.md`:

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

---

## `42:00–47:00` — Live Pipeline + Chrome + Postman Demo

1. **Cursor terminal 1** — run live API discovery to write canonical IDs:
   ```bash
   npm run pipeline -- --live --board=remoteok
   ```
   _(Optional quick second run to show `discovered: 0` while refreshing safely.)_
2. **Cursor terminal 2** — start dev server:
   ```bash
   npm run dev
   ```
3. **Chrome (15–20s)** — open `http://localhost:3000/api/health` (or `http://localhost:3000`) to confirm the server is live.
4. **Postman (45s)** — call `GET http://localhost:3000/api/jobs` with `Authorization: Bearer <JOBPILOT_API_TOKEN>` and point out the `job-<64-hex-sha256>` IDs.

---

## `47:00–51:00` — Epilogue (≤ 4:00 Max)

1. **Identity guarantee**: Scoped JSON-tuple SHA-256 keys prevent cross-tenant collisions and stop numeric native IDs (e.g., Greenhouse) from falling back to URL hashes.
2. **Safe refresh guarantee**: Defined incoming updates refresh metadata (including explicit `""`), while omitted/`undefined` optional fields (`salary`, `publishedAt`) and all 4 user workflow fields survive both atomic Postgres JSONB upserts and serialized local `saveRun` retries.
3. **Downstream accuracy**: Pipeline merges before Google Sheets sync (no duplicate rows) and reports `newJobs.length` across run metadata, logs, and Telegram.
4. **Honest boundaries**: Non-API adapters are out of scope, legacy IDs coexist without migration, reposts with new IDs stay distinct, and tests verify the local JSON store (not live Postgres locking).
5. **Proof**: All checks pass (`npm test`, `npm run typecheck`, `npm run lint`) and live canonical `job-<sha256>` IDs are confirmed via Postman `/api/jobs`.

## Pacing Rules (Autocomplete Off)

- Narrate the **intent before each block** (1–2 sentences), then type without narrating syntax.
- Watch the 6 hard gates: `07:00` (helper) → `12:00` (adapters) → `20:00` (store) → `25:00` (pipeline) → `37:00` (tests) → `47:00` (demo) → `51:00` (epilogue).
