import { describe, expect, it } from "vitest";
import { schemaErrors } from "../src/schema.ts";
import type { InstitutionLogo } from "../src/types.ts";
import { makeRecord } from "./fixtures.ts";

describe("institution-v1 schema", () => {
  it("accepts a well-formed record", () => {
    expect(schemaErrors("institution-v1", makeRecord())).toEqual([]);
  });

  it("rejects an id that is not namespaced by country", () => {
    expect(schemaErrors("institution-v1", makeRecord({ id: "example-bank" })).length).toBeGreaterThan(0);
  });

  it("rejects an id that is not kebab-case", () => {
    expect(schemaErrors("institution-v1", makeRecord({ id: "ph-Example_Bank" })).length).toBeGreaterThan(0);
  });

  it("rejects a non-HTTPS website", () => {
    expect(
      schemaErrors("institution-v1", makeRecord({ website: "http://example.com" })).length,
    ).toBeGreaterThan(0);
  });

  it("rejects unknown properties", () => {
    const record = { ...makeRecord(), swiftCode: "EXMPPHMM" };
    expect(schemaErrors("institution-v1", record).length).toBeGreaterThan(0);
  });

  it("rejects an unknown institution type", () => {
    const record = { ...makeRecord(), institutionType: "insurer" };
    expect(schemaErrors("institution-v1", record).length).toBeGreaterThan(0);
  });

  it("rejects a malformed verification date", () => {
    expect(
      schemaErrors("institution-v1", makeRecord({ lastVerifiedAt: "01-07-2026" })).length,
    ).toBeGreaterThan(0);
  });

  const logo = {
    sourcePath: "assets/source/ph/example-bank.png",
    outputPath: "assets/example-bank.png",
    sha256: "a".repeat(64),
    mimeType: "image/png" as const,
    byteLength: 4096,
    width: 128,
    height: 128,
    sourceUrl: "https://example.com/press/brand.zip",
    rightsStatus: "approved" as const,
    rightsNote: "Downloaded from the official press kit, which permits redistribution.",
  };

  it("accepts a complete logo block", () => {
    expect(schemaErrors("institution-v1", makeRecord({ logo }))).toEqual([]);
  });

  it("rejects a logo source path that escapes assets/source", () => {
    const escaped = { ...logo, sourcePath: "assets/source/../../etc/passwd.png" };
    expect(schemaErrors("institution-v1", makeRecord({ logo: escaped })).length).toBeGreaterThan(0);
  });

  it("rejects an SVG logo outright", () => {
    const svg = { ...logo, sourcePath: "assets/source/ph/example-bank.svg" };
    expect(schemaErrors("institution-v1", makeRecord({ logo: svg })).length).toBeGreaterThan(0);
  });

  it("rejects an unknown rights status", () => {
    // Deliberately invalid, so it has to be cast past the compile-time type.
    const unknown = { ...logo, rightsStatus: "probably_fine" } as unknown as InstitutionLogo;
    expect(schemaErrors("institution-v1", makeRecord({ logo: unknown })).length).toBeGreaterThan(0);
  });

  it("rejects a logo over the byte ceiling", () => {
    const huge = { ...logo, byteLength: 1_000_000 };
    expect(schemaErrors("institution-v1", makeRecord({ logo: huge })).length).toBeGreaterThan(0);
  });
});
