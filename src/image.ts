import type { ImageMimeType } from "./types.ts";

export type ImageProbe = {
  mimeType: ImageMimeType;
  width: number;
  height: number;
};

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function startsWith(bytes: Uint8Array, magic: number[], offset = 0): boolean {
  return magic.every((b, i) => bytes[offset + i] === b);
}

/**
 * Reads the real format and pixel dimensions out of the file bytes.
 *
 * The declared mimeType in a record is never trusted: a file claiming to be a
 * PNG while carrying SVG or HTML bytes is exactly the case this guards against.
 * Anything that is not a still PNG, JPEG, or WebP is rejected, which also rules
 * out SVG (markup, can carry script) and animated formats.
 */
export function probeImage(bytes: Uint8Array): ImageProbe {
  if (startsWith(bytes, PNG_MAGIC)) return probePng(bytes);
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return probeJpeg(bytes);
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) {
    return probeWebp(bytes);
  }

  const head = Buffer.from(bytes.slice(0, 64)).toString("latin1").trimStart().toLowerCase();
  if (head.startsWith("<svg") || head.startsWith("<?xml") || head.startsWith("<!doctype") || head.startsWith("<html")) {
    throw new Error("markup file (SVG/XML/HTML) is not an allowed image format");
  }
  if (startsWith(bytes, [0x47, 0x49, 0x46, 0x38])) {
    throw new Error("GIF is not an allowed image format");
  }
  throw new Error("unrecognised image format");
}

function probePng(bytes: Uint8Array): ImageProbe {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // First chunk after the 8-byte signature must be IHDR.
  const type = Buffer.from(bytes.slice(12, 16)).toString("latin1");
  if (type !== "IHDR") throw new Error("malformed PNG: first chunk is not IHDR");

  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);

  // acTL before IDAT marks an APNG. Animated formats are rejected.
  for (let offset = 8; offset + 8 <= bytes.length; ) {
    const length = view.getUint32(offset, false);
    const chunkType = Buffer.from(bytes.slice(offset + 4, offset + 8)).toString("latin1");
    if (chunkType === "acTL") throw new Error("animated PNG (APNG) is not an allowed image format");
    if (chunkType === "IDAT" || chunkType === "IEND") break;
    offset += 12 + length;
  }

  return { mimeType: "image/png", width, height };
}

function probeJpeg(bytes: Uint8Array): ImageProbe {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) throw new Error("malformed JPEG: expected a marker");
    const marker = bytes[offset + 1]!;
    // Standalone markers carry no payload.
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    const length = view.getUint16(offset + 2, false);
    // SOF0..SOF15, excluding the DHT/JPG/DAC markers interleaved in that range.
    const isStartOfFrame =
      marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isStartOfFrame) {
      return {
        mimeType: "image/jpeg",
        height: view.getUint16(offset + 5, false),
        width: view.getUint16(offset + 7, false),
      };
    }
    offset += 2 + length;
  }
  throw new Error("malformed JPEG: no start-of-frame marker");
}

function probeWebp(bytes: Uint8Array): ImageProbe {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const format = Buffer.from(bytes.slice(12, 16)).toString("latin1");

  if (format === "VP8X") {
    const flags = bytes[20]!;
    if ((flags & 0x02) !== 0) throw new Error("animated WebP is not an allowed image format");
    const width = 1 + (bytes[24]! | (bytes[25]! << 8) | (bytes[26]! << 16));
    const height = 1 + (bytes[27]! | (bytes[28]! << 8) | (bytes[29]! << 16));
    return { mimeType: "image/webp", width, height };
  }

  if (format === "VP8 ") {
    return {
      mimeType: "image/webp",
      width: view.getUint16(26, true) & 0x3fff,
      height: view.getUint16(28, true) & 0x3fff,
    };
  }

  if (format === "VP8L") {
    const bits = view.getUint32(21, true);
    return {
      mimeType: "image/webp",
      width: (bits & 0x3fff) + 1,
      height: ((bits >> 14) & 0x3fff) + 1,
    };
  }

  throw new Error(`unsupported WebP variant: ${format}`);
}
