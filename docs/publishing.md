# Publishing

Packs are immutable and versioned. Publishing adds paths; it never rewrites
them.

## Release sequence

1. Merge reviewed source changes to `main`.
2. In a release pull request, bump `packs.packVersion` and `packs.generatedAt`
   in [`config/policy.json`](../config/policy.json), run `npm run generate`, and
   commit the regenerated output.
3. CI validates data and assets deterministically and confirms the committed
   output matches a clean generation.
4. Tag `v<packVersion>`. The release workflow re-runs the full gate from a clean
   checkout, stages the bundle, and attaches artifacts plus `SHA256SUMS` and
   `THIRD_PARTY_NOTICES.md` to a GitHub release.
5. Upload the same immutable artifacts to versioned Supabase Storage paths:
   `country-packs/v1/<country>/<packVersion>/…`.
6. Verify the uploaded checksums against `release/SHA256SUMS`.
7. **Only then** overwrite `country-packs/v1/<country>/current.json`.
8. Leave prior versions in place.

Step 7 last is the whole point of the ordering: `current.json` is what live apps
follow, so it must never point at an object that is missing, partial, or
unverified.

## Why `publish:release` does not upload

`npm run publish:release` stages the exact bytes and checksums, prints the
manual steps, and stops. It makes no network calls.

The Supabase project, bucket, public-read policy, and CI publisher identity are
still undecided (see [decisions.md](decisions.md)). A script that could publish
would be the wrong place to discover that, and credentials do not belong in this
repository under any circumstance.

When the target is decided, the publisher identity must be scoped to write only
the `country-packs/` prefix — not the bucket, not the project.

## Rollback

Rolling back never deletes an artifact.

1. Confirm the previous version's objects are intact and their checksums match
   the corresponding GitHub release.
2. Rewrite `country-packs/v1/<country>/current.json` to point back at that
   version and digest.
3. Leave the bad version's objects in place. Deleting them breaks clients that
   already cached the manifest and are working correctly offline.
4. Ship the correction as a new, higher version.

Because every version keeps its own path, a rollback is one small write and
apps holding a cached pack are unaffected either way.

## What consumers see

```text
country-packs/v1/<country>/current.json          → pointer, mutable
country-packs/v1/<country>/<version>/pack.json   → manifest, immutable
country-packs/v1/<country>/<version>/assets/…    → approved assets, immutable
country-packs/v1/<country>/<version>/SHA256SUMS  → digests, immutable
```

Consumers should read `current.json`, fetch the versioned `pack.json`, verify
its digest and every asset digest, and only then promote the pack into their
cache atomically. On any failure they keep their previous cache.
