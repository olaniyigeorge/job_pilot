import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import type { DiscoveredJob, JobStore, RunRecord } from "./types";
import {
  getPostgresJob,
  listPostgresJobs,
  readPostgresStore,
  savePostgresRun,
  updatePostgresJob,
} from "./postgres-store";

const storePath = () => resolve(process.env.JOBPILOT_DATA_DIR?.trim() || "data", "jobpilot.json");

export async function readStore(): Promise<JobStore> {
  if (process.env.DATABASE_URL) {
    return readPostgresStore();
  }
  try {
    const parsed: unknown = JSON.parse(await readFile(storePath(), "utf8"));
    if (typeof parsed === "object" && parsed !== null && "jobs" in parsed && "runs" in parsed) {
      return parsed as JobStore;
    }
    throw new Error("Stored JobPilot data has an invalid shape");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { jobs: [], runs: [] };
    throw error;
  }
}

export async function listJobs(
  status?: string | null,
  since?: string | null,
): Promise<DiscoveredJob[]> {
  if (process.env.DATABASE_URL) return listPostgresJobs(status, since);
  return (await readStore()).jobs.filter(
    (job) => (!status || job.status === status) && (!since || job.dateFound >= since),
  );
}

export async function getJob(id: string): Promise<DiscoveredJob | null> {
  if (process.env.DATABASE_URL) return getPostgresJob(id);
  return (await readStore()).jobs.find((job) => job.id === id) ?? null;
}

export async function writeStore(store: JobStore): Promise<void> {
  if (process.env.DATABASE_URL) {
    throw new Error("writeStore is only supported for the local JSON store");
  }
  const path = storePath();
  await mkdir(dirname(path), { recursive: true });
  const temp = `${path}.${process.pid}.tmp`;
  await writeFile(temp, `${JSON.stringify(store, null, 2)}\n`, { mode: 0o600 });
  await rename(temp, path);
}

export async function saveRun(run: RunRecord, jobs: DiscoveredJob[]): Promise<void> {
  if (process.env.DATABASE_URL) {
    return savePostgresRun(run, jobs);
  }
  const store = await readStore();
  const known = new Set(store.jobs.map((job) => job.id));
  store.jobs.push(...jobs.filter((job) => !known.has(job.id)));
  store.runs.push(run);
  store.runs = store.runs.slice(-500);
  await writeStore(store);
}

export async function updateJob(
  id: string,
  update: Partial<
    Pick<DiscoveredJob, "status" | "applicationDraft" | "application" | "emailSignal">
  >,
): Promise<DiscoveredJob | null> {
  if (process.env.DATABASE_URL) {
    return updatePostgresJob(id, update);
  }
  const store = await readStore();
  const job = store.jobs.find((item) => item.id === id);
  if (!job) return null;
  Object.assign(job, update);
  await writeStore(store);
  return job;
}
