# Glow Ventures Family Office — Investor Cockpit

A Vite + React + TypeScript single-page dashboard for the Glow Ventures Family Office.
The book is assembled offline from **PDF statements issued by several wealth
platforms** and baked into `src/data/glowData.ts`; the display layer converts INR
(the base currency) into the selected display currency.

## How to ship — read this first

*"this is a live dashboard and main will keep moving but the code will not
unless something is pushed … i want things pushed"* — the family, 24 Sep 2026.

- **Default: push, open the PR, and merge it to `main` yourself** as soon as
  `build` and the checks for what you changed are green. Do not leave a fix
  waiting on a PR. Hold a PR open only when the user says so in that request
  (for example "do not merge until I tell you").
- **Label every PR `automerge`** unless the user says to hold it (the family,
  16 Nov 2026: "Automatically merge once done always"). CI's last job squash-merges
  it into `main` once every job passes, so no one waits on CI. If another check
  fails, `main` changed a generated file it also changes, or `main` already has its
  stage letter, it comments instead (`.github/scripts/merge-on-green.sh`, Stage 10ou).
- **Be quick.** Run the checks that cover the change: `build`, the relevant
  suite, and `ONLY=<routes>` for the pages you touched. A full `check:pages`
  sweep is not needed before every merge.
- **Stage notes are short** and go at the end of the newest
  `docs/history/stages-N.md` (heading `### Stage 10xx — …`, a few bullets; start a
  new file when one passes ~350 KB). Do not grow this file with history.
- Before merging, `git fetch origin main` and compare the stage HEADINGS (letter
  and title) across `CLAUDE.md` and `docs/history/*.md` against main's tip. Two
  sections can land under one letter with no conflict marker.
- On a merge, union the `ctx` literal in `scripts/check-pages.mjs` (every key
  must name a declared probe), and REGENERATE generated files (`glowData.ts`,
  `docs/BOOK-REPORT.md`, reports) rather than trusting a text merge.

## Where the history is

This file is the working guide. Everything it used to carry — the reasoning,
measurements and defects behind every rule, stage by stage — is kept verbatim in
`docs/history/` (see its `README.md` for which file holds which stage). A code
comment citing "CLAUDE.md §…" or "Stage 10xx" resolves there:
`grep -n 'Stage 10ak' docs/history/*.md`. Read the stage before changing the
code it describes.

**Return cards' method:** `docs/RETURN-COVERAGE-REVIEW.md` (4 Nov 2026, Stage 10lf) records
why the cards measure from the first value on record, the rules the family approved, and
the data defects still open. It is built in Stages 10la and 10le. Read it before touching
`availableCardReturns.ts`, `periodRules.ts`, `periodLine.ts` or the ICICI, MOPWM or NSE records.

## The standing rule

**Preserve established work (12 November 2026, user instruction):** financial
audit additions are advisory. Preserve the dashboard's established figures,
coverage, curated assumptions and working edit/publication flows. New audit
metadata must not erase values, discard family corrections, blanket-disable
returns or add review-expiry gates. Keep existing source-validation and stale-
overwrite protections. Prove numerical improvements before changing established
results; missing evidence in a new audit is not permission to downgrade them.

**Latest verified data (15 October 2026):** always select the newest usable source record for each
metric when new documents arrive. Money-weighted returns use the newest account closing valuation
with matching reconciled dated capital through that valuation date, independently of an older
security-by-security holdings appraisal. Every return surface reads the same selected record.
Retain the last verified record when a newer source is incomplete, name that newer source's date
and gap, and show the actual measured end date and account coverage on the card. Live quotes never
establish missing cash-flow history or permit advancing a statement's date to today.

Verified full unit ledgers may establish FY opening units against an archived 31 March
NAV, joined by exact ISIN, or the fund's own dated NAV. Historical references under
`scripts/ingest/reference/` establish return openings only; they never change statement
holdings or insert live prices into the book. Nil origins, retired classes, distributions
and transfers require their own source evidence. `docs/RETURN-COVERAGE.md` lists the current
account coverage and remaining records.

**No figure is ever fabricated.** If the source doesn't carry a number, the UI
renders `—` with a reason. Not a zero, not an estimate, not an interpolation, not
a plausible default.

- A metric needing data the model doesn't carry renders `—` until an ingest
  supplies it.
- **An empty book renders an empty state, never zeros.** `PortfolioContext`
  exposes `bookIsEmpty` and `<Gate>` in `src/App.tsx` stops every analytics route
  on it.
- A price the quote feed couldn't supply keeps its statement mark and is flagged
  not-live.
- The ingest classifier writes `null` for a field it can't determine; a file it
  can't place goes in a "could not classify" section, never under a guess.
- **A preview/sample figure must never be arithmetic on the family's own money**,
  and **must never assert a fact about a real, named counterparty**. Test: would
  it still be honest if the badge were cropped out of a screenshot?
- A fabricated field is retired by deleting it from the TYPE, not just the render.

## The presentation half

**A measured zero and an absent measurement must never look the same.**
`src/components/Absent.tsx` is the one place that renders absence —
`AbsentValue`, `absentTile(reason, hint)`, `AbsentCell`, `AbsentSection` — and
every one takes the reason as a required argument.

- **Never blend a missing value into a total as zero** — `sumOrNull` in
  `src/lib/analytics.ts`.
- **A figure that exists for SOME accounts is shown for those and the rest are
  named**, including in the total's own caption. **The Returns attribution table and Morning CIO Gain / Loss and return cards show the covered subset**, as requested in Stages 10gh and 10gm: each is labelled “available data” and its info button names the covered amounts, included accounts and missing source records. A short history card is labelled “Return over available history”, never an annualised rate. Other whole-portfolio pooled figures are struck over every account holding value or shown as `—`
  with the unmeasured accounts named (`nothingToMeasure`, `measuredAccountsReturn`
  in `src/lib/returns.ts`; Stage 10fc).
- **A COMPUTED zero is legitimate and stays**, with its reason on the face.
- **A caption must neither narrow nor widen the figure it describes.**
- **A total must tie to its own columns.**
- `check:pages`' on-screen `₹0` / `0.00%` findings are leads, not verdicts.

**Assumed continued ownership (22 October 2026, user-authorised):** where a dated
share/unit balance exists by the selected opening and no later recorded purchase,
sale, withdrawal or transfer contradicts it, period calculations may carry those units forward
at published historical prices. Label every affected figure as assumed and put
the short owner-specific explanation behind its info button. Apply checked splits
and gross dividend entitlements; never treat dividend-adjusted prices as unit
valuations. Prefer a usable statement return, avoid counting an account twice,
and keep unknown purchase costs, private valuations and earlier ownership absent.
The canonical statement book, source dates and verified records remain intact.

**Market close for fully dated holdings (30 October 2026, user-authorised; Stage 10jo):**
a listed share or fund whose every purchase and sale is dated (trades, lot register
or reconciled purchase record) closes its holding XIRR on its dated market price or
NAV, under the rule above: labelled "assumed", the owner named in the hover, and
the statement's close kept wherever a later trade is on record. Its YTD opens on the
units the record shows on 1 January at 31 December's close. The CAGR column is gone
from every picker (XIRR covers it); the methodology column still names CAGR for one
purchase.

## Calculation standards

