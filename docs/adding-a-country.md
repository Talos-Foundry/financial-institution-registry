# Adding a Country

Countries are data. There is no enum to edit, no type to widen, and no test to
update — if you can write JSON and YAML, you can add your country.

Read [provenance-policy.md](provenance-policy.md) first. The bar for records is
the same everywhere: a regulator source, a verification date, and no guessing.

## The four steps

### 1. Declare the country

Add an entry to [`config/countries.json`](../config/countries.json):

```json
"KE": {
  "name": "Kenya",
  "locale": "en-KE",
  "currency": { "code": "KES", "symbol": "KSh", "minorUnitDigits": 2 },
  "defaultTimezone": "Africa/Nairobi"
}
```

- **Key** is ISO 3166-1 alpha-2, uppercase. The validator enforces it.
- **locale** is a BCP 47 tag and must end in `-<your country code>`. Output is
  English only for now, so `en-KE` rather than `sw-KE`.
- **minorUnitDigits is not always 2.** JPY uses 0, KWD and BHD use 3. Get this
  wrong and every amount in your country renders incorrectly.
- **symbol** is what a consumer expects to see. If your currency's script symbol
  renders unreliably across platforms, use the ISO code instead — AED and SAR do
  this deliberately, because a tofu box in a budgeting app is worse than letters.
- **defaultTimezone** is a fallback only. Apps confirm the device timezone with
  the user; countries spanning several zones just need a sensible default.

### 2. Declare who regulates

Add your country's authorities to
[`config/authorities.json`](../config/authorities.json). This is the part that
makes provenance checkable, so it deserves real care:

```json
"KE": [
  {
    "code": "CBK",
    "name": "Central Bank of Kenya",
    "covers": ["bank", "wallet"],
    "registerUrl": "https://www.centralbank.go.ke/bank-supervision/",
    "note": "Licences commercial banks and payment service providers."
  }
]
```

- **code** is short and uppercase, and records cite it in `regulatorIds`.
- **covers** lists which institution types this authority actually regulates.
  The validator rejects a record citing an authority that does not cover its
  type — a securities regulator cannot vouch for a credit union.
- **registerUrl** must point at the register itself, not the regulator's
  homepage. Open it before you commit it.
- **idPattern** is optional. Add it only with evidence of the real identifier
  format; a wrong pattern rejects valid contributions.

A pull request that only adds a country and its authorities is welcome. Records
can follow later, from you or someone else.

### 3. Add presets

Add your country to
[`config/expentree-presets.json`](../config/expentree-presets.json). Every
country needs at least one `ready` preset, so start with the generic three:

```json
"KE": { "presets": [
  { "slug": "cash", "type": "cash", "name": "Cash", "institutionId": null, "fallbackIcon": "cash", "generic": true, "state": "ready" },
  { "slug": "bank-account", "type": "bank", "name": "Bank Account", "institutionId": null, "fallbackIcon": "bank", "generic": true, "state": "ready" },
  { "slug": "credit-card", "type": "credit_card", "name": "Credit Card", "institutionId": null, "fallbackIcon": "card", "generic": true, "state": "ready" }
]}
```

Institution presets start as `pending_verification` and are promoted to `ready`
once their record exists. `npm run validate` tells you which are ready to
promote, so you never have to track that by hand.

### 4. Add records

Create `data/ke/` and follow [data-entry.md](data-entry.md). Records are checked
against your declared authorities automatically.

Then:

```bash
npm run generate && npm run ci
```

Commit the regenerated output under `generated/`.

## Choosing the right regulator

Prefer, in order:

1. **The prudential or central-bank register** — whoever licenses deposit-taking.
   This is the strongest possible evidence an institution exists and is real.
2. **The conduct or payments regulator** — for e-wallets and payment firms that
   are not banks.
3. **A deposit-insurance scheme** — good corroboration, but membership is not the
   same as authorisation.
4. **The company register** — establishes the legal entity, never its licence.

Not acceptable: search results, Wikipedia, aggregator sites, bank-comparison
blogs, or another registry project. Those may help you find where to look; they
are never the citation.

**Check the register's terms of use before citing it.** At least one register in
common use — the US NMLS — forbids extracting its data and forbids using it to
build a redistributed database, which is exactly what this project is. It is
barred here for that reason. If your regulator's terms say something similar,
say so in the pull request rather than working around it.

## What "verified" means

A person opened the register and confirmed the record against it on the date in
`lastVerifiedAt`. Not "a script fetched a page", and not "the bank's own website
says so".

Verifying beats guessing in ways that are hard to predict. In this registry's
first data pass, checking the register directly caught a bank that had merged
out of existence months earlier, a search result that returned only a phishing
clone of a real bank, two entries for the same bank where the obvious one was
"No longer authorised", and a regulator-listed website whose DNS record was
malformed and resolved nowhere. None of that is visible from the outside.

## Registers already scouted

Countries declared but without records yet. Accessibility was checked on
2026-08-03 from a single network, so "blocked" may just mean blocked from here.

| Country | Register | Notes |
| --- | --- | --- |
| SG | MAS Financial Institutions Directory | Reachable. Good starting point. |
| JP | JFSA licensed institutions | Reachable, published in English. |
| AU | APRA register of ADIs | Reachable. Covers banks, credit unions, building societies. |
| CA | OSFI "who we regulate", plus CDIC members | Both reachable. |
| HK | HKMA Register of AIs | Page loads but is JavaScript-rendered; the open API returned 502. Needs a browser. |
| AE | CBUAE licensing and supervision | Serves TLS but refuses scripted requests. Needs a browser. |
| SA | SAMA | Serves TLS but refuses scripted requests. Needs a browser. |
| IT | Banca d'Italia registers | Serves TLS but refuses scripted requests. Needs a browser. |

If you are local to one of these, you are far better placed than a script — you
know which brands people actually hold accounts with, which is the judgement the
curated catalog needs most.

## Things that will fail CI

| Message | Meaning |
| --- | --- |
| `country XX is not declared in config/countries.json` | Records were added before step 1 |
| `locale "xx-YY" does not end in -XX` | The locale and country disagree |
| `minorUnitDigits must be an integer 0-4` | Check your currency's real minor unit |
| `no authorities declared for XX` | Step 2 is missing |
| `XX has no presets` | Step 3 is missing |
| `authority "A" is not declared for XX` | The record cites an authority your country did not declare |
