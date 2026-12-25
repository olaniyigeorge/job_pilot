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
  it("keeps a repost with a new native ID separate even at the same URL", async () => {
    await useTempStore();
    const board = { provider: "greenhouse", scope: "acme", url: "https://acme.test/jobs/1" };
    const id = jobIdentity({ ...board, nativeId: 0 });
    expect(id).toBe(jobIdentity({ ...board, nativeId: "0", url: "https://acme.test/moved" }));
    const repost = jobIdentity({ ...board, nativeId: 1 });
    await saveRun(makeRun("r1"), [richJob(id)]);
    await saveRun(makeRun("r2"), [makeJob({ id: repost })]);

    const { jobs } = await readStore();
    expect(jobs).toHaveLength(2);
    expect(jobs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id, status: "applied" }),
        expect.objectContaining({ id: repost, status: "discovered" }),
      ]),
    );
  });

  // Proves repeat writes update in place and preserve omitted optional fields + workflow state.
  it("dedupes repeat writes and preserves omitted and workflow fields", async () => {
    await useTempStore();
    const id = jobIdentity({ provider: "Greenhouse", scope: "Acme", nativeId: 42 });
    const same = jobIdentity({ provider: "greenhouse", scope: "acme", nativeId: "42" });
    const first = richJob(id);

    await saveRun(makeRun("r1"), [first]);
    await saveRun(makeRun("r2"), [
      makeJob({
        id: same,
        title: "New",
        description: "Updated",
        status: "discovered",
        salary: undefined,
        application: { notes: "Incoming" },
      }),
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