*"logical calculations need to be correct as per the industry standards"* — the
family, 21 Oct 2026, after a full audit (Stage 10fz, `docs/CALCULATION-AUDIT.md`).
Before adding or changing any figure, hold it to these; a page that cannot meet
one renders `—` with the reason.

- **A return counts everything the money earned:** unrealised + realised +
  dividends/distributions (gross of TDS; paid out or reinvested), over capital
  deployed (cost held + cost of units sold). Never unrealised ÷ cost alone, and a
  hover's worked arithmetic must carry every term the figure does.
- **One measure per question, named on its face.** HPR is cumulative. CAGR only
  for ONE purchase held a year or more (staggered money → XIRR). XIRR solves the
  dated external flows plus the terminal value on its own valuation date. Under a
  year every measure shows the absolute return, named so — an XIRR or CAGR picked
  included, a hover included; only debt is annualised under a year
  (`mayAnnualise`, Stage 10hk). A period return with dated flows is Modified Dietz or
  TWR, never gain ÷ (opening + all capital in). Compare a money-weighted figure
  only with a money-weighted benchmark (PME).
- **Every surface for one question reads the same selected record** (the
  standing rule) — never a second set of inputs for the same window.
- **Numerator and denominator cover the same set:** same accounts, member scope,
  dedupe, basis (statement/live), date and asset sleeve. Weights sum to 100% (or
  name the residual); active weights against an index are over the classified,
  like-for-like sleeve.
- **No survivorship:** exited holdings and closed mandates stay in since-inception
  gain and capital deployed; written-off lines are named where they cannot be
  struck.
- **Private markets (ILPA):** DPI = distributions ÷ paid-in, RVPI = NAV ÷ paid-in,
  TVPI = DPI + RVPI; distributions are the same cash the IRR counts; a payout
  after the NAV date is inside the NAV; return of capital is not income.
- **Indian tax:** short-term means held not more than 12 calendar months (listed
  equity / equity funds), 24 for unlisted; long-term starts on the anniversary +
  1 day; specified (debt) funds bought on/after 1 Apr 2023 are never long-term;
  ST/LT is per LOT; FY is 1 Apr – 31 Mar; dates are IST; the ₹1.25 L s.112A
  exemption is per person per FY.
- **Concentration is by issuer or fund**, never by share class or key variant.
- **Never a constant in place of a market fact** (an FX rate, a price, a NAV):
  the last fetched value with its date, or `—`.

## Layout

One line per area; the history files explain each in depth.

- `src/pages/*` — one file per route (see `src/App.tsx`); `src/lib/nav.ts` is the
  one nav table read by the sidebar and every breadcrumb (`PageNav`).
- `src/lib/types.ts` — the canonical model. Read this first.
- `src/context/PortfolioContext.tsx` — loads the book; `portfolio` (live overlay),
  `statementPortfolio` (never touched by a feed), `basis`; applies the overlays
  (`applyQuotes`, `applyFundNavs`, corporate-action gate, depository rows) and the
  member scope (`scopePortfolio`, `src/lib/memberScope.ts`) at ONE seam.
- `src/lib/analytics.ts` — shared aggregation: `sumOrNull`, `dedupedPositions`,
  `currentHoldings` (closed rows and the ₹1,000 speck floor), `holdingBucket`
  (which section a holding sits in, incl. `CASH_EQUIVALENT_KEYS`),
  `readerClassOf`, `marketSides` / `publicPrivateSplit`, `costCoversSet`,
  `measuredReturn` / `holdingReturn`, `isValuedAtCost`.
- `src/lib/fifo.ts` + `shared/fifo.mjs` — FIFO, the one return (Stage 10fb):
  `(unrealised + realised + income) ÷ (cost held + cost of units sold)`; a whole PMS
  mandate is struck on its capital (`fifoTotals`).
- `shared/holdingPeriod.mjs` (+ `src/lib/ltDate.ts`) — the one s.2(42A) holding-period rule
  for build and browser; `src/lib/concentration.ts` — concentration by fund / ISIN
  (`concentrationNames`), never by share-class key (Stage 10fz).
- `src/lib/accounts.ts` (registry), `securityKey.ts` (join key), `securityLabel.ts`
  (one name per key), `schemeLabel.ts` (AMFI scheme names by ISIN), `sectors.ts`
  (one classification: screener.in for every listed company, by NSE symbol or
  BSE code, off its Broad Industry; a fund filing, then the statement, only where it
  has no page — Stage 10md; Sector Composition counts equity lines only).
