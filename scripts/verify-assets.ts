import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { loadPolicy } from "../src/config.ts";
import { sha256Bytes } from "../src/hash.ts";
import { probeImage } from "../src/image.ts";
import { PATHS, REPO_ROOT } from "../src/paths.ts";
import { loadRecords } from "../src/records.ts";
import { byCodePoint } from "../src/text.ts";
import type { Issue } from "../src/types.ts";

const policy = loadPolicy();
const issues: Issue[] = [];
const error = (where: string, message: string) => issues.push({ level: "error", where, message });
const warn = (where: string, message: string) => issues.push({ level: "warning", where, message });

const IMAGE_FILE = /\.(png|webp|jpg|jpeg)$/i;

/** Collects image files. Sidecar metadata such as manifest.json is not an asset. */
function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const found: string[] = [];
  for (const name of readdirSync(dir).sort(byCodePoint)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) found.push(...walk(full));
    else if (IMAGE_FILE.test(name)) found.push(full);
    else if (name !== ".gitkeep" && name !== "manifest.json") {
      error(relative(REPO_ROOT, full), "unexpected non-image file under assets/");
    }
  }
  return found;
}

const assetFiles = [...walk(PATHS.assetsSource), ...walk(PATHS.assetsGeneric)];

for (const file of assetFiles) {
  const where = relative(REPO_ROOT, file);
  const bytes = readFileSync(file);

  if (bytes.byteLength > policy.assets.maxByteLength) {
    error(where, `${bytes.byteLength} bytes exceeds the ${policy.assets.maxByteLength}-byte limit`);
    continue;
  }

  let probe;
  try {
    probe = probeImage(bytes);
  } catch (cause) {
    error(where, cause instanceof Error ? cause.message : String(cause));
    continue;
  }

  if (!policy.assets.allowedMimeTypes.includes(probe.mimeType)) {
    error(where, `${probe.mimeType} is not an allowed MIME type`);
  }

  const largest = Math.max(probe.width, probe.height);
  const smallest = Math.min(probe.width, probe.height);
  if (largest > policy.assets.maxDimension) {
    error(where, `${probe.width}x${probe.height} exceeds the ${policy.assets.maxDimension}px limit`);
  }
  if (smallest < policy.assets.minDimension) {
    error(where, `${probe.width}x${probe.height} is below the ${policy.assets.minDimension}px minimum`);
  }
}

// Every reviewed source asset must be claimed by a record, and every record's
// declared bytes must match what is actually committed.
const { records } = loadRecords();
const referenced = new Set<string>();

for (const { record, relativePath } of records) {
  const { logo } = record;
  if (!logo) continue;
  referenced.add(logo.sourcePath);

  const file = join(REPO_ROOT, logo.sourcePath);
  if (!existsSync(file)) {
    error(relativePath, `logo sourcePath does not exist: ${logo.sourcePath}`);
    continue;
  }

  const bytes = readFileSync(file);
  if (bytes.byteLength !== logo.byteLength) {
    error(relativePath, `declared byteLength ${logo.byteLength}, actual ${bytes.byteLength}`);
  }
  const digest = sha256Bytes(bytes);
  if (digest !== logo.sha256) {
    error(relativePath, `declared sha256 ${logo.sha256}, actual ${digest}`);
  }

  try {
    const probe = probeImage(bytes);
    if (probe.mimeType !== logo.mimeType) {
      error(relativePath, `declared ${logo.mimeType}, actual ${probe.mimeType}`);
    }
    if (probe.width !== logo.width || probe.height !== logo.height) {
      error(
        relativePath,
        `declared ${logo.width}x${logo.height}, actual ${probe.width}x${probe.height}`,
      );
    }
  } catch (cause) {
    error(relativePath, cause instanceof Error ? cause.message : String(cause));
  }
}

for (const file of walk(PATHS.assetsSource)) {
  const rel = relative(REPO_ROOT, file);
  if (!referenced.has(rel)) {
    warn(rel, "source asset is not referenced by any record");
  }
}

// The generic icons ship with consuming apps, so their manifest has to describe
// the bytes actually committed here.
const genericManifestPath = join(PATHS.assetsGeneric, "manifest.json");
if (!existsSync(genericManifestPath)) {
  error("assets/generic/manifest.json", "missing; run `npm run generate:icons`");
} else {
  const manifest = JSON.parse(readFileSync(genericManifestPath, "utf8")) as {
    icons: Array<{ name: string; path: string; sha256: string; byteLength: number }>;
  };
  for (const icon of manifest.icons) {
    const file = join(REPO_ROOT, icon.path);
    if (!existsSync(file)) {
      error("assets/generic/manifest.json", `${icon.path} is listed but missing`);
      continue;
    }
    const bytes = readFileSync(file);
    if (sha256Bytes(bytes) !== icon.sha256 || bytes.byteLength !== icon.byteLength) {
      error("assets/generic/manifest.json", `${icon.path} does not match its manifest entry`);
    }
  }
}

const errors = issues.filter((issue) => issue.level === "error");
for (const issue of issues) {
  console.log(`${issue.level === "error" ? "ERROR" : "warn "}  ${issue.where}: ${issue.message}`);
}
console.log(
  `\nverify-assets: checked ${assetFiles.length} file${assetFiles.length === 1 ? "" : "s"}, ` +
    `${errors.length} error${errors.length === 1 ? "" : "s"}`,
);

process.exitCode = errors.length > 0 ? 1 : 0;
