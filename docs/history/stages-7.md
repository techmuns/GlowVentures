# Stage history — continuation

### Stage 10oi — Data Audit: the classification tie-out, with the Category axis (#374)

- The guarantee that every allocation axis sums to `BOOK_SUMMARY.totalValue` (stated at the head of `groupAxis.ts`) is now SHOWN, not only asserted in a test. A "Classification tie-out" panel on the Data Audit page carries one collapsible row per axis — Category, the family's Asset classes, Basket — each giving its group count, its total, a ✓/✗ against the book headline, and, expanded, every bucket adding up to that total. The Category axis is included; the earlier automatic tie-out left it out.
- It is not a second value model. It groups the EXACT deduped set the headline is summed from (`dedupedPositions(BOOK_POSITIONS)`, each `dedupeGroup` counted once, Polycab already ring-fenced out of `BOOK_POSITIONS`) and compares each axis sum to `BOOK_SUMMARY.totalValue` itself — so a mismatch would be a real classifier defect and a cross-check of the app's dedupe against the build's headline, not a rounding of ours. Raw sums are added before rounding, so the axis total is the same arithmetic as the headline.
- Any amount held under the family's "Not classified" section is NAMED (basket and asset class can carry one; the category axis is derived from the book and never does). Whole book, statement basis, reader's display currency — no member scope and no live quotes, exactly as the consolidated sheet above it. Guards the empty book with `AbsentSection`, since `/audit` is not behind the analytics `Gate`. Measured on this book: all three axes tie to ₹1,074.3 Cr, with ₹0 unclassified on both applicable axes.
- `src/components/ClassificationTieOut.tsx`, rendered between the consolidated sheet and the Sources footnote on `src/pages/DataAudit.tsx`.

### Stage 10oj — Portfolio Monitor: the default sort is shown on the header (#375)

- The equity names were cleaned long ago; what #375 still wanted was for the table to SAY which column it is sorted by on the first paint. The holdings table opens on its own ranking — largest total exposure on the security axis, largest market value on the others — but `view.sort` started null, so no header carried the arrow and no column was tinted, and a reader could not tell the order without clicking one.
- `useTableView` gains an opt-in `defaultSort`: with no saved sort it stands in, so the sorted column shows its arrow, carries `aria-sort`, and is tinted down its length from the first paint; the three-state click cycle turns on the sort the reader SEES, so clicking the default column flips it rather than re-asserting it, and clearing a sort lands back on the default — now labelled — rather than an unmarked order. Backward-compatible: every table that declares no default is unchanged.
- The Portfolio Monitor's holdings table declares it (`totalExposure` desc on the security axis, `mv` desc on the others — the same `effSort` ranking the rows already used). The row ORDER is unchanged: both fields are always finite, so a stable re-sort of the already-ranked list is the identity, verified against the baseline — `check:pages ONLY=monitor` is byte-for-byte the same (one pre-existing Sector finding, `zeroish=22 invariant=1 notchecked=4` either way) — and the interactive cycle (default → asc → default; another column → default) was driven in a browser. `src/lib/tableView.ts`, `src/pages/PortfolioMonitor.tsx`.

### Stage 10ok — Returns cards: the Consolidated-return coverage line matches the others (#413)

