import { describe, expect, it } from "vitest";
import { validateAll } from "../src/validate.ts";
import { normalizeName } from "../src/text.ts";
import type { PresetConfigEntry } from "../src/types.ts";
import { NOW, errorsOf, hasError, loaded, makeRecord, minimalPresets, warningsOf } from "./fixtures.ts";

const check = (records: ReturnType<typeof loaded>[], presets = minimalPresets()) =>
  validateAll({ now: NOW, records, presets });

describe("provenance rules", () => {
  it("passes a clean record", () => {
    expect(errorsOf(check([loaded(makeRecord())]))).toEqual([]);
  });

  it("rejects a verification date in the future", () => {
    const issues = check([loaded(makeRecord({ lastVerifiedAt: "2026-09-01" }))]);
    expect(hasError(issues, "is in the future")).toBe(true);
  });

  it("rejects a calendar date that does not exist", () => {
    // Caught by the schema's date format before the freshness rules see it.
    const issues = check([loaded(makeRecord({ lastVerifiedAt: "2026-02-31" }))]);
    expect(errorsOf(issues).length).toBeGreaterThan(0);
  });

  it("fails an active record verified beyond the hard limit", () => {
    const issues = check([loaded(makeRecord({ lastVerifiedAt: "2025-01-01" }))]);
    expect(hasError(issues, "over the 365-day limit")).toBe(true);
  });

  it("warns rather than fails inside the advisory window", () => {
    const issues = check([loaded(makeRecord({ lastVerifiedAt: "2025-11-01" }))]);
    expect(errorsOf(issues)).toEqual([]);
    expect(warningsOf(issues).some((message) => message.includes("re-verify"))).toBe(true);
  });

  it("does not apply the freshness limit to inactive records", () => {
    const record = makeRecord({ status: "inactive", lastVerifiedAt: "2020-01-01" });
    expect(errorsOf(check([loaded(record)]))).toEqual([]);
  });

  it("requires an authoritative source on active records", () => {
    const issues = check([loaded(makeRecord({ sourceUrls: [] }))]);
    expect(hasError(issues, "at least one authoritative source")).toBe(true);
  });
});

describe("successor rules", () => {
  it("requires a successor when a record is merged", () => {
    const issues = check([loaded(makeRecord({ status: "merged", successorId: null }))]);
    expect(hasError(issues, "successorId is null")).toBe(true);
  });

  it("rejects a successor on a record that is not merged", () => {
    const issues = check([loaded(makeRecord({ successorId: "ph-other-bank" }))]);
    expect(hasError(issues, "only allowed when status is merged")).toBe(true);
  });

  it("rejects a successor that does not resolve", () => {
    const record = makeRecord({ status: "merged", successorId: "ph-ghost-bank" });
    expect(hasError(check([loaded(record)]), "does not resolve")).toBe(true);
  });

  it("rejects a record that succeeds itself", () => {
    const record = makeRecord({ status: "merged", successorId: "ph-example-bank" });
    expect(hasError(check([loaded(record)]), "points at the record itself")).toBe(true);
  });

  it("detects a successor cycle between two records", () => {
    const a = makeRecord({ id: "ph-a-bank", displayName: "A Bank", status: "merged", successorId: "ph-b-bank" });
    const b = makeRecord({ id: "ph-b-bank", displayName: "B Bank", status: "merged", successorId: "ph-a-bank" });
    expect(hasError(check([loaded(a), loaded(b)]), "loops back")).toBe(true);
  });
});

describe("uniqueness after locale-neutral normalization", () => {
  it("rejects duplicate ids", () => {
    const issues = check([loaded(makeRecord()), loaded(makeRecord({ displayName: "Other" }))]);
    expect(hasError(issues, "duplicate institution id")).toBe(true);
  });

  it("treats punctuation, spacing, case, and diacritics as the same name", () => {
    expect(normalizeName("B.P.I.")).toBe(normalizeName("bpi"));
    expect(normalizeName("China Bank")).toBe(normalizeName("Chinabank"));
    expect(normalizeName("Bangkô  Sentral")).toBe(normalizeName("BANGKO SENTRAL"));
    expect(normalizeName("Security Bank")).not.toBe(normalizeName("Securities Bank"));
  });

  it("rejects an alias that collides with another record's display name", () => {
    const a = makeRecord({ id: "ph-first-bank", displayName: "BPI" });
    const b = makeRecord({ id: "ph-second-bank", displayName: "Second Bank", aliases: ["B.P.I."] });
    expect(hasError(check([loaded(a), loaded(b)]), "duplicates")).toBe(true);
  });

  it("allows the same display name in different countries", () => {
    const ph = makeRecord({ id: "ph-amex", displayName: "American Express" });
    const us = makeRecord({
      id: "us-amex",
      countryCode: "US",
      displayName: "American Express",
      sourceUrls: ["https://banks.data.fdic.gov/bankfind-suite/"],
    });
    expect(errorsOf(check([loaded(ph), loaded(us)]))).toEqual([]);
  });

  it("rejects the same regulator id claimed twice in one country", () => {
    const shared = [{ authority: "BSP", id: "12345" }];
    const a = makeRecord({ id: "ph-a-bank", displayName: "A Bank", regulatorIds: shared });
    const b = makeRecord({ id: "ph-b-bank", displayName: "B Bank", regulatorIds: shared });
    expect(hasError(check([loaded(a), loaded(b)]), "already claimed")).toBe(true);
  });
});

