import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { loadPolicy } from "../src/config.ts";
import { sha256File } from "../src/hash.ts";
import { PATHS, REPO_ROOT } from "../src/paths.ts";
import { buildPacks } from "../src/packs.ts";
import { byCodePoint } from "../src/text.ts";

/**
 * Stages the release bundle and proves it matches a clean generation.
 *
 * This script deliberately performs no network calls. Upload credentials and
 * the Supabase target are still undecided (see docs/decisions.md), and a script
 * that could publish would be the wrong place to discover that. It produces the
 * exact bytes a publisher should upload, plus the checksums to verify them.
 */
const policy = loadPolicy();
const releaseDir = join(REPO_ROOT, "release");
const stageDir = join(releaseDir, `country-packs-v${policy.packs.packVersion}`);

const { files, issues } = buildPacks();
const errors = issues.filter((issue) => issue.level === "error");
if (errors.length > 0) {
  for (const issue of errors) console.log(`ERROR  ${issue.where}: ${issue.message}`);
  console.log("\npublish-release: generation failed; nothing staged");
  process.exit(1);
}

// The bundle is built from the committed tree, then proven identical to a clean
// generation. If those ever diverge, the release is not reproducible.
const mismatches: string[] = [];
for (const [path, bytes] of files) {
  const committed = join(PATHS.countryPacks, path);
  if (!existsSync(committed)) {
    mismatches.push(`missing from generated/: ${path}`);
    continue;
  }
  if (!readFileSync(committed).equals(bytes)) mismatches.push(`differs from generated/: ${path}`);
}
if (mismatches.length > 0) {
  console.log(mismatches.join("\n"));
  console.log("\npublish-release: run `npm run generate` and commit before releasing");
  process.exit(1);
}

rmSync(releaseDir, { recursive: true, force: true });
mkdirSync(stageDir, { recursive: true });

for (const path of [...files.keys()].sort(byCodePoint)) {
  const destination = join(stageDir, path);
  mkdirSync(dirname(destination), { recursive: true });
  copyFileSync(join(PATHS.countryPacks, path), destination);
}

for (const name of ["THIRD_PARTY_NOTICES.md", "LICENSE"]) {
  copyFileSync(join(REPO_ROOT, name), join(stageDir, name));
}

function walk(dir: string): string[] {
  const found: string[] = [];
  for (const name of readdirSync(dir).sort(byCodePoint)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) found.push(...walk(full));
    else found.push(full);
  }
  return found;
}

const staged = walk(stageDir);
const sums = staged
  .map((file) => `${sha256File(file)}  ${relative(stageDir, file)}`)
  .sort(byCodePoint);

writeFileSync(join(releaseDir, "SHA256SUMS"), sums.join("\n") + "\n", "utf8");

console.log(`publish-release: staged ${staged.length} file(s) in release/`);
console.log(`  version:   ${policy.packs.packVersion}`);
console.log(`  generated: ${policy.packs.generatedAt}`);
console.log(`  checksums: release/SHA256SUMS`);
console.log("\nNext steps (manual, credentials are not stored in this repository):");
console.log(`  1. gh release create v${policy.packs.packVersion} release/SHA256SUMS -t v${policy.packs.packVersion}`);
console.log(`  2. upload ${relative(REPO_ROOT, stageDir)}/v1/<country>/${policy.packs.packVersion}/ to`);
console.log(`     country-packs/v1/<country>/${policy.packs.packVersion}/ in Supabase Storage`);
console.log("  3. verify the uploaded checksums against release/SHA256SUMS");
console.log("  4. only then overwrite country-packs/v1/<country>/current.json");
