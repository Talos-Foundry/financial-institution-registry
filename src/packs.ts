import { existsSync, readFileSync } from "node:fs";
import { basename } from "node:path";
import { COUNTRY_CODES, countryDir, loadCountries, loadPolicy, loadPresets } from "./config.ts";
import { sha256Bytes } from "./hash.ts";
import { probeImage } from "./image.ts";
import { toCanonicalJson } from "./json.ts";
import { resolveInRepo } from "./paths.ts";
import { indexById, loadRecords } from "./records.ts";
import { schemaErrors } from "./schema.ts";
import { byCodePoint } from "./text.ts";
import type {
  CountryCode,
  CountryPackV1,
  Issue,
  LoadedRecord,
  PresetConfigEntry,
} from "./types.ts";

export type BuildResult = {
  /** Path relative to generated/country-packs, in canonical bytes. */
  files: Map<string, Buffer>;
  issues: Issue[];
};

/** Strips the country prefix from an institution id to form its brand id. */
function brandIdFor(institutionId: string): string {
  return institutionId.replace(/^(ph|us|gb)-/, "");
}

/**
 * Builds every country pack in memory.
 *
 * Nothing is written here: the caller either commits the bytes or compares them
 * against what is already on disk, which is what makes the "generated output is
 * up to date" check exact rather than approximate.
 */
export type BuildOptions = {
  /** Records to build from instead of reading data/. Used by the test suite. */
  records?: LoadedRecord[];
  /** Presets to build from instead of reading config/. Used by the test suite. */
  presets?: Record<CountryCode, PresetConfigEntry[]>;
};

export function buildPacks(options: BuildOptions = {}): BuildResult {
  const files = new Map<string, Buffer>();
  const issues: Issue[] = [];
  const error = (where: string, message: string) => issues.push({ level: "error", where, message });

  const countries = loadCountries();
  const presets = options.presets ?? loadPresets();
  const policy = loadPolicy();
  const records = options.records ?? loadRecords().records;
  const byId = indexById(records);

  for (const code of COUNTRY_CODES) {
    const meta = countries[code];
    if (!meta) {
      error("config/countries.json", `cannot generate ${code}: no country metadata`);
      continue;
    }

    const dir = countryDir(code);
    const packRoot = `v1/${dir}/${policy.packs.packVersion}`;
    const accountPresets: CountryPackV1["accountPresets"] = [];
    const packAssets = new Map<string, Buffer>();

    for (const entry of presets[code] ?? []) {
      // The editorial backlog never reaches a published pack.
      if (entry.state !== "ready") continue;

      const where = `config/expentree-presets.json (${code}/${entry.slug})`;
      let asset: CountryPackV1["accountPresets"][number]["asset"] = null;
      let brandId: string | null = null;
      let institutionId: string | null = null;

      if (entry.institutionId !== null) {
        const target = byId.get(entry.institutionId);
        if (!target || target.record.status !== "active") {
          error(where, `ready preset does not resolve to an active record`);
          continue;
        }
        institutionId = target.record.id;
        const built = buildAsset(target, error);
        if (built) {
          asset = built.asset;
          brandId = brandIdFor(target.record.id);
          packAssets.set(built.asset.path, built.bytes);
        }
      }

      accountPresets.push({
        slug: entry.slug,
        type: entry.type,
        name: entry.name,
        institutionId,
        brandId,
        fallbackIcon: entry.fallbackIcon,
        asset,
      });
    }

    if (accountPresets.length === 0) {
      error(`config/expentree-presets.json (${code})`, "no ready presets, so the pack would be empty");
      continue;
    }

    const pack: CountryPackV1 = {
      schemaVersion: 1,
      packVersion: policy.packs.packVersion,
      generatedAt: policy.packs.generatedAt,
      countryCode: code,
      locale: meta.locale,
      currency: meta.currency,
      defaultTimezone: meta.defaultTimezone,
      accountPresets,
    };

    for (const message of schemaErrors("country-pack-v1", pack)) {
      error(`${packRoot}/pack.json`, message);
    }

    const packBytes = Buffer.from(toCanonicalJson(pack), "utf8");
    files.set(`${packRoot}/pack.json`, packBytes);
    for (const [path, bytes] of packAssets) files.set(`${packRoot}/${path}`, bytes);

    const checksums = [
      ...[...packAssets].map(([path, bytes]) => [path, sha256Bytes(bytes)] as const),
      ["pack.json", sha256Bytes(packBytes)] as const,
    ].sort((a, b) => byCodePoint(a[0], b[0]));

    files.set(
      `${packRoot}/SHA256SUMS`,
      Buffer.from(checksums.map(([path, hash]) => `${hash}  ${path}`).join("\n") + "\n", "utf8"),
    );

    files.set(
      `v1/${dir}/current.json`,
      Buffer.from(
        toCanonicalJson({
          schemaVersion: 1,
          countryCode: code,
          packVersion: policy.packs.packVersion,
          path: `${packRoot}/pack.json`,
          sha256: sha256Bytes(packBytes),
        }),
        "utf8",
      ),
    );
  }

  return { files, issues };
}

