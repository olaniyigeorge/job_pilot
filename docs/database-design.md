# JobPilot database design and implementation

Status: implemented with Prisma ORM 7, one tenant, PostgreSQL with a local JSON fallback, and a fresh start for records. The active schema is `prisma/schema.prisma`; migrations are under `prisma/migrations`.

## Starting point

The old store used three `jobpilot_*` JSONB tables. They remain untouched as a baseline but are no longer read by the app. The generated Prisma 8 files under `migrations/app/` are historical and are not part of the active Prisma 7 migration history.

## Design goals

- Preserve job review decisions, notes, drafts, and run history when discovery sees a job again within the new store.
- Make common dashboard filters and counts database queries rather than loading every job.
- Keep provenance and history: where a job was seen, which run found it, and when status changed.
- Keep sensitive CV and browser artifacts outside the database; store references and metadata only.
- Use PostgreSQL constraints, foreign keys, and versioned migrations for durable data.

## Proposed model

### `profiles`

One profile for this installation: `id` (singleton key), `first_name`, `last_name`, `headline`, `summary`, `years_of_experience`, `created_at`, `updated_at`. The current dashboard profile fields map directly. The larger search and CV configuration stays in validated config files in phase one; move it into related settings tables only when the UI edits it. No tenant or account tables are needed now.

### `sources`

`id`, `name`, `kind` (`rss`, `api`, `email_monitor`, `manual`, `hacker_news`), `provider`, `config_key`, `created_at`. This identifies where a job was discovered. Board settings remain in configuration for now. A source can be linked to many jobs through observations.

### `jobs`

`id` (source-generated text primary key, retained for API and CLI compatibility), `canonical_url`, `url_hash`, `company`, `title`, `location_text`, `description`, `salary_text`, `published_at`, `first_seen_at`, `last_seen_at`, `status`, `created_at`, `updated_at`. Status is checked in SQL. Salary remains text until currency, period, and range can be parsed reliably. Provider-specific data can use `source_payload jsonb`.

Do not rely on the existing IDs alone for deduplication: some adapters hash URLs, while others use provider IDs or Gmail message IDs. Normalize URL tracking parameters, then use a stable source/provider ID when available and a URL fingerprint as fallback. Treat cross-source matches as candidates for merging; never automatically merge distinct applications solely by company and title.

### `job_observations`

`id`, `job_id` FK, `source_id` FK, `run_id` nullable FK, `external_id` nullable, `observed_url`, `seen_at`, `raw_metadata jsonb` nullable. `(source_id, external_id)` is indexed while each observation is retained per run. Ingestion updates `jobs.last_seen_at` without overwriting status, notes, or application records.

### `match_assessments`

`id`, `job_id` FK, `run_id` nullable FK, `score` integer with 0–100 check, `matched_skills text[]`, `missing_skills text[]`, `excluded` boolean, `scorer_version`, `assessed_at`. Keep assessments immutable so rescoring does not erase history. The latest assessment supplies dashboard fit fields. The current `DiscoveredJob` fit fields migrate to one initial assessment per job.

### `pipeline_runs` and `run_errors`

`pipeline_runs`: `id` (source-generated text), `started_at`, `completed_at` nullable, `status` (`running`, `success`, `partial`, `failed`), `discovered_count`, `matched_count`, `skipped_count`, `trigger` (`scheduled`, `manual`, `cli`), `created_at`. `run_errors`: `id`, `run_id` FK, `source_id` nullable FK, `stage`, `message`, `created_at`. Errors have separate rows. A future pipeline change can persist a `running` row at startup and recover stale runs after a crash.

### `applications`

`id`, `job_id` FK, `applied_at` nullable, `follow_up_at` nullable, `interview_stage` nullable, `outcome` nullable, `excitement` nullable with 1–5 check, `notes` nullable, `created_at`, `updated_at`. Start with at most one active application per job. The existing `application` object maps here. Keep job `status` for review and pipeline state; use application fields for submitted application details. On submission, update both in one transaction.

### `application_drafts` and `artifacts`

`application_drafts`: `id`, `job_id` FK, `created_at`, `resume_attached`, `missing_required_fields text[]`, `state` (`draft`, `awaiting_approval`, `superseded`). `artifacts`: `id`, `draft_id` FK, `kind` (`screenshot`, `cover_letter`, `tailored_cv`), `storage_key`, `created_at`. Multiple drafts preserve revisions. `storage_key` is relative to a configured private artifact store; avoid persisting machine-specific absolute paths. A migration can retain legacy paths until files are moved.

### `email_signals` and `job_status_events`

