import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const PATHS = {
  config: join(REPO_ROOT, "config"),
  data: join(REPO_ROOT, "data"),
  schemas: join(REPO_ROOT, "schemas"),
  assets: join(REPO_ROOT, "assets"),
  assetsSource: join(REPO_ROOT, "assets", "source"),
  assetsGeneric: join(REPO_ROOT, "assets", "generic"),
  generated: join(REPO_ROOT, "generated"),
  countryPacks: join(REPO_ROOT, "generated", "country-packs"),
  thirdPartyNotices: join(REPO_ROOT, "THIRD_PARTY_NOTICES.md"),
} as const;

/**
 * Resolves a repository-relative path and refuses anything that escapes the
 * repository. Every path that arrives from a data record goes through here.
 */
export function resolveInRepo(relativePath: string): string {
  const resolved = resolve(REPO_ROOT, relativePath);
  if (resolved !== REPO_ROOT && !resolved.startsWith(REPO_ROOT + "/")) {
    throw new Error(`path escapes the repository: ${relativePath}`);
  }
  return resolved;
}
