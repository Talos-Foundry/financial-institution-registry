import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { sha256Bytes } from "../src/hash.ts";
import { ICON_NAMES, ICON_SIZE, renderIconPng } from "../src/icons.ts";
import { probeImage } from "../src/image.ts";
import { toCanonicalJson } from "../src/json.ts";
import { PATHS } from "../src/paths.ts";

mkdirSync(PATHS.assetsGeneric, { recursive: true });

const entries = ICON_NAMES.map((name) => {
  const bytes = renderIconPng(name);
  const file = join(PATHS.assetsGeneric, `${name}.png`);
  writeFileSync(file, bytes);

  const probe = probeImage(bytes);
  console.log(`wrote assets/generic/${name}.png  ${bytes.byteLength} bytes  ${probe.width}x${probe.height}`);

  return {
    name,
    path: `assets/generic/${name}.png`,
    sha256: sha256Bytes(bytes),
    mimeType: probe.mimeType,
    byteLength: bytes.byteLength,
    width: probe.width,
    height: probe.height,
  };
});

writeFileSync(
  join(PATHS.assetsGeneric, "manifest.json"),
  toCanonicalJson({
    schemaVersion: 1,
    note: "Original works by Talos Foundry, released under CC BY 4.0 with the registry data. Consuming apps bundle these and use them whenever a preset has no approved brand asset.",
    size: ICON_SIZE,
    icons: entries,
  }),
  "utf8",
);

console.log(`\ngenerate-generic-icons: ${entries.length} icons + manifest.json`);
console.log(
  "Note: compressed PNG bytes depend on the local zlib build, so re-running this\n" +
    "on another platform can rewrite the files without changing a single pixel.\n" +
    "`npm test` compares decoded pixels, so it will tell you whether the geometry\n" +
    "actually changed. Only commit the churn if it did.",
);
