import { readFileSync, writeFileSync } from "node:fs";

/**
 * Canonical JSON form for everything this repository emits: two-space indent,
 * LF endings, one trailing newline. Key order is the construction order of the
 * object, so generators build their objects in the schema's field order.
 */
export function toCanonicalJson(value: unknown): string {
  return JSON.stringify(value, null, 2) + "\n";
}

export function readJsonFile<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

export function writeCanonicalJson(path: string, value: unknown): void {
  writeFileSync(path, toCanonicalJson(value), "utf8");
}
