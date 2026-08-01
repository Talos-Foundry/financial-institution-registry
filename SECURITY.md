# Security and Data Integrity

## Reporting

Report vulnerabilities and data-integrity problems privately through GitHub's
[private vulnerability reporting](https://github.com/Talos-Foundry/financial-institution-registry/security/advisories/new).
Please do not open a public issue first.

Expect an acknowledgement within 5 working days.

In scope:

- a published pack containing an asset whose rights were never approved;
- a record whose regulator identifier, status, or source URL is wrong in a way
  that could mislead a consumer;
- any path that lets an untrusted file reach a generated pack;
- a checksum, manifest, or release artifact that does not match its source;
- an impersonation risk — a record or asset presenting one institution as
  another.

Out of scope: institutions that are simply missing (open a normal issue),
cosmetic asset quality, and anything about applications that consume the packs.

## What consumers can rely on

- Packs are immutable. A published `country-packs/v1/<country>/<version>/` path
  is never rewritten; corrections ship as a new version.
- Every pack file is listed in a `SHA256SUMS` alongside it, and `current.json`
  repeats the digest of `pack.json`.
- Packs contain data and images only — never executable code, stylesheets,
  translations, financial rules, or navigation links.
- Only PNG, JPEG, and WebP still images are published. SVG and animated formats
  are rejected at validation time because they can carry active content.
- Image bytes are inspected for their real format rather than trusted by
  extension or declared MIME type.

## What consumers should still do

Treat a downloaded pack as untrusted input:

1. Verify the manifest against the pinned `schemaVersion` before use.
2. Check every asset's SHA-256, byte length, and MIME type against the manifest.
3. Enforce your own byte and dimension ceilings.
4. Promote a validated pack into your cache atomically; never write into a live
   cache directory in place.
5. Fall back to the last compatible cached pack, or to generic presets, rather
   than accepting a pack that fails any check.

## Release integrity

Release artifacts publish SHA-256 checksums. They are **not** cryptographically
signed yet; see [docs/decisions.md](docs/decisions.md) for the open decision on
signing and trusted key distribution.

No credentials are stored in this repository. Publishing credentials belong in
the CI secret store and must be scoped to write only the country-pack bucket
prefix.