describe("authority mapping", () => {
  it("accepts a declared authority that covers the institution type", () => {
    const record = makeRecord({ regulatorIds: [{ authority: "BSP", id: "1234" }] });
    expect(errorsOf(check([loaded(record)]))).toEqual([]);
  });

  it("rejects an authority not declared for the country", () => {
    const record = makeRecord({ regulatorIds: [{ authority: "FCA", id: "123456" }] });
    expect(hasError(check([loaded(record)]), "is not declared for PH")).toBe(true);
  });

  it("rejects an authority that does not cover the institution type", () => {
    const record = makeRecord({
      institutionType: "bank",
      regulatorIds: [{ authority: "CDA", id: "9988" }],
    });
    expect(hasError(check([loaded(record)]), "does not cover institutionType")).toBe(true);
  });

  it("rejects a regulator id that does not match the authority's format", () => {
    const record = makeRecord({
      id: "us-example-bank",
      countryCode: "US",
      sourceUrls: ["https://banks.data.fdic.gov/bankfind-suite/"],
      regulatorIds: [{ authority: "FDIC", id: "not-a-number" }],
    });
    expect(hasError(check([loaded(record)]), "does not match the FDIC format")).toBe(true);
  });
});

describe("country membership", () => {
  // The schema deliberately accepts any well-formed ISO code so that adding a
  // country is a config change. This is the check that keeps that from meaning
  // "any two letters will do".
  it("rejects a record whose country is not declared in config", () => {
    const record = makeRecord({ id: "fr-example-bank", countryCode: "FR" });
    const misfiled = { ...loaded(record), relativePath: "data/fr/fr-example-bank.yaml" };
    expect(hasError(check([misfiled]), "not declared in config/countries.json")).toBe(true);
  });

  it("accepts any declared country without a code change", () => {
    for (const code of ["PH", "US", "GB"]) {
      const dir = code.toLowerCase();
      const record = makeRecord({
        id: `${dir}-declared-bank`,
        countryCode: code,
        displayName: `Declared Bank ${code}`,
        sourceUrls: ["https://example.gov/register"],
      });
      const placed = { ...loaded(record), relativePath: `data/${dir}/${dir}-declared-bank.yaml` };
      expect(errorsOf(check([placed]))).toEqual([]);
    }
  });
});

describe("file placement", () => {
  it("rejects a record filed under the wrong country directory", () => {
    const record = makeRecord({ id: "ph-example-bank", countryCode: "PH" });
    const misfiled = { ...loaded(record), relativePath: "data/us/ph-example-bank.yaml" };
    expect(hasError(check([misfiled]), "sits in data/us/")).toBe(true);
  });

  it("rejects a file not named after its id", () => {
    const record = makeRecord();
    const misnamed = { ...loaded(record), relativePath: "data/ph/example.yaml" };
    expect(hasError(check([misnamed]), "must be named after its id")).toBe(true);
  });
});

describe("preset catalog", () => {
  const preset = (overrides: Partial<PresetConfigEntry> = {}): PresetConfigEntry => ({
    slug: "example-bank",
    type: "bank",
    name: "Example Bank",
    institutionId: "ph-example-bank",
    fallbackIcon: "bank",
    generic: false,
    state: "ready",
    ...overrides,
  });

  it("rejects a ready preset whose institution does not exist", () => {
    const issues = check([], minimalPresets({ PH: [preset()] }));
    expect(hasError(issues, "does not resolve to a record")).toBe(true);
  });

  it("accepts a ready preset backed by an active record", () => {
    const issues = check([loaded(makeRecord())], minimalPresets({ PH: [preset()] }));
    expect(errorsOf(issues)).toEqual([]);
  });

  it("rejects a ready preset whose institution is inactive", () => {
    const record = makeRecord({ status: "inactive" });
    const issues = check([loaded(record)], minimalPresets({ PH: [preset()] }));
    expect(hasError(issues, "has status inactive")).toBe(true);
  });

  it("rejects a generic preset that references an institution", () => {
    const issues = check([], minimalPresets({ PH: [preset({ generic: true })] }));
    expect(hasError(issues, "must not reference an institution")).toBe(true);
  });

  it("rejects a fallback icon that contradicts the preset type", () => {
    const issues = check([], minimalPresets({ PH: [preset({ fallbackIcon: "cash" })] }));
    expect(hasError(issues, "fallbackIcon must be bank")).toBe(true);
  });

  it("rejects duplicate preset slugs in one country", () => {
    const issues = check(
      [loaded(makeRecord())],
      minimalPresets({ PH: [preset(), preset({ name: "Example Bank Two" })] }),
    );
    expect(hasError(issues, "duplicate preset slug")).toBe(true);
  });

  it("rejects an empty country catalog", () => {
    expect(hasError(check([], minimalPresets({ PH: [] })), "has no presets")).toBe(true);
  });

  it("does not fail a pending preset whose record is missing", () => {
    const issues = check([], minimalPresets({ PH: [preset({ state: "pending_verification" })] }));
    expect(errorsOf(issues)).toEqual([]);
  });

  it("nudges a pending preset once its record is verified", () => {
    const issues = check(
      [loaded(makeRecord())],
      minimalPresets({ PH: [preset({ state: "pending_verification" })] }),
    );
    expect(warningsOf(issues).some((message) => message.includes('promote it to "ready"'))).toBe(true);
  });
});
