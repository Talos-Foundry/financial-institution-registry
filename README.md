# Financial Institution Registry

A provenance-first, open registry of consumer financial institutions. It turns
reviewed source records into immutable, versioned **country packs** that
applications download.

Covers 11 countries and is open to more — [adding one](docs/adding-a-country.md)
is a config change, not a code change.

Every published institution carries an authoritative regulator or government
source, a manual verification date, and a stable identifier that survives a
rename. Brand assets are reviewed separately from the facts: unclear logo rights
produce a generic icon, never a missing institution.

> **Listing does not imply endorsement.** Institution names, logos, and
> trademarks belong to their respective owners. This project is not affiliated
> with, sponsored by, or endorsed by any institution it lists.

## Status

The pipeline is complete and enforced in CI. Record entry is deliberately not
automated: it requires a person opening each regulator's register and confirming
the entry.

**33 institution records across 3 countries**, published as country packs v0.1.1.
PH, US and GB carry verified records traced to the BSP, FDIC, FCA and FinCEN
registers. The remaining eight countries ship generic presets only until records
are entered. Curated entries awaiting verification are committed in
[`config/expentree-presets.json`](config/expentree-presets.json) as
`pending_verification`; each becomes shippable when its record lands and is
flipped to `ready`. See [docs/data-entry.md](docs/data-entry.md).

## Scope

**In scope:** retail banks, credit unions and building societies, consumer
e-wallets, and consumer card issuers, in English.

**Countries.** Philippines, United States and United Kingdom carry verified
institution records. Singapore, Hong Kong, Japan, UAE, Saudi Arabia, Canada,
Australia and Italy are declared with their regulators and generic presets,
awaiting records — contributions from people in those countries especially
welcome. Adding a country needs no code change; see
[docs/adding-a-country.md](docs/adding-a-country.md).

**Out of scope:** worldwide bank coverage, branches and ATMs, BIN or card-number
lookup, SWIFT/IBAN validation, exchange rates, Open Banking connectivity,
financial statements or rankings, customer-service contacts, automated logo
scraping, and automatic publication of unreviewed upstream changes.

## Quick start

```bash
npm install
npm run ci
```

`npm run ci` runs the typecheck, the validator, the asset verifier, the
generated-output check, and the tests — the same gate CI applies to every pull
request.

| Command | What it does |
| --- | --- |
| `npm run validate` | Every deterministic data rule; fails on any error |
| `npm run verify:assets` | Real bytes vs. declared hash, size, dimensions, format |
| `npm run generate` | Rebuilds `generated/country-packs/` |
| `npm run generate:check` | Fails if committed output is stale |
| `npm run generate:icons` | Re-renders the generic icons (maintenance only) |
| `npm run freshness` | Advisory report on aging verification dates |
| `npm run publish:release` | Stages a release bundle into `release/` |
| `npm test` | Vitest suite |

## Layout

```text
data/<country>/        one reviewable YAML record per institution
assets/source/         reviewed brand assets, by country
assets/generic/        original fallback icons (cash, bank, wallet, card)
config/                countries, regulator authorities, curated presets, policy
schemas/               JSON Schema for records and for generated packs
src/                   validation, generation, and image-inspection library
scripts/               the executable entry points behind the npm scripts
generated/country-packs/  committed pack output, byte-for-byte reproducible
tests/                 Vitest suite
```

## The consumer contract

Applications read generated packs only; they never import registry source files.

```text
country-packs/v1/<country>/<packVersion>/pack.json
country-packs/v1/<country>/<packVersion>/assets/…
country-packs/v1/<country>/<packVersion>/SHA256SUMS
country-packs/v1/<country>/current.json
```

`pack.json` conforms to [`schemas/country-pack-v1.schema.json`](schemas/country-pack-v1.schema.json).
Packs are immutable: a new version is a new path, and prior versions stay
readable so installed apps can keep using a cached manifest or roll back.

`defaultTimezone` is a fallback only. Apps should detect the device IANA
timezone and let the user confirm it; timezone is not locked to country.

Packs contain data and images only — never executable code, translations,
financial rules, or navigation links. Consumers should pin the `schemaVersion`
they support and fall back to their last compatible cache on anything newer.

## Contributing

Read [`.github/CONTRIBUTING.md`](.github/CONTRIBUTING.md) and
[`docs/provenance-policy.md`](docs/provenance-policy.md) first. Adding a whole
country? See [`docs/adding-a-country.md`](docs/adding-a-country.md). In short:
regulator sources establish that an institution exists and what its status is;
institution websites establish consumer display names; search results,
Wikipedia, and crowdsourced directories are discovery aids only and are never
cited as sources.

## Licensing

Three parts, spelled out in [LICENSE](LICENSE): code, schemas, and config are
MIT; registry data and the generic icons are CC BY 4.0; institution logos and
trademarks are **not** licensed by this repository and carry their own recorded
terms. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Report security or data-integrity concerns via [SECURITY.md](SECURITY.md).
