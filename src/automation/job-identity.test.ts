import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { jobIdentity } from "./job-identity";
import { readStore, saveRun } from "./store";
import type { DiscoveredJob, RunRecord } from "./types";

const originalDataDir = process.env.JOBPILOT_DATA_DIR;
const originalDatabaseUrl = process.env.DATABASE_URL;
let tempDir: string | undefined;

function job(overrides: Partial<DiscoveredJob> = {}): DiscoveredJob {
  return {
    id: "job-test",
    source: "Example provider",
    company: "Example Co",
    title: "Engineer",
    location: "Remote",
    url: "https://example.com/jobs/1",
    description: "Build software",
    dateFound: "2026-01-01T00:00:00.000Z",
    fitScore: 50,
    matchedSkills: [],
    missingSkills: [],
    excluded: false,
    status: "discovered",
    ...overrides,
  };
}

function run(id: string): RunRecord {
  return {
    id,
    startedAt: "2026-01-01T00:00:00.000Z",
    completedAt: "2026-01-01T00:01:00.000Z",
    status: "success",
    discovered: 1,
    matched: 0,
    skipped: 0,
    errors: [],
  };
}

afterEach(async () => {
  if (tempDir) await rm(tempDir, { recursive: true, force: true });
  tempDir = undefined;
  if (originalDataDir === undefined) delete process.env.JOBPILOT_DATA_DIR;
  else process.env.JOBPILOT_DATA_DIR = originalDataDir;
  if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = originalDatabaseUrl;
});

describe("job identity", () => {
  it("is deterministic across casing and string or number native IDs", () => {
    expect(jobIdentity({ provider: "Greenhouse", scope: "Acme", nativeId: 42 })).toBe(
      jobIdentity({ provider: " greenhouse ", scope: "ACME", nativeId: "42" }),
    );
  });

  it("separates providers and provider accounts", () => {
    const common = { scope: "account", nativeId: "42" };
    expect(jobIdentity({ provider: "one", ...common })).not.toBe(
      jobIdentity({ provider: "two", ...common }),
    );
    expect(jobIdentity({ provider: "one", ...common })).not.toBe(
      jobIdentity({ provider: "one", ...common, scope: "other-account" }),
    );
  });

  it("uses an exact URL fallback only when native ID is absent", () => {
    expect(jobIdentity({ provider: "p", scope: "s", url: "https://e.test/j?x=1" })).toBe(
      jobIdentity({ provider: "p", scope: "s", url: "https://e.test/j?x=1" }),
    );
    expect(jobIdentity({ provider: "p", scope: "s", url: "https://e.test/j?x=1" })).not.toBe(
      jobIdentity({ provider: "p", scope: "s", url: "https://e.test/j?x=2" }),
    );
    expect(jobIdentity({ provider: "p", scope: "s", nativeId: "stable", url: "bad" })).toBe(
      jobIdentity({ provider: "p", scope: "s", nativeId: "stable" }),
    );
  });

  it("rejects missing namespace and invalid fallback URLs", () => {
    expect(() => jobIdentity({ provider: " ", scope: "s", nativeId: "1" })).toThrow(/provider/);
    expect(() => jobIdentity({ provider: "p", scope: " ", nativeId: "1" })).toThrow(/scope/);
    expect(() => jobIdentity({ provider: "p", scope: "s" })).toThrow(/requires/);
    expect(() => jobIdentity({ provider: "p", scope: "s", url: "/relative" })).toThrow(/HTTP/);
    expect(() => jobIdentity({ provider: "p", scope: "s", url: "file:///tmp/job" })).toThrow(
      /HTTP/,
    );
  });
});

