import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { parse as parseYaml } from "yaml";
import { PATHS, REPO_ROOT } from "./paths.ts";
import { byCodePoint } from "./text.ts";
import type { CountryCode, InstitutionV1, LoadedRecord } from "./types.ts";

export type RecordLoadResult = {
  records: LoadedRecord[];
  parseErrors: Array<{ relativePath: string; message: string }>;
};

/**
 * Loads every institution record under data/. Files are read in sorted order so
 * downstream errors and generated output never depend on directory iteration
 * order.
 */
export function loadRecords(): RecordLoadResult {
  const records: LoadedRecord[] = [];
  const parseErrors: RecordLoadResult["parseErrors"] = [];

  // Scans every directory under data/, not only the declared countries. A
  // record filed under an undeclared country must reach the validator to be
  // reported; skipping the directory would silently ignore it instead.
  if (!existsSync(PATHS.data)) return { records, parseErrors };
  const dirs = readdirSync(PATHS.data, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort(byCodePoint);

  for (const dirName of dirs) {
    const dir = join(PATHS.data, dirName);

    const files = readdirSync(dir)
      .filter((name) => name.endsWith(".yaml") || name.endsWith(".yml"))
      .sort(byCodePoint);

    for (const name of files) {
      const filePath = join(dir, name);
      const relativePath = relative(REPO_ROOT, filePath);
      try {
        const parsed = parseYaml(readFileSync(filePath, "utf8")) as unknown;
        if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
          parseErrors.push({ relativePath, message: "file does not contain a YAML mapping" });
          continue;
        }
        records.push({ filePath, relativePath, record: parsed as InstitutionV1 });
      } catch (error) {
        parseErrors.push({
          relativePath,
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  return { records, parseErrors };
}

export function indexById(records: LoadedRecord[]): Map<string, LoadedRecord> {
  const index = new Map<string, LoadedRecord>();
  for (const loaded of records) {
    if (!index.has(loaded.record.id)) index.set(loaded.record.id, loaded);
  }
  return index;
}

export function recordsForCountry(records: LoadedRecord[], code: CountryCode): LoadedRecord[] {
  return records.filter((loaded) => loaded.record.countryCode === code);
}
