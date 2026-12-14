import { createHash } from "node:crypto";

export type JobIdentityInput = {
  provider: string;
  scope: string;
  nativeId?: string | number | null;
  url?: string | null;
};

/**
 * Derive a deterministic, fixed-length primary key from stable source identity.
 * Never hashes mutable fields (title, company, location, description).
 */
export function jobIdentity({ provider, scope, nativeId, url }: JobIdentityInput): string {
  // Normalize namespace fields so casing/whitespace drift never splits one employer board.
  const p = provider.trim().toLowerCase();
  const s = scope.trim().toLowerCase();
  if (!p) throw new Error("provider must not be blank");
  if (!s) throw new Error("scope must not be blank");

  // Preserve string or numeric native IDs verbatim (trimmed only) before falling back to URL.
  const id = nativeId == null ? "" : String(nativeId).trim();
  let key: ["native", string] | ["url", string];
  if (id) {
    key = ["native", id];
  } else {
    // Keep the exact HTTP(S) URL: stripping query params or rewriting hosts can merge distinct jobs.
    const raw = typeof url === "string" ? url.trim() : "";
    if (!raw) throw new Error("requires nativeId or HTTP(S) url");
    let parsed: URL;
    try {
      parsed = new URL(raw);
    } catch {
      throw new Error("url must be absolute HTTP(S)");
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:")
      throw new Error("url must be absolute HTTP(S)");
    key = ["url", raw];
  }

  // JSON-tuple encoding prevents delimiter-collision ambiguity; SHA-256 bounds DB key length.
  return `job-${createHash("sha256")
    .update(JSON.stringify([p, s, ...key]))
    .digest("hex")}`;
}