describe("provider job refresh", () => {
  it("updates one canonical record on repeat saveRun writes and preserves omitted and workflow fields", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "jobpilot-identity-"));
    process.env.JOBPILOT_DATA_DIR = tempDir;
    delete process.env.DATABASE_URL;

    const id = jobIdentity({ provider: "Greenhouse", scope: "Acme", nativeId: 42 });
    const sameId = jobIdentity({ provider: "greenhouse", scope: "acme", nativeId: "42" });
    const existing = job({
      id,
      title: "Old title",
      description: "Initial description",
      salary: "$150k-$180k",
      publishedAt: "2026-01-01T00:00:00.000Z",
      status: "applied",
      application: { notes: "Follow up", excitement: 4 },
      applicationDraft: {
        screenshotPath: "shot.png",
        coverLetterPath: "letter.docx",
        tailoredCvPath: "cv.docx",
        resumeAttached: true,
        createdAt: "2026-01-01T00:00:00.000Z",
        missingRequiredFields: [],
      },
      emailSignal: {
        messageId: "mail-1",
        subject: "Interview",
        snippet: "Let's talk",
        category: "interview",
        detectedAt: "2026-01-02T00:00:00.000Z",
      },
    });
    const incoming = job({
      id: sameId,
      title: "New title",
      description: "Updated",
      status: "discovered",
    });

    await saveRun(run("r1"), [existing]);
    await saveRun(run("r2"), [incoming]);

    const store = await readStore();
    expect(store.jobs).toHaveLength(1);
    expect(store.runs).toHaveLength(2);
    expect(store.jobs[0].id).toBe(id);
    expect(store.jobs[0].title).toBe("New title");
    expect(store.jobs[0].description).toBe("Updated");
    expect(store.jobs[0].status).toBe("applied");
    expect(store.jobs[0].salary).toBe("$150k-$180k");
    expect(store.jobs[0].publishedAt).toBe("2026-01-01T00:00:00.000Z");
    expect(store.jobs[0].application).toEqual(existing.application);
    expect(store.jobs[0].applicationDraft).toEqual(existing.applicationDraft);
    expect(store.jobs[0].emailSignal).toEqual(existing.emailSignal);
  });

  it("makes concurrent local retries idempotent with one canonical record and preserved fields", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "jobpilot-identity-"));
    process.env.JOBPILOT_DATA_DIR = tempDir;
    delete process.env.DATABASE_URL;

    const id = jobIdentity({ provider: "greenhouse", scope: "acme", nativeId: 99 });
    const first = job({
      id,
      title: "Initial",
      salary: "$160k",
      publishedAt: "2026-01-02T00:00:00.000Z",
      status: "interviewing",
      application: { notes: "Recruiter call" },
      applicationDraft: {
        screenshotPath: "shot.png",
        coverLetterPath: "letter.docx",
        tailoredCvPath: "cv.docx",
        resumeAttached: true,
        createdAt: "2026-01-02T00:00:00.000Z",
        missingRequiredFields: [],
      },
      emailSignal: {
        messageId: "mail-2",
        subject: "Next step",
        snippet: "Scheduling panel",
        category: "interview",
        detectedAt: "2026-01-03T00:00:00.000Z",
      },
    });
    const second = job({
      id,
      title: "Refreshed",
      description: "Updated body",
      status: "discovered",
    });

    await Promise.all([saveRun(run("r1"), [first]), saveRun(run("r2"), [second])]);
    const store = await readStore();
    expect(store.jobs).toHaveLength(1);
    expect(store.runs).toHaveLength(2);
    expect(store.jobs[0].id).toBe(id);
    expect(store.jobs[0].title).toBe("Refreshed");
    expect(store.jobs[0].description).toBe("Updated body");
    expect(store.jobs[0].status).toBe("interviewing");
    expect(store.jobs[0].salary).toBe("$160k");
    expect(store.jobs[0].publishedAt).toBe("2026-01-02T00:00:00.000Z");
    expect(store.jobs[0].application).toEqual(first.application);
    expect(store.jobs[0].applicationDraft).toEqual(first.applicationDraft);
    expect(store.jobs[0].emailSignal).toEqual(first.emailSignal);
  });
});
