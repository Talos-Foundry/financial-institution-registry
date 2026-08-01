# Third-Party Notices

## Brand assets

No institution-specific brand asset is currently published. When one is
approved, it gets an entry below and a machine-readable marker of the form
`<!-- notice:<institution-id> -->`. The validator fails any pull request that
approves an asset without adding its marker here.

Entry template:

```markdown
### <Institution display name>

<!-- notice:<institution-id> -->

- **Asset:** `assets/source/<country>/<file>`
- **Obtained from:** <https://…>
- **Rights basis:** press kit terms / written permission dated YYYY-MM-DD
- **Reviewed by:** <reviewer>, YYYY-MM-DD

Trademark and logo are the property of <owner>. Used to identify the
institution within the application interface. No endorsement or affiliation is
claimed or implied.
```

## Data sources

Factual institution data is derived from public regulator and government
registers. These sources carry their own terms; consult each before
redistributing beyond what this repository publishes.

| Jurisdiction | Source | URL |
| --- | --- | --- |
| Philippines | Bangko Sentral ng Pilipinas — directories of supervised financial institutions | <https://www.bsp.gov.ph/SitePages/FinancialStability/DirBanksFIList.aspx> |
| Philippines | Philippine Deposit Insurance Corporation — list of banks | <https://www.pdic.gov.ph/list-of-banks> |
| Philippines | Cooperative Development Authority | <https://cda.gov.ph/> |
| Philippines | Securities and Exchange Commission | <https://www.sec.gov.ph/> |
| United States | FDIC BankFind Suite | <https://banks.data.fdic.gov/bankfind-suite/> |
| United States | NCUA credit union locator | <https://mapping.ncua.gov/> |
| United States | OCC corporate applications search | <https://apps.occ.gov/CAAS_CATS/> |
| United States | FFIEC National Information Center | <https://www.ffiec.gov/npw> |
| United States | FinCEN MSB registrant search | <https://www.fincen.gov/msb-registrant-search> |
| United States | NMLS Consumer Access | <https://nmlsconsumeraccess.org/> |
| United Kingdom | FCA Financial Services Register | <https://register.fca.org.uk/> |
| United Kingdom | Bank of England / PRA authorisations | <https://www.bankofengland.co.uk/prudential-regulation/authorisations/which-firms-does-the-pra-regulate> |
| United Kingdom | Companies House | <https://find-and-update.company-information.service.gov.uk/> |

## Software dependencies

Build and validation tooling only; none of it ships inside a country pack.

| Package | License |
| --- | --- |
| ajv, ajv-formats | MIT |
| yaml | ISC |
| typescript | Apache-2.0 |
| tsx, esbuild | MIT |
| vitest, vite | MIT |

## Not derived from

This project was inspired by the existence of
[`abdalrhman-alajlouni/BanksDataWorldWide`](https://github.com/abdalrhman-alajlouni/BanksDataWorldWide/)
but contains no data, images, or code from it. That repository disclaims any
guarantee of accuracy, completeness, or source provenance, and an MIT repository
license does not establish redistribution rights for third-party bank logos it
contains. Nothing from it may be imported here unless the item is independently
verified against an authoritative source and its provenance recorded.
