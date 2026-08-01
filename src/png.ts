import { deflateSync, inflateSync } from "node:zlib";

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC_TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "latin1"), Buffer.from(data)]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
}

/**
 * Minimal 8-bit RGBA PNG encoder. Written by hand rather than pulled in as a
 * dependency so the generic icons this repository ships are produced by code
 * that is itself reviewable in-tree.
 *
 * Note that the exact output bytes depend on the zlib build doing the
 * compressing, so re-rendering an icon on a different platform can produce a
 * different file for identical pixels. Compare pixels via decodePng rather than
 * comparing file bytes when you need to know whether an icon really changed.
 */
export function encodePng(width: number, height: number, rgba: Uint8Array): Buffer {
  const stride = width * 4;
  if (rgba.length !== stride * height) {
    throw new Error(`pixel buffer is ${rgba.length} bytes, expected ${stride * height}`);
  }

  // Filter type 0 (None) prefixed to every scanline.
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    Buffer.from(rgba.subarray(y * stride, (y + 1) * stride)).copy(raw, y * (stride + 1) + 1);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type: truecolour with alpha
  ihdr[10] = 0; // deflate
  ihdr[11] = 0; // adaptive filtering
  ihdr[12] = 0; // no interlace

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", new Uint8Array(0)),
  ]);
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

export type DecodedPng = { width: number; height: number; rgba: Uint8Array };

/**
 * Decodes the 8-bit RGBA PNGs this repository produces back to raw pixels.
 *
 * Unlike compression, inflate and PNG unfiltering are fully specified, so this
 * gives the same pixels on every platform. That is what makes it a sound basis
 * for asserting that a committed icon still matches its source geometry.
 */
export function decodePng(bytes: Uint8Array): DecodedPng {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);
  const bitDepth = bytes[24];
  const colourType = bytes[25];
  const interlace = bytes[28];

  if (bitDepth !== 8 || colourType !== 6) {
    throw new Error(`unsupported PNG: bit depth ${bitDepth}, colour type ${colourType}`);
  }
  if (interlace !== 0) throw new Error("interlaced PNG is not supported");

  const idat: Uint8Array[] = [];
  for (let offset = 8; offset + 8 <= bytes.length; ) {
    const length = view.getUint32(offset, false);
    const type = Buffer.from(bytes.slice(offset + 4, offset + 8)).toString("latin1");
    if (type === "IDAT") idat.push(bytes.slice(offset + 8, offset + 8 + length));
    if (type === "IEND") break;
    offset += 12 + length;
  }

  const raw = inflateSync(Buffer.concat(idat));
  const bpp = 4;
  const stride = width * bpp;
  const rgba = new Uint8Array(stride * height);

  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)]!;
    const from = y * (stride + 1) + 1;
    const to = y * stride;

    for (let i = 0; i < stride; i += 1) {
      const x = raw[from + i]!;
      const a = i >= bpp ? rgba[to + i - bpp]! : 0;
      const b = y > 0 ? rgba[to - stride + i]! : 0;
      const c = i >= bpp && y > 0 ? rgba[to - stride + i - bpp]! : 0;

      let value: number;
      switch (filter) {
        case 0: value = x; break;
        case 1: value = x + a; break;
        case 2: value = x + b; break;
        case 3: value = x + ((a + b) >> 1); break;
        case 4: value = x + paeth(a, b, c); break;
        default: throw new Error(`unknown PNG filter type ${filter} on row ${y}`);
      }
      rgba[to + i] = value & 0xff;
    }
  }

  return { width, height, rgba };
}
