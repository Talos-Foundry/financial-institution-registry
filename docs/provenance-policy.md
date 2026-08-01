# Provenance Policy

## Source hierarchy

**Authoritative — establishes that an institution exists and what its status
is.** Regulator and government registers only. These are the sources that may
appear in `sourceUrls`, and the authorities that may appear in `regulatorIds`
are declared per country in [`config/authorities.json`](../config/authorities.json).

**Supporting — establishes how an institution presents itself.** The
institution's own official website may establish the consumer `displayName`,
common `aliases`, and brand-resource links. It never establishes legal status.

**Discovery aids — never cited.** Search results, Wikipedia, crowdsourced
directories, aggregator sites, and other registry projects may help you find
where to look. They are not evidence. Do not put them in `sourceUrls`.

## What every published institution must have

- at least one authoritative source URL;
- the date it was last manually verified, in `lastVerifiedAt`;
- a stable registry id that does not change when the display name changes;
- a status of `active`, `inactive`, or `merged`, with a successor when merged;
- a reviewer identity, recorded in Git history;
- no unresolved schema or provenance validation errors.

"Manually verified" means a person opened the authoritative source and confirmed
the record against it on that date. It does not mean a script fetched the page.

## Stable identifiers

An id is a promise to consumers. `ph-bpi` must refer to the same institution
forever, even if it rebrands.

- Namespaced by country: `ph-`, `us-`, `gb-`.
- Kebab-case, derived from the institution as known at creation time.
- Never renamed. If a name changes, change `displayName` and add the old name to
  `aliases`.
- Never reused for a different institution.

When an institution merges into another, keep its record, set `status: merged`
and point `successorId` at the survivor. Consumers holding the old id can then
follow it rather than losing the reference.

## Brand assets

Institution names and regulator facts are separate from logo rights. A valid,
publishable record does not require a branded image.

- Never take an image from a search engine result.
- Prefer an official press or brand kit, or written permission.
- Record the source URL and a concise rights note beside every image.
- Store normalized raster output. SVG and animated formats are rejected from
  release artifacts because they can carry active content.
- Strip unnecessary metadata and stay inside the byte and pixel ceilings in
  [`config/policy.json`](../config/policy.json).
- Preserve original source files only when their terms allow redistribution.
- When rights are unclear, use a generic icon. That is a normal outcome, not a
  failure.

`rightsStatus` has three values and only one of them ships:

| Value | Meaning | In a pack |
| --- | --- | --- |
| `approved` | Rights confirmed and recorded in `THIRD_PARTY_NOTICES.md` | Asset is published |
| `permission_required` | Asset exists, rights not established | Generic icon |
| `generic_only` | Deliberate decision to use a generic icon | Generic icon |

Approving an asset requires a code-owner review and an attribution entry. The
validator fails any approval missing its `<!-- notice:<id> -->` marker.

Have counsel or a qualified reviewer confirm the trademark and logo policy
before the first branded asset is published publicly.

## Generic presets are not institutions

Cash, Bank Account, and Credit Card are application concepts. They carry
`institutionId: null` and must never be presented as registry-verified legal
entities.

## Corrections

A factual error in a published pack is fixed by a new pack version, never by
rewriting a published one. If a record turns out to be wrong in a way that could
mislead someone, report it through [SECURITY.md](../SECURITY.md) rather than
opening a public issue.
