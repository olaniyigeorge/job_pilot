# Task 1 Full Spoken Narration Script (Low-Typing / Copy-From-Plan Flow)

> Target runtime: **35:00–40:00** (hard cap **59:59**) · **Typing share: ~15–20% (well under the 35% SWE limit)** · Epilogue: **≤ 4:00** · Approved apps (all 3 touched): **Grok Build (Cursor)** (primary), **Google Chrome** (confirm server is up), **Postman** (hit `/api/jobs` to verify canonical IDs)
>
> **How this keeps typing < 35%:**
>
> 1. `docs/implementation_plan.md` (an input file in the repo) contains the existing `## Implementation plan` plus the Task 1 reference snippets right beneath it—so you open it side-by-side, copy larger blocks directly from the plan, and spend your camera time **explaining the code, invariants, and edge cases**.
> 2. `src/automation/job-identity.test.ts` is **already pre-written in place**—do **not** type or paste it; simply open it, explain that the tests are pre-written, walk through what each test verifies, and run `npm test`.

---

## `00:00–01:00` — Start Recording & Display Goal Verbatim

### Beat 0.1 (`00:00–01:00`) — Goal Text Editor

- **Action:** Click **Start Recording**. Display your goal text file in the text editor on screen and read it verbatim.
- **Speak:**
  > _(Read your goal document verbatim from the text editor on screen—keep this under 60 seconds.)_

---

## `01:00–04:00` — Open Grok Build (Cursor), Open Files Side-by-Side, Problem Overview & Fix Plan

### Beat 0.2 (`01:00–01:40`) — Launch Grok Build & Open All Working Files Side-by-Side

- **Action:** Move cursor to the left side of the screen, click **Grok Build (Cursor)** (no pre-opened files). Open integrated terminal (`Ctrl+\``) and run:
  ```bash
  touch src/automation/job-identity.ts docs/job-identity.md && cursor docs/implementation_plan.md src/automation/job-identity.ts src/automation/job-identity.test.ts src/automation/discovery/api-boards.ts src/automation/store.ts scripts/run-pipeline.ts docs/job-identity.md
  ```
- **Speak:**
  > "Now I'll move over to the left side of the screen and open Grok Build—our main editor and terminal app for this task. I'm opening the integrated terminal and running one command to create the two new files (`job-identity.ts` and `docs/job-identity.md`) and open our `implementation_plan.md`, our pre-written test suite, and all target implementation files side by side."

### Beat 0.3 (`01:40–02:55`) — Show `docs/implementation_plan.md` + Problem Statement + ≤ 20-Second Overview

- **Action:** Stay on `docs/implementation_plan.md` scrolled to `## Implementation plan` (lines 205–211) and the Task 1 section directly beneath it.
- **Speak:**
  > "Looking at `implementation_plan.md` here—right now in JobPilot, we have a real data-integrity problem with how discovered jobs are identified and saved. Today, provider job IDs are built inconsistently—some use simple prefixes like `remoteok-<id>`, some fall back to raw URL hashes, and numeric IDs like Greenhouse's get dropped completely. On top of that, when the pipeline re-runs, `saveRun` either ignores existing records with `ON CONFLICT DO NOTHING`—meaning job descriptions and titles never refresh—or a naive overwrite risks wiping out user-managed workflow state like `status`, application notes, drafts, and email signals.
  >
  > In twenty seconds, the whole issue is three broken links: fragile unscoped IDs in the API adapters, unsafe or skipped upserts in the store, and duplicate Google Sheets rows plus inflated new-job counts in the pipeline."

### Beat 0.4 (`02:55–04:00`) — Fix Plan (Single-Pass Walkthrough)

- **Action:** Glance across the open tabs as you describe the order.
- **Speak:**
  > "So our goal today is to implement deterministic, scoped canonical job identities across our four API board adapters, build safe two-layer upserts for both Postgres and the local JSON store that preserve omitted optional fields and all four workflow fields, and keep pipeline deduplication and reporting accurate.
  >
  > Here's our single-pass plan:
  >
  > 1. Implement `job-identity.ts` first from our implementation plan so every other file has the canonical helper ready.
  > 2. Walk through the pre-written Vitest suite already in place in `job-identity.test.ts` so we know every invariant we're proving.
  > 3. Step through `api-boards.ts` (plus a quick look at `rss.ts` to confirm non-API adapters stay out of scope), `store.ts`, and `run-pipeline.ts`—confirming each bug in place and applying the fix directly.
  > 4. Run `npm test`, `npm run typecheck`, and `npm run lint`, document observed results in `docs/job-identity.md`, then verify the live server in Google Chrome and inspect the new canonical IDs via `/api/jobs` in Postman."

