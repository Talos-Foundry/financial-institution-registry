import { existsSync, readFileSync } from "node:fs";
import { basename, dirname } from "node:path";
import {
  COUNTRY_CODE_PATTERN,
  countryCodes,
  countryDir,
  loadAuthorities,
  loadCountries,
  loadPolicy,
  loadPresets,
  unknownPresetCountries,
} from "./config.ts";
import { PATHS, resolveInRepo } from "./paths.ts";
import { indexById, loadRecords } from "./records.ts";
import { schemaErrors } from "./schema.ts";
import { normalizeName } from "./text.ts";
import type { CountryCode, Issue, LoadedRecord, PresetConfigEntry } from "./types.ts";

const FALLBACK_ICON_FOR_TYPE = {
  cash: "cash",
  bank: "bank",
  ewallet: "wallet",
  credit_card: "card",
} as const;

const DAY_MS = 86_400_000;

export type ValidateOptions = {
  /** Injectable clock so freshness checks are testable and reproducible. */
  now?: Date;
  /** Records to check instead of reading data/. Used by the test suite. */
  records?: LoadedRecord[];
  /** Presets to check instead of reading config/. Used by the test suite. */
  presets?: Record<CountryCode, PresetConfigEntry[]>;
};

function parseIsoDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return null;
  // Rejects rollovers such as 2026-02-31, which Date silently accepts.
  if (date.toISOString().slice(0, 10) !== value) return null;
  return date;
}

function daysBetween(from: Date, to: Date): number {
  return Math.floor((to.getTime() - from.getTime()) / DAY_MS);
}

/**
 * Runs every deterministic check the contribution policy promises. Returns
 * issues rather than throwing so a single run reports all problems at once.
 */
export function validateAll(options: ValidateOptions = {}): Issue[] {
  const now = options.now ?? new Date();
  const issues: Issue[] = [];
  const error = (where: string, message: string) => issues.push({ level: "error", where, message });
  const warn = (where: string, message: string) =>
    issues.push({ level: "warning", where, message });

  const countries = loadCountries();
  const authorities = loadAuthorities();
  const presets = options.presets ?? loadPresets();
  const policy = loadPolicy();

  const declared = countryCodes();
  if (declared.length === 0) {
    error("config/countries.json", "no countries are declared");
  }

  for (const code of declared) {
    if (!COUNTRY_CODE_PATTERN.test(code)) {
      error("config/countries.json", `"${code}" is not an uppercase ISO 3166-1 alpha-2 code`);
    }
    const meta = countries[code];
    if (!meta) {
      error("config/countries.json", `missing country metadata for ${code}`);
      continue;
    }
    if (!authorities[code]?.length) {
      error("config/authorities.json", `no authorities declared for ${code}`);
    }
    // A locale that disagrees with its country silently mis-formats every
    // amount and date a consuming app renders for that pack.
    if (!meta.locale.endsWith(`-${code}`)) {
      error("config/countries.json", `${code}: locale "${meta.locale}" does not end in -${code}`);
    }
    if (!/^[A-Z]{3}$/.test(meta.currency.code)) {
      error("config/countries.json", `${code}: currency "${meta.currency.code}" is not ISO 4217`);
    }
    if (!Number.isInteger(meta.currency.minorUnitDigits) || meta.currency.minorUnitDigits < 0 || meta.currency.minorUnitDigits > 4) {
      error("config/countries.json", `${code}: minorUnitDigits must be an integer 0-4`);
    }
    if (!meta.defaultTimezone.includes("/")) {
      error("config/countries.json", `${code}: "${meta.defaultTimezone}" is not an IANA timezone`);
    }
  }

  for (const code of unknownPresetCountries()) {
    error("config/expentree-presets.json", `unknown country code: ${code}`);
  }

  const loaded = options.records ? { records: options.records, parseErrors: [] } : loadRecords();
  const { records, parseErrors } = loaded;
  for (const failure of parseErrors) {
    error(failure.relativePath, `could not parse: ${failure.message}`);
  }

  const schemaValid: LoadedRecord[] = [];
  for (const loaded of records) {
    const errors = schemaErrors("institution-v1", loaded.record);
    if (errors.length > 0) {
      for (const message of errors) error(loaded.relativePath, message);
      continue;
    }
    schemaValid.push(loaded);
  }

  // The schema only checks that a country code is well-formed. Membership of
  // the registry is a config decision, so it is enforced here — this is what
  // replaced the closed enum the schema used to carry.
  const declaredSet = new Set(declared);
  for (const { record, relativePath } of schemaValid) {
    if (!declaredSet.has(record.countryCode)) {
      error(
        relativePath,
        `country ${record.countryCode} is not declared in config/countries.json; add it there before adding records`,
      );
    }
  }

  checkFilePlacement(schemaValid, error);
  checkUniqueness(schemaValid, error);
  checkReferences(schemaValid, authorities, error);
  checkProvenance(schemaValid, policy, now, error, warn);
  checkLogoRecords(schemaValid, error);
  checkNotices(schemaValid, error);
  checkPresets(presets, schemaValid, error, warn);

  return issues;
}

