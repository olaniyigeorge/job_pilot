# Provider job identity and refresh behavior

## Canonical key

`jobpilot_jobs.id` is the uniqueness boundary. `jobIdentity` builds an opaque key by hashing a JSON tuple containing the normalized provider, normalized provider scope, and either a native provider ID or an exact URL fallback:

```text
job-<sha256(JSON([provider, scope, "native"|"url", value]))>
```

JSON tuple encoding makes tuple boundaries unambiguous; hashing gives the database a predictable-length text key. Provider and scope are required. IDs are trimmed but otherwise kept intact. Identity never uses title, company, location, or description because these fields can change and are not reliable evidence that two listings are the same record.

The API adapters use these scopes:

- RemoteOK: provider `remoteok`, scope `global`, based on its provider ID.
- Greenhouse: provider `greenhouse`, scope equal to the configured board token, based on the job ID.
- Ashby: provider `ashby`, scope equal to the configured organization slug, based on `jobId` when present.
- Lever: provider `lever`, scope equal to the configured site slug, based on the posting ID.

When an adapter has no nonblank native ID, it uses the exact supplied HTTP(S) posting URL. It does not strip query parameters, rewrite hosts, or otherwise canonicalize URLs: those transformations could merge distinct records. A URL change can therefore produce a new identity even if it still points to the same real-world job.

## Refresh, repost, and retry rules

Repeated provider identity means the same stored job. Incoming provider fields refresh the record, including title, company, location, URL, description, salary/publication data, source, fit data, and discovery date. The fields `status`, `application`, `applicationDraft`, and `emailSignal` are user/workflow-managed and survive provider refreshes, including concurrent PostgreSQL upserts.

The pipeline keeps the last occurrence of each identity during a run, then sends both known and new identities through persistence. The run's `discovered` count and `matched` count still describe new identities; re-imports can refresh provider data without inflating those counts. Dry runs still perform no writes.

A repost with a different native provider ID is a new job identity, even when title/company/URL look similar. The implementation does not infer a link between reposts from descriptive fields. If a provider reuses an ID for a genuinely new posting, the record is treated as an update because the current source data cannot distinguish reuse from a legitimate refresh.

PostgreSQL uses one `INSERT ... ON CONFLICT(id) DO UPDATE` per job inside the existing run transaction. The primary key resolves concurrent insert races. The conflict update reads the locked row's latest application-managed JSON keys and overlays those onto incoming provider data, avoiding a read-before-insert race and preserving workflow state. The local JSON store serializes `saveRun` calls within one Node process and applies the same field merge. It does not coordinate multiple independent processes writing the same JSON file; PostgreSQL is required for that deployment pattern.

## Existing data and limitations

Existing rows created with the older IDs (for example `remoteok-<id>` or a raw URL hash) are not automatically re-keyed. The new namespaced keys may coexist with those legacy rows and can result in a duplicate visible listing after the next import. No schema migration was needed: the current schema and migration already define `id` as the primary key. No data was migrated or changed as part of this implementation.

Provider IDs are only as reliable as the provider's own behavior. Reused IDs cannot be separated into distinct postings without additional trustworthy provider evidence. Exact URL fallback identity is sensitive to URL changes, and provider scope values must remain stable in configuration to keep identities stable.

## Verification

The focused Vitest suite covers deterministic keys, provider and scope separation, exact URL fallback, invalid inputs, provider-field refresh, preservation of workflow fields, and concurrent local retries. It does not connect to PostgreSQL and does not prove PostgreSQL locking or conflict behavior in a live database.

Commands run for this implementation:

- `npm test -- --run src/automation/job-identity.test.ts` — passed, 1 test file and 6 tests.
- `npm run typecheck` — passed (`tsc --noEmit`).