---

## `04:00–07:30` — File 1: `src/automation/job-identity.ts` (Copy from Plan & Explain · 3.5 min)

### Beat 1.1 (`04:00–05:00`) — Copy Snippet from `docs/implementation_plan.md` into `job-identity.ts`

- **Action:** From `docs/implementation_plan.md` (§1), copy the `job-identity.ts` snippet, paste into `src/automation/job-identity.ts`, and save (`Cmd+S`).
- **Speak:**
  > "Let's start with `job-identity.ts`. I'll pull our canonical helper from `implementation_plan.md` into `src/automation/job-identity.ts` and walk through every guard and design decision."

### Beat 1.2 (`05:00–07:30`) — Line-by-Line Architecture Explanation (Zero Typing!)

- **Action:** Highlight each block in `src/automation/job-identity.ts` with the cursor as you explain it.
- **Speak:**
  > "First, `JobIdentityInput` takes `provider`, `scope`, an optional `nativeId` accepting either `string` or `number`, and an optional fallback `url`.
  >
  > Inside `jobIdentity`, we normalize only `provider` and `scope` by trimming and lowercasing them, and fail fast if either is blank—so casing or whitespace differences never split an employer board. Notice we never hash mutable descriptive fields like title, company, location, or description.
  >
  > Next, we coerce `nativeId` to a trimmed string while keeping its exact digits and casing. If `id` is non-blank, we tag the tuple as `['native', id]` and ignore `url`. Only when `nativeId` is absent do we fall back to `url`, validating it parses as an absolute `http:` or `https:` URL—rejecting relative paths or `file://` URLs—and preserving the exact trimmed URL without stripping query parameters, since query params can distinguish real postings.
  >
  > Finally, `JSON.stringify([p, s, ...key])` prevents delimiter-collision ambiguity, and SHA-256 produces a predictable fixed-length `job-<64-hex>` primary key."

---

## `07:30–10:30` — File 2: Pre-Written `src/automation/job-identity.test.ts` (Walk Through in Place · 3 min)

- **Action:** Click `src/automation/job-identity.test.ts` (already pre-written in place—do **not** type or edit it). Scroll cleanly through the three sections while explaining.
- **Speak:**
  > "Our test suite in `job-identity.test.ts` is already pre-written in place so we can focus on verifying behavior rather than typing boilerplate. Let's walk through what it covers before we wire up the adapters and store:
  >
  > At the top, we have compact helpers: `makeJob` for a baseline job, `richJob` which populates optional provider fields (`salary`, `publishedAt`) plus all four user-managed workflow fields (`status`, `application`, `applicationDraft`, and `emailSignal`), and `useTempStore` + `afterEach` to run every test against an isolated temporary `JOBPILOT_DATA_DIR` with `DATABASE_URL` unset.
  >
  > The `describe('jobIdentity')` block proves determinism across casing and string/number `nativeId`, separation across providers and employer scopes, exact HTTP(S) URL fallback only when `nativeId` is absent, and validation errors for blank namespaces, missing ID/URL, relative paths, and non-HTTP schemes.
  >
  > The `describe('saveRun upsert')` block proves our persistence layer end-to-end through `saveRun` and `readStore`: first, a repeat `saveRun` changing `title`/`description`, sending `status: 'discovered'`, and omitting `salary`, `publishedAt`, and workflow fields must keep `store.jobs` at length 1, `store.runs` at length 2, and preserve all omitted and workflow fields; second, concurrent `Promise.all([saveRun(...), saveRun(...)])` retries must still yield one canonical record with preserved fields and two run entries."

---

## `10:30–15:30` — File 3: `src/automation/discovery/api-boards.ts` + Quick `rss.ts` Peek (5 min)

### Beat 3.1 (`10:30–11:15`) — Confirm the Bug in `api-boards.ts`

- **Action:** Click `api-boards.ts`. Highlight line 6 (`string`), line 13 (`idFor`), and line 123 (`greenhouse-${string(item.id)}`).
- **Speak:**
  > "Moving to `api-boards.ts`, let's confirm the bug directly in the code. On line 6, `string(value)` returns `''` whenever `value` isn't a JS string—so numeric JSON IDs like Greenhouse's `item.id` get dropped completely and degrade to `greenhouse-` or raw URL hashes. And none of these adapters include a tenant scope."

