# Adding an Institution

Read [provenance-policy.md](provenance-policy.md) first. This page is the
mechanical part.

## 1. Verify before you write

Open the authoritative register for the country and find the institution.
Record what you actually saw, not what you expected to see.

| Country | Start here |
| --- | --- |
| PH | [BSP supervised institutions](https://www.bsp.gov.ph/SitePages/FinancialStability/DirBanksFIList.aspx) |
| US | [FDIC BankFind Suite](https://banks.data.fdic.gov/bankfind-suite/) (banks), [FinCEN MSB search](https://www.fincen.gov/msb-registrant-search) (wallets) |
| GB | [FCA Financial Services Register](https://register.fca.org.uk/) |

The legal name goes in `legalName` exactly as the register spells it. The name
consumers recognise goes in `displayName`.

## 2. Write the record

Create `data/<country>/<id>.yaml`. The filename must match the `id`.

```yaml
schemaVersion: 1
id: ph-example-bank
countryCode: PH
institutionType: bank        # bank | credit_union | wallet | card_issuer
legalName: Example Bank Corporation
displayName: Example Bank
aliases:
  - ExampleBank
regulatorIds:
  - authority: BSP           # must be declared in config/authorities.json
    id: "12345"
website: https://www.examplebank.com.ph
status: active               # active | inactive | merged
successorId: null            # required when status is merged
logo: null
sourceUrls:
  - https://www.bsp.gov.ph/SitePages/FinancialStability/DirBanksFIList.aspx
lastVerifiedAt: "2026-08-01" # the date you checked, not today's date by habit
```

Quote `id` values and dates so YAML does not reinterpret them as numbers.

## 3. Add the brand asset, or don't

Leave `logo: null` unless you have rights you can point at. A record with a
generic icon is complete and publishable.

If you do have an asset, put it at `assets/source/<country>/<id>.<ext>`, then
fill the block. `npm run verify:assets` reports the real hash, size, and
dimensions, so run it once and copy the values it gives you:

```yaml
logo:
  sourcePath: assets/source/ph/ph-example-bank.png
  outputPath: assets/ph-example-bank.png   # flat name, no subdirectories
  sha256: "…"
  mimeType: image/png
  byteLength: 8123
  width: 256
  height: 256
  sourceUrl: https://www.examplebank.com.ph/about/brand
  rightsStatus: permission_required
  rightsNote: Downloaded from the public brand page; redistribution terms not yet confirmed.
```

Only a code owner may set `rightsStatus: approved`, and doing so also requires
an entry in [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md) carrying the
marker `<!-- notice:<id> -->`. Validation fails without it.

## 4. Promote the preset

A record on its own changes nothing a consumer sees. Find the entry in
[`config/expentree-presets.json`](../config/expentree-presets.json) and flip it:

```diff
-{ "slug": "example-bank", …, "state": "pending_verification" }
+{ "slug": "example-bank", …, "state": "ready" }
```

`npm run validate` warns whenever a pending preset's record has become valid, so
you do not have to remember which ones are ready to promote.

An institution can exist in the registry without being a preset. Presets are the
curated app-facing catalog, not the whole dataset.

## 5. Regenerate and check

```bash
npm run generate && npm run ci
```

Commit the regenerated files under `generated/`. CI fails if they are stale.

## Common failures

| Message | Fix |
| --- | --- |
| `file must be named after its id` | Rename the file to `<id>.yaml` |
| `id must be namespaced by country` | Prefix the id with `ph-`, `us-`, or `gb-` |
| `authority "X" is not declared for PH` | Use a code from `config/authorities.json`, or add one in its own pull request |
| `does not cover institutionType` | The authority does not regulate that type — cite the right one |
| `duplicates … in PH` | A display name or alias collides after normalization; punctuation and spacing are ignored when comparing |
| `at least one authoritative source` | Active records need a regulator URL |
| `is in the future` | `lastVerifiedAt` is a date you already checked |
| `ready but "…" does not resolve` | The preset was promoted before its record landed |
| `committed output does not match` | Run `npm run generate` and commit the result |