type Report = (where: string, message: string) => void;

function checkFilePlacement(records: LoadedRecord[], error: Report): void {
  for (const { record, relativePath } of records) {
    const expectedDir = `data/${countryDir(record.countryCode)}`;
    const actualDir = dirname(relativePath);
    if (actualDir !== expectedDir) {
      error(relativePath, `record declares ${record.countryCode} but sits in ${actualDir}/`);
    }

    const expectedFile = `${record.id}.yaml`;
    if (basename(relativePath) !== expectedFile) {
      error(relativePath, `file must be named after its id: expected ${expectedFile}`);
    }

    const expectedPrefix = `${countryDir(record.countryCode)}-`;
    if (!record.id.startsWith(expectedPrefix)) {
      error(relativePath, `id must be namespaced by country: expected prefix ${expectedPrefix}`);
    }
  }
}

function checkUniqueness(records: LoadedRecord[], error: Report): void {
  const seenIds = new Map<string, string>();
  for (const { record, relativePath } of records) {
    const previous = seenIds.get(record.id);
    if (previous) {
      error(relativePath, `duplicate institution id "${record.id}" (also in ${previous})`);
    } else {
      seenIds.set(record.id, relativePath);
    }
  }

  for (const code of countryCodes()) {
    const inCountry = records.filter((loaded) => loaded.record.countryCode === code);

    // Display names and aliases share one namespace: an alias that collides
    // with another institution's display name is just as ambiguous to a user.
    const seenNames = new Map<string, string>();
    const claimName = (value: string, label: string, relativePath: string) => {
      const normalized = normalizeName(value);
      if (normalized === "") {
        error(relativePath, `${label} "${value}" normalizes to an empty string`);
        return;
      }
      const previous = seenNames.get(normalized);
      if (previous) {
        error(relativePath, `${label} "${value}" duplicates ${previous} in ${code}`);
        return;
      }
      seenNames.set(normalized, `${label} of ${relativePath}`);
    };

    for (const { record, relativePath } of inCountry) {
      claimName(record.displayName, "displayName", relativePath);
      for (const alias of record.aliases) claimName(alias, "alias", relativePath);
    }

    const seenRegulatorIds = new Map<string, string>();
    for (const { record, relativePath } of inCountry) {
      for (const entry of record.regulatorIds) {
        const key = `${entry.authority}:${normalizeName(entry.id)}`;
        const previous = seenRegulatorIds.get(key);
        if (previous) {
          error(
            relativePath,
            `regulator id ${entry.authority} ${entry.id} is already claimed by ${previous}`,
          );
          continue;
        }
        seenRegulatorIds.set(key, relativePath);
      }
    }
  }
}

