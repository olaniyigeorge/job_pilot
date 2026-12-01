import { createHash } from "node:crypto";
import { Prisma } from "../generated/prisma/client";
import { getDb } from "../db/client";
import type { DiscoveredJob, JobStore, RunRecord } from "./types";

const include = {
  assessments: { orderBy: { assessedAt: "desc" }, take: 1 },
  application: true,
  drafts: { orderBy: { createdAt: "desc" }, take: 1, include: { artifacts: true } },
  emailSignals: { orderBy: { detectedAt: "desc" }, take: 1 },
  observations: { orderBy: { seenAt: "desc" }, take: 1, include: { source: true } },
} satisfies Prisma.JobInclude;
type FullJob = Prisma.JobGetPayload<{ include: typeof include }>;
const date = (value?: string) => (value ? new Date(value) : null);
const hash = (value: string) => createHash("sha256").update(value).digest("hex");

function toJob(row: FullJob): DiscoveredJob {
  const a = row.assessments[0];
  const d = row.drafts[0];
  const e = row.emailSignals[0];
  const path = (kind: string) => d?.artifacts.find((x) => x.kind === kind)?.storageKey ?? "";
  return {
    id: row.id,
    source: row.observations[0]?.source.name ?? "Unknown",
    company: row.company,
    title: row.title,
    location: row.locationText,
    url: row.canonicalUrl,
    description: row.description,
    ...(row.salaryText ? { salary: row.salaryText } : {}),
    ...(row.publishedAt ? { publishedAt: row.publishedAt.toISOString() } : {}),
    dateFound: row.firstSeenAt.toISOString(),
    fitScore: a?.score ?? 0,
    matchedSkills: a?.matchedSkills ?? [],
    missingSkills: a?.missingSkills ?? [],
    excluded: a?.excluded ?? false,
    status: row.status as DiscoveredJob["status"],
    ...(d
      ? {
          applicationDraft: {
            screenshotPath: path("screenshot"),
            coverLetterPath: path("cover_letter"),
            tailoredCvPath: path("tailored_cv"),
            resumeAttached: d.resumeAttached,
            createdAt: d.createdAt.toISOString(),
            missingRequiredFields: d.missingRequiredFields,
          },
        }
      : {}),
    ...(row.application
      ? {
          application: {
            ...(row.application.appliedAt
              ? { dateApplied: row.application.appliedAt.toISOString().slice(0, 10) }
              : {}),
            ...(row.application.followUpAt
              ? { followUpDate: row.application.followUpAt.toISOString().slice(0, 10) }
              : {}),
            ...(row.application.interviewStage
              ? { interviewStage: row.application.interviewStage }
              : {}),
            ...(row.application.outcome ? { outcome: row.application.outcome } : {}),
            ...(row.application.excitement ? { excitement: row.application.excitement } : {}),
            ...(row.application.notes ? { notes: row.application.notes } : {}),
          },
        }
      : {}),
    ...(e
      ? {
          emailSignal: {
            messageId: e.providerMessageId,
            subject: e.subject,
            snippet: e.snippet,
            category: e.category as NonNullable<DiscoveredJob["emailSignal"]>["category"],
            ...(e.receivedAt ? { receivedAt: e.receivedAt.toISOString() } : {}),
            detectedAt: e.detectedAt.toISOString(),
          },
        }
      : {}),
  };
}

export async function readPostgresStore(): Promise<JobStore> {
  const db = getDb();
  const [jobs, runs] = await Promise.all([
    db.job.findMany({ orderBy: { firstSeenAt: "desc" }, include }),
    db.pipelineRun.findMany({ orderBy: { completedAt: "asc" }, include: { errors: true } }),
  ]);
  return {
    jobs: jobs.map(toJob),
    runs: runs.map((run) => ({
      id: run.id,
      startedAt: run.startedAt.toISOString(),
      completedAt: (run.completedAt ?? run.startedAt).toISOString(),
      status: run.status as RunRecord["status"],
      discovered: run.discoveredCount,
      matched: run.matchedCount,
      skipped: run.skippedCount,
      errors: run.errors.map((error) => error.message),
    })),
  };
}

export async function listPostgresJobs(
  status?: string | null,
  since?: string | null,
): Promise<DiscoveredJob[]> {
  const parsedSince = since && !Number.isNaN(Date.parse(since)) ? new Date(since) : undefined;
  const jobs = await getDb().job.findMany({
    where: {
      ...(status ? { status } : {}),
      ...(parsedSince ? { firstSeenAt: { gte: parsedSince } } : {}),
    },
    orderBy: { firstSeenAt: "desc" },
    include,
  });
  return jobs.map(toJob);
}

export async function getPostgresJob(id: string): Promise<DiscoveredJob | null> {
  const job = await getDb().job.findUnique({ where: { id }, include });
  return job ? toJob(job) : null;
}

export async function getPostgresStatus() {
  const db = getDb();
  const [counts, latest] = await Promise.all([
    db.job.groupBy({ by: ["status"], _count: { _all: true } }),
    db.pipelineRun.findFirst({ orderBy: { completedAt: "desc" }, include: { errors: true } }),
  ]);
  const byStatus = Object.fromEntries(counts.map((row) => [row.status, row._count._all]));
  const latestRun: RunRecord | null = latest
    ? {
        id: latest.id,
        startedAt: latest.startedAt.toISOString(),
        completedAt: (latest.completedAt ?? latest.startedAt).toISOString(),
        status: latest.status as RunRecord["status"],
        discovered: latest.discoveredCount,
        matched: latest.matchedCount,
        skipped: latest.skippedCount,
        errors: latest.errors.map((error) => error.message),
      }
    : null;
  return {
    latestRun,
    totalJobs: counts.reduce((sum, row) => sum + row._count._all, 0),
    byStatus,
    awaitingApproval: byStatus.awaiting_approval ?? 0,
    errors: latestRun?.errors ?? [],
  };
}

