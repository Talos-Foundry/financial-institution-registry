import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sha256Bytes } from "../src/hash.ts";
import { probeImage } from "../src/image.ts";
import { loadPolicy } from "../src/config.ts";
import { buildPacks } from "../src/packs.ts";
import { PATHS } from "../src/paths.ts";
import { schemaErrors } from "../src/schema.ts";
import type { CountryPackV1, InstitutionLogo, PresetConfigEntry } from "../src/types.ts";
import { loaded, makeRecord, minimalPresets } from "./fixtures.ts";

// A real committed image, so hash/size/dimension checks run against real bytes.
const REAL_IMAGE_PATH = "assets/generic/cash.png";
const realBytes = readFileSync(join(PATHS.assetsGeneric, "cash.png"));
const realProbe = probeImage(realBytes);

function approvedLogo(overrides: Partial<InstitutionLogo> = {}): InstitutionLogo {
  return {
    sourcePath: REAL_IMAGE_PATH,
    outputPath: "assets/example-bank.png",
    sha256: sha256Bytes(realBytes),
    mimeType: realProbe.mimeType,
    byteLength: realBytes.byteLength,
    width: realProbe.width,
    height: realProbe.height,
    sourceUrl: "https://example.com/press/brand-kit",
    rightsStatus: "approved",
    rightsNote: "Press kit terms permit redistribution in third-party applications.",
    ...overrides,
  };
}

const bankPreset = (overrides: Partial<PresetConfigEntry> = {}): PresetConfigEntry => ({
  slug: "example-bank",
  type: "bank",
  name: "Example Bank",
  institutionId: "ph-example-bank",
  fallbackIcon: "bank",
  generic: false,
  state: "ready",
  ...overrides,
});

// Derived from config, not hardcoded: a release bumps packVersion, and these
// tests assert pack structure, not which version happens to be current.
const VERSION = loadPolicy().packs.packVersion;
const packPath = (country: string, file: string) => `v1/${country}/${VERSION}/${file}`;
const PACK_PATH = packPath("ph", "pack.json");

function phPack(files: Map<string, Buffer>): CountryPackV1 {
  return JSON.parse(files.get(PACK_PATH)!.toString("utf8")) as CountryPackV1;
}

describe("rights gating", () => {
  it("emits an approved asset and a brand id", () => {
    const record = makeRecord({ logo: approvedLogo() });
    const { files, issues } = buildPacks({
      records: [loaded(record)],
      presets: minimalPresets({ PH: [bankPreset()] }),
    });

    expect(issues.filter((issue) => issue.level === "error")).toEqual([]);

    const preset = phPack(files).accountPresets[0]!;
    expect(preset.brandId).toBe("example-bank");
    expect(preset.asset).toEqual({
      path: "assets/example-bank.png",
      sha256: sha256Bytes(realBytes),
      mimeType: "image/png",
      byteLength: realBytes.byteLength,
    });
    expect(files.get(packPath("ph", "assets/example-bank.png"))).toEqual(realBytes);
  });

  it("never emits an asset that only has permission_required", () => {
    const record = makeRecord({ logo: approvedLogo({ rightsStatus: "permission_required" }) });
    const { files, issues } = buildPacks({
      records: [loaded(record)],
      presets: minimalPresets({ PH: [bankPreset()] }),
    });

    const preset = phPack(files).accountPresets[0]!;
    expect(preset.asset).toBeNull();
    expect(preset.brandId).toBeNull();
    expect(preset.fallbackIcon).toBe("bank");
    expect(files.has(packPath("ph", "assets/example-bank.png"))).toBe(false);
    expect(issues.filter((issue) => issue.level === "error")).toEqual([]);
  });

  it("never emits an asset marked generic_only", () => {
    const record = makeRecord({ logo: approvedLogo({ rightsStatus: "generic_only" }) });
    const { files } = buildPacks({
      records: [loaded(record)],
      presets: minimalPresets({ PH: [bankPreset()] }),
    });
    expect(phPack(files).accountPresets[0]!.asset).toBeNull();
  });
});

