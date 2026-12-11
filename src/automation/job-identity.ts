import { createHash } from "node:crypto";

export type JobIdentityInput = {
  provider: string;
  scope: string;
  nativeId?: string | number | null;
  url?: string | null;
};

/** Build an opaque, unambiguous database key from stable source identity. */
export function jobIdentity({ provider, scope, nativeId, url }: JobIdentityInput): string {
  const normalizedProvider = provider.trim().toLowerCase();
  const normalizedScope = scope.trim().toLowerCase();
  if (!normalizedProvider) throw new Error("Job identity provider must not be blank");
  if (!normalizedScope) throw new Error("Job identity scope must not be blank");

  const id = nativeId == null ? "" : String(nativeId).trim();
  let sourceIdentity: ["native", string] | ["url", string];
  if (id) {
    sourceIdentity = ["native", id];
  } else {
    const fallback = typeof url === "string" ? url.trim() : "";
    if (!fallback) throw new Error("Job identity requires a native ID or HTTP(S) URL");
    let parsed: URL;
    try {
      parsed = new URL(fallback);
    } catch {
      throw new Error("Job identity fallback URL must be absolute HTTP(S)");
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:")
      throw new Error("Job identity fallback URL must be absolute HTTP(S)");
    // Keep the original URL string: path/query differences may identify distinct postings.
    sourceIdentity = ["url", fallback];
  }

  const encoded = JSON.stringify([normalizedProvider, normalizedScope, ...sourceIdentity]);
  return `job-${createHash("sha256").update(encoded).digest("hex")}`;
}