`email_signals`: `id`, `job_id` FK, `provider_message_id` unique, `subject`, `snippet`, `category`, `received_at`, `detected_at`, `reviewed_at` nullable. Signals remain suggestions and never automatically set application status. `job_status_events`: `id`, `job_id` FK, `from_status`, `to_status`, `reason` nullable, `changed_at`, `actor` (`user`, `pipeline`, `migration`). This records review history and makes status transitions auditable.

## Relationships and key indexes

- `jobs` 1:N `job_observations`, `match_assessments`, `application_drafts`, `email_signals`, `job_status_events`.
- `jobs` 1:0..1 active `applications`; `pipeline_runs` 1:N `job_observations`, `match_assessments`, `run_errors`.
- Index `jobs(status, first_seen_at DESC)`, `jobs(last_seen_at DESC)`, `pipeline_runs(completed_at DESC)`, `applications(follow_up_at)` where non-null, `email_signals(job_id, received_at DESC)`, and child foreign keys.
- Enforce uniqueness on normalized provider identity and canonical URL fingerprint where reliable. Preserve collisions for manual review instead of deleting records.

## Data access recommendation

Use **Prisma ORM 7** with PostgreSQL, `@prisma/adapter-pg`, a checked-in `prisma/schema.prisma`, and Prisma Migrate. Pin the 7.x major explicitly: current Prisma documentation says Prisma 8 is a release candidate and `prisma@latest` installs it. Keep raw SQL only where Prisma cannot express a needed operation or constraint; document it in a migration. The checked-in `migrations/app/` files were generated by the separate Prisma 8 contract workflow for unrelated tables. Remove or archive them during implementation so there is one migration history. [Prisma release status](https://www.prisma.io/docs/orm/release-status) · [Prisma 7 PostgreSQL adapter](https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7) · [Prisma 7 migration deployment](https://www.prisma.io/docs/orm/v7/prisma-client/deployment/deploy-migrations-from-a-local-environment)

Keep a `JobRepository` interface with PostgreSQL/Prisma and local JSON implementations. Both must produce the same domain objects and status behavior. The JSON implementation remains single-process/local only. Choose the implementation from `DATABASE_URL` at startup; Prisma never needs to run for local JSON mode. Add contract tests for the repository's important operations (ingest deduplication, status updates, run history, drafts, and signals).

## Migration sequence

1. Add Prisma 7 dependencies, schema, adapter, and initial migration. Remove the unused Prisma 8 generated artifacts from the active migration path.
2. Create the new tables alongside `jobpilot_*`. Since existing records are not needed, no importer or backfill is required. Keep the old tables untouched until the new path is verified, then retire them in a later migration.
3. Route store and profile operations to Prisma/PostgreSQL when `DATABASE_URL` is set, and to local JSON otherwise. Preserve API and CLI job IDs during this cutover.
4. Replace request-time `CREATE TABLE` with explicit `prisma migrate dev` locally and `prisma migrate deploy` before the app or scheduled runner starts in deployed environments.
5. Verify both storage modes against the same key behavior, including deduplication, user status retention, application updates, and run reporting. Exercise migration from an empty PostgreSQL database and a local JSON workspace.
6. Switch the app to the new store. Back up old `jobpilot_*` tables and local data before any later cleanup, even though their records will not be imported.

## Remaining product decision

Board configuration and the full search profile stay in validated config files for phase one, because the current UI does not edit them. Revisit this when settings editing becomes part of the app.

## Production readiness gaps

- **Deployment and credentials:** Configure a managed PostgreSQL database, backup/restore, least-privilege credentials, and the API token in the deployment environment. For an existing database with only legacy tables, mark the baseline migration applied once before `db:migrate`.
- **Artifacts:** Draft screenshots, CVs, and cover letters are still stored on the local filesystem and referenced by local paths. They need durable private object storage for a multi-instance or ephemeral deployment.
- **Pipeline scale:** The discovery pipeline still loads the full job store to deduplicate and sync Sheets. API listing and status counts now query PostgreSQL directly, but pipeline ingestion needs database-side deduplication and pagination before large volumes.
- **Local fallback:** JSON mode is intended for a single persistent process. It has atomic file replacement but no cross-process locking or database-style transactions.
- **Dependency advisories:** Audit the current lockfile and update or mitigate advisories before deployment. The latest local audit reported one critical, three high, and one moderate advisory; some are in development tooling, so assess runtime exposure separately.
- **Operational checks:** Add a database-aware readiness check, alerting for failed/stale runs, and a restore rehearsal. The current `/api/health` endpoint is a liveness response only.