type BuiltAsset = {
  asset: NonNullable<CountryPackV1["accountPresets"][number]["asset"]>;
  bytes: Buffer;
};

/**
 * Turns an approved logo into a pack asset, or returns null so the preset falls
 * back to a generic icon. Every rejection path here is deliberate: an asset only
 * ships when its rights are approved AND the bytes on disk match the reviewed
 * record exactly.
 */
function buildAsset(
  loaded: LoadedRecord,
  error: (where: string, message: string) => void,
): BuiltAsset | null {
  const { logo } = loaded.record;
  if (logo === null) return null;

  // permission_required and generic_only never reach a consumer pack.
  if (logo.rightsStatus !== "approved") return null;

  let sourceFile: string;
  try {
    sourceFile = resolveInRepo(logo.sourcePath);
  } catch {
    error(loaded.relativePath, `logo sourcePath escapes the repository: ${logo.sourcePath}`);
    return null;
  }

  if (basename(logo.outputPath) !== logo.outputPath.replace(/^assets\//, "")) {
    error(loaded.relativePath, `logo outputPath must be a flat name under assets/: ${logo.outputPath}`);
    return null;
  }

  if (!existsSync(sourceFile)) {
    error(loaded.relativePath, `approved logo is missing from disk: ${logo.sourcePath}`);
    return null;
  }

  const bytes = readFileSync(sourceFile);

  if (bytes.byteLength !== logo.byteLength) {
    error(
      loaded.relativePath,
      `logo byteLength is ${logo.byteLength} but the file is ${bytes.byteLength} bytes`,
    );
    return null;
  }

  const digest = sha256Bytes(bytes);
  if (digest !== logo.sha256) {
    error(loaded.relativePath, `logo sha256 mismatch: record says ${logo.sha256}, file is ${digest}`);
    return null;
  }

  let probe;
  try {
    probe = probeImage(bytes);
  } catch (cause) {
    error(loaded.relativePath, `logo rejected: ${cause instanceof Error ? cause.message : String(cause)}`);
    return null;
  }

  if (probe.mimeType !== logo.mimeType) {
    error(loaded.relativePath, `logo is really ${probe.mimeType} but the record declares ${logo.mimeType}`);
    return null;
  }
  if (probe.width !== logo.width || probe.height !== logo.height) {
    error(
      loaded.relativePath,
      `logo is ${probe.width}x${probe.height} but the record declares ${logo.width}x${logo.height}`,
    );
    return null;
  }

  return {
    asset: {
      path: logo.outputPath,
      sha256: digest,
      mimeType: logo.mimeType,
      byteLength: bytes.byteLength,
    },
    bytes,
  };
}
