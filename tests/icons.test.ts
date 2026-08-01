import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sha256Bytes } from "../src/hash.ts";
import { ICON_NAMES, ICON_SIZE, renderIconPng } from "../src/icons.ts";
import { probeImage } from "../src/image.ts";
import { PATHS } from "../src/paths.ts";

describe("generic icons", () => {
  it.each(ICON_NAMES)("renders %s as a square PNG", (name) => {
    const probe = probeImage(renderIconPng(name));
    expect(probe).toEqual({ mimeType: "image/png", width: ICON_SIZE, height: ICON_SIZE });
  });

  it.each(ICON_NAMES)("renders %s deterministically", (name) => {
    expect(sha256Bytes(renderIconPng(name))).toBe(sha256Bytes(renderIconPng(name)));
  });

  it.each(ICON_NAMES)("matches the committed %s.png", (name) => {
    const committed = readFileSync(join(PATHS.assetsGeneric, `${name}.png`));
    expect(sha256Bytes(renderIconPng(name))).toBe(sha256Bytes(committed));
  });

  it("keeps every icon well inside the byte ceiling", () => {
    for (const name of ICON_NAMES) {
      expect(renderIconPng(name).byteLength).toBeLessThan(16 * 1024);
    }
  });

  it("agrees with the committed manifest", () => {
    const manifest = JSON.parse(
      readFileSync(join(PATHS.assetsGeneric, "manifest.json"), "utf8"),
    ) as { icons: Array<{ name: string; sha256: string; byteLength: number }> };

    expect(manifest.icons.map((icon) => icon.name)).toEqual([...ICON_NAMES]);
    for (const icon of manifest.icons) {
      const bytes = readFileSync(join(PATHS.assetsGeneric, `${icon.name}.png`));
      expect(sha256Bytes(bytes)).toBe(icon.sha256);
      expect(bytes.byteLength).toBe(icon.byteLength);
    }
  });
});
