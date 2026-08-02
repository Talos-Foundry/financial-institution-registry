# Decisions

## Settled before scaffolding

| Decision | Choice |
| --- | --- |
| Repository | Public and open source from the start, standalone, not a fork |
| Countries | PH, US, GB |
| Output language | English |
| Scope | Curated consumer institutions, not every bank worldwide |
| Identity | Official regulator/government sources establish existence and status |
| Logos | Reviewed independently from factual data; unclear rights → generic icon, never a blocked institution |
| Packs | Immutable and versioned |
| Consumers | Bundle PH; download US/GB |

## Chosen while scaffolding

These eight were listed as open in the project handoff. Defaults were picked so
the repository could be built and enforced end to end. Each is reversible;
revisit any of them deliberately rather than by accident.

### 1. Repository and package names

`Talos-Foundry/financial-institution-registry`. The npm package name is
`@talos-foundry/financial-institution-registry` and the package is `private`.
Nothing is published to npm for v1 — the deliverable is data, distributed as
country packs, not a library.

### 2. Source record format: YAML

One `.yaml` file per institution under `data/<country>/`, named after its id.
YAML over JSON because these files exist to be read in review: comments can
carry the reasoning behind a rights note or an odd status, and diffs stay small.
Generated output is JSON, since it is read by machines.

### 3. Freshness window: 365-day hard limit, 180-day advisory

`config/policy.json` → `freshness`. A pull request fails when an active record's
`lastVerifiedAt` is in the future or more than 365 days old. The scheduled
freshness workflow warns from 180 days.

The split exists so contributions do not fail for reasons unrelated to the
change at hand: an unrelated record aging out overnight should be a nudge to
maintainers, not a broken build for a contributor.

### 4. Release integrity: SHA-256 checksums, signing deferred

Every pack directory ships a `SHA256SUMS`, and `current.json` repeats the digest
of `pack.json`. Artifacts are not signed yet.

Signing is worth adding, but only with an answer to key custody and to how a
mobile client obtains and rotates the trusted public key — pinning a key in an
app binary that ships on a store cadence is exactly the coupling that country
packs exist to avoid. Until that is designed, checksums over HTTPS from a
least-privilege bucket are the honest guarantee, and `SECURITY.md` says so.

### 5. Authority mapping: declared per country in `config/authorities.json`

Each country declares which authorities a record may cite, which institution
types each covers, and an optional identifier format. The validator rejects an
undeclared authority, an authority that does not cover the record's type, and an
identifier that does not match the declared format.

Non-bank wallets and card issuers were the open part of this question:

- **PH** — BSP, whose e-money issuer licensing covers the major consumer
  wallets. CDA for cooperatives, SEC-PH for corporate registration.
- **US** — FinCEN MSB registration is the federal citation for wallets that are
  not banks, corroborated by NMLS state money transmitter licensing. FDIC, OCC,
  and FRB cover banks; NCUA covers credit unions.
- **GB** — the FCA register covers banks, building societies, credit unions,
  e-money institutions, and consumer credit firms under one firm reference
  number, with the PRA for dual-regulated deposit takers.

`idPattern` values are deliberately permissive. Tighten one only with evidence
of the real identifier format; a wrong pattern fails valid contributions.

### 6. Logo rights approval: CODEOWNERS

`assets/` and `data/` require a code-owner review, so no record can reach
`rightsStatus: approved` without one. Approval additionally requires an
attribution entry in `THIRD_PARTY_NOTICES.md`, which the validator enforces.

The handoff's instruction still stands: have counsel or a qualified reviewer
confirm the trademark and logo policy **before** the first branded asset is
published. Nothing about this repository's mechanics substitutes for that.

### 7. Generated output: committed to `main`

The handoff requires a pull request to fail when "generated files differ from
committed generated output", which only means something if that output is
committed. `npm run generate:check` rebuilds in memory and compares byte for
byte, so a data change that forgets to regenerate is caught in review, and the
diff shows exactly what a consumer will receive.

This is why `packVersion` and `generatedAt` are reviewed values in
`config/policy.json` rather than derived from the clock: a wall-clock timestamp
would make every regeneration a spurious diff and make the check meaningless.
Both are bumped in the pull request that cuts a release, so the released
artifact is byte-identical to what is committed.

### 8. Supabase publishing: deferred, no credentials in the repository

`npm run publish:release` stages the exact bytes to upload and the checksums to
verify them, then stops and prints the manual steps. It performs no network
calls.

Still to decide: the Supabase project and bucket, the public-read policy, and
the CI publisher identity — which must be scoped to write only the
`country-packs/` prefix. See [publishing.md](publishing.md).

## Resolved at first data review (2026-08-02)

Nine calls were flagged before the v0.1.0 release. Three were resolved with
evidence, one changed a record, one changed the catalog, and four stand as
originally decided.

**Consumer brands whose issuing entity is another record get a preset, not a
record.** Venmo is a DBA of PayPal, Inc. per FinCEN, so the Venmo preset points
at `us-paypal`. Discover Bank merged into Capital One, N.A., so the Discover
preset points at `us-capital-one`. Both ship the name a user recognises while
the records stay factually true about who the legal entity is. This is why no
brand-level preset mechanism was built: the existing `institutionId` link
already expresses it, and two presets may share one institution.

**Empty `regulatorIds` stands, for PH and the US wallets.** Neither BSP's
directory nor FinCEN's registrant search publishes a per-entity public
identifier. The only candidates are internal database keys, which no one could
independently check. An absent identifier is honest; a fabricated-looking one
is not.

**Revolut stays on the e-money entity.** Both `Revolut Ltd` (FRN 900562) and
`Revolut Bank UK Ltd` (FRN 981170) are authorised, so the register cannot settle
which entity a given consumer holds. The e-money entity matches the app's
`ewallet` preset and is the long-standing consumer entity. If the banking entity
becomes the account holder, that is a new record and a preset repoint — the same
move as Discover, not a schema change.

**Three PH websites were checked properly rather than asserted.** BDO presents an
Extended Validation certificate naming `O=BDO Unibank, Inc.`, which is stronger
confirmation than the original claim. China Bank resolves globally and merely
refuses connections from outside the Philippines. Security Bank was a genuine
defect: the host BSP lists resolves nowhere, against multiple public resolvers,
and the record now carries the working domain with the reasoning attached.

**NMLS stays barred.** The reading of its terms was mine, not a lawyer's, and it
should still get a legal eye. It stands because the risk is asymmetric: FinCEN
already covers the same records federally, so excluding NMLS costs almost
nothing, while being wrong the other way means violating the terms of a source
on a publicly redistributed dataset.

**Normalised legal names and the ignored BSP `Status` field stand as decided,**
both documented at their point of use.

## Added beyond the handoff

**Preset lifecycle (`state: ready | pending_verification`).** The handoff
requires the validator to fail on an unknown preset reference, and separately
names a curated catalog whose records do not exist yet. Both cannot hold at once
without a way to say "intended, not yet verified".

So `config/expentree-presets.json` carries the full curated catalog with an
explicit state. `ready` entries must resolve to an active, verified record and
are the only ones generated into packs; `pending_verification` entries are the
editorial backlog and are never emitted. The validator warns when a pending
entry's record becomes valid, so promotion is a visible, deliberate step.

The alternative — keeping the backlog in prose — would have left the target
catalog unchecked by anything.