describe("asset integrity", () => {
  it("refuses to ship an asset whose hash does not match the record", () => {
    const record = makeRecord({ logo: approvedLogo({ sha256: "b".repeat(64) }) });
    const { files, issues } = buildPacks({
      records: [loaded(record)],
      presets: minimalPresets({ PH: [bankPreset()] }),
    });

    expect(issues.some((issue) => issue.message.includes("sha256 mismatch"))).toBe(true);
    expect(phPack(files).accountPresets[0]!.asset).toBeNull();
  });

  it("refuses to ship an asset whose byte length does not match", () => {
    const record = makeRecord({ logo: approvedLogo({ byteLength: 999 }) });
    const { issues } = buildPacks({
      records: [loaded(record)],
      presets: minimalPresets({ PH: [bankPreset()] }),
    });
    expect(issues.some((issue) => issue.message.includes("byteLength"))).toBe(true);
  });

  it("refuses to ship an asset whose declared dimensions are wrong", () => {
    const record = makeRecord({ logo: approvedLogo({ width: 64, height: 64 }) });
    const { issues } = buildPacks({
      records: [loaded(record)],
      presets: minimalPresets({ PH: [bankPreset()] }),
    });
    expect(issues.some((issue) => issue.message.includes("128x128"))).toBe(true);
  });

  it("refuses an output path that escapes the pack assets directory", () => {
    const record = makeRecord({ logo: approvedLogo({ outputPath: "assets/nested/logo.png" }) });
    const { issues } = buildPacks({
      records: [loaded(record)],
      presets: minimalPresets({ PH: [bankPreset()] }),
    });
    expect(issues.some((issue) => issue.message.includes("flat name"))).toBe(true);
  });

  it("refuses a source path that escapes the repository", () => {
    const record = makeRecord({ logo: approvedLogo({ sourcePath: "../../../etc/hosts.png" }) });
    const { issues } = buildPacks({
      records: [loaded(record)],
      presets: minimalPresets({ PH: [bankPreset()] }),
    });
    expect(issues.some((issue) => issue.message.includes("escapes the repository"))).toBe(true);
  });
});

describe("pack contents", () => {
  it("leaves pending presets out of the pack", () => {
    const { files } = buildPacks({
      records: [loaded(makeRecord())],
      presets: minimalPresets({
        PH: [bankPreset({ slug: "cash", type: "cash", name: "Cash", institutionId: null, fallbackIcon: "cash", generic: true }), bankPreset({ state: "pending_verification" })],
      }),
    });
    expect(phPack(files).accountPresets.map((preset) => preset.slug)).toEqual(["cash"]);
  });

  it("writes a checksum line for every file in the pack", () => {
    const record = makeRecord({ logo: approvedLogo() });
    const { files } = buildPacks({
      records: [loaded(record)],
      presets: minimalPresets({ PH: [bankPreset()] }),
    });

    const sums = files.get(packPath("ph", "SHA256SUMS"))!.toString("utf8").trim().split("\n");
    expect(sums).toHaveLength(2);
    expect(sums.some((line) => line.endsWith("  pack.json"))).toBe(true);
    expect(sums.some((line) => line.endsWith("  assets/example-bank.png"))).toBe(true);
  });

  it("produces byte-identical output across runs", () => {
    const build = () =>
      buildPacks({
        records: [loaded(makeRecord({ logo: approvedLogo() }))],
        presets: minimalPresets({ PH: [bankPreset()] }),
      }).files;

    const first = build();
    const second = build();

    expect([...second.keys()].sort()).toEqual([...first.keys()].sort());
    for (const [path, bytes] of first) {
      expect(second.get(path), `${path} differs between runs`).toEqual(bytes);
    }
  });

  it("emits packs that satisfy the country-pack schema", () => {
    const { files } = buildPacks({ presets: minimalPresets() });
    for (const country of ["ph", "us", "gb"]) {
      const pack = JSON.parse(files.get(packPath(country, "pack.json"))!.toString("utf8"));
      expect(schemaErrors("country-pack-v1", pack)).toEqual([]);
    }
  });

  it("points current.json at the versioned pack and its digest", () => {
    const { files } = buildPacks({ presets: minimalPresets() });
    const current = JSON.parse(files.get("v1/ph/current.json")!.toString("utf8"));
    expect(current.path).toBe(PACK_PATH);
    expect(current.sha256).toBe(sha256Bytes(files.get(PACK_PATH)!));
  });
});