function checkReferences(
  records: LoadedRecord[],
  authorities: Record<CountryCode, { code: string; covers: string[]; idPattern?: string }[]>,
  error: Report,
): void {
  const byId = indexById(records);

  for (const { record, relativePath } of records) {
    if (record.status === "merged" && record.successorId === null) {
      error(relativePath, "status is merged but successorId is null");
    }
    if (record.status !== "merged" && record.successorId !== null) {
      error(relativePath, `successorId is only allowed when status is merged (status: ${record.status})`);
    }

    if (record.successorId !== null) {
      if (record.successorId === record.id) {
        error(relativePath, "successorId points at the record itself");
      } else {
        const successor = byId.get(record.successorId);
        if (!successor) {
          error(relativePath, `successorId "${record.successorId}" does not resolve to a record`);
        } else if (successor.record.countryCode !== record.countryCode) {
          error(
            relativePath,
            `successor ${record.successorId} is in ${successor.record.countryCode}, not ${record.countryCode}`,
          );
        }
      }
    }

    const allowed = authorities[record.countryCode] ?? [];
    for (const entry of record.regulatorIds) {
      const authority = allowed.find((candidate) => candidate.code === entry.authority);
      if (!authority) {
        error(
          relativePath,
          `authority "${entry.authority}" is not declared for ${record.countryCode} in config/authorities.json`,
        );
        continue;
      }
      if (!authority.covers.includes(record.institutionType)) {
        error(
          relativePath,
          `authority ${entry.authority} does not cover institutionType ${record.institutionType}`,
        );
      }
      if (authority.idPattern && !new RegExp(authority.idPattern).test(entry.id)) {
        error(
          relativePath,
          `regulator id "${entry.id}" does not match the ${entry.authority} format ${authority.idPattern}`,
        );
      }
    }
  }

  detectSuccessorCycles(records, error);
}

function detectSuccessorCycles(records: LoadedRecord[], error: Report): void {
  const byId = indexById(records);
  for (const { record, relativePath } of records) {
    const seen = new Set<string>([record.id]);
    let current = record.successorId;
    while (current !== null) {
      if (seen.has(current)) {
        error(relativePath, `successor chain loops back through "${current}"`);
        break;
      }
      seen.add(current);
      current = byId.get(current)?.record.successorId ?? null;
    }
  }
}

function checkProvenance(
  records: LoadedRecord[],
  policy: ReturnType<typeof loadPolicy>,
  now: Date,
  error: Report,
  warn: Report,
): void {
  for (const { record, relativePath } of records) {
    if (record.status === "active" && record.sourceUrls.length === 0) {
      error(relativePath, "active records need at least one authoritative source URL");
    }

    const verifiedAt = parseIsoDate(record.lastVerifiedAt);
    if (!verifiedAt) {
      error(relativePath, `lastVerifiedAt "${record.lastVerifiedAt}" is not a real calendar date`);
      continue;
    }

    const age = daysBetween(verifiedAt, now);
    if (age < 0) {
      error(relativePath, `lastVerifiedAt ${record.lastVerifiedAt} is in the future`);
      continue;
    }
    if (record.status !== "active") continue;

    if (age > policy.freshness.hardFailDays) {
      error(
        relativePath,
        `last verified ${age} days ago, over the ${policy.freshness.hardFailDays}-day limit`,
      );
    } else if (age > policy.freshness.advisoryWarnDays) {
      warn(
        relativePath,
        `last verified ${age} days ago; re-verify before it passes ${policy.freshness.hardFailDays} days`,
      );
    }
  }
}

function checkLogoRecords(records: LoadedRecord[], error: Report): void {
  for (const code of countryCodes()) {
    const seenOutputPaths = new Map<string, string>();
    for (const { record, relativePath } of records) {
      if (record.countryCode !== code || record.logo === null) continue;
      const previous = seenOutputPaths.get(record.logo.outputPath);
      if (previous) {
        error(relativePath, `logo outputPath "${record.logo.outputPath}" collides with ${previous}`);
        continue;
      }
      seenOutputPaths.set(record.logo.outputPath, relativePath);
    }
  }

  for (const { record, relativePath } of records) {
    if (record.logo === null) continue;
    const expectedPrefix = `assets/source/${countryDir(record.countryCode)}/`;
    if (!record.logo.sourcePath.startsWith(expectedPrefix)) {
      error(relativePath, `logo sourcePath must sit under ${expectedPrefix}`);
    }
    try {
      if (!existsSync(resolveInRepo(record.logo.sourcePath))) {
        error(relativePath, `logo sourcePath does not exist: ${record.logo.sourcePath}`);
      }
    } catch {
      error(relativePath, `logo sourcePath escapes the repository: ${record.logo.sourcePath}`);
    }
  }
}