- `src/lib/groupAxis.ts` (Category / Asset class / Basket / All Securities axes),
  `familyTaxonomy.ts` (the family's review-cited baskets and asset classes),
  `drilldown.ts` (which holdings are behind a figure; `/holdings`).
- `src/lib/lookthrough.ts` + `useStockExposure.ts` — `companyExposure`: one
  definition of exposure to a company (measured half + DERIVED fund half, never
  added into NAV). `heldThrough.ts` — every way one company is held.
  `insideMovers.ts` / `fundDisclosures.ts` — companies inside AIFs and mandates.
- `src/lib/tranches.ts` (the family's dated capital, `capitalRollup`,
  `capitalReturn`), `datedCapital.ts` (money-weighted rate where a row is whole
  accounts, or holdings whose trades or lots date every unit — `holdingFlows.ts`,
  Stage 10fw), `txnLedger.ts` (capital and trades as one row set — never added),
  `txnAxis.ts`, `txnSort.ts`, `txnRollup.ts`, `ledger.ts` (runtime dated record
  from `public/audit/`), `capitalCalls.ts`, `fundReturns.ts`, `privateBook.ts`
  (Private Market's one model; brand grouping via `brandOf`/`BRAND_OVERRIDES`),
  `investmentProfiles.ts` (supplied strategy/description, matched by identity —
  security key → ISIN → name → brand → folio; Stage 10eo),
  `investedOn.ts` (a holding's Invested on and its dated trades, every holdings
  table; built off `Position.tradeRecord` / `BOOK_HOLDING_TRADES` from
  `scripts/lib/holdingTrades.mjs`; Stage 10fm; through splits, bonuses and
  demergers, `Position.actionRecord` from `scripts/lib/shareActions.mjs` and
  `shared/demergers.mjs`, Stage 10ly).
- `src/lib/privateRounds.ts` + `pages/PrivateCompany.tsx` — a private company's
  funding rounds, valuations and stake (`/private-company/:id`, Private Market's
  valuation columns), off `src/data/privateRounds.json`: public reporting, every
  round sourced, never a value for the holding (Stage 10ko). Inc42's weekly funding
  rows (Glow Central Research's News → Private Market) and the headlines naming each
  company join it from `src/data/privateMarketNews.json` — exact-name match, folded
  onto a researched round only on evidence (`scripts/lib/privateFunding.mjs`; Stage 10kt).
- `shared/realEstate.mjs` + `shared/propertyTax.mjs` — Real Estate's record (entered on
  the page, kept in the shared store) and the capital gains tax on selling a
  property today: the Cost Inflation Index table, the 2024 rules, per owner,
  residence from `shared/owners.mjs`. **Add each year's CII when CBDT notifies
  it (July)**; until then the indexed figure shows — (Stage 10hj).
  `shared/propertySheet.mjs` — its bulk-entry Excel template and upload reader
  (every form field; a file saves whole or not at all; Stage 10ig).
- `src/lib/bookNav.ts` + `bookNavBook.ts` — the whole book's NAV series (every
  investment, its latest valuation plus capital since; the NAV card and the
  drawdown read it as `navHistory`; Stage 10ge). `assumedBookNav.ts` — the NAV
  card's line with the demats' listed shares at every published close, assumed
  held from their statements (`assumedHolding`, the Returns tab's one rule; Stage 10iz).
- `src/lib/navSeries.ts`, `benchCompare.ts` (the NAV card's one start, one end for the book and
  every benchmark; it starts only on `comparableStarts` in `bookNav.ts`, Stage 10iv),
  `attribution.ts` (no caller; kept, tested),
  `benchmarks.ts` (seven indices, name-checked), `cardBenchmark.ts` (a return tile against the index on the same dated money; Stage 10ji), `holdingBenchmark.ts` (each Monitor row's own index — manager's printed benchmark, AMFI size class, fund category — on the row's dated money, under its return; Stage 10kd), `lineBenchmark.ts` (the Returns attribution table's Benchmark return: each row's units in their own index on their own money, on the Return column's measure; Stage 10mr), `indexSectors.ts` (their sector
  weights off NSE's factsheets, through `resolveSector`; Stage 10fe), `indices.ts`, `periodReturns.ts`
  (Morning CIO Returns tab), `segmentReturns.ts` (its attribution section:
  FIFO gain and contribution by any axis, tied to the Gain / Loss tile; its
  Sector axis is `sectorRollup.ts`, Sector Composition's own sectors and sets, Stage 10gs;
  its Portfolio Monitor holding columns are `lineHoldingFigures.ts`, Stage 10hz),
  `capitalBridge.ts` (the tab's start → money in/out → gain → end bridge, gain split
  only by a statement P&L or fund unit record; Stage 10gu), `ytdAvailable.ts` (the
  Monitor's YTD, every row from 31 December or a dash, Stage 10jl, 10nv; the cards' YTD from the first dated value this year;
  any period's open, `periodSelection` + `periodRules.ts` for Morning CIO's three
  return cards, Stage 10la; `periodLine.ts`, the NAV chart drawn as the card, Stage 10le; `useReturnSelection.ts`, every Returns-tab
  period on that one selection, and `selectionMarket.ts`, Market performance over its units, Stage 10lg), `useMarketReturns.ts` +
  `marketHistoryStore.ts` (public histories kept in the browser, warmed by Morning CIO),
  `returnMeasures.ts`, `returnColumns.ts`.
- `scripts/lib/tradeOpenings.mjs` — a PMS account's 31 Dec / 31 Mar value rebuilt from its own from-inception ledgers at
  exchange closes (`opening-closes.json`, `npm run build-opening-closes`), kept only where it reproduces the manager's
  totals; `BOOK_TRADE_OPENINGS`, read by `withTradeOpening` in `availableCardReturns.ts` (Stage 10ni).
- `src/lib/fundNavs.ts` (AMFI NAV overlay; never sets `live`; depository cash and
  fund rows on the live basis only), `depositoryShares.ts`, `recordedHoldings.ts`,
  `corporateActions.ts`, `dailyMovers.ts`, `quotes.ts`, `quoteCache.ts`,
  `upstreamStatus.ts` (the cause picks the headline).
- `src/lib/tableView.ts` + `components/SortHeader.tsx` + `sortedColumn.ts` + `columnDrag.ts` +
  `viewMemory.ts` — every table sorts, every column but the first drags, the
  arrangement is remembered. `components/TreeTable.tsx` — rows open into rows of
  the same table, never a table in a cell.
- `src/lib/enteredCalls.ts` + `functions/api/capital-calls.js`, `enteredProfiles.ts` +
  `functions/api/investment-profiles.js`, `tileSets.ts` +
  `functions/api/tile-sets.js` — the shared store: one JSON file on the repo's
  `dashboard-store` branch, written with `GLOW_GITHUB_TOKEN` (`shared/dashboardStore.mjs`,
  Stage 10ex; the repo is public, so everything saved there is public).
- `src/lib/statementUploads.ts` + `functions/api/statement-uploads.js` — the
  Statement Library's one upload (files or folders): each file a blob on the
  repo's `statement-inbox` branch (`shared/statementInbox.mjs`), read into the
  book by `scripts/ingest/github-statements.mjs`: routine PDFs/Excel publish a
  complete verified data version on `statement-publications` without an app
  rebuild. Scans/ZIPs use `scripts/ingest/intake-uploads.mjs` and its codex PR
  after CI/review. See `docs/RAPID-STATEMENTS.md`. Exact document versions must
  be verified live before its inbox bytes are cleared. Never push/reset main or
  waive a failing baseline gate. See `docs/STATEMENT-PUBLICATION.md` (Stage 10gg).
- `scripts/ingest/lib/publication.mjs` — the matching, format/field coverage and
  provenance boundary. Preserve the builder's `statementRecord` pointers for
  valued and unpriced holdings; never infer source by equal amounts. Canonical
  data, normalized documents and audit/ledger projections share the revision
  discovered at `/publication.json`. Unknown layouts/identity conflicts stay held.
- `src/lib/holdingDocuments.ts` + `components/UploadDocuments.tsx` — Private Market's Upload documents: any file filed
  under a company or fund on the statement inbox (`subject`; non-statements `stored`), listed in its Portfolio
  Library folder (Stage 10kx).
- `src/lib/priceAlerts.ts`, `watchlist.ts`, `researchLevels.ts`/`researchSync.ts`
  — price alerts (per browser) and the send to Glow Central Research.
- `src/lib/searchIndex.ts` + `components/SmartSearch.tsx` — the top-bar search.
- Documented no-callers, kept on purpose: `familyInputs.ts`, `alertEngine.ts`,
  `marketCap.ts`, `series.ts`, `deals.ts`, `household.ts`, `chatContext.ts`,
  `munsChat.ts` / `components/MunsChat.tsx` (chat paused), `attribution.ts`.
- `shared/*.mjs` — code shared by the build and the browser: `aifCategory`
  (SEBI category, `FAMILY_MARKET_SIDE`, `DECLARED_AIF_CATEGORY`), `owners`,
  `separateInvestments`, `keptUnvalued`, `reviewHolders`, `reviewPrivateJoin`,
  `sectors`, `securityKey`, `nameMatch`, `lotSettlement`, `corporateActions`,
  `polycabSources`, `upstoxQuotes` / `upstoxInstruments`, `seriesReturns`,
  `statementBytes` (an upload's bytes are the format they claim). A new
  one ships with its `.d.mts`.
- `functions/api/*` — Cloudflare Pages Functions (see Live layer).
- `scripts/ingest/*` — the statement intake (see Ingest).
- `src/data/glowData.ts` — the generated book. **Never hand-edit.**

## The data model

**Sources.** Statements from several wealth platforms live in `source/`, one
folder per delivery (`source/README.md` has the rule for adding the next one).
`npm run coverage:source` accounts for every leaf file and exits non-zero if any
is unread; `docs/SOURCE-COVERAGE.md`, `docs/BOOK-REPORT.md` and
`docs/EXTRACTION-REPORT.md` carry the counts — read them, never copy counts into
prose. Bharat's HDFC NSDL statement in `august-2026-e/` is a photographed scan,
read by OCR and published only because the page checks every row (Stage 10gk).
Two LKP workbooks in `october-2026-c/` never arrived — the mail server replaced
each with a removal notice — and stay listed as never arrived until LKP re-sends
them. The adviser's consolidated review
workbook, the family's investment register and MOPWM's family transaction
report (`october-2026-e/`, Stage 10hu) are read and are not statement
sources: no extractor reads them. They supply dated records where a statement
has none: the review values the private book, and the review, the register and
the report supply costs, while the register also dates four holdings' money
(Stage 10mv, `scripts/lib/registerRecords.mjs`), and its day stands where it and the review date one payment differently — Zepto, Ankita's Transition VC (Stage 10ne, the family's choice). A monthly drop reissues the same filenames, so
extraction mirrors each archive's own path under `source/`.

**Accounts.** One row per account, regenerated from `BOOK_POSITIONS` by
`npm run accounts-table` — never edited by hand:

| Provider | Account | Owner | As of | Market value |
| --- | --- | --- | --- | ---: |
| ICICI Bank (NSDL demat) | 49794950 | Ajay Jaisinghani | 2026-11-17 | ₹120.64 Cr\*\* |
| Consolidated review (MOPWM) | MOPWM | Ajay Jaisinghani | 2026-06-30 | ₹119.65 Cr |
| Sanshi Fund | 9039671821 | Aarti Jaisinghani | 2026-10-31 | ₹106.09 Cr |
| Buoyant Capital | 103473 | Ajay Jaisinghani | 2026-09-30 | ₹48.07 Cr |
| HDFC Bank (NSDL demat) | 67776432 | Glowterra LLP | 2026-10-29 | ₹47.62 Cr |
| HDFC Securities | 3110320 | Ajay Jaisinghani | 2026-11-02 | ₹47.24 Cr |
| Bandhan Mutual Fund | 8652064 | Ajay Jaisinghani | 2026-10-26 | ₹41.51 Cr |
| Carnelian Asset Management and Advisors Pvt Ltd | 3517383 | Ajay Jaisinghani | 2026-09-30 | ₹38.16 Cr |
| Consolidated review (MOPWM) | MOPWM | Bharat Jaisinghani | 2026-06-30 | ₹37.90 Cr |
| Sanshi Fund | 9069671554 | Ankita Jaisinghani | 2026-10-31 | ₹31.95 Cr |
| Sanshi Fund | 9039671912 | Ajay Jaisinghani | 2026-10-31 | ₹31.94 Cr |
| Sanshi Fund | 9069671634 | Ajay Jaisinghani | 2026-10-31 | ₹30.91 Cr |
| Helios Mutual Fund | 10355977 | Ajay Jaisinghani | 2026-11-03 | ₹29.91 Cr |
| Consolidated review (MOPWM) | MOPWM | Ankita Jaisinghani | 2026-06-30 | ₹29.64 Cr |
| Buoyant Capital | 103472 | Ankita Jaisinghani | 2026-09-30 | ₹27.00 Cr |
| Motilal Oswal Founders Fund | 90410016104 | Ajay Jaisinghani | 2026-09-30 | ₹22.07 Cr |
| Motilal Oswal Active Momentum Fund | 904168868444 | Ankita Jaisinghani | 2026-08-06 | ₹21.42 Cr |
| Sanshi Fund | 9039671854 | Bharat Jaisinghani | 2026-10-31 | ₹21.25 Cr |
| V.E.C Assago Capital Management LLP | 128005 | Ajay Jaisinghani | 2026-08-13 | ₹20.29 Cr |
| Franklin India Credit AIF | 10387 | Ajay Jaisinghani | 2026-10-22 | ₹20.00 Cr |
| Goldstandard Wealth Private Limited | 100023 | Ajay Jaisinghani | 2026-10-06 | ₹18.03 Cr |
| HDFC Bank (NSDL demat) | 67776424 | Glowsphere LLP | 2026-10-29 | ₹15.87 Cr |
| Carnelian Bharat Amritkaal Fund | 4551 | Ankita Jaisinghani | 2026-10-31 | ₹15.65 Cr |
| SVAN Investment Managers LLP | 8710067 | Ajay Jaisinghani | 2026-11-04 | ₹15.47 Cr |
| Green Lantern Capital LLP | 510861 | Ajay Jaisinghani | 2026-07-27 | ₹11.45 Cr |
| Motilal Oswal Delphi Equity Fund | 9049241536 | Ajay Jaisinghani | 2026-06-30 | ₹11.13 Cr |
| Motilal Oswal Founders Fund | 90410016093 | Ankita Jaisinghani | 2026-09-30 | ₹11.11 Cr |
| SVAN Investment Managers LLP | 8710090 | Bharat Jaisinghani | 2026-11-04 | ₹10.21 Cr |
| India SME Investments | 175962 | Ajay Jaisinghani | 2026-06-30 | ₹9.56 Cr |
| Kotak Mahindra Mutual Fund | 7111389 | Ajay Jaisinghani | 2026-11-02 | ₹8.50 Cr |
| Helios Mutual Fund | 10056154 | Ankita Jaisinghani | 2026-11-03 | ₹7.98 Cr |
| Goldstandard Wealth Private Limited | 100022 | Ankita Jaisinghani | 2026-10-06 | ₹7.67 Cr |
| Consolidated review (MOPWM) | MOPWM | Not attributed to a member | 2026-06-30 | ₹7.26 Cr |
| HDFC Bank (NSDL demat) | 22025655 | Bharat Jaisinghani | 2026-11-14 | ₹6.22 Cr\*\* |
| V.E.C Assago Capital Management LLP | 128004 | Ankita Jaisinghani | 2026-10-07 | ₹6.11 Cr |
| Green Lantern Capital LLP | 510854 | Ankita Jaisinghani | 2026-07-27 | ₹5.80 Cr |
| Neo Infra Income Opportunities Fund | 9039920536 | Ajay Jaisinghani | 2026-06-30 | ₹5.55 Cr |
| Helios Mutual Fund | 10056128 | Ajay Jaisinghani | 2026-11-03 | ₹5.08 Cr |
| HDFC Mutual Fund | 15644806 | Ajay Jaisinghani | 2026-10-01 | ₹4.36 Cr |
| Helios Mutual Fund | 10063876 | Bharat Jaisinghani | 2026-11-03 | ₹3.77 Cr |
| India SME Investments | 175964 | Bharat Jaisinghani | 2026-06-30 | ₹3.19 Cr |
| India SME Investments | 177302 | Ankita Jaisinghani | 2026-06-30 | ₹3.19 Cr |
| HDFC Mutual Fund | 16002141 | Ankita Jaisinghani | 2026-10-01 | ₹2.62 Cr |
| Baring Private Equity India Fund | AIFM_BPEPF6_0584 | Ankita Jaisinghani | 2026-03-31 | ₹1.88 Cr |
| Sky Capital Rising Titans Fund | SKY003 | Bharat Jaisinghani | 2026-10-31 | ₹1.72 Cr |
| Sky Capital Rising Titans Fund | SKY022 | Ajay Jaisinghani | 2026-10-31 | ₹1.50 Cr |
| 360 ONE Private Wealth | 37702 | Ajay Jaisinghani | 2026-09-30 | ₹1.46 Cr\* |
| 360 ONE Private Wealth | 60117 | Bharat Jaisinghani | 2026-09-30 | ₹1.46 Cr\* |
| Kotak Mahindra Mutual Fund | 5372722 | Aarti Jaisinghani | 2026-11-02 | ₹1.38 Cr |
| Consolidated review (MOPWM) | MOPWM | Bharat Jaisinghani Family Trust 2 | 2026-06-30 | ₹1.35 Cr |
| Consolidated review (MOPWM) | MOPWM | Bharat Jaisinghani Family Trust 3 | 2026-06-30 | ₹1.35 Cr |
| Molecule Ventures LLP | 7810404 | Ajay Jaisinghani | 2026-11-02 | ₹1.14 Cr |
| Kotak Mahindra Mutual Fund | 7125255 | Ajay Jaisinghani | 2026-10-05 | ₹1.08 Cr |
| LKP Securities | 98245 | Bharat Jaisinghani | 2026-03-31 | ₹0.99 Cr |
| Transition Venture Capital | TVC262 | Bharat Jaisinghani Family Trust 2 | 2026-03-31 | ₹0.97 Cr\* |
| Transition Venture Capital | TVC263 | Bharat Jaisinghani Family Trust 3 | 2026-03-31 | ₹0.97 Cr\* |
| Sky Capital Rising Titans Fund | SKY023 | Bharat Jaisinghani Family Trust 2 | 2026-10-31 | ₹0.75 Cr |
| Sky Capital Rising Titans Fund | SKY024 | Bharat Jaisinghani Family Trust 3 | 2026-10-31 | ₹0.75 Cr |
| ICICI Prudential Mutual Fund | 36378950 | Ajay Jaisinghani | 2026-10-05 | ₹0.56 Cr |
| Bandhan Mutual Fund | 8691267 | Ankita Jaisinghani | 2026-09-30 | ₹0.39 Cr |
| ICICI Prudential Mutual Fund | 36379637 | Bharat Jaisinghani | 2026-10-05 | ₹0.38 Cr |
| Mirae Asset Mutual Fund | 70413280453 | Hope India Trust | 2026-10-06 | ₹0.10 Cr |
| Aditya Birla Sun Life Mutual Fund | 1038104611 | Hope India Trust | 2026-08-03 | ₹0.08 Cr |
| Kotak Mahindra Mutual Fund | 4295974 | Hope India Trust | 2026-10-05 | ₹0.08 Cr |
| Aditya Birla Sun Life Mutual Fund | 1019265797 | Hope India Trust | 2026-10-06 | ₹0.08 Cr |
| HDFC Mutual Fund | 15725046 | Aarti Jaisinghani | 2026-10-01 | ₹0.02 Cr |
| ASK Investment Managers Limited | 10034025 | Ajay Jaisinghani | 2026-09-08 | ₹0.34 (a MEASURED residue — the mandate is closed; its bank balance is under the ₹1,000 floor) |
| ASK Investment Managers Limited | 10032723 | Ankita Jaisinghani | 2026-09-08 | ₹0.01 (a MEASURED residue — the mandate is closed; its bank balance is under the ₹1,000 floor) |
| 360 ONE Alternates Asset Management | 1000632 | Ajay Jaisinghani | 2026-05-18 | — (income-only folio; the units are marked elsewhere) |
| 360 ONE Alternates Asset Management | 1000633 | Bharat Jaisinghani | 2026-05-18 | — (income-only folio; the units are marked elsewhere) |
| 360 ONE Private Wealth | 60066 | Ajay Jaisinghani | 2026-09-30 | ₹0 (a MEASURED zero — the statement prints a nil portfolio) |
| 3P Investment Managers | 3000048 | Ajay Jaisinghani | 2026-07-31 | ₹0 (a MEASURED zero — every class redeemed to nil) |
| ASK Absolute Return Fund | 9039917111 | Ajay Jaisinghani | 2026-03-31 | ₹0 (a MEASURED zero — every series redeemed to nil) |
| ASK Absolute Return Fund | 9039917144 | Ankita Jaisinghani | 2026-03-31 | ₹0 (a MEASURED zero — every series redeemed to nil) |
| Bandhan Mutual Fund | 1802619 | Ankita Jaisinghani | 2026-09-30 | ₹0 (a MEASURED zero — every scheme redeemed to nil) |
| DSP Mutual Fund | 5799104 | Ajay Jaisinghani | 2026-11-19 | ₹0 (a MEASURED zero — every scheme redeemed to nil) |
| DSP Mutual Fund | 5827311 | Ankita Jaisinghani | 2026-11-19 | ₹0 (a MEASURED zero — every scheme redeemed to nil) |
| HDFC Bank (NSDL demat) | 58094757 | Bharat Jaisinghani Family Trust | 2026-11-14 | — (**its Polycab is ring-fenced to the Polycab page; its fund units are the depository copy of a folio counted on the owner's own account**) |
| HDFC Bank (NSDL demat) | 67613361 | Ankita Jaisinghani | 2026-11-14 | — (**the custody demat of the Goldstandard Wealth Private Limited PMS 100022; its shares are counted on the mandate**, Stage 10qo) |
| HDFC Bank (NSDL demat) | 67786137 | Bharat Jaisinghani Family Trust 3 | 2026-11-14 | — (**its private holding is counted under the review**, Stage 10dh) |
| HDFC Bank (NSDL demat) | 67786547 | Bharat Jaisinghani Family Trust 2 | 2026-11-14 | — (**its private holding is counted under the review**, Stage 10dh) |
| HDFC Mutual Fund | 16180583 | Bharat Jaisinghani | 2026-10-05 | ₹0 (a MEASURED zero — both schemes redeemed to nil) |
| ICICI Bank (NSDL demat) | 36773776 | Aarti Jaisinghani | 2026-11-17 | — (**its Polycab is ring-fenced to the Polycab page; its fund units are the depository copy of a folio counted on the owner's own account**) |
| ICICI Prudential Mutual Fund | 14320536 | Ankita Jaisinghani | 2026-10-01 | ₹0 (a MEASURED zero — every scheme redeemed to nil) |
| Invesco Mutual Fund | 3041491081 | Bharat Jaisinghani | 2026-09-30 | ₹0 (a MEASURED zero — every scheme redeemed to nil) |
| Invesco Mutual Fund | 3041491145 | Ajay Jaisinghani | 2026-09-30 | ₹0 (a MEASURED zero — both schemes redeemed to nil) |
| Invesco Mutual Fund | 3041794916 | Ankita Jaisinghani | 2026-09-30 | ₹0 (a MEASURED zero — both schemes redeemed to nil) |
| Kotak Mahindra Mutual Fund | 7125319 | Ankita Jaisinghani | 2026-11-02 | ₹0 (a MEASURED zero — both schemes redeemed to nil) |
| Kotak Mahindra Mutual Fund | 7125555 | Bharat Jaisinghani | 2026-11-02 | ₹0 (a MEASURED zero — every scheme redeemed to nil) |
| Marathon Trends Advisory Pvt Ltd | 5110758 | Ankita Jaisinghani | 2026-09-09 | — (**no holdings statement** in the drop — its dated statements only) |
| Marathon Trends Advisory Pvt Ltd | 5110837 | Ajay Jaisinghani | 2026-09-09 | — (**no holdings statement** in the drop — its dated statements only) |
| Motilal Oswal Financial Services (demat) | 1201090012539150 | Ajay Jaisinghani | 2026-07-31 | — (**transaction statement only**, no holdings) |
| Motilal Oswal Financial Services (demat) | 1201090012838316 | Ankita Jaisinghani | 2026-07-31 | — (**quantity only** — the Rate column is the last movement's price, Stage 10cz; 10 of its lines are private and counted under the review, Stage 10dh) |
| Motilal Oswal Financial Services (demat) | 1201090012838320 | Bharat Jaisinghani | 2026-07-31 | — (**quantity only** — the Rate column is the last movement's price, Stage 10cz) |
| Motilal Oswal Financial Services (demat) | 1201090012838335 | Aarti Jaisinghani | 2026-07-31 | — (**quantity only** — the Rate column is the last movement's price, Stage 10cz) |
| Motilal Oswal Financial Services (demat) | 1201090032387399 | Bharat Jaisinghani Family Trust | 2026-07-31 | — (**quantity only** — the Rate column is the last movement's price, Stage 10cz) |
| Motilal Oswal Financial Services (demat) | 1201090037359311 | Ajay Jaisinghani | 2026-07-31 | — (**quantity only** — the rate printed is face value) |
| Motilal Oswal Financial Services (demat) | 1201090037436848 | Bharat Jaisinghani | 2026-07-31 | ₹0 (a MEASURED zero — the statement's balance is nil) |
| Motilal Oswal Hedged Equity Multi Factor Strategy | 90410014574 | Ajay Jaisinghani | 2026-07-31 | ₹0 (a MEASURED zero — both classes redeemed to nil) |
| Motilal Oswal Mutual Fund | 90414963315 | Ajay Jaisinghani | 2026-09-30 | ₹0 (a MEASURED zero — every scheme redeemed to nil) |

The table above is **regenerated every time, never patched**: `npm run
accounts-table` prints it and `-- --write` splices it in. It refuses (exit
non-zero) when a `noPositionsReason` routes to no words or the column does not
tie to `BOOK_SUMMARY.totalValue`. Both markers are routed, never typed.

\* one of two holdings of the same fund whose figures coincide on two accounts'
statements (360 ONE Special Opportunities under CRN37702 and CRN60117;
Transition Venture Fund I under TVC262 and TVC263). The family confirmed on
28 Sep 2026 that each pair is two investments, so every row is counted in full
(`shared/separateInvestments.mjs`). The cells carry the review's mark since
Stage 10dh.

\*\* the ICICI NSDL account 49794950 also holds the family's POLYCAB promoter
block, which is ring-fenced: out of this column and every total, shown only on
`/polycab`.

**Consolidated.** `BOOK_SUMMARY` in `glowData.ts` is authoritative; at the time
of writing: 83 accounts, 464 positions, 9 owners/entities, current value of
holdings ₹880.59 Cr — listed ₹687.49 Cr, private ₹193.09 Cr, nothing unplaced.

**Side of the book**, decided in this order and generated as
`Position.marketSide`: the family's own fund placing (`FAMILY_MARKET_SIDE`) → a
review private-market line is private → a fund whose own name says private
equity / venture → the SEBI category (III listed; I/II private) → neither, named.
Never derive one side from the others.

**The rules that are load-bearing:**

1. **`securityKey`, not ISIN, is the join key** — a slug of the clean name
   (`securityKeyOf`, depository furniture stripped, glued ISIN split off). ISIN
   and symbol are enrichment. If a join fails, fix the EXTRACTOR, never re-derive
   a key in the presentation layer.
2. **Owner and custodian are different fields** (`Account.owner` vs `provider`);
   read the registry, never infer a manager from text.
3. **As-of is per account**; a consolidated total is a blend (`staleAccounts()`).
4. **Sectors are per provider**: `Position.sector` normalised,
   `Position.providerSector` as printed.
5. **Primitives are ingested; everything derivable is derived.** Printed values
   live in `printed.*` as a CHECK, never a source.
6. **Asset class is what a thing IS; engagement is how it is run.** PMS is never
   an asset class.
7. **Duplicates: carry both, count once** (`dedupeGroup`) until the family
   answers (`shared/separateInvestments.mjs`; `npm run replay:dedupe`).
8. **One person, one ownerId** — `shared/owners.mjs`, PAN first. A PAN that is
   also a document password is never written into the registry.

**Decisions to know about:**

- **The ring-fence.** `RINGFENCED_SECURITY_KEYS` in `scripts/build-book.mjs`
  splices Polycab out into `BOOK_POLYCAB`; `src/pages/Polycab.tsx` is its only
  reader. Polycab is named on no other route; the register's sentinel name
  appears on no route.
- **The review is the source of the PRIVATE book** (Stage 10dh):
  `scripts/lib/reviewBook.mjs` + `shared/reviewHolders.mjs` turn its private
  blocks into positions, each with a `reviewSource` (sheet, block, row), and
  throw rather than guess. At the family's 21 October instruction,
  `scripts/lib/recoverHoldingCosts.mjs` also reads its dated equity and fund transactions
  and the investment register to fill missing costs only after exact
  owner/ISIN/date/quantity reconciliation; MOPWM's transaction report
  (`scripts/lib/mopwmTransactions.mjs`, Stage 10hu) is tried only where both
  leave a holding unrecovered, replayed to the statement's own date. It never replaces a statement's
  quantity, valuation, date or existing cost. The investment register also dates
  money no statement does (Stage 10mv, `scripts/lib/registerRecords.mjs`, one
  committed entry per row): Sotefin's purchases through its prospectus's bonus,
  the payment that opened V.E.C 128005 and Goldstandard 100022/100023 (held to
  the manager's inception date and 1 Apr 2026 opening balance; the TDS gap is a
  `assumedDate` outflow), and Ankita's NSE payments (her cost; Ajay's is the
  review's rest). Every join and unresolved balance
  is in `docs/COST-RECOVERY.md`. Closing rows keep fund folios separate; a known
  cost with unverified sale proceeds carries `hprUnavailableReason`, withholding
  its realised gain and HPR; the Portfolio Monitor's pooled return and Realised
  totals leave such a holding out and name it in the hover (Stage 10jc). Other review figures remain a cross-check
  (`npm run reconcile:review`). At-cost lines carry no gain or return
  (`AT_COST_BUCKET`, `AT_COST_RETURN`).
- **The Motilal CDSL "rate" is the last movement's price**, not a mark or a cost
  (Stage 10cz); those rows are quantities on the statement basis.
- **Later trades in MOPWM's transaction report move the holdings they reconcile
  with** (live basis; the statement basis keeps the snapshot). Its NSE/BSE trades
  roll Motilal demat shares (Stage 10iw), through a SPLIT block that restates
  every lot at its own amount (Stage 10kk, TAAL); the gate does not apply a split
  the roll carries (`shareEvents`). Its fund trades roll Motilal demat fund
  lines (`rollMopwmFundTrades`, Stage 10me, `BOOK_SHARE_ROLLS` with sheet
  "Mutual Funds"): one group of the owner's rows naming AMFI's scheme must hold
  the line's exact units on its date. **A transfer is not a sale**: the 1 Oct
  2026 demat-folio "redemptions" reappear unit for unit on AMC folio statements,
  so a whole-balance demat redemption on such a day moves custody and sells
  nothing (`transferredOn`). A PMS/AIF folio it pays out in full (at least the
  statement's value, nothing paid in) is redeemed (`mopwmCapitalExits`, MO
  Delphi); smaller capital rows carry no units and are named, not applied.
- **A PMS account's own tape rolls the whole mandate** (Stage 10mh,
  `scripts/lib/tapeRoll.mjs`, live basis): where its transaction statements run
  past its holdings and a later fact sheet prints every line's value
  (`factSheetValues`, adding to its portfolio value), every line, the cash and
  the names it bought (`BOOK_TAPE_ROWS`) roll together — only if the fact sheet
  lists exactly the names the roll holds and each value over the rolled units is
  a price the tape bears out. A name sold after the capital-gain statement
  carries no cost. Green Lantern 510854/510861.
- **The family's liquid-holdings note of 21 Oct 2026** (Stage 10ka,
  `scripts/ingest/reference/familyAdvisedBalances.mjs`) carries five Motilal demat
  fund balances (Ajay's Motilal Arbitrage; Liquid BeES on four demats) to its
  units on the live basis (`BOOK_ADVISED_BALANCES`); its date is AMFI's NAV that
  ties two recorded counts to the paisa. The statement basis keeps the snapshot.
- **Encrypted statements** open with `GLOW_PDF_PASSWORDS` from the environment.
  Passwords are PANs — **never commit them** or put them in any tracked file.
  `build:statement-files` uses those passwords only at build time to save
  previews encrypted with `GLOW_DASHBOARD_PASSWORD` in
  `public/statement-previews/<original-sha256>.bin`. Never commit clear PDFs.
  At sign-in, an HttpOnly, Secure, partitioned cookie provisions a derived key
  scoped to `/api/statement-previews/`; that route decrypts only behind the edge
  login and sends `private, no-store` PDFs. Later builds need neither password.
  On password rotation regenerate previews with both password environment
  variables before deploying; builds reject derivatives for an older hash.
  Original downloads remain byte-identical. Intake prepares and retains previews
  for new statements using its existing dashboard credential. The family's known
  statement passwords are AES-GCM ciphertext in `config/statement-passwords.bin`,
  restored only in the trusted build/intake process; an explicit
  `GLOW_PDF_PASSWORDS` still takes precedence. On dashboard password rotation,
  re-encrypt that vault too. No plaintext statement passwords enter any tracked
  file, the index, browser bundle, URLs or logs.

## The ingest pipeline

```
source/*  →  npm run inventory  →  docs/INGEST-INVENTORY.md
          →  npm run extract    →  public/audit/<docKey>/  +  docs/EXTRACTION-REPORT.md
          →  npm run build-symbols
          →  npm run build-book →  src/data/glowData.ts  +  docs/BOOK-REPORT.md
```

All steps are idempotent; `glowData.ts` regenerates byte-identically.

- `scripts/ingest/extract.mjs` drives it; `lib/bundle.mjs` splits multi-report
  PDFs by title; `lib/sheet.mjs` sniffs format from the BYTES (BIFF read for
  stored values); `lib/layout.mjs` is coordinate-aware (page rotation first);
  `lib/parseNum.mjs` — `null` means not reported, never zero; `lib/table.mjs`
  matches tables by HEADER TEXT, never column index; `lib/classify.mjs` — title
  rules before keyword rules, issuer by letterhead, never by a name a document
  merely mentions; `lib/ocr.mjs` only for outlined-text PDFs (needs `pdftoppm`
  and `tesseract`). A raster scan goes to `lib/scan.mjs` (tesseract.js: deskew,
  page words, cleaned cell reads) and is published only by a reader that checks
  the page — `providers/nsdlScan.mjs`: each row's two printed quantities agree and
  every ISIN passes its check digit (`lib/isin.mjs`); one unchecked row refuses
  the document. A scan of any other layout is `scan-no-reader` (Stage 10gk).
- `providers/*` — one reader per document family; `lib/document.mjs`'s
  `assertNormalized` enforces the shape. Adding a provider: write the reader,
  register it in `EXTRACTORS`, and add its block to `precedence.mjs` (a provider
  with no precedence block contributes nothing).
- `precedence.mjs` decides which report is authoritative per fact. A snapshot
  supersedes; a dated row does not (dated rows are unioned and deduped).
- `reconcile.mjs` classifies every delta `rounding` / `explained` / `material`;
  a material delta blocks `__tests__/golden.mjs`.
- **`extract.mjs` takes no options and runs on any machine** (Stage 10ep): a
  statement it cannot open for want of a password or the OCR tools is CARRIED
  FORWARD from the archive a run that could open it wrote (a failed one is
  re-read from its archived page text, kept only if it publishes more); with no
  password and no OCR it reproduces the committed archive byte for byte.
  `GLOW_OCR=off` carries every scan forward (CI), `new` reads only scans the
  archive has not read (the intake), unset reads them all.
  `guardAgainstShrinkingTheArchive` still refuses a smaller archive. The
  `replay:*` / `rekey:archive` scripts remain for their own narrow changes.
- **`partial` means a read gap** — `lib/readStatus.mjs` splits warnings into
  statement NOTES (what the document prints or lacks) and read GAPS; a document
  whose every warning is a note is `ok`. A new warning code is a gap until it is
  argued into the note list.
- **`npm run check:reads` is the gate on every delivery** (Stage 10er; CI's
  `statements` job re-extracts `source/` and runs it on every PR). It fails on a
  `partial` document, a `failed` one not held out by decision or recorded in
  `scripts/ingest/acceptedUnread.mjs` (reason + the action that fixes it — only
  for a file that carries nothing to read), a read account the book neither
  carries nor excludes by name, a book date older than the newest statement
  read, a statement that PRINTS dated transactions while its reading carries
  none (opening-unit markers do not count), and a dated contribution or
  withdrawal with no capital move in the book that day (Stage 10fj — a fully
  redeemed investment's history is data). Never silence it by widening the note
  list or the accepted list for a file a reader could read: write the reader.
  A mail server's removal notice where a statement should be
  (`attachment-removed`) is listed as NEVER ARRIVED, neither passed nor failed:
  the fix is the sender re-sending it. The upload refuses one outright
  (`shared/statementBytes.mjs`); inside a ZIP the intake lands the other files.
- **`npm run check:costs` is the gate on every blank cost** (Stage 10qo; CI's book job).
  A holding shown without a cost whose gap says a record is missing, while rows in
  the register, the review or MOPWM's report name it for its owner
  (`scripts/lib/costEvidence.mjs`), fails it, as does one counted that no recovery path
  reads at all (`outOfReach`) and a PMS custody demat that is not declared. Reconcile the
  rows into recovery; only rows that truly cannot cost a holding go in
  `scripts/lib/costEvidenceReviewed.mjs`, with the reason.
- **Every file feeds the dashboard** (the family, 21 Oct 2026); the review,
  register and transaction report feed it as records, not as statements; `acceptedUnread.mjs` is empty. Hope India
  Trust is its own entity in the book (`shared/owners.mjs`), not a person's.

## The live layer

- `functions/api/quotes.js` — Upstox first (`UPSTOX_ACCESS_TOKEN`, one call for
  the book; `?check=1` verifies the token), muns for the rest (`MUNS_TOKEN`).
  Tokens live in Cloudflare only.
- `indices.js`, `prices.js` — Yahoo, keyless, every symbol checked by the name
  the upstream reports. `fx.js` — ECB, keyless. `research`, `insider`,
  `announcements`, `ratios`, `news` — muns. `polycab.js` — BSE, keyless.
  `capital-calls.js`, `tile-sets.js`, `investment-profiles.js` — the repo's store
  file via `GLOW_GITHUB_TOKEN` (until it is set, they say so); `statement-uploads.js`
  the statement inbox, same token. `corporate-actions.js` — the Glow Central Research
  capture. `stock-exposure.ts` — the look-through read model.
- Workflows: `harvest.yml` (macro series store), `fund-navs.yml` (AMFI NAVs),
  `private-rounds.yml` (private companies' rounds, weekly; needs `ANTHROPIC_API_KEY`),
  `private-market-news.yml` (Inc42 funding rows + headlines from Glow Central Research,
  twice daily; no secret),
  `polycab.yml` (Polycab exchange data), `index-sectors.yml` (NSE factsheet
  sector weights, days 1–15 monthly), `statement-intake.yml` (dashboard uploads
  → the book; dispatched by each upload, every 20 min as a backstop; sealed
  PDFs need the `GLOW_PDF_PASSWORDS` Actions secret), `cams-intake.yml` (the
  family's CAMS/KFintech feed → the statement inbox daily, `scripts/ingest/cams-fetch.mjs`;
  inert until the `CAMS_SFTP_*` secrets are set, `docs/CAMS-INTAKE.md`; Stage 10pf).
- With no token and no network every page renders on statement marks.

## Conventions

These are not style preferences; each one exists because breaking it put a wrong
figure on screen.

1. **Never fabricate** — `—` with a reason through `Absent.tsx`.
2. **Measured zero ≠ absent measurement.**
3. **Ingest primitives; derive the rest.**
4. **Printed values are a check, never a source.**
5. **Never blend a missing value into a total as zero** (`sumOrNull`).
6. **STATEMENT vs LIVE basis.** Live prices move market value, day change,
   unrealised P&L and return on cost — never quantity, cost, realised, dividends,
   fees or a dated flow. Capital Gains, Data Audit, Ledger Insights and Private
   Market read `statementPortfolio`. Named exceptions: a holding rolled forward
   on witnessed dated trades (`rolledForward`, Stage 10dw); the AMFI NAV overlay
   never sets `live`; depository-valued rows exist on the live basis only.
7. **`src/data/glowData.ts` is generated. Never hand-edit it.**

And:

- A consolidated figure counts each `dedupeGroup` once; a per-account or
  per-owner figure does not.
- Nothing on screen is hardcoded that isn't derived from the book (icon maps,
  sector tables and statutory rates excepted).
- Every new `ink-*`/`slate-*`/`champagne-*` utility needs a light-mode remap in
  `index.css`, including each opacity and `hover:` variant; `divide-*` remaps
  mirror Tailwind's selector.
- A failure message names the ACTUAL cause (`upstreamStatus.ts`); a card that can
  never be filled must not look like one that is waiting.
- Money is INR at the model layer; format with `fmtFromBase`.
- Wide tables scroll inside their own container; the page body never scrolls
  horizontally. Nothing under `#root` is sized in `vh` (`--app-zoom` is 0.875).
- **No explainer lines** (Stage 10cp): a sentence a reader acts on is the hover
  on the figure it qualifies; a line that must be seen says why with
  `data-prose-ok="<reason>"`. Checked by the `prose` probe on every route.
- Tables declare their columns (`useTableView` / `SortHeader` / `Tr`); a table
  that must not be rearranged declares `data-table-static="<reason>"`. Every table
  stripes (`--row-alt`).
- Holding/account labels and numeric source links open the selected record in
  Statement Library (26 October instruction). Preserve exact document pointers;
  calculated totals list contributing sources, and market feeds remain distinct
  from statement figures. Formula popovers retain the arithmetic and sources.

## Verifying

- `check:pages` invariants return `true`/`false` or `{ notChecked }` — **never a
  string** (any truthy return is a pass). Abstain only with evidence from the
  book; a missing probe or control is a failure.
- Strike claims on `data-*` handles or geometry, never on prose a redesign may
  reword. Re-express a derivation in `scripts/check-pages.mjs` off `glowData.ts`
  rather than importing the helper under test.
- Prove a check by reintroducing its bug: the `scripts/dev/*-bug.*` harnesses
  restore by copy on a trap, rebuild on the way out, report a patch that does not
  apply as NOT A RESULT, and are best run in a separate worktree.
- Restart `vite preview` after a book change (the read-model endpoint is
  memoised). Read models (`public/views/`, `src/data/readModels.json`) are
  gitignored and built by `npm run build:views`.
- Known failures on main to leave alone unless asked: VD-17 on `monitor`, the
  priority-request check on `cio-live`, and the no-NSE-symbol check on
  `corporate-actions`.

## Build

- `npm run build` — `tsc -b && vite build` (builds the read models first, and
  `build:statement-files` copies every statement's original out of `source/` into
  the gitignored `public/statement-files/` for the Statement Library preview,
  behind the edge gate; Stage 10gx). Keep it green.
- `build:pdf-assets` runs before build/dev and copies PDF.js fonts, character
  maps and decoders behind the same gate. The lazy in-app PDF renderer replaces
  the native plugin, which Chrome blocks in sandboxed dashboard embeds.
- `npm run dev` / `preview` — local server; checks expect a preview on :4173.
- `npm run inventory` · `extract` (no options; `GLOW_PDF_PASSWORDS`;
  `GLOW_OCR` off / new / unset for scans;
  `GLOW_SOURCE_DIR` / `GLOW_AUDIT_DIR` / `GLOW_DOCS_DIR` for a scratch tree,
  `GLOW_CARRY_DIR` for the archive a scratch run carries sealed files from) ·
  `report:extraction` (extraction report from the archive).
- `npm run build-book` — the book and its report (then `build-review-columns`,
  `build-profiles` → `src/data/privateProfiles.json` from any profile table in `source/`).
- `npm run build-private-rounds` — research the stalest private companies' rounds
  (`ANTHROPIC_API_KEY`; `--import <batch.json>` [`--merge`: nothing held dropped or
  overwritten, Stage 10kz], `--only <ids>`, `--check`).
- `npm run import-private-market` — Inc42 funding rows and private-company headlines
  from Glow Central Research's site (`--offline` re-matches the rows held).
- `npm run accounts-table` — the accounts table above (`-- --write` splices).
- `npm run client:request` — the client's "records still needed" PDF in `docs/client/`
  (Stage 10mq); stops on a hand-written request the book no longer bears out.
- Replays (each `--check` is a no-op control; follow with `build-book`):
  `rekey:archive`, `replay:calls`, `replay:owners`, `replay:dedupe`,
  `replay:movements`, `replay:flows`, `replay:flow-lines`,
  `replay:demat-holdings`, `replay:folio-cost`.
- Reference data: `build-symbols`, `build-sectors`, `build-index-sectors`
  (monthly; index sector weights), `build-fund-navs`,
  `build-upstox-instruments`, `build-scheme-names`, `build-lookthrough`
  (`-- --reindex` needs no AmfiBeas checkout), `build-polycab`, `harvest`,
  `probe:sources`.
- Cross-checks (never write to the book): `reconcile:review`,
  `reconcile:register`, `coverage:source`, `check:reads` (exits non-zero on
  any statement not read in full or not in the book), `check:costs` (on a blank
  cost while rows on file name the holding, or a PMS counted twice).
- Tests: `test:ingest`, `test:family`, `check:family`, `check:pages`
  (`ONLY=<routes>`; screenshots in `docs/page-check/`), `check:columns`.
- `dev:mock-quotes` — the live layer mocked; `set-password -- "<password>"` —
  the edge gate.