### Beat 3.2 (`11:15–14:45`) — Copy Snippets from `docs/implementation_plan.md` (§2) & Apply

- **Action:** Copy the §2 snippets from `docs/implementation_plan.md` into `api-boards.ts` (minimal typing!):
  1. Replace `createHash` import with `import { jobIdentity } from "../job-identity";`, remove `idFor`, add `rawId`.
  2. Update `normalize` fields (`provider`, `scope`, `nativeId`) and `id: jobIdentity(...)`.
  3. Update the four adapter `id:` blocks:
     - RemoteOK: `provider: "remoteok", scope: "global", nativeId: rawId(item.id),`
     - Greenhouse: `provider: "greenhouse", scope: token, nativeId: rawId(item.id),`
     - Ashby: `provider: "ashby", scope: org, nativeId: rawId(item.jobId),`
     - Lever: `provider: "lever", scope: site, nativeId: rawId(item.id),`
  4. Save (`Cmd+S`).
- **Speak while applying & explaining:**
  > "I'll pull the §2 updates from our implementation plan into `api-boards.ts`. Dropping `createHash` and `idFor`, we bring in `jobIdentity` and add `rawId`, which accepts both `string` and `number` so numeric IDs survive intact.
  >
  > In `normalize`, we take `provider`, `scope`, and optional `nativeId`, and delegate to `jobIdentity` with `fields.url` as fallback. Then we wire each of the four API boards with its real tenant scope: RemoteOK uses `'global'`, Greenhouse uses the employer's `board_token`, Ashby uses `org` with `rawId(item.jobId)`, and Lever uses the company `site` slug."

### Beat 3.3 (`14:45–15:30`) — Quick Glance at `rss.ts` (Out-of-Scope Confirmation)

- **Action:** Quick-open `src/automation/discovery/rss.ts` (`Cmd+P` → `rss.ts`), briefly show it without editing, then close (`Cmd+W`).
- **Speak:**
  > "Quick check on `rss.ts`—just like `hackernews.ts`, `url.ts`, and `gmail.ts`, non-API adapters are explicitly out of scope for this task, so we leave them untouched."

---

## `15:30–21:30` — File 4: `src/automation/store.ts` (Confirm Bug + Copy from Plan & Explain · 6 min)

### Beat 4.1 (`15:30–16:15`) — Confirm the Bugs in `store.ts`

- **Action:** Click `store.ts`. Highlight `writeStore` (`SET data=EXCLUDED.data`), `saveRun` (`ON CONFLICT(id) DO NOTHING`), and the local JSON `known` filter.
- **Speak:**
  > "Over in `store.ts`, here are the bugs we're fixing: `saveRun` runs `ON CONFLICT(id) DO NOTHING` in Postgres and filters out `known` IDs locally, so provider refreshes are silently dropped. Meanwhile `writeStore` blindly replaces `data = EXCLUDED.data`, which risks overwriting user workflow fields, and local JSON `saveRun` has no queue to serialize concurrent writes."

### Beat 4.2 (`16:15–18:30`) — Copy §3 Snippets from `docs/implementation_plan.md` into `store.ts`

- **Action:** Copy §3 from `docs/implementation_plan.md` into `store.ts`:
  1. Paste `workflowFields`, `localSaveQueue`, `mergeProviderJob`, and `upsertJobSql` directly below `storePath`.
  2. Replace the inline `INSERT INTO jobpilot_jobs...` strings in `writeStore` and `saveRun` with `upsertJobSql`.
  3. Paste the serialized `saveLocal` / `localSaveQueue` block into the local JSON branch of `saveRun`.
  4. Save (`Cmd+S`).
- **Speak:**
  > "I'll copy our two-layer merge helper, atomic Postgres `upsertJobSql`, and `localSaveQueue` implementation from §3 of `implementation_plan.md` into `store.ts` and wire `upsertJobSql` into both Postgres loops."

### Beat 4.3 (`18:30–21:30`) — Walk Through the Two-Layer Merge & Concurrency Guarantee (Zero Typing!)

