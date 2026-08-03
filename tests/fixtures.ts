import { countryCodes } from "../src/config.ts";
import type {
  CountryCode,
  InstitutionV1,
  Issue,
  LoadedRecord,
  PresetConfigEntry,
} from "../src/types.ts";

/** A record that passes every rule, so each test can break exactly one thing. */
export function makeRecord(overrides: Partial<InstitutionV1> = {}): InstitutionV1 {
  return {
    schemaVersion: 1,
    id: "ph-example-bank",
    countryCode: "PH",
    institutionType: "bank",
    legalName: "Example Bank Corporation",
    displayName: "Example Bank",
    aliases: [],
    regulatorIds: [],
    website: "https://example.com",
    status: "active",
    successorId: null,
    logo: null,
    sourceUrls: ["https://www.bsp.gov.ph/SitePages/FinancialStability/DirBanksFIList.aspx"],
    lastVerifiedAt: "2026-07-01",
    ...overrides,
  };
}

export function loaded(record: InstitutionV1): LoadedRecord {
  const dir = record.countryCode.toLowerCase();
  return {
    record,
    filePath: `/repo/data/${dir}/${record.id}.yaml`,
    relativePath: `data/${dir}/${record.id}.yaml`,
  };
}

const cashPreset = (): PresetConfigEntry => ({
  slug: "cash",
  type: "cash",
  name: "Cash",
  institutionId: null,
  fallbackIcon: "cash",
  generic: true,
  state: "ready",
});

/**
 * Smallest preset config that satisfies "every country needs a pack".
 *
 * Derived from the declared countries rather than a hardcoded three, so adding
 * a country to config never breaks the test suite — the same property the
 * source code has.
 */
export function minimalPresets(
  overrides: Partial<Record<CountryCode, PresetConfigEntry[]>> = {},
): Record<CountryCode, PresetConfigEntry[]> {
  const result: Record<CountryCode, PresetConfigEntry[]> = {};
  for (const code of countryCodes()) {
    result[code] = overrides[code] ?? [cashPreset()];
  }
  return result;
}

/** Fixed clock so freshness assertions never drift with the calendar. */
export const NOW = new Date("2026-08-01T00:00:00.000Z");

export const errorsOf = (issues: Issue[]): string[] =>
  issues.filter((issue) => issue.level === "error").map((issue) => issue.message);

export const warningsOf = (issues: Issue[]): string[] =>
  issues.filter((issue) => issue.level === "warning").map((issue) => issue.message);

export const hasError = (issues: Issue[], fragment: string): boolean =>
  errorsOf(issues).some((message) => message.includes(fragment));