function checkNotices(records: LoadedRecord[], error: Report): void {
  const approved = records.filter(
    (loaded) => loaded.record.logo?.rightsStatus === "approved",
  );
  if (approved.length === 0) return;

  if (!existsSync(PATHS.thirdPartyNotices)) {
    error("THIRD_PARTY_NOTICES.md", "file is missing but approved brand assets are present");
    return;
  }

  const notices = readFileSync(PATHS.thirdPartyNotices, "utf8");
  for (const { record, relativePath } of approved) {
    if (!notices.includes(`<!-- notice:${record.id} -->`)) {
      error(
        relativePath,
        `approved asset has no attribution entry; add "<!-- notice:${record.id} -->" to THIRD_PARTY_NOTICES.md`,
      );
    }
  }
}

function checkPresets(
  presets: Record<CountryCode, PresetConfigEntry[]>,
  records: LoadedRecord[],
  error: Report,
  warn: Report,
): void {
  const byId = indexById(records);
  const where = "config/expentree-presets.json";

  for (const code of countryCodes()) {
    const entries = presets[code] ?? [];
    if (entries.length === 0) {
      error(where, `${code} has no presets; every pack needs at least one`);
    }

    const seenSlugs = new Set<string>();
    const seenNames = new Map<string, string>();

    for (const entry of entries) {
      const label = `${code}/${entry.slug}`;

      if (seenSlugs.has(entry.slug)) error(where, `duplicate preset slug ${label}`);
      seenSlugs.add(entry.slug);

      const normalized = normalizeName(entry.name);
      const previousName = seenNames.get(normalized);
      if (previousName) {
        error(where, `preset name "${entry.name}" (${label}) duplicates ${previousName}`);
      } else {
        seenNames.set(normalized, label);
      }

      const expectedIcon = FALLBACK_ICON_FOR_TYPE[entry.type];
      if (entry.fallbackIcon !== expectedIcon) {
        error(where, `${label} is type ${entry.type} so fallbackIcon must be ${expectedIcon}`);
      }

      if (entry.generic && entry.institutionId !== null) {
        error(where, `${label} is generic and must not reference an institution`);
      }
      if (!entry.generic && entry.institutionId === null) {
        error(where, `${label} is not generic and must reference an institution`);
      }

      if (entry.state !== "ready" && entry.state !== "pending_verification") {
        error(where, `${label} has unknown state "${entry.state}"`);
        continue;
      }

      if (entry.institutionId === null) continue;

      const target = byId.get(entry.institutionId);

      if (entry.state === "ready") {
        if (!target) {
          error(where, `${label} is ready but "${entry.institutionId}" does not resolve to a record`);
          continue;
        }
        if (target.record.countryCode !== code) {
          error(
            where,
            `${label} references ${entry.institutionId}, which belongs to ${target.record.countryCode}`,
          );
        }
        if (target.record.status !== "active") {
          error(
            where,
            `${label} is ready but ${entry.institutionId} has status ${target.record.status}`,
          );
        }
        continue;
      }

      // Pending entries are the editorial backlog. Their institution simply may
      // not exist yet, so a missing record is not an error here.
      if (target && target.record.status === "active") {
        warn(
          where,
          `${label} is still pending but ${entry.institutionId} is verified and active; promote it to "ready" to ship it`,
        );
      }
    }
  }
}

export function formatIssues(issues: Issue[]): string {
  return issues
    .map((issue) => `${issue.level === "error" ? "ERROR" : "warn "}  ${issue.where}: ${issue.message}`)
    .join("\n");
}