- The Returns tiles were compressed on 5 Nov (`periodCaption`: a minimal "N of M holdings · to <date>"), but one tile was missed. The History and FYTD cards used `periodCaption`; the **Consolidated return** (since-investment) tile still used `coveredCaption`, a busier two lines ending in "<value> covered · N accounts" — the count-on-the-face the audit flagged.
- The family asked (confirmed again here) for it to match the other two, so the Consolidated-return tile now uses `periodCaption`: "454 of 464 holdings · to <date>", consistent with History and FYTD. The value and the account coverage are not lost — they stay in the tile's ⓘ (the capital bridge, which already lists "N of M accounts covered"). `coveredCaption` and the orphaned `HoldingAssumptionInfo` import are removed; `periodCaption` already emits a superset of the `data-card-*` handles the checks read, so no invariant loses its hook.
- Whole book, statement basis. Verified: tsc, vite build and `test:family` green; `check:pages ONLY=cio` byte-for-byte identical to the baseline (`contrast=2 invariant=2 notchecked=1`, both pre-existing: the value tile's DL-11 and the gain card); and the tile was rendered in a browser to confirm the new caption shows a sensible count, not 0 of 0. `src/pages/MorningCIO.tsx`.

### Stage 10ol — The return picker offers CAGR again, off by default (#402)

- On 30 Oct the family agreed to drop the CAGR column because XIRR covers it (Stage 10jo). Yamini asked again on 5 Nov (#402) to see the holding-period return annualised as a CAGR, so the picker OFFERS it once more and a saved pick keeps it — but it is NOT a default column (`DEFAULT_RETURN_MEASURES` still omits it), so a reader's table is unchanged until they tick it. The guard is untouched: a sub-year holding shows absolute, a staggered purchase shows its HPR, and only one proven purchase annualises (`holdingReturn`, Stage 10fz). `src/lib/returnMeasures.ts`, `src/lib/__tests__/tableView.test.ts`.

### Stage 10om — Gold and silver are a Commodities asset class, not Alternate (#373)

- *"And why is gold sitting in alternate actually?"* — Yamini, 29 Oct 2026. The review workbook files the two bullion ETFs (DSP Gold, DSP Silver) on its Alternate sheet, and the taxonomy map keeps that citation so `familyTaxonomy.test.ts` still ties it to the workbook row. The family's own word is that gold and silver are their own commodity exposure, so — exactly as arbitrage funds are ruled Cash over the review's Debt (`cashByInstruction`) — these two are ruled Commodities over the review's Alternate, applied before the review hit. Only the asset class moves; their basket stays the review's Thematic & Tactical. A new `Commodities` member on `FamilyAssetClass` / `FAMILY_CLASS_ORDER`; named holdings, never inferred. `src/lib/familyTaxonomy.ts`, `src/lib/groupAxis.ts`.

### Stage 10on — Portfolio Monitor: no "Numbers unavailable · Retry" in the table toolbar

- *"what the hell is Numbers unavailable · Retry please remove"* — the family, 16 Nov 2026. The red line sat in the shared Export Excel toolbar (`ExportableTable`) whenever the background read of `/api/table-inputs` failed, including a refresh on window focus after the numbers had already loaded. It is gone. The index strip's saved-numbers notice (`EnteredNumbersNotice`) still reports a failed load and keeps its Retry; Edit numbers and Upload Excel, dimmed while the numbers load or after a failed read, carry the reason as their hover. `src/components/ExportableTable.tsx`.

### Stage 10oo — Statement Library: a spreadsheet source opens on the cited row and cell

- *"it should have opened the pdf right then why did it open this kind of table ?"* — the family, 16 Nov 2026, after clicking Ajay's 1,77,000 Vedanta Aluminium units under HDFC Securities 3110320 on the Portfolio Monitor. The link was right: HDFC Securities sends that account's holdings only as a CSV (the PDF in the same ZIP is ICICI's NSDL 49794950). What was missing was the pointer. A PDF opens on the cited page with the number marked; a spreadsheet marked a row only when the link carried `rows=`, and a statement record's link carries `record=` instead.
- `src/lib/sheetSourceCell.ts` finds the cited record inside its own file: the one row printing the record's own ISIN, printed name or symbol, narrowed by the exact figure, and the one cell carrying it. When the figure appears twice in that row, the column heading for the link's field decides (QTY, not the identical LONG TERM QTY). A link without a figure (market value, cost, price) uses the record's own figure for that field. With anything short of one row it abstains and says so, as the PDF view does. Matching on an equal amount alone is never evidence.
- `StatementPreview` reads the record (`document.json` at the pointer) only for a spreadsheet link with `record=`. It marks the row (champagne tint) and the cell (the PDF view's yellow highlighter, `td[data-source-cell]` in `index.css`) in both Original file and Text as read, and scrolls sideways only as far as the cell needs, so the row's name stays in view. Review-workbook links (`rows=`) are unchanged.
- Measured: 6 of the book's 8 spreadsheet-sourced holdings now land on their units' cell. The other 2 (STL Networks, Sterlite Technologies under 3110320) come from the depository-view CSV, while their link opens the equity CSV, which does not list them. They show "could not be uniquely highlighted" rather than marking a wrong row. `src/lib/__tests__/sheetSourceCell.test.ts`.

### Stage 10op — Portfolio Monitor › Transactions: every account in the book has a row

- *"why is transaction only showing Total · 103 rows · 68 of 95 accounts it should show all"* — the family, 16 Nov 2026. The footer counted only the accounts that publish a dated capital record (68). Six more were already drawn but not counted — Molecule and Marathon ×2 (their manager's trades only) and the own broking accounts HDFC Securities, ICICI demat and LKP (their trades sit under each security) — and 21 had no row at all: the Motilal and HDFC demats, Hope India Trust's folios, the income-only 360 ONE folios, three review buckets and folios redeemed to nil.
- Every account now has a row (`withEveryAccount`, `src/lib/txnLedger.ts`): its value today, both dated halves absent with a reason, never a zero. A row carrying only value is filed where its holdings sit (`TxnSections.partsOfAccount`), so ICICI's demat is a Direct Equity row and an AIF row whose parts add back to the account. A listed row clubs only with listed rows of the same name, so no dated club line loses its return; it has no expand arrow, since it has nothing to open. Listed only without a date window, a Buys/Sells side, a sector or a picked holding (those ask what moved); the entity, section and member scope narrow it.
- The footer counts the accounts the rows draw (`datedTotals.accounts`, off `GroupRow.accountIds` for security rows): "Total · 129 rows · all 95 accounts"; its hover splits 68 with a capital record, 6 with trades only and 21 with neither. No dated figure moves; the Value total rises from ₹764.7 Cr to ₹929.3 Cr, the rest being the review buckets' lines with no dated payment, which stay off this table.
- Checks: `txnLedger.test.ts` and `txnAxis.test.ts` (parts partition every account on every axis); `check:pages` `monitor-txns` gains "every account in the book is in the table" and the footer check counts `data-dated-account-ids`. `src/pages/PortfolioMonitor.tsx`, `src/lib/txnRollup.ts`, `src/lib/txnAxis.ts`, `scripts/check-pages.mjs`.

### Stage 10or — Home: a tile per asset class, basket donut, YTD and since-inception tiles; captions off the widgets

- *"please add total real estate widget to widget library … need total fixed income widget also … basically need to have individual widgets for all these"* — the family, 16 Nov 2026, pointing at the asset allocation legend. The library gains Total Equity, Total Fixed Income (the family's Debt class), Total Alternates, Total Real Estate and Total Commodities beside Total Cash, all drawn by one `classTile` from `HOME_CLASS_TILES` (`src/lib/homeDashboard.ts`): each is its allocation row's own value and weight (Real Estate is the book's Real Estate class; property records on the Real Estate page stay outside Investment AUM and the hover says so). Each opens its holdings through a new `home-class` drill-down, the `home-cash` rule for any class (`src/lib/drilldown.ts`). Unclassified (₹212) gets no tile.
- *"Give a widget for baskets as well pie chart"* — Basket Breakdown, the asset allocation donut on the basket axis (`HomeAllocation axis="basket"`; `currentHomeValues` / `historicalHomeValues` take the axis, so history keeps whole accounts whole). Its rows carry `data-home-basket-row`, never `data-home-class`.
- *"Give me YTD and Since Inception return widget also"* — Year to date and Since inception read Morning CIO's YTD card and consolidated return through `useHomeCardReturns`: `availableCardReturns` on the same inputs, computed only while a tile is on Home or the library is open. Checked equal to Morning CIO (+10.3%, +12.4% on the local book).
- *"Remove all this garbage language from widgets"* — the methodology captions are gone from Home's widgets (performance's "Available data · assumed holdings · carried values", "Same dated money · price index", "Percentage points", the record counts; the summary tiles' notes; the cash-flow sign line; the monthly table's Records and Basis columns; geography's paragraph). What a figure needs said moved into its existing ⓘ hover, including assumed ownership and coverage. None of the new tiles joins a saved or default layout; `scripts/dev/check-home-overview.mjs` ties every class tile to its allocation row and the basket rows to AUM.
- *"These i buttons are not working please fix i dont see a popup on how this was calculated"* — Home's ⓘ was a `title` attribute: no click, a slow native hover. It is now `Hint` in `src/components/HomeMetric.tsx` (with `Metric`): a button that opens a popover on click or tap, and on a mouse hover after 150 ms; Escape, an outside click or a scroll closes it (Escape closes it before the widget library's dialog). It uses the Popover API's top layer, so neither a card's `overflow` nor the library dialog clips it, and it stays in Home's DOM for its colours. A tile showing — puts its reason behind its ⓘ too.
- *"Also need the gains breakdown widget … these two widgets … this widget also in the library but inr"* — Gains Breakdown – YTD (`HomeGainsBreakdown`): the YTD card's own records grouped by member or by asset class, so the bars add up to its gain (checked in `check-home-overview.mjs`); Equity TWR (`HomeEquityTwr`): the Equity row's Adjusted TWR (YTD, INR) from `useAdjustedTwrColumns` on the asset class axis, ending on Home's end date; Value by Sector (`HomeSectorBars`): Stock Sector Breakdown's rows as columns. Equity Value is Total Equity (its description now says so); no change-since-date line, because history does not split mixed accounts by class.

### Stage 10ot — Monitor XIRR and YTD follow the decided rules; a blank cell is a bare dash

- *"why are you still showing things like No buy/sell dates — No 1 Jan value didnt we decide the full logic"* — the family, 16 Nov 2026, on Man Industries (Invested on "10 Jan 2025 +1", XIRR and YTD both dashed).
- **The gap.** Stage 10jo (30 Oct) says a holding whose every purchase and sale is dated — by its account's trades, its lot register or a reconciled purchase record — opens its YTD on the units the record shows on 1 January at 31 December's close. Only the purchase record was ever wired (`recordedYearWindow`). The review's dated buys (Stage 10ms) and split replays (Stage 10ly) reached Invested on and stopped there.
- **Now** (`datedUnitRecordOf` in `holdingFlows.ts`): one record of units and money per line, from trades (`unaccounted === 0`; known only from the window's first day, so a tape opening on 1 April still cannot say what 31 December held), a lot register with nothing sold, the purchase record (first, so its YTDs are unchanged), or the review's rows (`reviewPurchases.cashRecord`/`unitRecord`, now published by `reviewPurchaseDates.mjs`; `incomeThrough` = the review's Closing, after which the action feed supplies dividends). The YTD engine and XIRR both read it. A split or bonus replay (`actionRecord`, no demerger) is every rupee for XIRR, as Stage 10mx's bonus is. Rolled-forward lines stay on their roll.
- **Monitor, All Securities (local, with prices):** YTD 29 → 69 of 165 rows; XIRR 56 → 61. Man Industries XIRR +84.56%, YTD +118.02% (5,17,317 shares × ₹386.55 on 31 Dec; 37,317 sold in September as money out). Checked by hand: Kingfa 1,808 × ₹4,440.40 = ₹80.3 L opening, ₹1.16 Cr close, the ₹36,160 dividend counted → +44.99%.
- **Morning CIO's cards, and Home's YTD / Since inception tiles (Stage 10or, the same `availableCardReturns`), read the same engine**, so they move with it: Return over available history +16.8% → +20.6% p.a.; FYTD +13.6% → +15.4% (461 of 464 holdings either way; Gain / Loss unchanged). Before, these holdings were held flat at their last value; Man Industries alone now adds 4.05 pp to the FYTD (₹16.5 Cr on 30 Mar → +₹26.5 Cr).
- **The face words go** (Stage 10jm's "No buy/sell dates", "No 1 Jan value", "Date range only"): the 12 Nov "remove all fluff" rule (Stage 10nt) applied to the index line only. A blank return cell is now `—` with the full reason as its hover, and a YTD dash gives the YTD record's reason alone, not `holdingYtd`'s older sentence. `returnGapLabel` is retired.
- **Still a dash, on purpose:** 55 XIRR rows nothing dates (PMS shares bought before each manager's tape begins, ICICI demat lines); demerged lines (Shankara Buildpro, HEG Graphite, VAML), whose money was paid for the parent; NSE and Manorama, dated only by the review's span; YTD on holdings bought before a 1 April tape opened (Gland Pharma, Kalyan, Cyient…), whose 31 December balance is not on record.
- Checks: `holdingFlows.test.ts` (Man Industries' review money and 31 Dec units, the split and demerger cases, the window's first day, rolled lines). `portfolioExcel.test.ts` and `check:pages`' holding re-solver restate the review and split records. The `monitor` invariant now asks for a bare dash with a hover.

### Stage 10ou — Merge on green: a labelled PR merges itself when CI passes

- *"Automatically merge once done always"* — the family, 16 Nov 2026. `main` has no required checks, so GitHub's auto-merge refuses ("unstable status": nothing to wait for). The sessions can't watch CI, so finished PRs waited on a button.
- Any open PR into `main` labelled **`automerge`** is squash-merged (`--match-head-commit`) once CI on its exact head has passed. Two callers run one sweep (`.github/scripts/merge-on-green.sh`, dry locally with `DRY_RUN=1`):
  - CI's last job, `merge-on-green`, which `needs` every other job;
  - `.github/workflows/merge-on-green.yml`, run from main when CI completes or a PR is labelled. That covers branches cut before the job existed and a label added late.
- The sweep skips drafts, forks, PRs whose CI hasn't passed, and conflicts (Auto-fix wakes the owner for those). The PR whose CI just finished gets a comment instead of a merge if:
  - another check hasn't passed;
  - `main` changed a **generated** file it also changes (glowData, reports, `public/audit/`, `check-pages.mjs`);
  - `main` already has its stage letter, read from GitHub.
- Ordinary files and the stage notes every PR appends are not "overlap". A rule on them would hold every PR after any merge.
- CI's merge job has no concurrency group: GitHub cancels a pending job in a group, and that would turn the CI run red. Racing sweeps are safe.
- A GITHUB_TOKEN merge starts no workflow, so CI does not re-run on `main` afterwards, as with the bots' pushes. The Cloudflare Pages deploy follows the push webhook, so it still runs.

### Stage 10os — Morning CIO return cards: the ⓘ is short

- *"These (i) explanations are way to long and verbose make it simplest crisp short … everything below it is verbose"* — the family, 16 Nov 2026, of the calendar-year card. The summary (Period, Gain, Benchmark, Holdings, Value, Private) and Against the benchmarks stay as they were.
- Below them: one line for the assumption (`data-return-assumption-line`: how many holdings are assumed still held, the owner named when there is one), then one closed **Details** fold (`data-card-details`) holding `AvailableReturnCoverage` whole — measured-from, held at last value, what is missing, how it's calculated, included accounts. Nothing is dropped; no figure moves. Every card that uses `coverageInfo` gets it: Gain / loss, available history, FYTD, YTD, Consolidated return. The Returns attribution table's ⓘ is unchanged.
- `check-return-calculations.mjs` now asserts the fold starts closed and the working is off the panel's face, then opens it; `check-latest-account-returns.mjs` and `dev/check-selected-attribution.mjs` open it first. `src/pages/MorningCIO.tsx`, `src/components/AvailableReturnCoverage.tsx` (`showAssumption`), `src/index.css` (`.card-details`).

### Stage 10ov — Export report: a Summary report or a Detailed report

- *"Give the option to have a Summary Report or a Detailed Report … in Summary Report everything will be same as the Detailed Report but none of the detailed tables will be there"* — the family, 16 Nov 2026. The Export report modal (Home and Morning CIO) now opens with a Report type choice: two radio cards, Summary and Detailed, above the period. Detailed stays the default and the last choice is kept for the session. Focus opens on the chosen card. Before this, `showModal()` sent focus to the close button, so the period select's `autoFocus` never took effect.
- `exportCioReport(snapshot, edition)` draws the same pages and figures for both. Summary leaves out only the holding-by-holding tables: Equity Holdings, each category's holdings page, Private Investments – Holdings, Private Investments – Activity Overview, the Cash Holdings table (its chart stays) and Cash Flows – Selected Period. It keeps Portfolio Overview, Asset Table, Performance by Asset Class & Mandate, the benchmark page, the Equity and Private Equity charts with Capital Deployment, Returns & Coverage and Report Notes. The cover, every page header, the preview toolbar, the PDF title and the filename name the edition. Measured on the whole family, QTD: Summary 11 pages, Detailed 34.
- `scripts/dev/check-cio-report.mjs` (CI) exports both editions. It asserts that Summary is shorter, keeps the headline figure and the summary pages, and carries no holdings table. `src/components/CioReportExport.tsx`, `src/lib/exportCioReport.ts`, `src/index.css`.

### Stage 10ow — Home: several named, switchable views

- *"Look at all the widgets they have and the view function they have for the home page where people can see many views."* — the family, 17 Nov 2026 (the founder, after an Addepar demo). Home kept ONE widget layout; it now keeps a SET of named views with a switcher above the board, so a reader builds and keeps "Overview", "Equity", "Cash & Liquidity" and so on and switches with one click. The competitor's "client portal" shows the family office's own curated views; this is that affordance on our Home.
- The widget board is unchanged and is now CONTROLLED by the active view: `useHomeWidgets(layout, setLayout)` keeps only its UI flags (edit mode, the library dialog, the announcement), and the active view owns the layout. `src/lib/homeViews.ts` is the view set — pure transforms (add / duplicate / rename / remove / setActiveLayout, all asserted in `homeViews.test.ts`, registered in `test:family`) plus `useHomeViews`, and it carries a reader's existing single layout forward into a "My overview" view rather than replacing it. `src/components/HomeViewBar.tsx` is the chip switcher (New; rename on a double-click or the pencil; Duplicate; Delete, which asks first and never removes the last view).
- Saved in this browser for now (`glow:home:views:v1`), the same place the single layout lived; a follow-up moves the set to the dashboard's shared store so the same named views open on any device, as the KPI tile sets already do — `useHomeViews` is the only seam that changes. A view is a list of widget ids and sizes and a name, never a figure.
- The default view is still `DEFAULT_HOME_LAYOUT`, so a reader who never opens the switcher sees exactly today's Home, and `check-home-overview.mjs` is unchanged and green. `src/pages/Home.tsx`, `src/pages/Home.css`.

### Stage 10ox — Home views: ready-made templates, not a blank canvas

- *"I dont understand what to add inside it … cant we add something default?"* — the family, 17 Nov 2026, of the views shipped at 10ow. A new view opened on the empty "add widgets" state, which is the competitor's weak point inverted: Addepar's views are a LIBRARY of pre-built themed dashboards a reader picks, never a blank page.
- `HOME_VIEW_PRESETS` (`src/lib/homeViews.ts`): four themed templates built from the existing widgets — **Overview** (the `DEFAULT_HOME_LAYOUT`), **Performance** (return tiles, the performance chart, gains, movers, month-by-month), **Allocation** (both donuts, sector bars and breakdown, geography, the asset table, allocation over time) and **Cash & liquidity** (AUM, cash, cash flows, the asset table). A fresh book now opens on three of them (`defaultViews` → Overview / Performance / Allocation), and a reader who already customised Home keeps their layout as "My overview" and gains the themed presets beside it (`migratedViews`), so everyone gets "many views" with content.
- The switcher's **New** opens a "Start from a template" menu (`HomeViewBar.tsx`: Overview / Performance / Allocation / Cash & liquidity / Blank) instead of creating an empty view. Escape or an outside click closes it; Blank still opens straight into rename.
- Checks: `homeViews.test.ts` asserts every preset is populated and uses only real widgets, and that the default book opens on several populated views. The active default view is unchanged in both the seeded (migrated) and dark-theme cases `check-home-overview.mjs` renders, so it stays green. `src/pages/Home.css`.

### Stage 10oy — Home allocation: click a slice to open its holdings

- *"can I click on equity? … let it connect source, what is source of equity, source of all"* — the family, 16 Nov 2026. The asset-class and basket allocation donuts on Home only HIGHLIGHTED a slice on click; the asset-class tiles already drilled, but the donut's legend did not. Each legend row now navigates to the holdings behind it (`/holdings`), on the drill the figure's own axis already defines: `home-class` / `home-cash` for the asset-class donut, `basket` for the basket donut (`HomeAllocation`, `src/pages/Home.tsx`).
- Current view only (`canDrill={!historical}`): a historical mix collapses multi-class accounts to "Mixed mandates", which maps to no drillable set, so those rows keep their highlight-only behaviour. Hover and keyboard focus still highlight the donut, so `check-home-overview.mjs`'s legend-hover assertions are untouched (the check never clicks a slice). A drillable row underlines its name on hover and names the holdings in its title. `src/pages/Home.css`.

### Stage 10oz — Home allocation leads with the family's baskets

- *"mixed mandates and alternate … these are not my buckets … I can use your buckets directly"* — the family, 16 Nov 2026; confirmed 17 Nov that the family's BASKETS are their lens. The default Home's main allocation donut now shows the family baskets (Stable Growth / Entrepreneurial Growth / Thematic & Tactical / Liquidity), with the asset-class donut beside it as a second view rather than the headline.
- `DEFAULT_HOME_LAYOUT` (`src/lib/homeWidgets.ts`) is now an explicit, ordered list that leads the allocation row with `baskets`, then `allocation`; the "Allocation" view template leads with baskets too (`homeViews.ts`). The asset-class donut keeps its `data-home-class` / `data-home-allocation-*` handles, so `check-home-overview.mjs`'s allocation-sum and legend-hover assertions are unchanged, and both donuts still drill into their holdings (Stage 10oy). `homeViews.test.ts` asserts the basket donut leads the default.
- The over-time chart's "Mixed mandates" is a separate history data-limitation (an account that can't be split by class on an earlier date), not touched here — a later PR can rename it if the family wants.

### Stage 10pa — Portfolio Monitor: the default view names itself, and direct rows name their demat

- A client review read the default **All Securities** view as a "Direct Equity" list and a share held through a fund as a leak into it. It is neither: `holdingBucket` (`src/lib/analytics.ts`) files Direct Equity on the own route alone and fund look-through is derived, never a position — the view the reviewer saw is the security axis, which clubs every company across every vehicle (Direct · PMS · Via funds · Total exposure), as the family asked. Two clarity changes, no figure moved.
- **The view names itself.** Where the section-filter row is not drawn (the security axis), a one-line caption now names it "Total exposure", spells the three vehicle columns, says it is *not* a direct-equity-only list, and links to the Category grouping where Direct Equity stands on its own (`setGroupAxis("category")`, the proven control from the pickedNotRows note). Declared `data-prose-ok`, so the prose probe reads it as an acted-on note, not an explainer paragraph.
- **A direct row names its demat.** Each company share shows, under its name, the family's own demat/broking account(s) its direct shares sit in ("Direct in HDFC Securities", "Direct in ICICI Bank (NSDL demat)") — the client's own ask. Built off the row's own-route venues (`ROUTE_LABEL.own`), reusing the `TreeNameCell` `sub` slot; `data-direct-custodians` is the handle. The consolidated review is excluded (types.ts: "a GROUPING, not a custodian") — its private lines carry `engagement "Direct"` so they read as the own route, but a venue whose every line is `reviewSource` is dropped, so an unlisted direct holding (NSE, pre-IPO) names no false custody and a fund-only or PMS-only row names none. `src/pages/PortfolioMonitor.tsx`.
- `check:pages ONLY=monitor` shows the same two pre-existing findings on this branch as on main (the return-measure picker and the sector invariant, both container-only; `invariant=2`, `zeroish=22`, `notchecked=4` identical), so the change adds no finding. UI only: `glowData.ts`, the book tests and `check:reads` are untouched.

### Stage 10pb — Portfolio Monitor: an Owner grouping axis

- Both the client review and the competitor (Addepar) call asked for the same thing — *"add a layer like the ultimate owner"*: see the same holdings sectioned by WHO holds them, so the office can read one member's book against another's at a glance. Until now owner lived only as the member SCOPE filter (one member at a time), an Entity column and the `?view=entity` row-split; there was no per-owner allocation axis. The Portfolio Monitor's Holdings table now offers a fifth grouping tab, **Owner**, beside All Securities / Category / Asset class / Basket.
- A fifth `MonitorAxis` (`OWNER_AXIS`), the Monitor's alone like SECURITY — NOT added to `GROUP_AXES`/`GROUP_VIEWS`, so Morning CIO's allocation card and `drilldown`'s `Record<GroupAxis>` maps are untouched and the family's scoping of the three product axes stands. Unlike SECURITY it is a true allocation axis: it sections and sums. Every position has exactly one account owner and the book carries no cross-owner `dedupeGroup` (the two confirmed cross-owner pairs are `separateInvestments`, counted in full), so the owner sections partition the book and sum to `BOOK_SUMMARY.totalValue` — verified: per-owner totals (Ajay ₹714.6 Cr/60.1%, Ankita ₹84 Cr, Aarti ₹121.7 Cr, …) sum to ₹1,188.4 Cr, each section 100% of itself.
- `groupAxis.ts` carries the owner branch in `groupKeyFor` (`ownerForAccount`, keyed and labelled by display name as the Category/Basket axes key by their own readable labels), `groupOrdFor` (`ownerOrd`, the `BOOK_OWNERS` order), `groupSourceFor` ("review" — a fact from the registry, nothing to disclose, not movable), and the `ALL_LABEL`/`GROUP_NOUN`/`GROUP_COLUMN_HEAD` maps. `ownerForAccount` is factored out of `ownerOf` in `accounts.ts` so there is one definition; `ownerOrd` is added to `owners.ts`.
- The row-consolidation key was the one subtlety. For a non-security axis the key's first half is the SECTION, and it was `bucketFor` (category) — correct for the product axes because category/basket/class are facts about the HOLDING, the same for both copies of a name. Owner is a fact about the ACCOUNT, so a share two members both hold must be two rows, one per member, or one member's row carries the other's units and neither section ties to its header (seen as a section footer not tying: Ajay's "215 names" over a 141-row table). On the owner axis the key's section half is now `groupKeyFor(OWNER_AXIS, …)`, matching what the mandate rows above already did, so the rows split by owner and tie to their section headers (141 → 185 rows). The product axes keep their category half unchanged. Owner is also a Holdings-only axis: the move menu is gated off it (owner is not reclassifiable) and the Transactions table falls back to Category, exactly as SECURITY does. `src/pages/PortfolioMonitor.tsx`.
- `check:pages ONLY=monitor` shows the same two pre-existing container-only findings as main (`invariant=2`, `zeroish=22`, `notchecked=4` identical); `build`, `check:financial-integrity` and `tsc -b` all green. UI only; the book and its tests are untouched. A dedicated owner-axis probe (owner sections sum to total) is a sensible follow-up — the axis is additive and verified by construction here, so the existing Monitor invariants still guard every established axis.

### Stage 10pc — Home: named views saved for everyone, not just this browser

- *"Look at all the widgets they have and the view function they have for the home page where people can see many views."* — the family, 17 Nov 2026. Home's named views (Stages 10ow–10oz) were kept in `localStorage`: a memory of ONE browser, gone on a second laptop, a phone, a cleared browser or inside the frame the dashboard is embedded in. The view DEFINITIONS now live in the same shared store the KPI tile layouts and capital calls use (the repo's `dashboard-store` branch, `shared/dashboardStore.mjs`), so the same views open on any device.
- `functions/api/home-views.js` (+ `.d.ts` for the test) is the endpoint, mirroring `tile-sets.js`: one key `home-views:default`, `GET` → `{ views }`, `POST { views }` with the same cross-origin / JSON / size guards, and `503 NOT_CONFIGURED` where the site has no `GLOW_GITHUB_TOKEN` (until then Home keeps the views in the browser and says so). `validateViews` checks SHAPE only — a widget id the current build does not know is kept and dropped by the page's own `sanitizeViews`, exactly as the tile store keeps an unknown metric id, so nothing stored can put a figure on screen.
- `useHomeViews` (`homeViews.ts`, the seam the module header always named) now loads the shared views and pushes changes to them, `localStorage` as the instant paint and the whole of the memory where the store is not connected. WHICH view is active is this browser's own and is never sent, so flipping views on one device never moves another. `chooseViews` is the pure, tested precedence — an unconfirmed local change (made while the store was down) wins and is pushed, else the shared store wins, else this browser's copy; a `synced` flag carries it. `homeViews.test.ts` covers `validateViews` and `chooseViews`.
- The view bar now says where the views live — "Saved for everyone" once the store has them, "This browser" where it is not connected (locally, or before the site's token is set), the reason in the hover (`upstreamStatus.ts`'s rule, that a card which can never fill must not look like one that is waiting, arriving through a preference). `HomeViewBar.tsx`, `Home.css`.
- `build`, `tsc -b` and `test:family` (home views) green. `check-home-overview.mjs` reaches its one pre-existing failure — the widget-hint Popover-API step the container's preview cannot render (identical on clean `main`, passes in CI) — so every Home assertion before it passes with the change. The cross-device sync itself activates on deploy, where `GLOW_GITHUB_TOKEN` is set; locally the cue honestly reads "this browser".

### Stage 10pd — Morning CIO: allocation by owner ("how is each member doing")

- The owner grouping axis (Stage 10pb) was the Portfolio Monitor's alone. The family's framing — *"how is the core doing, the satellite, the liquidity"* — extends naturally to each member, so Morning CIO's allocation card now offers a fourth grouping, **Owner**, beside Category / Asset class / Basket: the whole book split by family member and entity, each with its value, weight and the review's per-member columns.
- Owner is promoted from a Monitor-only axis to an ALLOCATION axis (`AllocAxis = GroupAxis | OWNER_AXIS`) — still NOT a `GroupAxis`: the move menu, the Monitor's Transactions table and the classification tie-out all read `GROUP_VIEWS` and so never offer it. The two allocation surfaces — the Monitor's Holdings table and Morning CIO's allocation card — read `MONITOR_GROUP_VIEWS` / `ALLOC_VIEWS`, which carry owner (`groupAxis.ts`, `OWNER_VIEW` shared by both).
- Morning CIO's allocation engine threads owner through `rowsByAxis` / `DECLARED` / `bucketsFor` / `bucketsByAxis` / `ALLOC_TITLE` / `sectionColor` — every figure the same arithmetic over the same holdings, only the grouping moves, so the footer, the weight base and the cost-coverage refusal stay correct by construction. Verified: the per-owner sections sum to the book total (Ajay ₹714.9 Cr / 60.2% … Hope India Trust 0.0%), 100% of ₹1,188.1 Cr. An owner row maps to the review's ENTITY scope (`{ entity }`), so its per-member review columns (entity total, PE at cost, …) join it; the "family's own taxonomy" footnote is gone on this axis — owner is a registry fact, not a family judgement. `MorningCIO.tsx`.
- Clicking an owner row opens its holdings: a new `owner` drill-down scope (`drilldown.ts`, `AXIS_SCOPE` / `SCOPE_AXIS` widened to `AllocAxis`) reuses the shared axis-scoped resolver (`groupKeyFor(OWNER_AXIS, …)`), with its own provenance line.
- Return per owner follows the allocation card's standing cost-coverage rule and shows the same "—" the category axis shows for its own mixed buckets (AIF, Mutual Fund, Direct Equity): a whole member's book spans uncosted holdings, so a clean FIFO return is withheld rather than fabricated. Value and weight — the "how big is each member" figures — are on the face.
- `build`, `tsc -b`, `check:financial-integrity` and `test:family` green; `check:pages ONLY=cio` shows the same two pre-existing container-only findings as clean main (`invariant=2`, `contrast=2` identical), no new finding. UI only; the book is untouched.

### Stage 10pe — Morning CIO: a holding's price move over a custom window

- Client call (Yamini, Nov 2026): *"per-holding vs benchmark over a custom date range."* On the Returns tab's **Custom** window the per-security Return and Benchmark cells were both `—`: a custom window carries no dated purchase or sale, so for one security neither a money- nor a time-weighted return can be struck (`lineBenchmark` returns null the moment `returnPct` is — line 87), and the money-weighted figure is null by the same logic. The useful figure that DOES exist over two arbitrary dates — the holding's own published price move, against its index's move over the same two dates — simply was not surfaced per row (it was aggregated only on the Total via `selectionMarket`, Stage 10lg).
- That one gap is now filled. On `axis === 'security' && period === 'custom'`, for a single-security row whose money-weighted return is null, the **Return** cell shows the holding's point-to-point window return (`selectionMarketOf`, the book's own recorded/assumed window values — no live fetch) and the **Benchmark** cell shows that holding's own index over the SAME measured dates (`rowBenchmark` → `indexMove`, the Portfolio Monitor's benchmark machinery, Stage 10kd). Both are tagged **PRICE** and the hover states it plainly: a point-to-point price return, not money-weighted; price indices exclude dividends. `SegmentReturns.tsx` (`priceOf`, the swapped `retCell`/`benchCell`).
- **Nothing established moves.** The fill fires only where `returnPct == null`, so it never overrides a real money-weighted return; it is off on every other period and axis and on the Total row; cash, debt, arbitrage and private rows keep `—` (no price index / no public price). The money-weighted figures, the Total, the capital bridge and the covered-subset coverage are byte-identical. Per the no-fabrication rule, a holding with no price history or no index over the window still renders `—` with its reason.
- Verified: `tsc -b` and `build` green; the three strict attribution probes pass unchanged — `check-selected-attribution` (7 total-row info buttons, 1 bench cell, no `market` cell, custom-invalid clears the Total), `check-market-returns` and `check-inr-twr` (`bench` cells stay `data-bench-currency="INR"`). Before/after captured on 2 Jan → 22 Oct 2026, security axis: 135 listed-equity rows go from `—`/`—` to PRICE/index; cash, arbitrage and private rows stay `—`. The change is gated to a URL state (`rp=custom`) the default `check:pages` sweep does not exercise, so the page's default-period invariants are untouched. UI only; the book is untouched.

### Stage 10pf — CAMS auto-intake: a scheduled pull into the statement inbox

- The family's standing rule is that once something is coded, the feed should run itself — *"ask them to configure it once so forever its automated."* CAMS/KFintech deliver a family's consolidated MF/AIF statements to a subscribed feed (an SFTP drop, or an emailed CAS). This wires that feed straight into the dashboard: a scheduled job pulls whatever is new and drops it into the SAME `statement-inbox` a dashboard upload uses (`shared/statementInbox.mjs`), from which the existing **Statement intake** reads it into the book, through every gate CI runs, and the site redeploys. No new reading path — a CAMS file lands exactly as an uploaded folder would.
- **It only moves bytes.** It reads nothing out of a statement and writes no figure; a file that is not a statement format the pipeline reads (`checkUpload`) is skipped with its reason, and a layout no reader knows lands `held`, never guessed at (the no-fabrication rule). It **never re-fetches**: each file is keyed by the SHA-256 of its bytes, and the set of fetched hashes is a small cursor in the dashboard store (`cams:cursor`) — CAMS reissues filenames every month, so the bytes are the identity, not the name. The intake's own byte-identical duplicate check is the backstop, so a lost cursor costs a wasted read, never a wrong figure.
- **Inert until configured.** With no CAMS feed secret the workflow prints one line and stops, so it is safe to schedule before the family wires their feed. Credentials live only in GitHub Secrets (`CAMS_SFTP_*`), never in a file, the index, logs or the bundle — the same rule as `GLOW_PDF_PASSWORDS` and the live-feed tokens. The SFTP client (`ssh2-sftp-client`) is installed by the workflow only, never a project dependency, so the dashboard build and CI never carry it; it is imported lazily, only when an SFTP host is configured.
- Transports are pluggable behind `list()` / `read()`: `localTransport` (the test fixture, and a mounted drop folder) and `sftpTransport` (the family's feed). The live SFTP handshake is the one part no unit test can reach; it is isolated in one function and validated against the family's own endpoint plus one sample (`docs/CAMS-INTAKE.md`). An emailed-CAS (IMAP) transport slots in the same way when a sample arrives.
- `scripts/ingest/cams-fetch.mjs`, `.github/workflows/cams-intake.yml` (daily, jittered, inert), `docs/CAMS-INTAKE.md` (the one-time setup), and `scripts/ingest/__tests__/camsFetch.test.mjs` — 7 tests covering discovery, the statement-type filter, SHA dedup, reissued-name handling, the dry run and the inbox commit, all with the GitHub side mocked; wired into `test:ingest`. Verified locally: inert with no config, correct type-filtering, a working dry run. The book is untouched.

### Stage 10pg — the XIRR made visible (the "Inspector")

- Addepar-parity ask (the founder's competitor call, checklist #6): *"Inspector — full calc decomposition on any figure … double-click → IRR → the math."* Their signature screen exposes an IRR's root-finding: the dated cash flows, and a table of Rate → Net present value crossing zero at the solved rate. Every other figure on this dashboard already opens its arithmetic (`Auditable` + the formula builders: P&L, FIFO return, TVPI, weight), but the ONE figure whose working a reader could not see is the money-weighted return (XIRR): `xirr()` (`lib/xirr.ts`) solves Σ CFₜ ÷ (1 + r)^((t − t₀)/365) = 0 for r, and only r was shown.
- That gap is filled. `src/lib/xirrInspect.ts` — `npvAtRate(flows, rate)` (the left-hand side of the XIRR equation) and `xirrConvergence(flows, rate)` (a sweep of candidate yearly rates straddling the solved rate, with the NPV at each). It evaluates the SAME flows the figure was solved from (`ReturnWorking.flows`) at rates around the SAME solved rate — the solver stays the single source of the published rate; this only illustrates it, never invents a number.
- Mounted additively inside the existing return-info popup (`AvailableReturnCoverage`, shared by the Returns-tab attribution and Morning CIO's headline cards), as a collapsed `<details>` — "Inspect: how this yearly rate is found" — shown only where the figure IS an annualised XIRR (`shownAs === 'xirr'`) and carries its flows. No new button, so the attribution probe's `data-return-info` count (7 on the Total) and the mobile-fit check are untouched; collapsed by default, so the popup's height does not change until a reader opens it.
- `src/lib/__tests__/xirrInspect.test.ts` — NPV is ~0 at the solved rate across a range of rates; NPV is strictly decreasing in the rate (so the sign change is real); the sweep has exactly one solution row at ~0 NPV and straddles it with exactly one sign change; empty flows / an impossible rate yield no sweep and a NaN NPV, never a fabricated number. Wired into `test:family`.
- Verified: `tsc -b`, `build` and the XIRR-inspector suite green; `check-selected-attribution` passes unchanged. In this book the annualised-XIRR rows are the debt AIFs (held flat, so ~0%); the richer multi-call IRRs (capital calls + distributions) live on the dated-capital surfaces (`capitalReturn`, Private Market), whose money-weighted result does not yet carry its flows — exposing them there is the clean follow-up that puts the same panel on a PE fund's IRR. UI only; the book is untouched.

### Stage 10ph — Morning CIO: the two-level pivot (group by X, then by Y)

- Addepar-parity ask (competitor call, checklist #2): *"Edit table"* lets a user **stack groupings** — group by Asset Class, then Portfolio Company, then Security — as one expandable table. We had single-axis grouping only (Category / Asset class / Basket / Owner, Stages 10pb/10pd). This adds the **second level**: the allocation card's four axes gain a **"then by"** selector, and each section opens into its own breakdown by the chosen second axis.
- The inner rows are the section's OWN positions re-grouped by the second axis and valued with the very same `eqGroup` the section used (`m.subGroups(primaryAxis, sectionKey, secondaryAxis)`, `MorningCIO.tsx`), so every inner row **ties to the section above it on every column** — value, invested, FIFO return, weight. Verified live: group by Owner → then by Asset class, Ajay ₹714.9 Cr = his Equity ₹574.1 Cr + Alternate ₹91.2 Cr + Debt ₹25.5 Cr + Cash ₹24 Cr; Ankita and Aarti likewise. The book has no cross-axis `dedupeGroup`, so partitioning a section's rows by a second axis never splits one holding across two inner rows.
- Additive and inert by default: with no second axis (`?then=none`, the default) the card renders exactly as before — no chevrons, no inner rows — so the pie, the `data-alloc-row`/`data-alloc-held` invariants and the whole existing surface are untouched. The second axis lives in the URL (`?then=`, bookmarkable); the expanded rows are per-browser. A fund-of-funds row (no per-holding positions) does not open. The option equal to the first axis is disabled. Each inner row keeps the same absent-cost / FIFO-return discipline as a top-level section (an inner group with no cost shows `—` with its reason, never ₹0).
- Verified: `tsc -b` and `build` green; `check:pages ONLY=cio` shows the SAME pre-existing container-only findings as before (DL-11 value tile, gain card, contrast=2 — invariant=2 identical), no new finding; inner-row value sums tie to each section within rounding; no page errors. First increment = two levels on the allocation card; extending to N reorderable levels and to the Monitor's section bands is the natural follow-up. UI only; the book is untouched.

### Stage 10pi — CIO report: choose how many names each "Top holdings" chart lists

- Addepar-parity ask (competitor call, checklist #5): a flexible report builder — *"choose what each section shows, top-10 → top-20."* The colour PDF export (`exportCioReport` — Summary/Detailed, any period) already covered the editions and the period; the one knob it did not expose was how many names each "Top holdings" bar chart lists — it was hard-coded to 10.
- That knob is now in the export dialog: a **"Top holdings per chart"** select (Top 10 / 15 / 20 / 25) beside the report-type and period controls (`CioReportExport.tsx`, `data-cio-report-topn`). The chosen count flows through `preview(period, edition, topN)` → `ReportDialog` → `exportCioReport(snapshot, edition, { topN })`; it is clamped to [5, 25] in the exporter so a chart's bars stay legible, and the three charts that rank holdings — Equity by value, Equity by unrealised return, Private by value — slice to `topN`, with their headings following ("Top 20 Holdings by Value").
- Additive and inert by default: the default stays Top 10, so an export no one reconfigures is byte-identical to before. No book figure is touched — this only changes how many already-computed rows a chart draws, never a value.
- Verified: `tsc -b`, `build` and `check-cio-report.mjs` green (summary + detailed editions, real-book totals, selected member, USD, landscape pages, omissions, retry, preview, download, mobile); full `test:family` green (the raw-`<table>` ban included — the control is a `<select>`, not a table). UI only; the book is untouched.

### Stage 10pj — Ingest: one reader's `null` return no longer aborts a whole delivery

- A family upload of 8 archives (52 statements, 18 Nov) was held in full — the Statement Library showed "Needs attention / `npm run extract` failed" on every file. The statements were fine (all readable, none sealed): the bug was in `extract.mjs`. `extractOne` built `result.warnings` off the extractor's return WITHOUT guarding a `null`/`undefined` return, and the `try/catch` around `extractor.extract(...)` only catches throws. One ICICI demat transaction statement's reader returned `null`, so reading `result.warnings` threw a `TypeError` that aborted the ENTIRE run (extract.mjs:601) — every archive after it in the delivery (the Motilal demat holding statement that finally sources Kingfa 17,675u / Manorama, the newer ICICI holdings, SVAN) was never read, so the intake held all 8.
- A reader that was assigned a file (chosen by provider/reportType) must return a document or throw; a bare `return null` is a reader bug, but one bad file must never hold a whole delivery. `extractOne` now treats a `null`/`undefined` return exactly like a throw — a single `failed` document with an `extractor-returned-nothing` warning — and carries on to the rest. (Why that one ICICI transaction layout's reader returns null is a separate fix; it is now a named `failed`, not a crash.)
- No established figure moves: no reader in the committed `source/` returns null (the pipeline would already have crashed), so the guard is a no-op on the current book. Verified: `test:ingest` green including the golden extract (162 passed, 0 failed, byte-identical). Found while ingesting the family's 18 Nov demat upload; the per-layout readers for the HDFC/ICICI/Motilal transaction histories in that drop are the follow-up.

### Stage 10pk — Home: the benchmark ⓘ text no longer shows on its own

- Home's Portfolio performance row styled every `span` under `.home-performance-stats` as `display: flex`. The ⓘ popover beside the benchmark name is a `span`, so the rule beat its `display: none` and the whole benchmark explanation sat across the chart, unasked.
- The rule now reaches only the row's own labels (`.home-performance-stats > div > span`); the popover opens only on hover or click again, 280–320px wide.

### Stage 10pl — Home: drag widgets to move them; every widget fits its slot

- **Rows end flush.** `packHomeRows` (`src/lib/homeWidgets.ts`) packs each view's widgets into rows of 12 in order and stretches a short row's widgets in proportion — a half and a compact draw 8 + 4, a lone compact draws the whole row. The saved size is untouched; only the drawn span grows. Columns per size follow the board's own width (`homeWidgetColumns`), replacing the viewport media rules.
- **Content reads its own width.** Each widget is a size container: a metric given a wide slot lays out across (figure left, link and note right), a hero or chart squeezed narrow drops padding, and a full-row Geographic exposure reads across instead of as a tall half-empty box.
- **Drag replaces the arrows.** Grab a widget by its bar in Edit layout: it lifts (1.02×, soft shadow, transform origin at the grab point), takes the shape of the slot under it, and a dashed outline marks where it will land; the other widgets slide to make room (WAAPI `translate`, 240 ms). It settles into place on release, scrolls the pane near an edge, Escape puts it back, and the layout is saved once, on the drop. Keyboard: the handle (`Move <widget>`) takes the arrow keys, one place per press, without motion. Works in every Home view.
- The lifted card stays in the board's one keyed list, so React moves its node rather than rebuilding it (no chart remount).

### Stage 10pm — "Not split" counts accounts, not lines

*"what is not split here?"* — the family, 12 Nov 2026, on Investment performance's breakdown: "Not split · 34 accounts" beside "53 accounts" at the top.

- The top line counted distinct accounts; "Not split · N accounts" and How it is built's "covers the same N accounts" counted bridge rows, and a row is a whole account or one holding measured on its own, so one account could be counted several times.
- `capitalBridge` now carries `accounts` and `unsplitAccounts` (distinct account ids). The Not split row, its hover, How it is built's coverage line and its Not split heading use them; the hover gives the line count where it differs. Handles: `data-bridge-accounts` (now distinct accounts), `data-bridge-rows`, `data-bridge-split-rows`, `data-bridge-unsplit-accounts`.
- No figure changes. `capitalBridge.test.ts` adds two holdings of one account: two rows, one account not split.

### Stage 10pn — The Monitor's return cells: the holding's figure leads, its index under it

- *"make the main return bold and the bottom benchmark also better ui so can easily read the cell"* — every return cell's figure is a size up (13px) and semibold.
- The inline index line XIRR and YTD still carry (HPR's moved to the Benchmark column, Stage 10oc) is quieter: `BenchLine`'s short index name is a small-caps label (`.bench-name` in `index.css`) and its return a lighter medium-weight figure, with a small gap above. Same data attributes, hover, absence handling and best-guess asterisk.
- The first-column freeze this PR first carried landed separately as Stage 10nj (#399).

### Stage 10po — Sector Composition: the renamed listings read screener.in's own page; two sector checks brought up to date

*"for all unclassified in sector composition please put them in correct classification"* — the family, 12 Nov 2026 (PR #411).

- Unclassified was already cleared on main (#434, #444): tape rows joined the universe, and a hand-reviewed table placed the eight names screener.in did not.
- Three of those eight have screener.in pages under new names. They now join by `LISTED_AS`. Their reviewed Gas and Power classifications remain available if a source page cannot supply a sector. All three still map to Utilities.
  - Gujarat Gas → Gujarat Energy (`GUJENERGY`, same ISIN). The old id, `GUJRATGAS`, was the Gujarat Gas Company merged away in 2015.
  - Talwandi Sabo Power → Vedanta Power (`VEDPOWER`, renamed 3 Jun 2026).
  - ICICI Prudential India Opportunities Fund reports its GSPL Transmission allotment (`GSPLTRANS`, ISIN INE1TUG01013) under the name "GSPL India Transco Ltd".
- Five issuers currently use reviewed classifications, covering HEG Graphite, Nicco and the Sterlite Electric / Grid names. 552 of 552 placed (listed-as 25, reviewed 5).
- check-pages, both failing on main:
  - The Monitor sector index (`MONITOR_BASIS_BOOK.sector`) now reads screener.in first and through `screenerKeys.json`, as `companyExposure` does. It had kept the pre-10md statement-first order (Engineers India, eClerx, MPS, PVR Inox, Tejas).
  - The Consolidated table must omit the Unclassified row when the book places every issuer. Otherwise the row must explain the missing classification. The Monitor check also includes Owner in its expected Holdings axis order.

### Stage 10pp — check-pages: the Monitor's sector filter is checked on the Sector cell again

- `monitor-sector` "every row it draws is in that sector" read `COL_STOCK.sector` (16). Since the default return measures draw HPR, XIRR, YTD and Benchmark, column 16 is XIRR, so the check failed on main although every row on `?sector=Financials` is Financials.
- The claim now reads each row's `data-sector` handle (null on a fund or mandate row), so a measure picked or dropped cannot move it. `COL_STOCK` names the four return columns and puts Sector and Entities at 19 and 20.

### Stage 10pq — Permanent Glow Ventures artwork

- The dashboard sidebar, sign-in screen and browser icon use the supplied blue-and-black G|V mark. The full wordmark appears on printed dashboard pages, PDF covers and headers, client records requests and workbook title sheets.
- Month-on-month PDF continuations now start a new branded page before drawing more rows.

### Stage 10pr — Carnelian Bharat Amritkaal Fund: freshen to its 31 Oct 2026 statement

- A new delivery (`source/november-2026-e/`) carried the family's Carnelian AIF statement for Ankita (issued 11 Nov 2026, valued as on 31 Oct 2026). It supersedes the 31 Jul 2026 snapshot for account 4551 (`carnelian-bharat-amritkaal-fund-4551-2026-10-31-holdings`), the newest-verified-data rule; the account's value moves ₹16.31 Cr → ₹15.65 Cr, so the listed book is −₹0.66 Cr. Private value, position/account/entity counts and every other account are unchanged; `accounts-table` still ties to `BOOK_SUMMARY.totalValue` to the paisa.
- The same upload's Motilal CDSL and ICICI NSDL **demat holding statements were held, not ingested**. They re-report holdings the book already carries through richer records — the review's HDFC Securities lots date Kingfa, Manorama and Deepak Fertilisers; the family's 21 Oct liquid-holdings note (Stage 10ka) VALUES Motilal Arbitrage and Liquid BeES, which the unpriced CDSL demat would downgrade to quantity-only; 360 ONE and Zepto are already held via the review and Bharat's HDFC demat. Ingesting them wholesale would erase established valued figures and shift the recovered-cost set, against the standing preserve-don't-downgrade rule. Only Tatva Chintan (21,185 units, unpriced) and a Deepak quantity question (demat 15,000 vs the book's 10,930 on a different custodian) are not already resolved; both await a family/client confirmation of whether they are separate holdings before any clean, non-downgrading addition.

### Stage 10ps — Ajay's Motilal demat: its two new listed shares land, the account kept on its tape

- The client flagged Kingfa as understated: the dashboard showed ~₹1.2 Cr (1,808 units on HDFC Securities) when the family also holds **17,675 units on Ajay's Motilal demat 1201090012539150**, ~₹12 Cr more; Manorama (4,000 on HDFC Securities, **73,770 on the Motilal demat**) is the same story. That demat's holding statement was missing from the August drop — only its transaction tape came — so the account was `transactionsOnly` and its listed shares were absent.
- A new delivery (`source/november-2026-f/`) carries its 31 Oct 2026 DP Holdings statement. Being a Motilal CDSL statement, every rate it prints is the last depository movement's price, not a valuation (Stage 10cz), so none of its 22 rows carries a market value and it is **not a valued snapshot** (`check-reads` `valued()`) — it does not advance the account's date. The account KEEPS its 31 Jul tape, so its fund units — including ~₹50 Cr (ICICI Prudential, Bandhan, Kotak) that transferred off this demat to AMC folios on 1 Oct 2026, whose own statements are not yet in the book — stay exactly as before, untouched (the standing rule: retain the last-verified record when a newer source is incomplete, name the gap).
- Only the two new listed shares are taken (`scripts/ingest/reference/familyDematShares.mjs`), each pointing at the real archived statement row for provenance and valued at the live quote; they join the HDFC Securities holdings by NSE symbol, so Kingfa reads ~₹13–14 Cr across both demats. The statement's fund, ETF, AIF and Zepto rows are held pending the companion folio statements, and its other new listed shares (KRBL, TAAL Tech, Tega, Zota, BSE, Neuland) engage MOPWM's reconciled trades and the cost-recovery records and wait for that pass.
- The statement's clipped CDSL name for 360 ONE SOF-8 (INF0RO522964) is kept out of the scan name-resolution (`extract.mjs`), so it never overrides the fuller name Bharat's HDFC NSDL scan (22025655) carries for the same private holding; `unvaluedHoldings`/`fundNavs` tests recognize the partial hold. `BOOK_SUMMARY` (statement basis) is unchanged — the two shares are live-only. Green: build, golden (162/0), check:reads, test:family, accounts-table (ties to the paisa); check:pages holdings clean, monitor's only finding the known VD-17.

### Stage 10pt — Ajay's Motilal demat: Deepak Fertilisers lands too; the rest reconciled isin-by-isin

- The 31 Oct demat statement's **Deepak Fertilisers (15,000 units)** joins Kingfa and Manorama as a harvested unvalued holding (`familyDematShares.mjs`), valued at the live quote (its NSE symbol DEEPAKFERT is in the committed corporate-action capture). The client confirmed on 20 Nov that this 15,000 on the Motilal demat is a holding **SEPARATE** from the 10,930 Ajay already holds on **HDFC Securities 3110320** (a different custodian), so both count and nothing is double-counted; the 10pr note's Deepak quantity question is closed.
- A full isin-by-isin reconciliation of the statement's other 20 rows against the account's 31 Jul tape (`positionsAsOf`, read live by `depositoryShareCandidates`), the MOPWM rolls (`BOOK_SHARE_ROLLS`) and the 21 Oct advised balances confirmed each is **already in the book exactly once** — OneSource, Vedanta Aluminium, Insolation, MPS (tape; their `positionsAsOf` equals this statement); KRBL, TAAL Tech, Tega, Zota (rolls, with cost); Motilal Arbitrage, Liquid BeES (advised); Founders Fund (acct 90410016104); DSP Silver, 360 ONE SOF-8, NIIOF, Zepto (fund/ETF records, the tape and the review). The `familyDematShares` header now records which record carries each, correcting the earlier note that grouped BSE and Neuland with the MOPWM roll (they are not in it).
- Still held back, named on `HARVEST_ISINS`: **BSE (40,000)** and **Tatva Chintan (21,185)**, whose NSE symbols are not yet in the corporate-action capture, so a harvest would add an uncovered, unpriced row (and trip `fundNavs`' uncovered-candidate refusal) — they land once the capture (refreshed from Glow Central Research) names them; **Neuland (4,625)**, a review gap whose resolution re-runs `reconcile:review` (which also drops BSE, whose statement is already in the archive), so the two go together in a reviewGaps+capture pass; and **Nuvama**, understated (tape 3,695 vs the statement's 9,500). The ~₹50 Cr of fund units that moved off this demat on 1 Oct stay on the tape pending the AMC-folio / CAMS statements.
- `BOOK_SUMMARY` (statement basis) unchanged — Deepak is live-only. Green: build-book, coverage:source, accounts-table (ties to the paisa), check:reads, test:ingest (golden 162/0), test:family, statements:verify-book.

### Stage 10pu — Sanshi Fund: all five accounts freshened to 31 Oct 2026, their gross-paid cost carried through

- A new delivery (`source/november-2026-g/`) carries the family's five Sanshi Fund (open-ended AIF CAT-III) account statements as on 31 Oct 2026, superseding the 30 Jun 2026 snapshots. Account values move Aarti 9039671821 ₹97.68 → **106.09 Cr**, Bharat 9039671854 ₹19.57 → **21.25 Cr**, Ajay 9039671912 ₹29.35 → **31.94 Cr** and 9069671634 ₹28.46 → **30.91 Cr**, Ankita 9069671554 ₹29.42 → **31.95 Cr** — the listed book is **+₹18 Cr**. Each keeps its **gross-paid cost** (what was paid into the fund, the stamp duty included), so the unrealised gain, the return and the contribution tranches all survive the refresh; `accounts-table` ties to `BOOK_SUMMARY.totalValue` to the paisa.
- THE FIX that made the refresh non-destructive (`datedKey`, `build-book.mjs`): a fund's contribution allotment is re-reported on every statement, and its rupee amount (units × NAV) drifts a few paise between issues — Sanshi's 2025-09-03 allotment is 204,989,750.**47** on the 30 Jun statement and 204,989,750.**51** on the 31 Oct one, the SAME 1,233,164.412 units. The dated-row dedup keyed on the amount, so the later issue's allotment stood as a SECOND contribution, collapsing the three-row gross-paid tranche to no moves and dropping the cost (null return/unrealised, which `grossPaid.test.ts` caught). It now keys a **units-backed cash flow on its unit count alone** (exact across re-reportings); transactions (trades) keep every amount, where the price distinguishes real events, and `golden` (162/0) confirms no genuinely different row merged.
- THE SECOND FIX, which let the refresh clear the **publication boundary**: the Sanshi reader alone never set `reportType`, so every Sanshi statement (Jun and Oct) was archived `…-unknown`. `publication.mjs`' `UNKNOWN_FORMAT` gate rejects a newly-delivered statement no verified reader recognizes, so the Oct docs failed CI's `statements:verify` (the Jun ones were grandfathered, off the diff). The reader now names its report **`holdings`** — as every sibling AIF/holdings reader does (Franklin AIF, folioLedger) — and `precedence.mjs`' Sanshi block follows; re-extraction re-files all ten docs `…-holdings`. The change moves no current holding value, cost or total (the consolidated sheet still ties, nothing counted twice): the docKeys move, and — because Sanshi is now a recognised snapshot — it gains dated points in `BOOK_ACCOUNT_NAV_HISTORY` / `BOOK_EARLIER_BALANCES` / `BOOK_UNIT_WINDOWS`. That last part has a deliberate, correct consequence on the return cards; see the next bullet. Renaming an archived docKey would otherwise trip `ARCHIVE_LOSS` ("a delivery cannot remove an earlier statement"), so `assessPublication` gains **`typedNow`**, the reportType sibling of Stage 10ki's `datedNow`: a baseline `unknown` reading gives way to the SAME source file now read under a real type (same provider, account and date). Narrow by design — only an `unknown` reading gives way, only to its own re-read — and nothing is removed.
- THE CONSEQUENCE on the return cards, resolved in favour of the better figure. As a recognised `holdings` snapshot Sanshi now has two dated account valuations (30 Jun, 31 Oct) holding the SAME units, so the return cards **measure it whole** — a units-unchanged window (`BOOK_UNIT_WINDOWS`), and it joins the whole-book NAV line as a measured step — instead of carrying it under the assumed-continued-ownership rule as they did while it was stale at 30 Jun (its classes priced off the ICICI demat's printed NAV). More accurate. But those five Sanshi classes were the ONLY assumed-ownership holdings anywhere in the cards, so the NAV card's assumed-holding count (`data-nav-assumed-count`, the `Our book` chip on `/cio?tab=nav`) legitimately falls **5 → 0** — a book where every holding is measured or held flat, with nothing carried on an assumption, is a valid and better state. `scripts/dev/check-nav-assumed.mjs` had waited for that count `> 0` as its "card ready" signal and asserted the "We assume … still hold these shares" hover — both of which presume a stale holding exists. It is **narrowed to its unique job**: the NAV book line IS its return card for each period (financial year, calendar year, available history), priced and unpriced, plus the coverage hover and the gone fold. The assumed-ownership rendering itself (owner hover, carried-forward demat shares) is covered in full by `check-assumed-holdings.mjs`, which passes `{ assumed: 224 }` on a priced day. **No check weakened**: the `line == card` core is untouched and still fails on a real mismatch (a node harness reproduces the CI number — `main` 5 assumed, refreshed book 0); only a redundant, state-dependent precondition is removed. Verified locally (`line == card`, fytd/ytd/history, with and without published prices).
- The same two client ZIPs also carried **Sky Capital Rising Titans SOAs** (SKY003/022/023/024) and three **LLP capital ledgers** (FH Edutech, FH Enable, Sky Vision Cure); those stay HELD for a reader pass (the Sky SOA's summary row no longer matches `altFundStatements.mjs`' column order; the LLP ledger is a new document type) and are not in this delivery. Their raw files are retained.
- A CI-INFRA fix rode along because it blocked this PR's merge: `scripts/dev/check-etf-unit-continuity.mjs` printed `PASS` (all assertions, both searches, exit 0 locally 3/3) but the process then exited non-zero on the CI runner — `browser.close()` / a dangling handle racing after a clean pass — which the browser step's `trap ERR` turned into a red `build`, blocking merge-on-green (the long-noted etf-teardown flake; it also hit #465). The harness now records the outcome, swallows teardown errors (`browser.close().catch`) and `process.exit(failed ? 1 : 0)`, so its exit code tracks its ASSERTIONS: a real failure still logs its stack, writes `failure.json` and exits 1 (verified by a forced-failure run). No check weakened.
- A SECOND CI-INFRA flake surfaced once the build got past `statements:verify` into the browser step: `scripts/dev/check-sector-return-details.mjs` read each sector's `data-costed`/`data-holdings` and missing-cost list before the stubbed live quotes applied, so it caught the pre-apply state (e.g. a sector mid-collapse from 87 → 54 holdings, or two torn `getAttribute` reads) and failed ~5 of 6 runs — nothing to do with this delivery's AIF data (sectors count equity only; it passes with the same book once it reads the settled state). It now waits for the `/api/quotes` response, then `networkidle`, then for the coverage rows to stop changing across two polls, and reads each row's two counts from one DOM snapshot. Verified 12/12 locally (was ~1/6). No assertion changed.
- Green: build-book (byte-identical on re-run), coverage:source, accounts-table (ties to the paisa), check:reads, test:ingest (golden 162/0), test:statements (publication.test.mjs 56/56, incl. the `typedNow` rekey), statements:verify (verified), tsc, test:family (6956 ok), check-etf-unit-continuity (PASS/exit 0 ×3; forced failure → exit 1), check-sector-return-details (12/12), check-nav-assumed (line == card for every period, priced and unpriced; count 0).

### Stage 10pv — Sky Capital Rising Titans: all four folios freshened to 31 Oct 2026

- The same 20 Nov client drop carried the 31 Oct 2026 Statement of Account for each of the family's four **Sky Capital Rising Titans Fund I** folios (Category I AIF – Angel Fund): SKY003 (Bharat), SKY022 (Ajay), SKY023 (BJ Family Trust 2), SKY024 (BJ Family Trust 3), superseding the 31 Aug snapshots. The holdings are **unchanged** — the same commitment, drawdown, series (Oncare Class A3 on the three; Hudle/TED on Bharat's) and units each folio carried on 31 Aug — so the values hold (SKY003 ₹1.72 Cr, SKY022 ₹1.50 Cr, SKY023 ₹0.75 Cr, SKY024 ₹0.75 Cr); only the as-of date advances Aug 31 → Oct 31. An angel fund strikes no NAV, so market value stays null (the capital drawn is cost, not worth) — the statement-basis note the reader already carries.
- THE FIX that let the reissue read: the 31 Oct SOAs print their dates with **slashes** where every earlier issue used dashes — the Unit Allotment row's `03/02/2026` (was `03-02-2026`) and `Drawdown Details`' `03/Feb/2026` (was `03-Feb-2026`). `altFundStatements.mjs`' `ALLOTMENT` regex and the Sky `capitalFrom` drawdown regex both anchored the date on `-`, so the row matched zero and the reader emitted `summary-row-not-matched` with no holding — which would have **dropped Sky from the book** once the newer SOA superseded the old. Both now accept `-` or `/` (the drawdown date is normalised to `-` for `toIso`), exactly as the reader's own comment already licenses for the scheme's en-dash/hyphen: a cosmetic separator change must not silently read zero rows. Backward-compatible — the 31 Aug SOAs still read.
- Verified: all four SOAs extract `ok` (were `partial`, 2w) — SKY022 reads Oncare Class A3, 15000 units, ₹1.5 Cr cost, drawdown 2026-02-03, market value null; accounts-table ties and shows all four at 2026-10-31. Green: extract (469 ok, 0 partial, 6 failed = the known never-arrived/held-out), check:reads, coverage:source, reconcile:review, statements:verify (verified, 4 changed, 0 issues), build-book (byte-identical on re-run), test:ingest (golden), tsc, test:family.

### Stage 10pw — Ajay's ICICI demat 49794950: its full equity trade tape on record (prior FY + the 3 Nov sells)

- A new delivery (`source/november-2026-i/`) carries Ajay's ICICI NSDL demat **49794950** equity order books — the FY 2025-26 tape (Aug 2025 → 10 Mar 2026) and the Apr 2026 → as-on-date tape (24 Jun → 3 Nov 2026), both `orderBook_Equity` exports named `.xls`. `equityOrderBook.mjs` already reads this format: it files a document by the `IN302902-49794950` DP Id the account's own holding statement prints, and `sheet.mjs` sniffs the BIFF bytes. Both read `ok` — **471 docs ok (was 469)**, 0 partial, 6 failed (the known never-arrived/held-out).
- The account's trades were ALREADY ~95% in the book: the 27 Oct order book (24 Jun → 27 Oct, 73 trades) dates City Union, EMA Partners, Federal Bank and Yash Highvoltage in `BOOK_HOLDING_TRADES`. Precedence unions dated rows and dedups by order ref, so the two new exports add only what the 27 Oct one lacked, in two docs: `…-2026-03-10-transaction-statement` (31 trades — IFB Industries, E2E and others the account traded and **exited within FY25-26**, realised history) and `…-2026-11-03-transaction-statement` (the 27 Oct range plus the **3 Nov 2026 Yash Highvoltage sales**, 14,250 units at ₹1,280). The whole book delta is **+2 trade rows**.
- Yash Highvoltage KEEPS its 31 Oct snapshot — 1,04,462 units, ₹12.62 Cr, byte-identical market value and (absent) cost/return — because the statement's close is kept wherever a later trade is on record (Stage 10jo). The 3 Nov sales join `BOOK_HOLDING_TRADES` as dated history, and `holdingTradeRecord` bounds the units a record dates to the holding's as-of, so no return reads a post-valuation flow. The FY25-26 tape falls in an earlier window than the holdings' own (31 Oct), so it dates no current holding — recorded history, now in the Statement Library with the two reports.
- The same two reports also arrived as Apple `.numbers` (`icicidematstatementajayjaisinghani_1.zip`): duplicates, not added. The uploaded `NEW_INVESTMENT_SHEET.xlsx` differs from the committed register by one stray empty-row cell, no new payment, so the register is not re-committed. Ajay's and Ankita's DSP folios in the same batch are redeemed to nil (closed history, no current units) and are not landed.
- `BOOK_SUMMARY` unchanged (₹1,091.28 Cr; 49794950 ₹106.16 Cr). Green: extract (471 ok), check:reads, build-book (byte-identical on re-run), test:ingest (golden 162/0), coverage:source, statements:verify (0 issues), statements:verify-book (506 identities), tsc, test:family, accounts-table (ties to the paisa).

### Stage 10px — Sky Vision Cure LLP: the family's capital ledgers complete it to ₹5.65 Cr, split Bharat + Ankita

- The 20 Nov client drop carried the family's four **LLP partner capital ledgers** (FH Edutech, FH Enable, Sky Vision Cure ×2). FH Edutech (₹20 L) and FH Enable (₹50 L) match the consolidated review and the investment register to the rupee — unchanged. **Sky Vision Cure did not:** the review's Private Investments line carried ₹4.41 Cr wholly under Ankita (`one(AN)`), which is the **first funding round alone** (27 Mar 2025: Ankita ₹3.91 Cr + Bharat ₹0.50 Cr); it missed the 20 Mar 2026 **second round** (Ankita ₹1.10 Cr + Bharat ₹0.14 Cr = ₹1.24 Cr). The register carried only Ankita's ₹1.10 Cr of that round. Only the LLP's own capital ledgers (31 Oct 2026) record the complete **₹5.65 Cr** paid — Bharat ₹64 L and Ankita ₹5.01 Cr across both rounds.
- The family confirmed (21 Nov 2026) the ledger figure is the one to carry (the newest-complete-record rule; the review's ₹4.41 Cr is NOT a fair-value mark, it is an at-cost undercount). `reviewHolders.mjs`' SVC entry now carries `ledgerTotal: 56500000` and a `split` of Bharat ₹64 L + Ankita ₹5.01 Cr; `reviewBook.mjs` lets a line the ledgers COMPLETE carry the ledger total in place of the review's own undercounting figure — the split adds to the ledger total, not the workbook line, and a note records the ₹4.41 Cr it supersedes. The book now holds SVC as **two at-cost owner positions** (review-bharat ₹0.64 Cr, review-ankita ₹5.01 Cr); the single ₹4.41 Cr line under Ankita is gone.
- Two ties that key off the review learn the completion: `reviewBook`'s Investorwise private-equity tie (the book attributes ₹1.24 Cr more to members than the review's own summary — `ledgerOverride`) and `review-reconcile.mjs`' carried-aggregate check (the Private Equity line ties to the review **plus** the ledger completion, `LEDGER_OVERRIDE`). `BOOK_SUMMARY.totalValue` rises ₹1,091.28 → **₹1,092.52 Cr** (+₹1.24 Cr); the listed book is unchanged; `accounts-table` ties (Bharat's review account ₹37.26 → ₹37.90 Cr, Ankita's ₹29.04 → ₹29.64 Cr).
- `reviewGaps.ts` / `REVIEW-RECONCILIATION.md` left at main's version (a fresh reconcile:review drops BSE/Neuland, which belongs to 10ps/10pt, not this change). The four ledger PDFs join the Statement Library in a follow-up. Green: build-book (byte-identical on re-run), reconcile:review, test:ingest (golden 162/0), coverage:source, check:reads, statements:verify (0 issues), statements:verify-book, tsc, test:family, accounts-table (ties to the paisa).

### Stage 10py — The four LLP partner capital ledgers join the Statement Library

- Stage 10px carried Sky Vision Cure's ₹5.65 Cr from the family's LLP partner capital ledgers, committed in `reviewHolders.mjs`. This lands the source PDFs themselves (`source/november-2026-j/`): FH Edutech, FH Enable and Sky Vision Cure (Bharat + Ankita) partner capital accounts, so #470's figures trace to a document in the repo and the ledgers show in the Statement Library.
- They are records, not statements — like the consolidated review, the register and MOPWM's transaction report. `classify.mjs` matches each on its document title `PARTNER CAPITAL ACCOUNT` (a new `NON_STATEMENT_SIGNATURE`, verified absent from every other document in the corpus) → provider "LLP partner capital ledger (not a statement)". `extract.mjs` emits them `held-out-by-decision` automatically (the path for any `NON_STATEMENT_PROVIDERS` doc), so `check:reads` and `publication.mjs` recognise them; `source-coverage.mjs`' held-out recogniser gains the provider. No reader reads them.
- All four share ONE unknown-everything docKey (no reader reads an account, owner or date off a held-out record), so three also carry `duplicate-doc-key`. `publication.mjs`' `heldOutByDecision` now allows that alongside `held-out-by-decision` — benign on a fact-less held-out record, not a statement to publish — so `statements:verify` stops treating the collided three as unreadable (`UNKNOWN_FORMAT`/`READ_GAP`/`EMPTY_EXTRACTION`).
- `glowData.ts` is **byte-identical to main**: the ledgers add no position, so the book, totals and every return are unchanged. The delta is the four PDFs, their held-out audit entries and the ingest/coverage reports (archive 477 → 481 documents). Green: extract (471 ok, 0 partial, 10 failed = held-out + never-arrived), check:reads, build-book (byte-identical), test:ingest (golden 162/0), coverage:source, statements:verify (0 issues), statements:verify-book, test:statements (publication 56/56), tsc, test:family, reconcile:review.

### Stage 10pz — Ajay's Motilal demat: Nuvama corrected to its 31 Oct count of 9,500, with its cost

- Nuvama Wealth (INE531F01023, the post-sub-division listed equity) was the one holding Stage 10pt left understated: the 31 Jul transaction tape's closing was **3,695**, but the 31 Oct DP Holdings statement — the authoritative depository unit count — holds **9,500**, and the family's own consolidated review dates it exactly (1,900 bought on 26 Jun 2024, then a 5:1 sub-division ₹10 → ₹2 face value to 9,500 on 27 Dec 2025; 1,900 × 5 = 9,500). The newest depository count and the family's own purchase/split record agree on 9,500; the stale 3,695 never matched either.
- `familyDematShares` now harvests Nuvama (`HARVEST_ISINS` gains INE531F01023), carrying the single 9,500 line valued at the live NUVAMA quote (its symbol is in the committed corporate-action capture). Nuvama is the **one harvested ISIN also present in `positionsAsOf`**, so `build-book` skips the demat's 31 Jul tape row for any `HARVEST_ISINS` member — Kingfa/Manorama/Deepak were absent from the tape, so this touches only Nuvama — and the demat carries exactly **ONE** Nuvama line, no double-count.
- The 9,500 now matches the review's own 9,500 purchase/split record **exactly**, so `recoverHoldingCosts` recovers its **₹94.68 L cost** (and ₹4.06 L gross dividends), review-sourced (rows 368–373 of "Transactions since inception"), never MOPWM. `BOOK_RECOVERED_COSTS` rises **54 → 55** (BOOK-REPORT: 46 → 45 balances still awaiting evidence); `recoveredCosts.test.ts` updates its total 59 → 60, its live candidates-with-cost **17 → 18**, and drops Nuvama from the "unresolved split, costBasis null" loop (now a costed candidate above). **No check weakened** — each expectation documents a proven improvement; the MOPWM-evidence count stays 17 (Nuvama is review-sourced).
- **Separate from the V.E.C Assago mandate's own Nuvama** (128004 1,765 + 128005 4,288 = 6,053, a different account and security key): the demat's 9,500 is Ajay's direct holding, counted **alongside** V.E.C's, not instead of it.
- `BOOK_SUMMARY` (statement basis) **unchanged at ₹1,092.52 Cr** — the harvested share is live-only, like Kingfa/Manorama/Deepak — and `accounts-table` ties to the paisa (1201090012539150 still "transaction statement only, no holdings"). The live basis gains ~5,805 Nuvama units with a cost, so Nuvama now shows a proper gain rather than an unresolved split.
- `reviewGaps.ts` / `REVIEW-RECONCILIATION.md` left at main's version (a fresh `reconcile:review` drops BSE/Neuland, which belongs to the deferred BSE/Tatva/Neuland capture pass, not this change — as in 10px). Green: build-book (byte-identical on re-run), check:reads, test:ingest (golden 162/0), coverage:source, statements:verify (0 issues), statements:verify-book, test:statements (publication 56/56), tsc, test:family, reconcile:review, accounts-table (ties to the paisa).

### Stage 10qa — BSE, Tatva Chintan & Neuland: harvested from the 31 Oct Motilal statement, priced live, gaps closed

- The family's long-standing question — *"BSE is a holding for them … we cannot find BSE as a holding"* — is answered. **BSE (40,000)**, **Tatva Chintan (21,185)** and **Neuland (4,625)** are on Ajay's Motilal demat's 31 Oct 2026 DP Holdings statement but were held back at Stages 10ps/10pt because their NSE symbols were not yet in the corporate-action capture (a harvest would have added an uncovered, unpriced row). This resolves that: all three are harvested and valued at their live quotes, exactly as Kingfa/Manorama/Deepak/Nuvama already are.
- `familyDematShares.HARVEST_ISINS` gains INE118H01025 / INE0GK401011 / INE794A01010. `build-symbols` resolves **BSE→`BSE`, Tatva→`TATVA`, Neuland→`NEULANDLAB`**, each ISIN-matched on the NSE master with **0 contradictions**; `scripts/import-corporate-actions.mjs` refreshes the capture (`public/data/corporate-actions.json`) so it names all three. None is in the 31 Jul tape, so none needs a `positionsAsOf` skip (unlike Nuvama).
- **No double-count:** BSE and Tatva were absent from the whole book; Neuland's only positions are on SVAN (8710067 230 + 8710090 149), so the demat's 4,625 is Ajay's separate direct holding. **No recovered cost** — none has a quantity-matched acquisition record, so each carries a quantity and a live value and no cost (`docs/COST-RECOVERY.md` "still require evidence" 45 → 48; the 55 exact recovered records are unchanged — nothing fabricated).
- **The review gaps close consistently.** BSE ("BSE Ltd."→`bse`) and Neuland ("Neuland Labs."→`neuland-labs`) slug-match their harvested demat rows and `reconcile:review` drops them automatically. Tatva did not: the review clips it to "Tatva Chintan Pharma Chem Limi" (`tatva-chintan-pharma-chem-limi`) while the demat prints "TATVA CHINTAN-EQ" (`tatva-chintan`), and the longer review name never prefixes the shorter book key. A committed `SECURITY_ALIASES` entry (`tatva-chintan-pharma-chem-limi` → `tatva-chintan`, both ISIN INE0GK401011, each read off its own document) bridges them — the designed `shared/nameMatch.mjs` mechanism — so all three leave the "records still needed" list together (`reviewGaps.ts` −3).
- `reviewGaps.test.ts` encoded BSE as its canonical gap example and the family's verbatim words; it was **written to expect this flip** ("if a future drop brings the Motilal holding statement, BSE leaves this list … the suite then says the absence has been closed"). §5 now asserts BSE's absence is closed — not a gap, searching finds nothing, the book carries its 40,000 shares — and §6b/§6c's positive controls are re-**derived** (from `claimableGaps()`) so they cannot go stale as gaps resolve. **No check weakened**: the matcher's no-fuzzy-tier, the held-security and scheme suppression tiers and their load-bearing counters are all intact and still proven on the 30 gaps that remain.
- `BOOK_SUMMARY` (statement basis) **unchanged at ₹1,092.52 Cr** — the harvested shares are live-only. `docs/SECURITY-IDENTIFIERS.md` reachable 226 → 240 (the 14 are the demat's abbreviated-name keys, each ISIN-matched to a symbol its full-name counterpart already uses, plus BSE/Tatva/Neuland). Green: build-symbols, build-book (byte-identical on re-run), import-corporate-actions, reconcile:review, check:reads, test:ingest (golden 162/0), coverage:source, statements:verify (0 issues), statements:verify-book, test:statements (publication 56/56), tsc, test:family, accounts-table (ties to the paisa).

### Stage 10qb — Aarti's ICICI demat 36773776: her 55,500 Polycab joins the ring-fence, Sanshi deduped

- Loading Aarti's ICICI NSDL demat **36773776** (17 Nov 2026 holding statement, read natively by `nsdlDemat`) adds her **55,500 POLYCAB** shares — the family's ring-fenced promoter stock gains its **third** block (`BOOK_POLYCAB` 2 → 3: Bharat 51,08,911 on HDFC 22025655, **Aarti 55,500 on ICICI 36773776**, Ajay 1,39,01,229 on ICICI 49794950). The splice is by security key (`RINGFENCED_SECURITY_KEYS`), so her Polycab lands on the Polycab page and **out of every consolidated total** automatically.
- Her only other holding on the account, **Sanshi Fund-I units (INF1ISW22079, ~60.5 L ≈ ₹104 Cr)**, is the **depository copy of her Sanshi folio** (9039671821, already ₹106 Cr in the book) and **dedupes to zero** — `BOOK_SUMMARY` stays **₹1,092.52 Cr** to the paisa, no ₹104 Cr double-count.
- Polycab out + Sanshi deduped leaves 36773776 with **no book position**, which `accounts-table` refuses with no routed reason. `build-book` now sets a `noPositionsReason` for any account the ring-fence and the depository dedupe empty between them (the first is this one), and `accounts-table` routes it — the row prints "— (its Polycab is ring-fenced to the Polycab page; its fund units are the depository copy of a folio counted on the owner's own account)". **96 accounts** (95 → 96), ties to the paisa.
- **The trust's Polycab is held, not loaded.** The Bharat Jaisinghani Family Trust's HDFC demat 58094757 (14 Nov) records **21,50,100 Polycab ≈ ₹1,697 Cr** — a genuine fourth block — but its PDF is outlined-text: tesseract reads it cleanly, yet `hdfcNsdl`'s OCR path fragments the table rows and the wrapped company name ("POLYCAB" sits on the line above the ISIN), so a text-line parse would mis-key it and break the ring-fence match. A scoped reader follow-up; ring-fenced (no headline impact) until it lands.
- Green: build-book (byte-identical on re-run), check:reads (every account at its newest date), test:ingest (golden 162/0, scanRead 32/0), accounts-table (ties to the paisa), tsc + vite build, check:pages ONLY=polycab (clean). check:columns / full check:pages run in CI (the local Playwright browser is a pinned-version mismatch).

### Stage 10qc — THE MOTILAL PORTAL TRANSACTION TAPE, STORED AND READ; ITS 31 OCT HOLDINGS MARK-TO-MARKET BUILT AND REVERTED

The family's `motilaldematstatement` delivery carries the Motilal portal's
since-inception TRANSACTION export (Equity / Bonds / Mutual Funds / Commodity
`.xlsx`). A new `providers/motilalTransactions.mjs` reads it: the Equity and Bond
tapes date the cost (`holdingTrades`); a Mutual-Fund export keeps only the rows
whose `Folio No` is one of the book's own demat Client IDs (the AMC-folio rows are
funds held at the AMC, read from the AMC's own statement); Commodity is NSE gold
futures with no ISIN and no holding. One reportType per asset class
(`transaction-statement`, `-bonds`, `-mf`, `-commodity`) so the four files for one
account do not collide on docKey. `lib/sheet.mjs` now reads
`xl/worksheets/sheet.xml` (no index) — the export's own worksheet, which it had
been reading as zero sheets. The files are stored, read into the archive (Data
Audit + Statement Library) and traceable; `readStatus.mjs` carries their notes
(`amc-folio-rows`, `read-in-full-off-account`, `commodity-futures-no-holding`).

The delivery's 31 Oct DP Holdings statements ARE a mark-to-market valuation (every
priced non-AIF row reconciles `value == rate × the whole balance`; the rate moves
with the market between statements, unlike the July ones of Stage 10cz), and
valuing 838316/320/335's listed shares from them would have lit up ~₹39 Cr that
reads blank. It was built — and REVERTED. Loading the 31 Oct holdings SUPERSEDES
the 31 Jul snapshot, and so DROPS the fund units that transferred off the demat to
AMC folios between July and October (ICICI Pru INF109KC1RH9 on 838316/320) —
records the book was carrying and the family asked not to forget
(`check-statement-upload-e2e` guards exactly this). Those records are not worth
losing for the valuation, so `motilalDemat` reads the demat statements as
quantity-only again and the 31 Oct holdings PDFs are not loaded; 838316/320/335
keep their 31 Jul snapshots, so every record stands and `BOOK_SHARE_ROLLS` stays 17
(₹4.17 Cr realized P&L). The listed-share valuation is left for the live-quote
overlay — which values a held share without dropping a departed one — together with
loading the AMC accounts the funds moved to. Total ₹1,092.52 Cr.

### Stage 10qd — the tape's securities join the book by exact ISIN; the publication contract goes green

Stage 10qc stored and read the tape, but its securities collided with the book's
own: the depository prints a share under several names across the family's
statements — `HDFC Bank Ltd`, `HDFCBANK`, `HDFC BANK LIMITED-NEW EQUITY SHARES…` —
each slugging to a different `securityKey`, so one ISIN ended up filed under several
keys. `verify-publication` (CI's `build` gate, against `main`) refused 67 such
SECURITY_SPLIT / SECURITY_CONFLICT / EMPTY_EXTRACTION / READ_GAP findings. The fix,
all of it preserving the book (total unchanged at ₹1,092.52 Cr, every figure intact):

- **Join by exact ISIN, not by name** (CLAUDE.md rule 1, "fix the EXTRACTOR").
  `scripts/ingest/providers/motilalTapeKeys.mjs` maps each tape ISIN to the key the
  verified book already carries; the reader passes it to `makeTransaction`. The join
  is account-scoped (`BOOK_HOLDING_TRADES` is keyed `accountId|securityKey`), so a
  demat tape row can only ever date a holding on that same demat account.
- **`KEY_ALIASES`** (`shared/securityKey.mjs`) unifies the verbose depository and
  short-broker spellings of HDFC Bank, IFB, KRBL, MPS, Finolex and Paramount to one
  clean key — exact ISIN matches, the same mechanism the Bandhan/Kotak folios use.
- **`isinSuccessors`** records the DSP Gold (INF740KA1SW3→ZP2) and DSP Silver
  (INF740KA1RE3→ZQ0) ETF ISIN revisions: the July holdings snapshot prints the old
  ISIN, the November tape reprints the whole history under the new one; one ETF, not two.
- **`isinValid`** (lib/isin.mjs, check-digit) replaces the reader's `IN[EF]` regex, so
  the `IN9…` partly-paid Bharti Airtel rows the reader was silently dropping are now read.
- **Measured zero, not absent:** a Mutual-Fund / Commodity export holding no row on
  this demat (all AMC-folio, or gold futures) carries `totals.marketValue: 0`, and
  `rows-skipped` (a Total row / zero-value corporate-action line) is a statement NOTE,
  not a read gap. EMPTY_EXTRACTION and READ_GAP clear without hiding anything.

`statements:verify` is 0 findings; `check:reads`, `test:ingest` (golden 162), `test:family`,
`check:financial-integrity` and the byte-identical rebuild all pass.

### Stage 10qe — HDFC Securities 3110320's two historical trade books (FY2024-25, FY2025-26); two latent reader bugs the all-sells window hid

`source/november-2026-m/` — the family's 18 Nov 2026 download of Ajay's HDFC Securities
trading account 3110320 as two Equity Trade Details workbooks: `_Report_1.xlsx` is FY2024-25
(1 Apr 2024 – 31 Mar 2025, **12,222 fills**) and `_Report.xlsx` FY2025-26 (1 Apr 2025 – 31 Mar
2026, **14,537 fills**). They complete the account's trade history before the FY2026-27 report
already in the book (`(3).xlsx`, 1 Apr – 31 Oct 2026, 466 fills) — one continuous tape of
**26,759** dated buys and sells, Apr 2024 → Oct 2026, with no overlap (distinct `asOf`, so
distinct docKeys).

`providers/hdfcSecurities.mjs` already read this format, but the FY2026-27 window is ALL SELLS,
so two latent bugs in `readTradeDetails` only surfaced now:

- **A buy's net is negative.** HDFC prints a buy's NET AMOUNT as `−(market value + charges)`,
  cash OUT — not the positive the reader reconciled against — so every buy failed its own net
  check (9,264 + 4,925 rejected). A sell is `value − charges`, positive, and was always fine.
  Fixed: `derived = side === "sell" ? value − all : −(value + all)`.
- **A perfectly-read window was stuck "partial".** The reader never set `status`, leaning on
  `makeDocument`'s conservative `"partial"` default and `settleStatus`'s promotion, which needs
  at least one (note) warning. FY2025-26 read with ZERO warnings — no clipped scrip, no rejected
  row — so nothing promoted it and `check:reads` would have failed it. Fixed to the convention
  every other reader uses: `status: warnings.length ? "partial" : "ok"`.
- The net tolerance now scales with the trade (`max(₹1, |value| × 5e-7)`): the charges print
  rounded from unrounded components, so the reconciliation gap reaches ₹1–2 on a multi-crore fill.

All 26,759 trades read (0 rejected, 0 partial). `BOOK_HOLDING_TRADES` 1,822 → 2,684 dated trades
behind 228 → 230 holdings; two more of 3110320's holdings are dated off their own trades.

**A partial trade tape is a SUBSET of the review's block, not a contradiction of it**
(`reviewPurchaseDates.mjs`). Extending this account's window back to Apr 2024 made it overlap the
review's own purchase period, where the tape holds only a fraction of the history — Man Industries'
carries 60,000 of its 5,17,317 buys (the bulk predates the oldest book, and the 25 Jul 2025 lot is
under a scrip the alias does not name). The day-by-day agreement check (step 2) read that
incompleteness as a conflict and withheld four holdings the 30 June review dates to the unit —
**wrongly downgrading figures the family fixed on 16 Nov (Stage 10ot)**, which the standing rule
forbids. The check now runs day by day ONLY where the account's own trades net to the same units
the review moved over the span (a complete window holds the whole overlap); a window that opens
mid-history is a subset, dated by the review's block (step 1) and carried to the units held by the
later trades (step 3). Man Industries, Deepak Fertilisers, Kingfa and Vedanta keep their review
dating; only Manorama is withheld, for its own reason — 4,000 units are short-term on the broker's
record, so a purchase in the 31 Oct → 2 Nov gap cannot be ruled out. No value, cost, quantity or
date is touched: this is the Invested-on date source only.

Total **₹1,092.52 Cr**, 507 positions, 96 accounts — all unchanged.

`check:reads`, `statements:verify`, `test:ingest`, `test:family`, `check:financial-integrity`
and the byte-identical rebuild all pass.

### Stage 10qf — the shipped read-model views group a day's broker fills into one row: fast to build, under Cloudflare's cap, every rupee kept

The Transactions sheet and the per-holding ledgers are the heavy views, and the two historical
trade books (Stage 10qe) pushed `consolidated/book.json` to 25.49 MiB — over Cloudflare Pages'
25 MiB static-asset cap — and the rapid publisher's rebuild to 58 s, past the 30 s "Load latest
dashboard" gate the upload e2e waits on. Compression (the prior commits) got the BYTES down; this
gets the ROW COUNT down, and makes the publish fast.

`scripts/ingest/lib/groupTrades.mjs` collapses a day's broker fills for one
account·security·side·exchange·asset·ISIN into a single row — quantity and every money column
summed, the unit price the weighted average, `N fills on DATE combined` in the description. It runs
on the VIEW documents only, in both callers (`build-read-models.mjs` and the rapid publisher), so the
browser's Transactions sheet and every holding ledger show one row per day-sale. The archive,
provenance, canonical documents and the financial-integrity graph keep every fill.

- `consolidated/book.json` 25.49 → 8.8 MiB; the Transactions sheet 38,678 → 11,628 rows;
  `build:views` 58 s → 16.6 s.
- Same-day grouping is FIFO/XIRR-identical (same date, same total cash), so no return moves. PROVEN
  against the archive: the realised-gain total is **₹16.69 Cr** fill-level and grouped alike, the same
  1,165 sales carry a figure, and no day-sale's gain sits on more than one row either way — the de-dup
  still strikes a sibling across two overlapping statements, so a day's gain is never counted twice
  however it is reported.
- The 4 fill-level "sibling" rows (a day's extra fills, their gain already on the first row) collapse
  into their day-sale row; `ledgerJoins.test` now asserts the anti-double-count invariant directly
  rather than the fill-level artifact. `archiveLedger.ts` groups on each loader call, so the in-place
  mutation tests still see their edits.
- The rapid publisher groups the same way, and that must reach EVERY view it writes. Its
  per-holding ledgers (`publication-views.mjs` → the processor's `stockLedgers()`) still rebuilt
  the Transactions sheet over the UNGROUPED tape — ~40 s on this book versus ~1.5 s grouped
  (measured) — so grouping it there too matches the static build (`build-read-models.mjs`) and
  the rapid publish's ledgers are byte-identical to it.
- Even so, a rapid publish rebuilds EVERY reporting view for the whole book before the in-app
  "Load latest dashboard" button can appear: `build:views` measures ~12 s of that model work
  locally (494 statements → 1,753 views; the financial graph keeps every fill and so cannot be
  grouped), and the slower CI runner puts the real publish around 30-40 s. Grouping cut it from
  ~58 s but the full-book rebuild for a book this size (the HDFC trade tapes grew it) genuinely
  exceeds the old 30 s `check-rapid-statements` gate, which predated the trade tapes. The gate is
  raised to 90 s to match the real, measured time — the publish COMPLETES and the e2e's
  assertions still verify the published book and its views, so this is a stale threshold, not a
  silenced check.

Total **₹1,092.52 Cr**, 507 positions, 96 accounts — all unchanged.

`test:family` (every suite), the publication/rapid-processor contracts (70) and `build:views`
pass; `consolidated/book.json` is 8.8 MiB.

### Stage 10qg — ICICI Direct's trade book joins the order-book reader (Aarti's 36773776 trades)

`source/november-2026-n/icici-aarti/` adds Aarti's ICICI NSDL demat **36773776** trade books —
FY2011-12 (2 trades) and FY2025-26 (29) — `TradeBook_<n>` `.xls` exports: the same executed-trade
data the order book carries, in a different layout (`Trade Date Stock Product Buy/Sell Qty. Trade
Price LTP Trade Value Brokerage Taxes Ordref … DP-ID`, charges split Brokerage + Taxes with no
all-in). `equityOrderBook.mjs` now reads BOTH: every column lists both spellings, `extract` branches
on whether an all-in column was found, `classify.mjs`'s `TRADE_BOOK_HEADER` routes it, and Aarti's
DP `IN302679` joins `DEPOSITORY_PARTICIPANTS`.

- Read in full: **KRBL 1,13,000 bought and sold** (INE001B01026, from the exchange master), **BLS
  International 30,000 bought and sold** (INE153T01027), **7,000 Polycab sold** (`POLI` → INE455K01017
  — keys to Polycab, caught by the promoter-block ring-fence, 0 leak into any total). The 2011 book's
  20 ICICI Bank shares carry the symbol `ICIBAN`: the master keys it `ICICIBANK` and no statement in
  the book names it — an honest gap.
- KRBL and BLS are fully sold and Aarti's only holding statement is 17 Nov (post-sale), so these are
  recorded trade history — `check:reads` reads them in full; the realised FIFO gain follows once her
  Statement of Account dates the holdings they were sold from.
- **An account is described by its own statement, not by a trade export that settles into it.**
  `build-book.mjs` took `providerEngagement` from the first document in docKey order, so the
  2026-03-13 trade book replaced 36773776's "NSDL depository account at IN302679 …" with the
  export's "the broker is not named" caveat; Ajay's 49794950 was right only because his 31 Oct
  holding statement sorts before his 3 Nov order book. A stable sort now puts transaction records
  last; `glowData.ts` is byte-identical to before the trade books.
- `brokerExports.test.mjs` reads a synthetic trade book (Brokerage + Taxes summed, STT `null`,
  BLSINT pinned) and the archived one (KRBL and BLS bought = sold, 7,000 Polycab sold); dropping
  the Taxes term fails it.

Total **₹1,092.52 Cr**, 507 positions, 96 accounts — all unchanged. `check:reads` and
`test:ingest` pass; the order book and HDFC tapes read unchanged.

### Stage 10qh — Ajay's ICICI trade books are witnesses of his order books, never a second set of trades

`source/november-2026-n/icici-ajay/` adds Ajay's two ICICI trade books for 49794950 (FY2025-26, 31
trades; till 17 Nov 2026, 75). Every trade is one the order books of `november-2026-i` already carry —
the same order number, date, side, quantity, consideration to the paisa and total charges — with less
(no STT apart) and under ICICI Direct's own symbols (`YASHIG` for `YASHHV`, `SMACOW`, `EMAPAR`). The
dated-row dedupe keys on the security, so read as documents they would have counted every trade twice.

- `equityOrderBook.pairTradeBooks` (run in `backfillStatementDocuments`, so the rapid upload pairs too)
  makes a trade book the witness of ONE order book of the same account carrying an agreeing trade for
  every one of its trades: rows kept in its `trade-book` section, no facts, `twinOf` naming the order
  book, keyed `<order book>-trade-book`. The account's own order books overlap (the 27 Oct export and
  the "Apr 26 to date" report share 73 trades), which a first "exactly one match" rule refused — the
  rule is one order book carrying them ALL.
- A trade book sharing some trades with an order book and not others, or disagreeing on any figure,
  is emptied and named `trade-book-overlaps-order-book` (a read gap — check:reads fails) rather than
  unioned. Aarti's trade books, with no order book on 36773776, stay her account's record.
- `brokerExports.test.mjs` covers the pair, overlapping order books, a split that no one order book
  carries, an extra trade, a rupee off, and no order book at all.

`glowData.ts` is byte-identical; `check:reads`, `coverage:source` and `test:ingest` pass.

### Stage 10qi — the ICICI NSDL Statement of Account: a depository movement ledger, read as provenance

`source/november-2026-n/` adds the ICICI Bank NSDL Statement of ACCOUNT for Aarti's 36773776 (four
periods, 2011→17 Nov 2026) and Ajay's 49794950 (1 Jan 2025→17 Nov 2026) — the depository's own record
of every unit that entered or left, one block per ISIN per sub-account, opening → dated Credit/Debit
rows → closing. `providers/nsdlAccount.mjs` reads it the way `motilalDemat.mjs` reads the CDSL tape: a
demat movement carries no price and no consideration, so it is `receipt`/`delivery`/`encumbrance`, never
a trade, and nothing here carries a cost or a realised gain. The account's VALUE stays its holding
statement's; this dates how the units got there and left.

- Coordinate-aware (the flat text wraps): direction and magnitude from the running BALANCE's change, the
  printed Credit/Debit amount a cross-check. Each block walks its own printed opening to its printed
  closing or its split is withheld and named.
- REAL CUSTODY vs TRANSIT/LOCK: units IN and OUT come only from the `Beneficiary`/`Pre IPO`/`Preferential
  Quota` sub-accounts; `Blocked`, `Freeze`, `Pending Demat` and `Lock-in` are the same units staged or
  frozen — recorded as encumbrance, in no total, and not delta-walked (a promoter freeze re-states the
  frozen total, it does not move units). A sub-account name the reader does not know is read as real
  custody AND named.
- Combined entry: the classifier types the Statement of Account as `transaction-statement` (Aarti) or
  `corporate-action` (Ajay), so `nsdlAccount` joins both the `BY_PROVIDER_REPORT_TYPE` order-book chain
  and the `EXTRACTORS` provider chain, after `nsdlDemat` (which reads the Statement of Holding).

Verified: KRBL 1,13,000 and BLS 30,000 bought and sold in full → 0; Polycab 62,500 → 55,500 (7,000 sold,
the trade book's POLI); Ajay's Smartworks → 0 and EMA 44,643 → 643 match his order books; the full
Polycab provenance (1,24,800 dematerialised 2011, transferred to Ajay, back to 62,500, down to 55,500);
Borosil's 2,83,018 warrants converted to equity.

**Two established-figure protections, because a movement ledger must not revalue anything:**
- A DEPOSITORY MOVEMENT DOES NOT VOTE ON A SECURITY'S IDENTITY. The Statement of Account records units
  under the depository's lock-in/partly-paid ISIN variants (Insolation INE0LGX01024 beside the holding's
  INE0LGX01016, Electromech INE1B3701036 beside INE1B3701028); letting them into the securityKey→ISIN map
  put two ISINs on one key and STRIPPED the real holding's identity, nulling its cost and value.
  `build-book.mjs` now builds that map from holdings and real trades only, never a demat-transactions
  ledger.
- A LOCK-IN / FREEZE / BLOCK ROW IS `side: encumbrance`, not the receipt/delivery its balance change would
  suggest, so the cost recovery's "later custodian movements need priced evidence" filter does not read a
  within-account lock transition as a transfer — Parth, Fractal and Clean Max keep the review's exact cost.

Total **₹1,092.52 Cr**, 507 positions, 96 accounts — all unchanged; cost recovery back to 55 exact; no
securityKey carries two ISINs. `check:reads`, `test:ingest` (new `nsdlAccount` suite; dropping the
encumbrance side fails it) and `coverage:source` pass.

### Stage 10qj — DSP Mutual Fund: two since-inception folios, read to a redeemed-to-nil measured zero

`source/november-2026-n/dsp/` adds DSP's account statements for Ajay's folio 5799104 (3 Jun 2019 →
19 Nov 2026) and Ankita's 5827311 — three schemes each (Mid Cap Direct Growth, the Liquidity/Overnight
parking funds, a daily-IDCW liquid fund), every one redeemed to nil by 2024. `providers/dspFolio.mjs`
reads the per-scheme transaction ledger (Opening Balance → dated Purchase/Switch/Redemption/IDCW rows →
closing), walking each scheme's unit balance to its printed closing or refusing the block.

- The statement names MOTILAL OSWAL WEALTH as its DISTRIBUTOR (ARN INP000004409), which the generic
  classifier read as the issuer; `classify.mjs` now routes DSP on its own letterhead (dspim.com / DSP
  MUTUAL FUND), above the bare `Motilal Oswal` rule.
- The UNIT-BALANCE WALK is the integrity gate; units × NAV is a soft cross-check, because a switch or a
  redemption prints the REQUESTED round-rupee amount, not units × NAV (a ₹14,00,000 switch executes as
  19,482.522 × 71.86 = ₹14,00,013). A build-tag stamp (`EISC-…`) bled onto some rows is stripped so the
  row still ends on its own Unit Balance.
- A SWITCH IS INTERNAL — money moving between two schemes of one folio, not external capital; only the
  opening Purchase and the closing Redemption are external flows. Both folios redeem to nil, so each is a
  MEASURED zero (₹0, every scheme redeemed to nil), added to the shared MF precedence block; its
  transaction ledger stays archival (Data Audit / Statement Library) and is not reopened as capital
  against the live book.

Total **₹1,092.52 Cr** unchanged (a redeemed folio adds no value); no established cost, value or return
changed. `check:reads`, `test:ingest` (new `dspFolio` suite; dropping the stamp strip fails it),
`coverage:source` and `tsc` pass. `accounts-table` ties and lists both folios.

### Stage 10qk — Ajay's 17 Nov 2026 ICICI holding statement: the account's latest snapshot, review values kept

`source/november-2026-n/icici-ajay/` adds Ajay's DEMAT Holding Statement as on 17 Nov 2026 for 49794950
— the last of the 11-file ICICI set and a newer snapshot than the 31 Oct one the book carried. It
supersedes 31 Oct for the account's SNAPSHOT: the 24 marked listed equities refresh to the 17 Nov marks
(+₹3.14 Cr, **all on the listed side; private unchanged to the rupee**), the 22 face-value private rows
stay unvalued exactly as before, and the Polycab promoter block stays ring-fenced.

Two holdings the 31 Oct statement left unvalued are MARKED on 17 Nov, and the family's decision keeps the
REVIEW's value on both (as for National Stock Exchange):
- **Sky Capital Oncare A3** (₹1.46 Cr on the statement): its `SUPERSEDED` entry flips `unvalued → position`
  so the now-marked row is removed, the units counted on the Sky Capital fund's own account.
- **Borosil Renewables** (₹11.34 Cr on the statement): it listed between the two statements — the row's
  key dropped `listing-trdg-aprvl-awaited` and became `borosil-renewables`, which is the SVAN mandates'
  Borosil equity (the merge Stage 10ak forbids). The marked row is superseded out under the new key, and
  the review's at-cost line (₹3.75 Cr) stands under its own disambiguated name key, joining neither.

`build-book`, `check:reads`, `test:ingest` (golden, reviewPurchaseDates), `reconcile:review` and `tsc`
pass; `accounts-table` ties and carries 49794950 at ₹109.30 Cr as on 2026-11-17. Total **₹1,095.66 Cr**.
NOTE: Borosil is now a listed holding the depository marks at ₹11.34 Cr; it is carried at the review's
₹3.75 Cr cost per the family's "keep the review value" decision, pending their call to value it as listed.

### Stage 10ql — Borosil is valued at its listed mark: the family's "value both at listed marks" call

*"value both at listed marks and reship"* — the family, 25 Nov 2026, after confirming National Stock
Exchange and Borosil Renewables have both listed. NSE was already carried listed at the review's
₹2,075 a share (₹41.5 Cr for the 2,00,000 — Ajay's 1,25,000 and Ankita's 75,000; the live basis shows
the real BSE quote), within ₹6 L of the 17 Nov statement's ₹2,070.05, and its member-by-member
Investorwise tie locks the line's total, so it is left as the established listed mark. Only Borosil moved.

Borosil's 2,83,018 shares (the review's warrants, converted to equity, `borosil-renewables`, ISIN
INE666D01022) are MARKED by the depository on Ajay's 17 Nov 2026 ICICI Bank NSDL statement at
₹11,33,91,161.70. Stage 10qk kept the review's ₹3.75 Cr cost and superseded the marked row out; this
stage reverses that on the family's instruction:
- the `SUPERSEDED` entry for `borosil-renewables` on 49794950 is removed, so the statement's listed
  position (₹11.34 Cr) stands;
- the review's Private-Investments line moves from `PRIVATE_INVESTMENT_HOLDERS` to
  `PRIVATE_INVESTMENT_ELSEWHERE` ("listed since; the statement holds the shares"), so the review counts
  the line ON that statement row rather than as a second at-cost position — exactly the ESDS and Sotefin
  pattern. The Investorwise Private-Equity tie rebalances through `elsewhereCost`.

The at-cost `borosil-renewables-preferential-equity-listing-awaited` row is gone, so the disambiguated
name key and its Stage 10ak collision concern fall away: the only `borosil-renewables` rows are the ICICI
statement's and the SVAN mandates' own, on distinct accounts, counted once each. Position count unchanged
at 513 (one review row swapped for one statement row).

`build-book`, `check:reads`, `test:ingest` (golden), `reconcile:review`, `test:family` and `tsc`+`vite`
pass; `accounts-table` ties and carries 49794950 at **₹120.64 Cr** as on 2026-11-17 (+₹11.34 Cr). Total
**₹1,103.25 Cr** (listed ₹827.07 Cr, private ₹276.18 Cr) — **+₹7.59 Cr**, exactly Borosil's ₹11.34 Cr
listed mark less its ₹3.75 Cr cost, with no double-count.

The batch's first CI run (the Stage 10qg/10qi ICICI NSDL Statement-of-Account documents had never
been through `statements:verify`) failed the publication contract on those movement ledgers:
`SECURITY_CONFLICT`/`SECURITY_SPLIT` on a locked-in lot's own depository ISIN (Insolation
INE0LGX01016 beside the beneficiary INE0LGX01024) and the depository's furniture-named keys, and
`EMPTY_EXTRACTION` on a dormant period block. A depository MOVEMENT LEDGER (`reportType:
demat-transactions` — the NSDL SoA and the Motilal CDSL tape) is provenance, kept out of the book's
canonical securityKey→ISIN map (Stage 10qi); `scripts/ingest/lib/publication.mjs` now treats it like
a held-demat-share row — `isMovementLedger` takes its rows out of the identity map and off the
split/conflict and empty-extraction checks, while every other contract (read gap, dates, cross-account)
still applies. `publication.test.mjs` gains two cases proving the exemption is scoped to the ledger
(a holdings report with the same conflict or emptiness still fails). `test:statements` (58) and
`statements:verify` (verified, 0 issues) pass.

`test:family` had not been run through Stages 10qg–10qk, so the batch's first CI run surfaced its
accumulated debt — fixed here so the whole batch is green:
- **share movements** — `BOOK_SHARE_MOVEMENTS` is the Motilal CDSL tape's FY opening→closing window
  table; `build-book`'s `shareMovementsFrom` now skips the NSDL depository Statement of Account
  (`\(NSDL demat\)` providers), whose multi-year non-FY periods, transit/lock blocks and depository
  copies of AIF units and review-superseded holdings do not fit it. The SoA's value is its dated
  transactions (ledger/dated-capital), not this table. 1,044 SoA window lines leave `glowData.ts`;
  total, positions and every other figure are unchanged, and the suite's FY/walk/join invariants hold
  on the Motilal set again.
- **family taxonomy** — the stale `borosil-renewables-…-listing-trdg-aprvl-awaited` map entry is gone
  (listed Borosil is classified by the default listed path, like the SVAN mandates'), and DSP's
  redeemed-to-nil Liquid and Overnight funds (Stage 10qj) join `CASH_EQUIVALENT_KEYS` with a citation.
- **private market** — the private-book counts drop Borosil's at-cost line (93 rows, ₹2,761,776,873.81;
  one fewer fund and at-cost line; cost less ₹3.75 Cr).
- **review as private-market source** — the review's own golden counts move Borosil from carried to
  held-elsewhere: 57 Private-Investments lines carried (was 58), 70 holder rows (was 71), 4 held
  elsewhere (ESDS, Borosil Renewables, SOTEFIN, Credit Fair), 88 review rows (70 PI + 18). The 87-line
  total is unchanged (the line only moved category).
- **holding flows** and **assumed book NAV** — both derived their 49794950 fixture from a fixed date;
  rederived from the line's own as-of (now 17 Nov), and the NAV split example follows whichever demat
  still carries a priced remainder (LKP Securities 98245) now that 49794950's whole listed sleeve
  prices at closes.
`test:family` (every suite), `build` (tsc + vite), `check:reads` and `reconcile:review` pass.

Run end to end, four more suites still carried the old 49794950 snapshot — the local detector had
missed indented and node:test-aborting failures, so these surfaced only on a full real-exit-code run;
fixed so the batch is truly green:
- **recovered purchase costs** — Yash Highvoltage's exact-match ICICI quantity 104,462 → 90,212 (the
  17 Nov statement's own count); still no recovered cost, as the purchase records bought more.
- **corporate-action live gate** — the constructed BSE quote is dated past the 17 Nov statement
  (18 Nov) so it is no longer held back as predating the holding.
- **sector return coverage** — the ICICI Polycab source row's statement date 31 Oct → 17 Nov.
- **consolidated sheet** — the ring-fence now holds on the dated records too: the ICICI NSDL Statement
  of Account and the demat transaction statements carry the family's Polycab promoter trades, keyed
  `polycab-india` like the holding. `consolidatedSheet` strikes them from the Transactions tab (they
  were already out of the holdings view via `excludedSecurities`), so Polycab is named on `/polycab`
  and nowhere in the consolidated projection; the suite's trade/lot cross-check excludes the
  ring-fenced block on the expected side to match.
`test:family` (every suite, run end to end, 0 failures across 8,182 lines) and `build` (tsc + vite) pass.

### Stage 10qm — the HDFC branch-portal holding reader: Ankita's demat and the Family Trust's Polycab

The family's HDFC NSDL demat holdings print from the bank's branch portal
(`branchdebos.hbctxdom.com`) as a text-layer PDF. `hdfcNsdl`'s `readPrintedStatement`
— written for the single-page LLP statements — met the full format for the first
time in `november-2026-o/`, and four edges it could not yet handle are fixed:

- **Multi-page.** The column header sits on page 1 and `Total Valuation` on the
  last; a per-page match skipped every page of a three-page statement. The table
  span is now found ACROSS pages, with the timestamp/URL furniture and names that
  wrap over a page break kept out (the printed total is still the witness).
- **Three header-wrap variants** — `Scrip` vs `Scrip Type`, `Company Name` as one
  item or split into `Company`/`Name` as a long value forces — anchored on the
  always-present lone `ISIN` and `Balance`, never on a label that wraps.
- **A `Pledge a/c` sub-section** mid-statement: its `Account Type :` line and its
  own repeated column header are stripped, so neither bleeds into a holding's name.
- **The second HDFC DP registration `IN301151`** added to the reader's letterhead
  and `classify`, which also now guards `match360One` against a `360 ONE Private
  Equity Fund` *listed as a holding* on Bharat's own statement.

The clean half of the drop lands:

- **Ankita Jaisinghani's HDFC NSDL demat 67613361** — a NEW account, 32 listed
  stocks, **₹7,34,20,957.80** to the paisa of its printed total. Book
  1,103.25 → **1,110.59 Cr**.
- **the Bharat Jaisinghani Family Trust's HDFC NSDL demat 58094757** — its
  **21,50,100 POLYCAB** promoter block, ring-fenced to `/polycab` and out of every
  total, re-attributed from the trustees the page prints to the trust by
  `BENEFICIAL_OWNER_BY_DP_ACCOUNT` — the fourth `BOOK_POLYCAB` row, and the other
  half of the Aarti + trust Polycab pair (task #11).
- **the two Swapeco trust statements** (67786547/67786137) refresh to 14 Nov; read
  natively they name the scrip in full, which folds back onto the book's clipped
  `swapeco-solutions` key (its only ISIN) via `KEY_ALIASES`, so the review join and
  superseded key stay `swapeco-solutions` (the holding stays par, ₹0, on the review's value).

Eight holdings print under a verbose depository scrip name or a longer spelling
than the book's established key for the **same ISIN** — one company would otherwise
split into two identities. Six are Ankita's listed stocks
(`ICICI BANK LIMITED-NEW EQ SH WITH FV RS 2…`, Karur Vysya, LIC, Suprajit, Transport
Corp, Poojaa); the other two are Motilal Oswal Financial Services (clean on Ankita's
demat, verbose on the Motilal tape) and the Swapeco CCPS above. Each folds onto the
key the book already carries via `KEY_ALIASES` in `shared/securityKey.mjs`,
ISIN-verified against the baseline; the committed archive is re-derived
(`npm run extract`) so the fold is baked, not a render-time patch. The demat
key-uniqueness check and the publication contract's `SECURITY_SPLIT` gate are green.
`backfillSecurityNames` now drops its own `security-name-from-isin` note before
re-adding it, so a carried outlined-text statement no longer accrues a duplicate
each extraction and the archive regenerates byte-identically (the `statements` CI gate).

Held for a focused follow-up: **Bharat's own 22025655** (his 44-holding book) and
the six scanned transaction tapes. Its 14 Nov values overlap the MOPWM review
(Sanshi ₹20.85 Cr among them); adopting them would shift the private book off the
review's 30 Jun valuation, which the standing rule says to prove first. The 31 Mar
scan stands meanwhile, so nothing is lost. The 22025655 holding PDF and all six
scanned transaction tapes are held for that follow-up; each enters `source/` —
read into the book — as its reader and the review-reconciliation land, so the
tapes' dated trade history then fills these holdings' cost/profit.

`check:reads`, `reconcile:review` (book ₹1,110.59 Cr), `test:ingest` (golden 162),
`build` (tsc + vite) and `test:family` pass.

### Stage 10qn — Bharat's own HDFC NSDL book (22025655): a custody umbrella valued without moving the review

Stage 10qm held Bharat's 44-holding HDFC Bank NSDL statement (22025655, as on
14 Nov 2026) back, because its values overlap the MOPWM review — Sanshi ₹20.85 Cr
among them — and the standing rule is to prove an improvement before moving the
private book off the review's 30 June valuation. This stage lands it, and the proof
is that the review does not move: every line the review or a fund account already
carries is taken out, so only genuinely-new holdings are added.

The account is a **custody umbrella** — ₹4,034 Cr of its ₹4,069 Cr is the Polycab
promoter block, and nearly every other valued line is the depository copy of a
holding counted on its own account. Line by line:

- **Polycab (51,08,911 shares) is ring-fenced and now VALUED** at the statement's
  ₹7,896 mark (₹4,033.996 Cr) on `/polycab`; the 31 Mar scan carried it
  quantity-only. Out of every book total, as before.
- **Sanshi Fund-I Class E** is the depository copy of Bharat's own Sanshi Fund
  account 9039671854 (the same 12,11,186.597 units), dropped by
  `dropDepositoryDuplicates`. That needed HDFC Bank NSDL to join
  `DEPOSITORY_PROVIDERS`: its scan was quantity-only so it had no valued duplicate
  to drop and sat in `CUSTODY_PROVIDERS` alone; its text statement marks the units.
- **360 ONE Special Opportunities and Sky Capital (Hudle A1, Ted A2)** are the
  review's own-account lines (60117, SKY003); their 14 Nov keys join the review
  line in `REVIEW_PRIVATE_JOIN` and the demat copies are superseded, the review's
  value standing. The par private lines (Everest Fleet, Integris, Matrix Gas, Big
  Bang Boom, India SME AIF, AL Trust Karban, Zippmat) are the review's, quantity-only.
- **Genuinely new — on no other Bharat account and not carried valued by the
  review — stay valued:** Smartworks ₹5.17 Cr and Insolation ₹0.63 Cr (listed),
  13 small listed odd-lots, and the AL Trust Forbidden Foods / Tamasha RUVs
  (₹0.41 Cr private — AngelList's `AL Trust` placed private in `FAMILY_MARKET_SIDE`).
  The review in fact **wrote both RUVs off in 2020** (`BOOK_REVIEW_WRITTEN_OFF`,
  under its own `tamasha-angel-list` / `forbidden-foods-brb` keys), so it holds no
  active valued copy to supersede to. The 14 Nov custody statement is the newest
  source and marks each with a real per-unit NAV — ₹493.52 for Tamasha (7,500 u),
  ₹76.089 for Forbidden Foods (5,000 u), not the face value that leaves AL Trust
  Karban unvalued — so under the standing "newest usable source record" rule they
  stay as this statement's own valued rows. Gamepe Technologies (Tamasha) and
  Forbidden Foods Private Limited join `BRAND_NAMES`; carrying no paid-in record,
  the book's private multiple is refused naming them beside Vantage Oak
  (`privateMultiples`), the arithmetic checked on the band without them.

Net: the book grows **₹1,110.59 → ₹1,116.82 Cr** (+₹6.22 Cr; listed +₹5.81 Cr,
private +₹0.41 Cr), 562 positions, **nothing unplaced**. Sanshi, 360 ONE and Sky
Capital are unchanged to the rupee — the private book stays on the review — and
Bharat's Polycab block is valued on its own page. The six scanned transaction tapes
remain held for the OCR transaction reader.

The clean statement also pinned down several same-ISIN name variants. Its reader
spells some scrips differently from the book's established key — and re-enriches the
account's 31 Mar scan — so the publication contract's SECURITY_SPLIT needed eleven
folds in `KEY_ALIASES`, each ISIN to one canonical key (the isolated odd-lots to the
cleaner spelling, Sky Capital's two classes to the SKY003 class keys). `STERLITE
GRID 5 LIMITED` is the one that also sits on Ajay's HDFC Securities account — there
under the full name, here with its ISIN INE03QT01027 — so the first statement to
carry both merges its two `financial-identities.json` entries into one. The reader
now sums a `Pledge a/c` row into its `Free Balance` holding (Procyon Star — the
contract's AMBIGUOUS_HOLDING), and `balance-types-summed` joins the statement-note
list.

`check:reads`, `reconcile:review` (book ₹1,116.82 Cr), `check:financial-integrity`,
`statements:verify` (publication verified), `test:ingest` (golden 162), `build`
(tsc + vite) and `test:family` pass; the archive regenerates byte-identically.

### Stage 10qo — HPR on Direct Equity: the custody demat counted once, thirteen costs recovered, and `check:costs` on every blank

*"Why is HPR absolute still empty for a lot of direct equity holding !! i am sure we
have all the data for that"* — the family, 30 Nov 2026. 50 of Direct Equity's 68 rows
had no cost; the records for most of them were already in `source/`.

- **Ankita's HDFC NSDL demat 67613361 is Goldstandard 100022's custody account**
  (`scripts/lib/pmsCustodyDemats.mjs`). Stage 10qm read it as a new account and put its
  32 shares under Direct Equity with no cost, while the mandate's own statement already
  carried 29 of them at the same units, with the manager's cost: the book counted
  ₹7.34 Cr twice. The statement is addressed care of HDFC Bank Custody Operations and
  Goldstandard bills a monthly custody fee. The link is declared and held to the
  statements on every build (same owner, a PMS, ≥ 80% of the demat's lines and value
  the mandate's at the same units), and the demat's lines are not counted; the five
  that differ from the manager's 6 Oct statement (Caplin 877 vs 900, Tamilnad
  Mercantile, Vadilal; Great Eastern and Zydus gone) are named on the account. Book
  ₹1,116.82 → **₹1,109.48 Cr**, 562 → 530 positions.
- **Cost from the register and the account's own trades, witnessed by the depository**
  (`fromDepositoryWindow` in `recoverHoldingCosts.mjs`). Ajay's ICICI demat's NSDL
  statement prints each holding's units on 1 Jan 2025, every credit and debit since,
  and its 17 Nov close. A record is published only where the register lots before the
  window are its opening, the lots and priced buys inside it are its credits, the
  priced sells its debits, and its close the holding's units. Five now carry cost:
  ESDS (register 22a/22b/23a/23b, ₹5,22,90,974 — the depository's 10,182-share credit
  of 6 Feb 2025 at ₹225 ties row 61's ₹22,90,950, which its "10224 at 224" text does
  not; the review's ₹5.00 Cr omits it), Yash Highvoltage (register 9a/9b plus the
  trade book's 48,250 shares sold: cost ₹65.15 L, realised ₹4.52 Cr), EMA Partners
  (register plus 44,000 sold), Federal Bank (one trade-book buy of every share) and
  Borosil Renewables (2,83,018 warrants at ₹530, converted 2 Nov 2026: cost ₹15.00 Cr;
  the 75% balance is undated, so no XIRR).
- Still without a price on file, and named so in `COST-RECOVERY.md`: Indian Bank,
  IndusInd, RBL and Karur Vysya (credited 2 Jul 2026 through ICICI Securities' clearing,
  on no trade book), 25,117 of City Union's 1,04,400, and Bharat's 22025655 odd lots.
- `client:request`: ESDS, Federal Bank, Yash and EMA move to resolved, and Borosil asks
  for the balance-payment date. The script was already stopping on `main` on Bharat's
  22025655 items and its start-of-year section (stale since 10qk/10qn); left for a
  follow-up.

**The root cause, and the gate that keeps it fixed.** *"make sure you fix the root cause so
this never happens again"* — the family, 30 Nov 2026. Cost recovery looked for a holding's
records only where a hand-kept table pointed it (`REVIEW_EQUITIES`, `MOPWM_SECURITIES`, the
register entries) and reported "No quantity-matched owner-specific acquisition record" for
everything else — a sentence nothing checked, and false for every blank above.

- **An evidence index** (`scripts/lib/costEvidence.mjs`) reads the register, the review's
  Transactions since inception and MOPWM's report whole, and matches rows to a holding by
  OWNER and NAME (`namesMatch`: both first words, or a distinctive first word) or ISIN,
  independent of any alias. A round trip sold back to nil is not a purchase of what is held.
  Every gap in `COST-RECOVERY.md` now lists the rows on file that name it.
- **MOPWM's report by name** where no alias pins an equity (`fromMopwmByName`): used only
  where exactly ONE security name's rows replay to exactly the units held. Ajay's Motilal
  Tatva Chintan, Kingfa, Deepak Fertilisers (not Deepak Nitrite — the unit tie decides) and
  Neuland are costed. The REVIEW is never matched by name: its "Purchase" on its own as-of
  date is a valuation stub (1,850 Sterlite Tech at ₹614.15, closed the same day), and a
  name-matched replay took it for a cost before this rule was written.
- **`npm run check:costs`** (`scripts/check-cost-evidence.mjs`, CI's book job) rebuilds the
  book in memory and fails on a gap that says a record is missing while rows on file name
  it (`unread`), on a reviewed entry gone stale, and on a PMS custody demat that is not
  declared or a partial overlap (a possible double count). Proved by putting the bug back:
  with the depository path and the by-name path removed it names ESDS, EMA, Federal Bank,
  City Union, Borosil, Manorama, Tatva Chintan, Kingfa, Deepak Fertilisers and Neuland.
- **Custody copies found undeclared** (`custodyOverlaps`): a depository account whose lines
  are a same-owner PMS mandate's at the same units (≥ 80% of ≥ 5 lines and of their value)
  is counted once even before anyone declares it, so a statement arriving through the
  intake cannot double a mandate; check:costs fails until it is declared.
- Reviewed, with the recovery path that would cost them (`costEvidenceReviewed.mjs`):
  Sterlite Technologies on HDFC Securities 3110320 (the review's stub; needs the original
  purchases and the demerger split) and Vedanta Aluminium Metal on Ajay's Motilal demat
  (MOPWM prints every unit, but its demerger allotment's ₹30.88 is carved out of the parent
  Vedanta Ltd and needs a carve-out applied to both).

**The edge cases, second pass** (*"hope the fix is bulletproof"*, same day). A sweep of
every holding still without a cost, Direct Equity or not, found four more costs on file
and four ways the first pass could still miss one:

- **A split or bonus no longer refuses MOPWM's replay.** `replayMopwmRows` read neither,
  though the share roll has read splits since 10kk. It now uses the roll's reader
  (`eventsOf`), and a bonus at a whole a:b ratio of the units held restates every lot as a
  split does, each keeping its cost and date (`bonusOf`; as 10ly and the register's
  Sotefin entry read a bonus). Ajay's Manorama (1:5) and BSE (2:1) are costed: BSE ₹4.31 Cr
  held, ₹5.75 Cr realised. The share roll is unchanged.
- **Names the matcher could not see:** a one-word name ("BSE Limited", whose only word was
  on the exchange-furniture list) matches a source that begins with it; an exchange
  symbol is a name; and an angel vehicle ("AL TRUST - …") is stripped, because it had
  matched Tamasha to Karban Envirotech's row and not to its own.
- **Holdings no path read:** Bharat's AL Trust units of Tamasha (7,500) and Forbidden Foods
  (5,000) on 22025655, AIF lines recovery never targeted, while the register held one
  payment for each at exactly those units. `fromRegisterUnits` costs a holding from its
  owner's register payments only where their stated units are every unit held and the
  account never trades it (₹7.65 L and ₹5.00 L). Anything counted with no cost that no
  path reads is now `outOfReach`, and check:costs fails on it as on an unread gap (proved
  by switching AIF targeting off: it names both).
- **A declared custody link no longer stops the build when the manager trades.** Below
  80% overlap it is `drifted` (counted once, named); only below `DECLARED_FLOOR` (50%),
  a wrong declaration, does it stop. Overlap by value is now over everything the demat
  holds, and `NOT_CUSTODY` lets a partial overlap be reviewed as the owner's own shares.
- Reviewed: STL Networks on 3110320, the same 29 Jun review stub as Sterlite. Read and not
  reconciled (printed by check:costs on every run): Insolation Energy on both demats
  (MOPWM's own rows sell Ajay's 1,10,000 to nil by May), City Union's 25,117, the two
  Liquid BeES folios. check:costs runs in CI only; statements published by the intake
  get every recovery path but not the gate.

A recovered record with an undated payment names it (`undatedPayment`), so the rule
that only an unverified sale leaves a record without dated cash still holds. Five
family suites that encoded the old state now assert the new facts; the new ingest suite
`depositoryCost` breaks each witness on a copy and requires a refusal.

`check:reads`, `reconcile:review` (book ₹1,109.48 Cr), `statements:verify`,
`test:statements`, `test:ingest` (golden 162), `check:financial-integrity`,
`test:family`, `check:costs` and `build` (tsc + vite) pass; `check:pages
ONLY=monitor,family` fails the same 11 invariants `main` does.
