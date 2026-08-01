import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { PATHS } from "../src/paths.ts";
import { buildPacks } from "../src/packs.ts";
import { byCodePoint } from "../src/text.ts";

const checkOnly = process.argv.includes("--check");

const { files, issues } = buildPacks();
const errors = issues.filter((issue) => issue.level === "error");

for (const issue of issues) {
  console.log(`${issue.level === "error" ? "ERROR" : "warn "}  ${issue.where}: ${issue.message}`);
}

if (errors.length > 0) {
  console.log(`\ngenerate-packs: ${errors.length} error${errors.length === 1 ? "" : "s"}; nothing written`);
  process.exit(1);
}

function existingFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const found: string[] = [];
  for (const name of readdirSync(dir).sort(byCodePoint)) {
    if (name === ".gitkeep") continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) found.push(...existingFiles(full));
    else found.push(relative(PATHS.countryPacks, full));
  }
  return found;
}

if (checkOnly) {
  const onDisk = new Set(existingFiles(PATHS.countryPacks));
  const problems: string[] = [];

  for (const [path, bytes] of [...files].sort((a, b) => byCodePoint(a[0], b[0]))) {
    const full = join(PATHS.countryPacks, path);
    if (!existsSync(full)) {
      problems.push(`missing:   ${path}`);
      continue;
    }
    if (!readFileSync(full).equals(bytes)) problems.push(`stale:     ${path}`);
    onDisk.delete(path);
  }

  for (const orphan of [...onDisk].sort(byCodePoint)) problems.push(`unexpected: ${orphan}`);

  if (problems.length > 0) {
    console.log(problems.join("\n"));
    console.log(
      "\ngenerate-packs --check: committed output does not match a clean generation. Run `npm run generate` and commit the result.",
    );
    process.exit(1);
  }

  console.log(`generate-packs --check: ${files.size} generated file(s) match the committed output`);
  process.exit(0);
}

// Regenerate from empty so a removed country or renamed version leaves nothing behind.
rmSync(PATHS.countryPacks, { recursive: true, force: true });
for (const [path, bytes] of [...files].sort((a, b) => byCodePoint(a[0], b[0]))) {
  const full = join(PATHS.countryPacks, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, bytes);
  console.log(`wrote ${relative(PATHS.generated, full)}`);
}

console.log(`\ngenerate-packs: ${files.size} file(s) written`);
