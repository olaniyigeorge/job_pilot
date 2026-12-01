import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { z } from "zod";
import { getDb } from "../db/client";

export const profileInputSchema = z.object({
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  headline: z.string().optional(),
  summary: z.string().optional(),
  yearsOfExperience: z.number().int().optional(),
});
export const profileUpdateSchema = profileInputSchema.partial();
export type ProfileInput = z.infer<typeof profileInputSchema>;
type StoredProfile = ProfileInput & { id: number; createdAt: string; updatedAt: string };

export class ProfileConflictError extends Error {
  constructor() {
    super("Profile already exists — use PATCH to update it");
    this.name = "ProfileConflictError";
  }
}
export class ProfileNotFoundError extends Error {
  constructor(message = "Profile not set up yet") {
    super(message);
    this.name = "ProfileNotFoundError";
  }
}

const localPath = () => resolve(process.env.JOBPILOT_DATA_DIR?.trim() || "data", "profile.json");
async function readLocal(): Promise<StoredProfile | null> {
  try {
    return JSON.parse(await readFile(localPath(), "utf8")) as StoredProfile;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}
async function writeLocal(profile: StoredProfile): Promise<void> {
  const path = localPath();
  await mkdir(dirname(path), { recursive: true });
  const temp = `${path}.${process.pid}.tmp`;
  await writeFile(temp, JSON.stringify(profile, null, 2), { mode: 0o600 });
  await rename(temp, path);
}

export async function getProfile(): Promise<StoredProfile | null> {
  if (!process.env.DATABASE_URL) return readLocal();
  const row = await getDb().profile.findUnique({ where: { id: 1 } });
  return row
    ? {
        id: row.id,
        firstName: row.firstName,
        lastName: row.lastName,
        ...(row.headline !== null ? { headline: row.headline } : {}),
        ...(row.summary !== null ? { summary: row.summary } : {}),
        ...(row.yearsOfExperience !== null ? { yearsOfExperience: row.yearsOfExperience } : {}),
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      }
    : null;
}

export async function createProfile(input: ProfileInput): Promise<StoredProfile> {
  if (!process.env.DATABASE_URL) {
    if (await readLocal()) throw new ProfileConflictError();
    const now = new Date().toISOString();
    const profile = { ...input, id: 1, createdAt: now, updatedAt: now };
    await writeLocal(profile);
    return profile;
  }
  try {
    await getDb().profile.create({ data: { id: 1, ...input } });
    return (await getProfile())!;
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002")
      throw new ProfileConflictError();
    throw error;
  }
}

export async function updateProfile(input: Partial<ProfileInput>): Promise<StoredProfile> {
  if (!process.env.DATABASE_URL) {
    const current = await readLocal();
    if (!current) throw new ProfileNotFoundError("Profile not set up yet — POST first");
    const profile = { ...current, ...input, updatedAt: new Date().toISOString() };
    await writeLocal(profile);
    return profile;
  }
  try {
    await getDb().profile.update({ where: { id: 1 }, data: input });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2025")
      throw new ProfileNotFoundError("Profile not set up yet — POST first");
    throw error;
  }
  return (await getProfile())!;
}