- **Action:** Highlight `mergeProviderJob`, `upsertJobSql`, and `localSaveQueue` in `store.ts` as you explain them.
- **Speak:**
  > "Let's verify why both storage backends now behave identically:
  >
  > In `mergeProviderJob`, layer one filters out `undefined` entries from `incoming` and spreads `defined` onto `existing`—so omitted optional provider fields like `salary` and `publishedAt` survive, while an explicit empty string (`''`) intentionally overwrites. Layer two collects any defined keys from our four `workflowFields` (`status`, `application`, `applicationDraft`, `emailSignal`) on `existing` and spreads them last—so a refresh sending `status: 'discovered'` can never regress an `'applied'` or `'interviewing'` job.
  >
  > In Postgres, `upsertJobSql` enforces that exact rule atomically against the locked row: `(jobpilot_jobs.data || EXCLUDED.data)` merges defined incoming keys onto existing JSONB first, and `|| COALESCE((SELECT jsonb_object_agg(...) FROM jsonb_each(jobpilot_jobs.data) ...), '{}'::jsonb)` overlays the four workflow keys—avoiding any read-before-write race.
  >
  > In local JSON mode, `localSaveQueue` serializes concurrent `saveRun` calls inside one Node process, catching errors on the queue tail so one failure never stalls later saves—while noting that multi-process deployments require PostgreSQL."

---

## `21:30–25:30` — File 5: `scripts/run-pipeline.ts` (Confirm Bug + Apply from Plan · 4 min)

### Beat 5.1 (`21:30–22:15`) — Confirm the Bugs in `scripts/run-pipeline.ts`

- **Action:** Click `scripts/run-pipeline.ts`. Briefly highlight lines 163–240 (`fresh`, `[...storedJobs.values(), ...deduped]`, `deduped.length`).
- **Speak:**
  > "Now in `scripts/run-pipeline.ts`, confirming the final three bugs: it filters out `known` jobs so refreshes never reach `saveRun`, passes `[...storedJobs.values(), ...deduped]` into `syncSheet` which creates duplicate rows in Google Sheets, and reports `deduped.length` as new jobs in run metadata, Telegram, and logs."

### Beat 5.2 (`22:15–25:30`) — Apply §4 Snippets from `docs/implementation_plan.md` & Explain

- **Action:** Copy/apply §4 from `docs/implementation_plan.md` into `scripts/run-pipeline.ts`:
  1. Add `mergeProviderJob` to line 11 import.
  2. Replace `seenThisRun`/`fresh`/`deduped`/`matched` with the `Map` dedupe + `newJobs` block.
  3. Paste the `for (const job of deduped) storedJobs.set(...)` merge loop right before `if (process.env.JOBPILOT_ENABLE_SHEETS === "true")` and pass `[...storedJobs.values()]` to `syncSheet`.
  4. Change `deduped.length` → `newJobs.length` in `saveRun` metadata (`status` & `discovered`), Telegram message, and `log.info` (keeping `deduped` as the 2nd argument to `saveRun`).
  5. Save (`Cmd+S`).
- **Speak:**
  > "Pulling §4 from our plan: we import `mergeProviderJob`, collapse in-run duplicates into a `Map` (last occurrence wins) so `deduped` carries both new and refreshed jobs, and compute `newJobs` and `matched` strictly from unknown IDs.
  >
  > Notice the ordering before `syncSheet`: Gmail reply monitoring runs first and updates `storedJobs` with any new `emailSignal`, then we merge `deduped` into `storedJobs` via `mergeProviderJob`, and pass `[...storedJobs.values()]` to `syncSheet`—one merged row per canonical job, zero duplicates. Finally, we pass `deduped` to `saveRun` so refreshes persist, while reporting `newJobs.length` across run metadata, Telegram, and structured logs."

---

## `25:30–29:30` — Verify All Checks & Populate File 6: `docs/job-identity.md` (4 min)

### Beat 6.1 (`25:30–27:30`) — Run `npm test`, `npm run typecheck`, `npm run lint`

- **Action:** In Grok Build integrated terminal, run:
  ```bash
  npm test && npm run typecheck && npm run lint
  ```
- **Speak:**
  > "Now let's run the full verification suite against our pre-written tests and implementation: `npm test`, `npm run typecheck`, and `npm run lint`.
  >
  > Look at that: 2 test files, 16 tests passing—confirming deterministic keys, scope separation, URL fallback/validation, repeat `saveRun` preservation of omitted and workflow fields, and concurrent local retries—plus `tsc --noEmit` and `eslint` both passing with zero errors."

