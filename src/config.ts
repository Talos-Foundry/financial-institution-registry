import { join } from "node:path";
import { readJsonFile } from "./json.ts";
import { PATHS } from "./paths.ts";
import type {
  Authority,
  CountryCode,
  CountryMeta,
  Policy,
  PresetConfigEntry,
} from "./types.ts";

export const COUNTRY_CODES: readonly CountryCode[] = ["PH", "US", "GB"] as const;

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

  const result = {} as Record<CountryCode, PresetConfigEntry[]>;
  for (const code of COUNTRY_CODES) {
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
  const known = new Set<string>(COUNTRY_CODES);
  return Object.keys(raw.countries).filter((code) => !known.has(code));
}
