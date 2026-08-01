import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sha256Bytes } from "../src/hash.ts";
import { ICON_NAMES, ICON_SIZE, renderIcon, renderIconPng } from "../src/icons.ts";
import { probeImage } from "../src/image.ts";
import { PATHS } from "../src/paths.ts";
import { decodePng } from "../src/png.ts";

describe("generic icons", () => {
  it.each(ICON_NAMES)("renders %s as a square PNG", (name) => {
    const probe = probeImage(renderIconPng(name));
    expect(probe).toEqual({ mimeType: "image/png", width: ICON_SIZE, height: ICON_SIZE });
  });

  it.each(ICON_NAMES)("renders %s deterministically", (name) => {
    expect(renderIcon(name)).toEqual(renderIcon(name));
  });

  // Compares pixels, not file bytes. zlib's compressed output varies between
  // platforms and versions for identical input, so a byte comparison here would
  // fail on any machine other than the one that last ran generate:icons, while
  // telling us nothing about whether the icon actually changed.
  it.each(ICON_NAMES)("matches the committed %s.png pixel for pixel", (name) => {
    const decoded = decodePng(readFileSync(join(PATHS.assetsGeneric, `${name}.png`)));
    expect(decoded.width).toBe(ICON_SIZE);
    expect(decoded.height).toBe(ICON_SIZE);
    expect(decoded.rgba).toEqual(renderIcon(name));
  });

  it("round-trips pixels through encode and decode", () => {
    const rgba = renderIcon("bank");
    expect(decodePng(renderIconPng("bank")).rgba).toEqual(rgba);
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
