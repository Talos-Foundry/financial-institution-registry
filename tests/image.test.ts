import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { probeImage } from "../src/image.ts";
import { encodePng } from "../src/png.ts";
import { PATHS } from "../src/paths.ts";

describe("probeImage", () => {
  it("reads dimensions from a real PNG", () => {
    const bytes = readFileSync(join(PATHS.assetsGeneric, "bank.png"));
    expect(probeImage(bytes)).toEqual({ mimeType: "image/png", width: 128, height: 128 });
  });

  it("reads dimensions from a synthesised PNG of another size", () => {
    const png = encodePng(40, 24, new Uint8Array(40 * 24 * 4));
    expect(probeImage(png)).toEqual({ mimeType: "image/png", width: 40, height: 24 });
  });

  it("rejects SVG even when the bytes are handed over as an image", () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>', "utf8");
    expect(() => probeImage(svg)).toThrow(/markup/i);
  });

  it("rejects HTML disguised as an image", () => {
    expect(() => probeImage(Buffer.from("<!doctype html><html></html>", "utf8"))).toThrow(/markup/i);
  });

  it("rejects GIF", () => {
    const gif = Buffer.concat([Buffer.from("GIF89a", "latin1"), Buffer.alloc(16)]);
    expect(() => probeImage(gif)).toThrow(/GIF/);
  });

  it("rejects an animated PNG", () => {
    const png = encodePng(16, 16, new Uint8Array(16 * 16 * 4));
    // Splice a zero-length acTL chunk in front of the IDAT chunk.
    const idatAt = png.indexOf(Buffer.from("IDAT", "latin1")) - 4;
    const actl = Buffer.alloc(12);
    actl.writeUInt32BE(0, 0);
    actl.write("acTL", 4, "latin1");
    const animated = Buffer.concat([png.subarray(0, idatAt), actl, png.subarray(idatAt)]);
    expect(() => probeImage(animated)).toThrow(/animated/i);
  });

  it("rejects unrecognised bytes", () => {
    expect(() => probeImage(Buffer.from([0x00, 0x01, 0x02, 0x03]))).toThrow(/unrecognised/i);
  });
});
