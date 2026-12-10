# Provider job identity and refresh behavior

## Canonical key

`jobpilot_jobs.id` is the uniqueness boundary. `jobIdentity` builds an opaque key by hashing a JSON tuple containing the normalized provider, normalized provider scope, and either a native provider ID or an exact URL fallback:

```text
job-<sha256(JSON([provider, scope, "native"|"url", value]))>
```

JSON tuple encoding keeps tuple boundaries unambiguous, and SHA-256 gives the database a fixed-length key. `provider` and `scope` are required, trimmed, and lowercased. String or numeric `nativeId` values are converted to trimmed strings without changing case or format. Identity never uses `title`, `company`, `location`, or `description` because those fields change and do not reliably prove two listings are the same record.

The API board adapters (`src/automation/discovery/api-boards.ts`) use these scopes:

- RemoteOK: provider `remoteok`, scope `global`, native ID from `item.id` (string or number).
- Greenhouse: provider `greenhouse`, scope `query_params.board_token`, native ID from `item.id` (string or number).
- Ashby: provider `ashby`, scope `query_params.organization`, native ID from `item.jobId` (string or number) when present.
- Lever: provider `lever`, scope `query_params.site`, native ID from `item.id` (string or number).

Other discovery adapters (`rss.ts`, `hackernews.ts`, `url.ts`, `gmail.ts`) are out of scope for this change and keep their existing ID behavior.

When an adapter has no nonblank `nativeId`, `jobIdentity` falls back to the exact trimmed HTTP(S) posting URL. It does not strip query parameters, rewrite hosts, or otherwise canonicalize URLs because doing so can collapse distinct postings. A URL change can therefore produce a new identity.

## Refresh, omitted fields, reposts, and concurrency

A repeated canonical identity updates the single stored job record instead of creating a duplicate:

- Defined incoming provider fields overwrite the stored values. An explicit empty string (`""`) overwrites the existing field.
- Omitted or `undefined` keys (such as `salary` or `publishedAt`) are stripped before merging, so existing optional fields are preserved rather than cleared.
- The four workflow-managed fields (`status`, `application`, `applicationDraft`, `emailSignal`) are always preserved from the existing record when present, even when an incoming import supplies defaults such as `status: "discovered"`.

During a pipeline run (`scripts/run-pipeline.ts`), repeated entries for the same identity collapse to the last occurrence. Before Google Sheets sync, `deduped` is merged into `storedJobs` with `mergeProviderJob` so each canonical job is synced once with merged fields. All `deduped` jobs are passed to `saveRun` to refresh existing records and insert new ones, while run metadata (`discovered`, `matched`), `log.info`, and Telegram summaries report `newJobs.length`. Dry runs perform no writes.

A repost published under a different native ID gets a new canonical identity; the pipeline does not infer repost links from descriptive fields. Conversely, if a provider reuses an existing native ID for a different role, it is treated as an update because source data alone cannot distinguish ID reuse from a legitimate refresh.

PostgreSQL uses one atomic `INSERT ... ON CONFLICT(id) DO UPDATE` per job inside the run transaction, computing `(jobpilot_jobs.data || EXCLUDED.data) || COALESCE(...)` against the locked row so concurrent inserts resolve on the primary key while preserving omitted JSON keys and the four workflow keys. The local JSON store serializes `saveRun` calls within a single Node.js process through `localSaveQueue` using `mergeProviderJob`; it does not coordinate concurrent writes across multiple OS processes (use PostgreSQL for multi-process deployments).

## Existing data and limitations

Legacy rows created under earlier ID formats (such as `remoteok-<id>` or raw URL hashes) are not automatically re-keyed or migrated. New canonical keys may coexist with legacy rows and appear as duplicates until legacy entries are removed. No schema migration was needed because `jobpilot_jobs.id` is already the primary key.

Identity stability relies on provider ID behavior and keeping configured adapter `scope` values stable. Exact URL fallbacks remain sensitive to URL changes.

## Verification

The Vitest suite verifies deterministic keys across casing and string/number native IDs, provider and scope separation, exact URL fallback and validation errors, repeat `saveRun` / `readStore` updates preserving omitted and workflow fields, and concurrent local `saveRun` retries. It runs against the local JSON store and does not execute against a live PostgreSQL instance.

Observed verification results:

- `npm test` — passed: 2 test files (`src/config/load-config.test.ts` with 11 tests, `src/automation/job-identity.test.ts` with 6 tests), 17 tests passed, 0 failed.
- `npm run typecheck` — passed (`tsc --noEmit`, 0 errors).
- `npm run lint` — passed (`eslint .`, 0 errors).
