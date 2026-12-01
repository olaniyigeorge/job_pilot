-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "profiles" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT NOT NULL,
    "headline" TEXT,
    "summary" TEXT,
    "years_of_experience" INTEGER,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sources" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "provider" TEXT,
    "config_key" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "jobs" (
    "id" TEXT NOT NULL,
    "canonical_url" TEXT NOT NULL,
    "url_hash" TEXT,
    "company" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "location_text" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "salary_text" TEXT,
    "published_at" TIMESTAMPTZ(6),
    "first_seen_at" TIMESTAMPTZ(6) NOT NULL,
    "last_seen_at" TIMESTAMPTZ(6) NOT NULL,
    "status" TEXT NOT NULL,
    "source_payload" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pipeline_runs" (
    "id" TEXT NOT NULL,
    "started_at" TIMESTAMPTZ(6) NOT NULL,
    "completed_at" TIMESTAMPTZ(6),
    "status" TEXT NOT NULL,
    "discovered_count" INTEGER NOT NULL DEFAULT 0,
    "matched_count" INTEGER NOT NULL DEFAULT 0,
    "skipped_count" INTEGER NOT NULL DEFAULT 0,
    "trigger" TEXT NOT NULL DEFAULT 'cli',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pipeline_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "run_errors" (
    "id" UUID NOT NULL,
    "run_id" TEXT NOT NULL,
    "source_id" UUID,
    "stage" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "run_errors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_observations" (
    "id" UUID NOT NULL,
    "job_id" TEXT NOT NULL,
    "source_id" UUID NOT NULL,
    "run_id" TEXT,
    "external_id" TEXT,
    "observed_url" TEXT NOT NULL,
    "seen_at" TIMESTAMPTZ(6) NOT NULL,
    "raw_metadata" JSONB,

    CONSTRAINT "job_observations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "match_assessments" (
    "id" UUID NOT NULL,
    "job_id" TEXT NOT NULL,
    "run_id" TEXT,
    "score" INTEGER NOT NULL,
    "matched_skills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "missing_skills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "excluded" BOOLEAN NOT NULL,
    "scorer_version" TEXT NOT NULL DEFAULT 'v1',
    "assessed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "match_assessments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "applications" (
    "id" UUID NOT NULL,
    "job_id" TEXT NOT NULL,
    "applied_at" DATE,
    "follow_up_at" DATE,
    "interview_stage" TEXT,
    "outcome" TEXT,
    "excitement" INTEGER,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "application_drafts" (
    "id" UUID NOT NULL,
    "job_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resume_attached" BOOLEAN NOT NULL,
    "missing_required_fields" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "state" TEXT NOT NULL,

    CONSTRAINT "application_drafts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "artifacts" (
    "id" UUID NOT NULL,
    "draft_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "storage_key" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "artifacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_signals" (
    "id" UUID NOT NULL,
    "job_id" TEXT NOT NULL,
    "provider_message_id" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "snippet" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "received_at" TIMESTAMPTZ(6),
    "detected_at" TIMESTAMPTZ(6) NOT NULL,
    "reviewed_at" TIMESTAMPTZ(6),

    CONSTRAINT "email_signals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_status_events" (
    "id" UUID NOT NULL,
    "job_id" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT NOT NULL,
    "reason" TEXT,
    "actor" TEXT NOT NULL,
    "changed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "job_status_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sources_config_key_key" ON "sources"("config_key");

-- CreateIndex
CREATE INDEX "jobs_status_first_seen_at_idx" ON "jobs"("status", "first_seen_at" DESC);

-- CreateIndex
CREATE INDEX "jobs_last_seen_at_idx" ON "jobs"("last_seen_at" DESC);

-- CreateIndex
CREATE INDEX "jobs_url_hash_idx" ON "jobs"("url_hash");

-- CreateIndex
CREATE INDEX "pipeline_runs_completed_at_idx" ON "pipeline_runs"("completed_at" DESC);

-- CreateIndex
CREATE INDEX "run_errors_run_id_idx" ON "run_errors"("run_id");

-- CreateIndex
CREATE INDEX "job_observations_job_id_idx" ON "job_observations"("job_id");

-- CreateIndex
CREATE INDEX "job_observations_run_id_idx" ON "job_observations"("run_id");

-- CreateIndex
CREATE INDEX "job_observations_source_id_external_id_idx" ON "job_observations"("source_id", "external_id");

-- CreateIndex
CREATE INDEX "match_assessments_job_id_assessed_at_idx" ON "match_assessments"("job_id", "assessed_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "applications_job_id_key" ON "applications"("job_id");

-- CreateIndex
CREATE INDEX "applications_follow_up_at_idx" ON "applications"("follow_up_at");

-- CreateIndex
CREATE INDEX "application_drafts_job_id_created_at_idx" ON "application_drafts"("job_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "artifacts_draft_id_kind_key" ON "artifacts"("draft_id", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "email_signals_provider_message_id_key" ON "email_signals"("provider_message_id");

-- CreateIndex
CREATE INDEX "email_signals_job_id_received_at_idx" ON "email_signals"("job_id", "received_at" DESC);

-- CreateIndex
CREATE INDEX "job_status_events_job_id_changed_at_idx" ON "job_status_events"("job_id", "changed_at" DESC);

-- AddForeignKey
ALTER TABLE "run_errors" ADD CONSTRAINT "run_errors_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "pipeline_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "run_errors" ADD CONSTRAINT "run_errors_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_observations" ADD CONSTRAINT "job_observations_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_observations" ADD CONSTRAINT "job_observations_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_observations" ADD CONSTRAINT "job_observations_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "pipeline_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_assessments" ADD CONSTRAINT "match_assessments_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_assessments" ADD CONSTRAINT "match_assessments_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "pipeline_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_drafts" ADD CONSTRAINT "application_drafts_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "artifacts" ADD CONSTRAINT "artifacts_draft_id_fkey" FOREIGN KEY ("draft_id") REFERENCES "application_drafts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_signals" ADD CONSTRAINT "email_signals_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_status_events" ADD CONSTRAINT "job_status_events_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Domain invariants that Prisma's schema language cannot express.
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_singleton_check" CHECK ("id" = 1);
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_experience_check" CHECK ("years_of_experience" IS NULL OR "years_of_experience" >= 0);
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_status_check" CHECK ("status" IN ('discovered','shortlisted','dismissed','draft','awaiting_approval','applied','interviewing','rejected','offer','withdrawn'));
ALTER TABLE "pipeline_runs" ADD CONSTRAINT "pipeline_runs_status_check" CHECK ("status" IN ('running','success','partial','failed'));
ALTER TABLE "pipeline_runs" ADD CONSTRAINT "pipeline_runs_counts_check" CHECK ("discovered_count" >= 0 AND "matched_count" >= 0 AND "skipped_count" >= 0);
ALTER TABLE "match_assessments" ADD CONSTRAINT "match_assessments_score_check" CHECK ("score" BETWEEN 0 AND 100);
ALTER TABLE "applications" ADD CONSTRAINT "applications_excitement_check" CHECK ("excitement" IS NULL OR "excitement" BETWEEN 1 AND 5);
ALTER TABLE "application_drafts" ADD CONSTRAINT "application_drafts_state_check" CHECK ("state" IN ('draft','awaiting_approval','superseded'));
ALTER TABLE "email_signals" ADD CONSTRAINT "email_signals_category_check" CHECK ("category" IN ('interview','offer','rejection','other'));
ALTER TABLE "job_status_events" ADD CONSTRAINT "job_status_events_actor_check" CHECK ("actor" IN ('user','pipeline','migration'));