### Beat 6.2 (`27:30–29:30`) — Copy §5 into `docs/job-identity.md` & Confirm Observed Numbers

- **Action:** Copy §5 from `docs/implementation_plan.md` into `docs/job-identity.md`, confirm the observed test/typecheck/lint counts match your terminal output, and save (`Cmd+S`).
- **Speak:**
  > "I'll copy our concise architecture and verification summary from §5 into `docs/job-identity.md` and confirm the observed results match our terminal output: 2 files and 16 tests passing on the local store (explicitly noting no live Postgres test), 0 typecheck errors, 0 lint errors, plus our clear notes on out-of-scope adapters, legacy ID coexistence, and repost ambiguity."

---

## `29:30–34:30` — Live Demo Across All 3 Approved Apps (5 min)

### Beat 7.1 (`29:30–32:00`) — App 1: Grok Build (Cursor) — Live Pipeline & Dev Server

- **Action:**
  1. Terminal 1:
     ```bash
     npm run pipeline -- --live --board=remoteok
     ```
     _(Run a second time quickly to show `discovered: 0` while refreshing safely.)_
  2. Terminal 2:
     ```bash
     npm run dev
     ```
- **Speak:**
  > "Still in Grok Build—our primary app—let's run the live pipeline against RemoteOK to write real canonical job IDs into our store. Notice it completes cleanly, and running it a second time reports `discovered: 0` because those canonical IDs are already known and safely refreshed in place. Now I'll start the Next.js server with `npm run dev`."

### Beat 7.2 (`32:00–32:45`) — App 2: Google Chrome — Confirm Server Is Running

- **Action:** Switch to **Google Chrome** and open `http://localhost:3000/api/health` (or `http://localhost:3000`).
- **Speak:**
  > "Switching over to Google Chrome—hitting `/api/health` confirms our local server is up and responding."

### Beat 7.3 (`32:45–34:30`) — App 3: Postman — Verify Canonical `id` via `/api/jobs`

- **Action:** Switch to **Postman**, send `GET http://localhost:3000/api/jobs` (with `Authorization: Bearer <JOBPILOT_API_TOKEN>`), and point out the canonical `id` fields in the JSON response.
- **Speak:**
  > "Now switching to Postman—our third approved app—I'll call `GET http://localhost:3000/api/jobs` with our Bearer token. Look at the `id` field on each returned job: every API-board listing now has a deterministic `job-<64-char-sha256>` canonical identity instead of legacy prefixed strings or raw URL hashes."

---

## `34:30–38:30` — Epilogue (≤ 4:00 Max)

- **Action:** Switch back to **Grok Build (Cursor)** showing the green test output, deliver the closing recap, and click **Stop Recording**.
- **Speak:**
  > "To wrap up, here's what we implemented and verified:
  >
  > 1. **Canonical provider identity**: RemoteOK, Greenhouse, Ashby, and Lever now hash a scoped JSON tuple `[provider, scope, 'native'|'url', value]` with SHA-256—eliminating cross-employer collisions and fixing numeric native IDs like Greenhouse's so they never silently fall back to URL hashes.
  > 2. **Safe two-layer upserts**: Provider refreshes update defined fields—including explicit empty strings—while preserving omitted optional fields (`salary`, `publishedAt`) and all four user-managed workflow fields (`status`, `application`, `applicationDraft`, `emailSignal`), enforced atomically in Postgres via `ON CONFLICT DO UPDATE` and sequentially in local JSON via `localSaveQueue`.
  > 3. **Accurate downstream pipeline**: `run-pipeline.ts` merges `deduped` into `storedJobs` before Google Sheets sync to prevent duplicate rows and reports `newJobs.length` across run records, Telegram, and logs.
  > 4. **Clear boundaries**: Non-API adapters (`rss.ts`, `hackernews.ts`, `url.ts`, `gmail.ts`) stay untouched, legacy IDs are not migrated and may coexist, reposts with new native IDs stay distinct, and tests verify the local store rather than a live Postgres instance.
  > 5. **Verified end-to-end**: `npm test` (16/16 passing), `npm run typecheck` (0 errors), `npm run lint` (0 errors), live server confirmed in Google Chrome, and canonical `job-<sha256>` IDs confirmed via `/api/jobs` in Postman. Thanks for watching."