export async function savePostgresRun(run: RunRecord, jobs: DiscoveredJob[]): Promise<void> {
  await getDb().$transaction(async (tx) => {
    await tx.pipelineRun.upsert({
      where: { id: run.id },
      create: {
        id: run.id,
        startedAt: new Date(run.startedAt),
        completedAt: new Date(run.completedAt),
        status: run.status,
        discoveredCount: run.discovered,
        matchedCount: run.matched,
        skippedCount: run.skipped,
        errors: { create: run.errors.map((message) => ({ stage: "pipeline", message })) },
      },
      update: {
        completedAt: new Date(run.completedAt),
        status: run.status,
        discoveredCount: run.discovered,
        matchedCount: run.matched,
        skippedCount: run.skipped,
      },
    });
    for (const job of jobs) {
      const source = await tx.source.upsert({
        where: { configKey: job.source },
        create: { name: job.source, kind: "discovery", configKey: job.source },
        update: {},
      });
      const existing = await tx.job.findFirst({
        where: { OR: [{ id: job.id }, { urlHash: hash(job.url) }] },
      });
      const jobId = existing?.id ?? job.id;
      if (existing) {
        await tx.job.update({
          where: { id: jobId },
          data: { lastSeenAt: new Date(job.dateFound) },
        });
      } else {
        await tx.job.create({
          data: {
            id: jobId,
            canonicalUrl: job.url,
            urlHash: hash(job.url),
            company: job.company,
            title: job.title,
            locationText: job.location,
            description: job.description,
            salaryText: job.salary,
            publishedAt: date(job.publishedAt),
            firstSeenAt: new Date(job.dateFound),
            lastSeenAt: new Date(job.dateFound),
            status: job.status,
            statusEvents: { create: { toStatus: job.status, actor: "pipeline" } },
          },
        });
      }
      await tx.jobObservation.create({
        data: {
          jobId,
          sourceId: source.id,
          runId: run.id,
          externalId: job.id,
          observedUrl: job.url,
          seenAt: new Date(job.dateFound),
        },
      });
      await tx.matchAssessment.create({
        data: {
          jobId,
          runId: run.id,
          score: job.fitScore,
          matchedSkills: job.matchedSkills,
          missingSkills: job.missingSkills,
          excluded: job.excluded,
        },
      });
    }
  });
}

export async function updatePostgresJob(
  id: string,
  update: Partial<
    Pick<DiscoveredJob, "status" | "applicationDraft" | "application" | "emailSignal">
  >,
): Promise<DiscoveredJob | null> {
  const db = getDb();
  const found = await db.job.findUnique({ where: { id } });
  if (!found) return null;
  await db.$transaction(async (tx) => {
    if (update.status && update.status !== found.status) {
      await tx.job.update({ where: { id }, data: { status: update.status } });
      await tx.jobStatusEvent.create({
        data: {
          jobId: id,
          fromStatus: found.status,
          toStatus: update.status,
          actor: "user",
        },
      });
    }
    if (update.application) {
      const a = update.application;
      const values = {
        ...(a.dateApplied !== undefined ? { appliedAt: date(a.dateApplied) } : {}),
        ...(a.followUpDate !== undefined ? { followUpAt: date(a.followUpDate) } : {}),
        ...(a.interviewStage !== undefined ? { interviewStage: a.interviewStage } : {}),
        ...(a.outcome !== undefined ? { outcome: a.outcome } : {}),
        ...(a.excitement !== undefined ? { excitement: a.excitement } : {}),
        ...(a.notes !== undefined ? { notes: a.notes } : {}),
      };
      await tx.application.upsert({
        where: { jobId: id },
        create: { jobId: id, ...values },
        update: values,
      });
    }
    if (update.applicationDraft) {
      const d = update.applicationDraft;
      await tx.applicationDraft.updateMany({
        where: { jobId: id, state: { not: "superseded" } },
        data: { state: "superseded" },
      });
      await tx.applicationDraft.create({
        data: {
          jobId: id,
          state: update.status === "awaiting_approval" ? "awaiting_approval" : "draft",
          resumeAttached: d.resumeAttached,
          missingRequiredFields: d.missingRequiredFields,
          createdAt: new Date(d.createdAt),
          artifacts: {
            create: [
              { kind: "screenshot", storageKey: d.screenshotPath },
              { kind: "cover_letter", storageKey: d.coverLetterPath },
              { kind: "tailored_cv", storageKey: d.tailoredCvPath },
            ],
          },
        },
      });
    }
    if (update.emailSignal) {
      const e = update.emailSignal;
      await tx.emailSignal.upsert({
        where: { providerMessageId: e.messageId },
        create: {
          jobId: id,
          providerMessageId: e.messageId,
          subject: e.subject,
          snippet: e.snippet,
          category: e.category,
          receivedAt: date(e.receivedAt),
          detectedAt: new Date(e.detectedAt),
        },
        update: {},
      });
    }
  });
  return toJob(await db.job.findUniqueOrThrow({ where: { id }, include }));
}
