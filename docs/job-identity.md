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
- Local JSON: single-process serialization of saveRun calls via `localSaveQueue` (use Postgres for multi-process concurrency).
- Pipeline merges `deduped` into `storedJobs` before Sheets sync, persists `deduped`, and reports `newJobs.length`.

## Limitations

- A change in the fallback URL can split a listing when there is no native ID.
- The local queue covers overlapping saveRun calls with distinct run IDs. Other writers and separate processes do not share that queue.
- New-job counts use the pre-run snapshot. Concurrent workers may each report the same new identity.

- Legacy IDs (`remoteok-<id>`, raw URL hashes) are not migrated and may coexist with canonical keys.
- Reposts with a new native ID create a new record; reused provider IDs are treated as updates.

## Verification (Local Store Only — No Live Postgres)

- `npm test` — passed (2 files, 17 tests).
- `npm run typecheck` — passed (0 errors).
- `npm run lint` — passed (0 errors).
