import { encodePng } from "./png.ts";

export type IconName = "cash" | "bank" | "wallet" | "card";

export const ICON_NAMES: readonly IconName[] = ["cash", "bank", "wallet", "card"] as const;

/** Output edge length in pixels. */
export const ICON_SIZE = 128;

/** Coverage is sampled at this multiple and box-filtered down for antialiasing. */
const SUPERSAMPLE = 4;

/** Neutral slate so a consuming app can tint or use the icons as-is. */
const INK = { r: 0x6b, g: 0x72, b: 0x80 } as const;

type Shape = (x: number, y: number) => boolean;

function rect(x: number, y: number, w: number, h: number): Shape {
  return (px, py) => px >= x && px < x + w && py >= y && py < y + h;
}

function roundRect(x: number, y: number, w: number, h: number, r: number): Shape {
  const inner = rect(x, y, w, h);
  return (px, py) => {
    if (!inner(px, py)) return false;
    const cx = Math.min(Math.max(px, x + r), x + w - r);
    const cy = Math.min(Math.max(py, y + r), y + h - r);
    return (px - cx) ** 2 + (py - cy) ** 2 <= r * r;
  };
}

function circle(cx: number, cy: number, r: number): Shape {
  return (px, py) => (px - cx) ** 2 + (py - cy) ** 2 <= r * r;
}

function triangle(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
): Shape {
  const sign = (px: number, py: number, x1: number, y1: number, x2: number, y2: number) =>
    (px - x2) * (y1 - y2) - (x1 - x2) * (py - y2);
  return (px, py) => {
    const d1 = sign(px, py, ax, ay, bx, by);
    const d2 = sign(px, py, bx, by, cx, cy);
    const d3 = sign(px, py, cx, cy, ax, ay);
    const hasNegative = d1 < 0 || d2 < 0 || d3 < 0;
    const hasPositive = d1 > 0 || d2 > 0 || d3 > 0;
    return !(hasNegative && hasPositive);
  };
}

type Op = { shape: Shape; ink: boolean };
const draw = (shape: Shape): Op => ({ shape, ink: true });
const erase = (shape: Shape): Op => ({ shape, ink: false });

/**
 * Icon geometry, in a 128x128 coordinate space. Kept as plain data so the
 * shapes stay reviewable and regeneration is fully deterministic.
 */
const ICONS: Record<IconName, Op[]> = {
  // Banknote: rounded outline with a denomination circle in the middle.
  cash: [
    draw(roundRect(12, 36, 104, 56, 10)),
    erase(roundRect(19, 43, 90, 42, 5)),
    draw(circle(64, 64, 12)),
  ],
  // Classical bank facade: pediment, lintel, four columns, plinth.
  bank: [
    draw(triangle(64, 20, 14, 50, 114, 50)),
    draw(rect(18, 50, 92, 8)),
    draw(rect(22, 62, 12, 34)),
    draw(rect(46, 62, 12, 34)),
    draw(rect(70, 62, 12, 34)),
    draw(rect(94, 62, 12, 34)),
    draw(roundRect(14, 96, 100, 10, 3)),
  ],
  // Wallet: rounded body with a card pocket and clasp on the right edge.
  wallet: [
    draw(roundRect(12, 34, 104, 60, 12)),
    erase(roundRect(19, 41, 90, 46, 6)),
    draw(roundRect(72, 54, 44, 20, 10)),
    erase(circle(94, 64, 5)),
  ],
  // Payment card: rounded outline, magnetic stripe, number blocks.
  card: [
    draw(roundRect(12, 38, 104, 56, 10)),
    erase(roundRect(19, 45, 90, 42, 5)),
    draw(rect(19, 52, 90, 12)),
    draw(roundRect(26, 72, 24, 7, 3.5)),
    draw(roundRect(56, 72, 14, 7, 3.5)),
  ],
};

/** Renders one icon to 8-bit RGBA at ICON_SIZE, transparent outside the shape. */
export function renderIcon(name: IconName): Uint8Array {
  const hi = ICON_SIZE * SUPERSAMPLE;
  const mask = new Uint8Array(hi * hi);

  for (const op of ICONS[name]) {
    for (let y = 0; y < hi; y += 1) {
      const py = (y + 0.5) / SUPERSAMPLE;
      for (let x = 0; x < hi; x += 1) {
        const px = (x + 0.5) / SUPERSAMPLE;
        if (op.shape(px, py)) mask[y * hi + x] = op.ink ? 1 : 0;
      }
    }
  }

  const samples = SUPERSAMPLE * SUPERSAMPLE;
  const rgba = new Uint8Array(ICON_SIZE * ICON_SIZE * 4);

  for (let y = 0; y < ICON_SIZE; y += 1) {
    for (let x = 0; x < ICON_SIZE; x += 1) {
      let covered = 0;
      for (let sy = 0; sy < SUPERSAMPLE; sy += 1) {
        const row = (y * SUPERSAMPLE + sy) * hi + x * SUPERSAMPLE;
        for (let sx = 0; sx < SUPERSAMPLE; sx += 1) covered += mask[row + sx]!;
      }
      const offset = (y * ICON_SIZE + x) * 4;
      rgba[offset] = INK.r;
      rgba[offset + 1] = INK.g;
      rgba[offset + 2] = INK.b;
      rgba[offset + 3] = Math.round((covered / samples) * 255);
    }
  }

  return rgba;
}

export function renderIconPng(name: IconName): Buffer {
  return encodePng(ICON_SIZE, ICON_SIZE, renderIcon(name));
}
