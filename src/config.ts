import { join } from "node:path";
import { readJsonFile } from "./json.ts";
import { PATHS } from "./paths.ts";
import { byCodePoint } from "./text.ts";
import type {
  Authority,
  CountryCode,
  CountryMeta,
  Policy,
  PresetConfigEntry,
} from "./types.ts";

/**
 * Every country this registry covers, read from config/countries.json and
 * sorted so generated output never depends on key order in the file.
 *
 * Adding a country is a change to that file plus its authorities, presets, and
 * records — no code change.
 */
export function countryCodes(): CountryCode[] {
  return Object.keys(loadCountries()).sort(byCodePoint);
}

/** ISO 3166-1 alpha-2, which is what a country code must look like. */
export const COUNTRY_CODE_PATTERN = /^[A-Z]{2}$/;

/** Directory name under data/ for a country code. */
export function countryDir(code: CountryCode): string {
  return code.toLowerCase();
}

export function loadCountries(): Record<CountryCode, CountryMeta> {
  const raw = readJsonFile<{ countries: Record<string, CountryMeta> }>(
    join(PATHS.config, "countries.json"),
  );
  return raw.countries as Record<CountryCode, CountryMeta>;
}

export function loadAuthorities(): Record<CountryCode, Authority[]> {
  const raw = readJsonFile<{ authorities: Record<string, Authority[]> }>(
    join(PATHS.config, "authorities.json"),
  );
  return raw.authorities as Record<CountryCode, Authority[]>;
}

export function loadPresets(): Record<CountryCode, PresetConfigEntry[]> {
  const raw = readJsonFile<{
    countries: Record<string, { presets: PresetConfigEntry[] }>;
  }>(join(PATHS.config, "expentree-presets.json"));

  const result: Record<CountryCode, PresetConfigEntry[]> = {};
  for (const code of countryCodes()) {
    result[code] = raw.countries[code]?.presets ?? [];
  }
  return result;
}

export function loadPolicy(): Policy {
  return readJsonFile<Policy>(join(PATHS.config, "policy.json"));
}

/** Country codes present in the presets config but not declared in countries.json. */
export function unknownPresetCountries(): string[] {
  const raw = readJsonFile<{ countries: Record<string, unknown> }>(
    join(PATHS.config, "expentree-presets.json"),
  );
  const known = new Set<string>(countryCodes());
  return Object.keys(raw.countries).filter((code) => !known.has(code));
}
