import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { countryCodes, loadAuthorities, loadCountries, loadPolicy, loadPresets } from "../src/config.ts";
import { buildPacks } from "../src/packs.ts";
import { PATHS } from "../src/paths.ts";
import { validateAll } from "../src/validate.ts";

/**
 * Guards the repository as committed, rather than any particular rule. If these
 * fail, main is in a state that must never be released.
 */
describe("the committed repository", () => {
  it("has no validation errors", () => {
    const errors = validateAll().filter((issue) => issue.level === "error");
    expect(errors).toEqual([]);
  });

  it("generates output identical to what is committed", () => {
    const { files, issues } = buildPacks();
    expect(issues.filter((issue) => issue.level === "error")).toEqual([]);

    for (const [path, bytes] of files) {
      const committed = join(PATHS.countryPacks, path);
      expect(existsSync(committed), `${path} is not committed`).toBe(true);
      expect(readFileSync(committed).equals(bytes), `${path} is stale`).toBe(true);
    }
  });

  it("declares metadata and at least one authority for every country", () => {
    const countries = loadCountries();
    const authorities = loadAuthorities();
    for (const code of countryCodes()) {
      expect(countries[code], `missing country metadata for ${code}`).toBeDefined();
      expect(authorities[code]?.length ?? 0, `no authorities for ${code}`).toBeGreaterThan(0);
    }
  });

  it("ships every curated preset named in the handoff", () => {
    const presets = loadPresets();
    expect((presets.PH ?? []).map((preset) => preset.name)).toEqual([
      "Cash", "GCash", "Maya", "MariBank", "BDO", "LANDBANK", "BPI", "Metrobank",
      "UnionBank", "Security Bank", "RCBC", "PNB", "GoTyme Bank", "CIMB Bank", "China Bank",
    ]);
    expect((presets.US ?? []).map((preset) => preset.name)).toEqual([
      "Cash", "Bank Account", "Credit Card", "Chase", "Bank of America", "Wells Fargo",
      "Capital One", "Citi", "PayPal", "Venmo", "Cash App", "American Express", "Discover",
    ]);
    expect((presets.GB ?? []).map((preset) => preset.name)).toEqual([
      "Cash", "Bank Account", "Credit Card", "Barclays", "HSBC UK", "Lloyds", "NatWest",
      "Santander UK", "Nationwide", "Monzo", "Starling", "Revolut", "American Express",
    ]);
  });

  it("only ships presets that are marked ready", () => {
    const presets = loadPresets();
    const { files } = buildPacks();

    for (const code of countryCodes()) {
      const ready = (presets[code] ?? []).filter((preset) => preset.state === "ready").map((p) => p.slug);
      const pack = JSON.parse(
        files.get(`v1/${code.toLowerCase()}/${loadPolicy().packs.packVersion}/pack.json`)!.toString("utf8"),
      ) as { accountPresets: Array<{ slug: string }> };
      expect(pack.accountPresets.map((preset) => preset.slug)).toEqual(ready);
    }
  });

  it("has no institution-specific asset in any pack while none are approved", () => {
    const { files } = buildPacks();
    for (const path of files.keys()) {
      expect(path).not.toMatch(/\/assets\//);
    }
  });
});
