# Contributing

Thanks for helping. This registry's value is its provenance, so most of the
rules here are about evidence rather than code style.

## Before you start

- Read [docs/provenance-policy.md](../docs/provenance-policy.md).
- Adding or correcting an institution? Follow
  [docs/data-entry.md](../docs/data-entry.md).
- Found something that could mislead a consumer, or a rights problem with a
  published asset? Report it privately per [SECURITY.md](../SECURITY.md) instead
  of opening an issue.

## Setup

```bash
npm install
npm run ci
```

`npm run ci` is exactly what CI runs. If it passes locally it will pass in the
pull request, with one exception: the freshness advisory runs on a schedule, not
on pull requests.

## The rules a pull request must satisfy

Every one of these is enforced automatically:

- records and generated manifests match their JSON Schema;
- no duplicate ids, regulator ids, preset slugs, display names, or aliases
  within one country, compared with punctuation, spacing, case, and diacritics
  ignored;
- no unknown country, institution type, status, authority, or preset reference;
- active records carry at least one authoritative source and a verification
  date;
- verification dates are real calendar dates, not in the future, and not older
  than the freshness limit;
- websites and asset source URLs are HTTPS;
- a merged record names its successor, and successor chains do not loop;
- no asset reaches a pack unless its rights are `approved`;
- an asset's real bytes match its declared hash, size, dimensions, and format;
- no path traversal, no output path outside the pack's assets directory, and no
  SVG or animated content in published assets;
- committed output under `generated/` matches a clean regeneration;
- every approved asset has an attribution entry in
  [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).

## What gets a pull request rejected

- A source URL that is a search result, Wikipedia, or an aggregator. Cite the
  regulator.
- A logo taken from an image search, a favicon scrape, or another repository.
- `rightsStatus: approved` without a recorded rights basis and an attribution
  entry. Only code owners may approve an asset.
- A `lastVerifiedAt` set to today when the source was not actually opened today.
- Bulk imports of unverified records. Small, reviewable pull requests only —
  ideally one institution each.
- Anything expanding scope into the non-goals listed in the
  [README](../README.md): branch directories, BIN lookup, SWIFT/IBAN validation,
  exchange rates, contact details, or worldwide coverage.

## Scope of a good pull request

One institution, or one focused correction. A reviewer has to independently
check every factual claim against its source; a fifty-record pull request is not
reviewable and will be asked to be split.

Adding a new regulator authority to `config/authorities.json` is its own pull
request, separate from the records that use it.

## Style

TypeScript is strict; `npm run typecheck` must be clean. Keep comments for
things a reader cannot infer from the code — a rejected alternative, or why a
rule exists — rather than restating what the line does.

Data files are the actual product. Prefer clarity over cleverness, quote ids and
dates so YAML does not reinterpret them, and let comments carry reasoning that
does not fit a field.

## Reviews

Changes under `data/` and `assets/` require a code-owner review. Reviewers are
confirming provenance, not just syntax: expect to be asked where a fact came
from.
