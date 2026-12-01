import { afterEach, beforeEach, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readStore, saveRun, updateJob } from "./store";
import type { DiscoveredJob, RunRecord } from "./types";

const previousDatabaseUrl = process.env.DATABASE_URL;
const previousDataDir = process.env.JOBPILOT_DATA_DIR;
let testDir: string;

beforeEach(async () => {
  testDir = await mkdtemp(join(tmpdir(), "jobpilot-store-test-"));
  delete process.env.DATABASE_URL;
  process.env.JOBPILOT_DATA_DIR = testDir;
});

afterEach(async () => {
  if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = previousDatabaseUrl;
  if (previousDataDir === undefined) delete process.env.JOBPILOT_DATA_DIR;
  else process.env.JOBPILOT_DATA_DIR = previousDataDir;
  await rm(testDir, { recursive: true, force: true });
});

it("keeps a reviewed job when the next run sees it again", async () => {
  const job: DiscoveredJob = {
    id: "job-1",
    source: "RSS",
    company: "Acme",
    title: "Engineer",
    location: "Remote",
    url: "https://example.test/job-1",
    description: "A role",
    dateFound: "2026-12-01T00:00:00.000Z",
    fitScore: 80,
    matchedSkills: [],
    missingSkills: [],
    excluded: false,
    status: "shortlisted",
  };
  const run: RunRecord = {
    id: "run-1",
    startedAt: job.dateFound,
    completedAt: job.dateFound,
    status: "success",
    discovered: 1,
    matched: 1,
    skipped: 0,
    errors: [],
  };
  await saveRun(run, [job]);
  await updateJob(job.id, { status: "applied", application: { notes: "Sent manually" } });
  await saveRun({ ...run, id: "run-2" }, [{ ...job, status: "shortlisted" }]);
  const store = await readStore();
  expect(store.jobs).toHaveLength(1);
  expect(store.jobs[0].status).toBe("applied");
  expect(store.jobs[0].application?.notes).toBe("Sent manually");
  expect(store.runs).toHaveLength(2);
});
