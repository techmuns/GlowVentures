# source/ — raw statement drop zone

Drop the wealth-platform statements here: ZIPs, loose PDFs, PMS/AIF reports, fact
sheets, capital-call and distribution notices. Nested ZIPs are fine.

`october-2026-d/Bandhan-8652064-2026-10-26.pdf` is the original encrypted
statement Ashwini emailed on 26 October at 11:43 IST (subject "Bandhan
Statement"). It covers Ajay's folio through 26 October, with the two held
schemes valued on 23 October and the liquid/overnight schemes closed to nil.
The 7 October rematerialisation entries establish continuity with the earlier
Motilal demat records; `shared/custodySuccessors.mjs` verifies those specific
account/scheme links before the older units stop contributing to current totals.

`october-2026-c/` preserves the September statements received from Glow on 9–13
October and forwarded on 14 October. The LKP archive omits its password note;
statement bytes are preserved. Its two separate Excel attachments in `LKP EQUITY/`
(`519_06102026124925.xls`, the capital gain report, and
`666125807_06102026125819.xls`, the transactions) NEVER ARRIVED: the mail server
replaced each with its 85-byte removal notice. `check:reads`, `coverage:source`
and the Statement Library list them as never arrived until LKP re-sends them
another way (Stage 10gk). Parser failures and incomplete
reports remain visible in the extraction report; this delivery is not a claim
that every account's current return can be measured.

On 21 October the client re-sent `Svan - Bharat.zip`, `Svan _ Ajay.zip`,
`Z660_17972_BHARAT  JAISINGHANI_1791470505342.pdf` and `Svan - Bharat.eml`. The
three files are byte-identical to the copies here. The email is Nuvama FA's
8 October "Monthly Performance Report … BHARAT JAISINGHANI - 30/09/2026",
forwarded by Bharat on 9 October. Its one attachment is that same Z660 PDF, so it
is recorded here and not added (Stage 10ew).

`october-2026-d/` holds the client's 26 October CAMS account statements for two
Helios Mutual Fund folios: 10355977 (Ajay, revalued at the 23 October NAV) and
10056128 (Ajay with Aarti, new to the book). The client sent 10355977 twice, and
the two copies are byte-identical, so one is kept. A third file from the same
message, `Acctstmt_G_8652064 (1).pdf`, is PAN-encrypted. It is not added until a
run with `GLOW_PDF_PASSWORDS` can read it (Stage 10hn).

`october-2026-e/` holds `ANKITA_JAISINGHANI_FAMILY_23Oct2026131535.xlsx`, Motilal
Oswal Private Wealth's family-wide transaction report, generated 23 October and sent
by the client on 27 October (Stage 10hu). Its five tabs carry 26,402 dated rows:
Direct Equity, Mutual Funds, PMS_AIF_SP, Fixed Income and Derivative. It is the
adviser's own record: it has no holding, valuation or ISIN. It is archived as held
out by decision, and `build-book` reads it for exact purchase-cost recovery only.
Its Mutual Funds tab also lists 116 rows for nine people the owner registry does not
know; they are read and attributed to nobody. The same message carried `10387.pdf`: Franklin India Credit AIF – Scheme I's
statement of account for Ajay's folio 10387, Unit Class DB2 — a ₹20 Cr commitment
called and paid on 22 October, 201,254.604 units at 993.7164. It is sealed with his
PAN; a one-off CI run opened it with the saved statement passwords (Stage 10hx), and
every run since reads its archived page text (`providers/franklinAif.mjs`).

`november-2026/` holds the client's four 3 November CAMS account statements for
Helios Mutual Fund, uploaded on the Statement Library and held there (Stage 10ke):
Ajay's folios 10355977 and 10056128 (with Aarti), and two folios new to the book,
Ankita's 10056154 and Bharat's 10063876 (with Ankita). The new folios hold exactly
the Helios units that Ankita's and Bharat's Motilal demats printed on 31 July,
rematerialised on 6 October; `shared/custodySuccessors.mjs` links each demat to its
folio on that printed evidence, so the units count once. The file names are the
client's own, including Bharat's "23-NOV-26", which the statement itself prints
as 3 November.

`october-2026-f/` holds the two HDFC Bank NSDL holding statements of 29 October for the newly incorporated Glowterra LLP (`Glowterra.pdf`) and Glowsphere LLP (`LLP.pdf`). The family's covering note, with the dates and amounts of those investments, is word for word in `scripts/ingest/reference/familyAdvisedInvestments.mjs` (Stage 10jq).

`november-2026-b/` holds the client's ZIP "Fw: ATJ Sir's Reports – ICICI + HDFC as on 31-10-2026", renamed here without the apostrophe. It contains:

- ICICI Bank's Statement of Holding for Ajay's NSDL account 49794950 at 31 October.
- An equity order book whose every trade settles into that account.
- HDFC Securities' InvestRight equity and demat portfolios for Ajay's trading account 3110320, exported on 2 November and read as one snapshot.

Its fifth file, `3110320_Equity_Trade_Details_Report (3).xlsx`, NEVER ARRIVED: the mail server left its 85-byte removal notice (Stage 10kn). The client re-sent it on 4 November, and the copy in `november-2026-c/` is read.

`november-2026-c/` holds that re-sent workbook, HDFC Securities' equity trade details report for Ajay's trading account 3110320. It covers 1 April–31 October 2026, downloaded 2 November, with one row per fill. It has 466 sales: Vedanta 67,000 (23 and 29 July), all 1,77,000 of each of the three Vedanta demerger shares (Iron and Steel, Power, Oil and Gas; 23–29 July), and Man Industries 37,317 (23 September). The client sent the ZIP's other four files again with it, byte-identical to the copies in `november-2026-b/`, so they are recorded here and not added (Stage 10ld).

`november-2026-d/` holds five SVAN Velocity PMS reports as of 4 November 2026, sent by the client on 5 November: the Portfolio Appraisal and Capital Register for Ajay's 8710067 and for Bharat's 8710090, and Bharat's Bank Book. Every file differs from the 30 September set in `october-2026-c/`. Both registers run from inception to 4 November (Stage 10lw). The same day the client sent the rest of the set: the Transaction Statement and Capital Gain statement for both accounts, and Ajay's Bank Book. Each runs from the account's inception to 4 November (Stage 10lx).

**These files never reach the browser.** `source/` sits at the repo root, outside
`public/`, so nothing here is copied into the build or served by the site. Only
the derived, reviewed extracts under `public/audit/` ship, and those sit behind
the password gate.

**Two ways a statement gets here.** Either drop it in a delivery folder by hand,
or upload it — files or whole folders — on the dashboard's **Statement Library**.
An upload is saved to this repository's `statement-inbox` branch and starts the
**Statement intake** workflow (`.github/workflows/statement-intake.yml` →
`scripts/ingest/intake-uploads.mjs`), which does everything below by itself: it
skips a file byte-identical to one already here, files each new one under
`uploads-<date>/<provider>/` (the provider read off the statement), runs the
pipeline and every required gate, and opens a `codex/*` PR for the complete
verified version. CI and review precede merge; the existing deployment must
contain the exact document versions before inbox bytes are cleared. A file it
cannot read in full stays in the inbox, held, with the gate's reason on the
Statement Library — the fix is the same as for a hand-dropped delivery (write
the reader, or set the `GLOW_PDF_PASSWORDS` Actions secret for a sealed PDF),
then Retry on the page. The upload itself refuses a mail server's removal notice
and a file that is not the format its name claims (a sign-in page saved as
`.pdf`) — `shared/statementBytes.mjs`; a new scan is read by OCR where the page
checks it (`GLOW_OCR=new`).

Matching, changed-format validation, source receipts and resumable publication
are described in `docs/STATEMENT-PUBLICATION.md`. No new upload is a dashboard
figure merely because its file was stored. A new layout that drops dates or
misidentifies an account cannot replace the last verified book.

**Every delivery, start to finish** — no passwords or OCR tools needed (a sealed
statement keeps the reading a password-holding run archived):

```
npm run inventory && npm run extract && npm run build-book
npm run check:reads
```

`check:reads` fails, naming each file, if anything in the delivery is not read in
full (a new layout or report type, a column a reader misses) or is read but does
not reach the dashboard (a new account the book does not carry, a newer statement
the book did not move to). Fix the reader it names and run the four commands
again. A scan is read by OCR (`lib/scan.mjs`) and published only where the page
checks every row; one it cannot check is held with what the page could not
confirm. A mail server's removal notice where a statement should be is listed as
NEVER ARRIVED — ask the sender to re-send it. `scripts/ingest/acceptedUnread.mjs`
is empty. CI runs the same check on every PR, so a half-read delivery cannot be
merged.

Then run:

```
npm run inventory
```

which expands every archive into `source/_extracted/` (git-ignored, regenerate at
will) and writes `docs/ingest-inventory.json` and `docs/INGEST-INVENTORY.md`.

Read the inventory's **"Could not classify"** and **"Overlapping reports"**
sections before extracting anything. One account on one date often produces
several reports that overlap and sometimes disagree; which one is authoritative
is a decision, not a default.

## Drop folders, and why filenames alone cannot separate two deliveries

`source/` carries several deliveries at once and **every one of them stays**:
the original set at the top level, the client's `august-2026/` folder, and a
folder per delivery after it (`august-2026-b/`, …).

A monthly drop REISSUES THE SAME FILENAMES — `LKP 2.zip`, `GREEN LANTERN -
ANKITA.zip`, `MOLECULE - AJAY.pdf` have all arrived twice. A snapshot
supersedes, so the later holding statement should win; a DATED ROW does not, so
the earlier issue's trades, capital-gain lots and dividends must survive. Both
of those need both files on disk, which is why a new delivery goes in its own
folder rather than on top of the last one.

Before adding a file, hash it against what is already here. Three of the five
files in the delivery that created `august-2026-b/` were byte-identical to
statements already in `august-2026/` and were NOT copied in: extracting them
again would have cost a run and taught nobody anything. `extract.mjs` does
detect byte-identical duplicates and reads each once, so a copy is safe — it is
just noise, and noise in a provenance record is a cost of its own.

## A delivery may be only PARTLY ingestible, and that is a real state

`august-2026-d/` brought five managers this pipeline had never met. Two folios
landed on the first pass; twenty documents had no reader. Every one of those
twenty was ATTRIBUTED to the institution that issued it and counted in the
coverage report — which is not the same as being filed under a manager who never
wrote it, and is what made finishing them a bounded job rather than a search.

**All twenty read now**, and so does everything else: `npm run coverage:source`
accounts for every leaf file in this directory and **exits non-zero if any is
unread**. A partly-ingestible delivery is still a real state; it is just no longer
this one's.

Before adding a reader for any of them, read the `august-2026-d` section of
CLAUDE.md: the demat statements list every fund the family owns as a transaction
row, one of them names a `BHARAT JAISINGHANI FAMILY TRUST` with no numeral
against two trusts that both exist, and the consolidated review workbook is
deliberately not a source.

## `august-2026-e/` — a scan, refused until the page could check it

Two files, both arriving from the client's Google Drive after every other
delivery, and both dated **31 March 2026** — five months behind everything else
in this corpus. They are the family's two DEPOSITORY accounts outside Motilal
Oswal, and between them they are the only source anywhere in `source/` for the
family's unlisted holdings, their pre-IPO allotments and their promoter stock.

| File | Whose | What happened |
| --- | --- | --- |
| `Holding Statement Ajay Jaisinghani As on 31 March 2026.pdf` | Ajay, ICICI Bank NSDL, client 49794950 | READ — `providers/nsdlDemat.mjs`, 38 holdings |
| `HOLDING STATEMENT AS ON 31 MARCH 2026.pdf` | Bharat, HDFC Bank NSDL, client 22025655 | READ — a scan, by OCR checked by the page (`providers/nsdlScan.mjs`, Stage 10gk), 38 holdings, quantities only |

**READ SINCE 21 OCTOBER 2026 — the refusal below was overturned (Stage 10gk).**
The guarantee it defended holds: OCR text alone publishes nothing. But this page
checks itself. Every row prints its quantity twice (Quantity and Total Balance,
in two digit groupings), every ISIN carries a check digit, and the footers count
the pages and end with `End of Report`. A row is published only when both
printings agree and its ISIN passes the check digit, and one unchecked row
refuses the whole document. All 38 rows matched a person's reading of the page.
What follows is the record of why it was refused until then.

**A SCANNED PDF IS NOT A DOCUMENT WITH NO READER.** Bharat's four pages are
JPEGs: pdfjs returns zero text items on every one of them, so there is no header
to match, no column to read at an x, and nothing to write a reader against.
`extract.mjs` reports it as `no-text-layer` rather than `no-extractor`, because
those two send the next person to do completely different things and only one of
them is possible. What it needs is HDFC re-sending the statement as a text PDF.
It is not an OCR job: a figure recovered by OCR cannot be traced back to what the
document printed, which is the guarantee every other figure in this book keeps.

It also carries NO VALUE COLUMN AT ALL — quantity only — so even read perfectly
it would value nothing. Both facts are worth knowing before anyone spends a day
on it.

**AND THE IDENTITY OF BOTH WAS ESTABLISHED FROM THE BOOK'S OWN UNIT COUNTS.**
Neither statement prints a PAN. Both carry fund units that this book already
holds from the funds' own statements, at counts that match to the last decimal —
Sanshi Class A2 2,341,480.851 and Class E 1,761,264.629 on Ajay's, Sanshi Class E
1,211,186.597 and Sky Capital's Hudle A1 17,000 on Bharat's, and 360 ONE Special
Opportunities Series 8 Class A3 at the same 9,90,429.684 units the two CRNs
already report between them. A name can be a spelling; four exact unit counts
against four different funds are not a coincidence.

## `august-2026-f/` — a third way a PDF can be unreadable, and a register that is not a statement

Three files, found by diffing the client's Google Drive against `source/` after
`august-2026-e/` had landed. Every other file in that Drive folder matches a
local file on name and byte size; these three matched nothing.

| File | What it is | Outcome |
| --- | --- | --- |
| `NEW INVESTMENT SHEET.xlsx` | the family's own register of what they PAID — 8 sheets, 427 tranche rows, 151 names, ₹842.92 Cr gross paid-in | READS PERFECTLY — and is **not a source**, by decision |
| `HOLDING STATEMENT BHARAT JAISINGHANI FAMILY TRUST 2.pdf` | HDFC Bank NSDL, DP account 67786547 | **READ — by RENDERING its outlined glyphs**; adds an account and ₹0 of value |
| `HOLDING STATEMENT BHARAT JAISINGHANI FAMILY TRUST 3.pdf` | HDFC Bank NSDL, DP account 67786137 | **READ — same** |

### The two statements: a third failure mode, and the filenames are wrong again

`august-2026-e/` established that a SCAN is not a document with no reader. These
two are neither. They contain **no raster image at all and no text either**: zero
font objects, zero `BT`/`Tj` operators, and ~9,300 bezier curves — every glyph
has been **CONVERTED TO VECTOR OUTLINES** by whatever exported the file. pdfjs's
operator list reads 2,752 ops, 545 paths, no text ops; poppler's `pdftotext`
returns one character. Two independent PDF engines agree there is nothing to read.

`extract.mjs` reports them as **`text-outlined-to-paths`**, not `no-text-layer`,
because the remedy differs and a confidently wrong diagnosis costs a day:

- a SCAN is a raster, and its resolution is all there will ever be;
- OUTLINED TEXT is resolution-independent, so the ask is a **re-export from the
  issuing system with fonts embedded** — HDFC's PDF export setting is what did
  this — rather than a re-scan of paper that was never on paper.

That diagnosis is what a document still reports when nothing can read it — and
these two are now read; see **They ARE read** below, where the first conclusion
here ("neither is an OCR job") was overturned for outlined text and upheld for the
scan. `lib/layout.mjs`'s `classifyInk` draws the distinction on the OPERATOR LIST, and
it runs **only** for a document that yielded no text at all, so no ordinary
statement pays for the second parse. It is told apart there rather than by a byte
search for `/Font` or `/DCTDecode`, because a PDF 1.7 file keeps both inside
compressed object streams and a raw scan finds neither.

**AND THE FILENAMES NAME THE WRONG HOLDER — for the fourth time in this corpus.**
Both files are named for a Bharat Jaisinghani family trust. Both statements print
`AJAY T JAISINGHANI` and `AARTI AJAY JAISINGHANI` as the joint holders, at
Ajay's own Prabhadevi address. `providers/hdfcNsdl.mjs` therefore resolves the
account on the **`DP Account No:` the page prints** — 67786547 and 67786137 —
never on the file name, which is the rule `motilalDemat.mjs` already applies to
three of its twelve files and `pmsStatements.mjs` to all 23 of V.E.C's. With no
account line it emits nothing rather than falling back to a name the statement
itself contradicts.

What they hold is small and is **quantity-only**: one line each,
`SWAPECO SOLUTIONS PRIVATE LIMITED` / `INE2DT103015`, 347.000 units of a
`0.01% PRE SERIES A PREF`, at a Market Rate of **100.000** — the FACE VALUE of a
preference share in an unlisted private company, not a mark anyone struck. So
`faceValueBasis` grades it `par`, the holding carries its quantity and NO value,
and the two accounts add **₹0** to NAV. Reading 100.000 as a price would have
invented ₹34,700 twice.

### They ARE read — by rendering the outlines, and never a scan

The refusal above was right about a SCAN and wrong to extend to these two, and the
difference is not a technicality:

- a SCAN is a photograph of paper. Its information is genuinely lossy — sensor
  noise, skew, JPEG ringing — so a recovered figure cannot be traced to what the
  document printed, and a wrong digit looks exactly like a right one. **Bharat's
  `august-2026-e/` statement stayed refused for that reason** — until Stage 10gk
  read it only where the page itself checks each digit (two printings of every
  quantity, the ISIN's check digit), which is the trace a lone OCR reading lacks.
- OUTLINED TEXT is a photograph of nothing. The file carries every glyph's exact
  bezier curves; rendering them EVALUATES data the document already holds, at
  whatever resolution we choose. At 600 dpi the bitmap is a clean synthetic
  rendering of exact shapes — no noise, no skew, no compression.

`scripts/ingest/lib/ocr.mjs` renders and reads them and hands the words back **in
the same `{x, y, width, height, text}` shape `itemsFrom` produces from pdfjs**, so
`pageToGrid` and every reader above it work unchanged. `extractLayout` routes ONLY
`inkKind.kind === "vector"` there; a `raster` page keeps `no-text-layer` and is not
read. Both directions are asserted in `layout.test.mjs`.

**A PREMISE IS NOT A PROOF, SO THE READER CHECKS ITSELF.** `hdfcNsdl.mjs` will not
emit a holding unless its rows reproduce the statement's own printed
`Total Valuation (Rs.)` **to the paisa**; on a mismatch it emits nothing and says
why. That check is the whole licence for reading a rendered document — the page's
own arithmetic is the witness. It passes on both files, and three further things
agree: 347 x 100.000 = 34,700.000, the statement's words ("Rupees Thirty-Four
Thousand Seven Hundred Only") match its digits, and the register in this same
delivery independently records 347 preference shares per trust.

`textSource: "ocr"` rides in the provenance and the document carries a
`text-recovered-by-rendering` warning, so no figure read this way is mistaken for
a native one. **It needs `pdftoppm` (poppler-utils) and `tesseract` on PATH**;
without them the run reports `text-outlined-to-paths` again and reads everything
else exactly as before. It never half-reads. The ask of HDFC — a re-export with
fonts embedded — stands, because it would remove the need for any of this.

**AND THE REGISTER CONFIRMS THESE *ARE* THE TRUSTS' HOLDINGS — READ THE WHOLE
CELL.** The same delivery's `NEW INVESTMENT SHEET.xlsx` records every Swapeco
holding the family has, and its `TRUST INVESTMENT` rows read, in full:

```
2807 PRE SERIRES A CCPS OF FACE VALUE RS. 100 EACH (NO OF PREFERENCE SHARE 347)
```

**347**, once per trust, at a face value of ₹100 — which is 347 x 100 =
**₹34,700**, the exact Total Valuation both statements print. Instrument, face
value and quantity all tie. So each file is one trust's holding, and the holder
line prints the **TRUSTEES** rather than the trust:

| Holder in the register | Paid | Units | Statement |
| --- | ---: | ---: | --- |
| Bharat Jaisinghani (PVT INV) | ₹50,20,300 | 244 EQUITY | none in this corpus |
| Bharat Jaisinghani Family Trust **2** | ₹1,35,00,875 | **347** CCPS | DP 67786547 |
| Bharat Jaisinghani Family Trust **3** | ₹1,35,00,875 | **347** CCPS | DP 67786137 |

**THIS PARAGRAPH FIRST SAID THE OPPOSITE**, on a cell read to 240 characters —
the parenthetical that carries the unit count sits past that cut, and without it
`2807` looks like the quantity and nothing matches. A truncated cell is not a
short cell, and the claim it produced ("the trusts' ₹2.70 Cr has no statement,
ask the client for it") would have sent the client looking for documents they had
already sent. Whoever writes the reader must still resolve each account on the
**`DP Account No:` the page prints** and attribute it to a trust using the
register, because the statement itself names only the trustees — but that is a
mapping problem, not a missing document. That
is the rule `motilalDemat.mjs` states for an AIF unit at 100.000 and the one
`nsdlDemat.mjs` grades into `declared`/`scheme`/`par`, arriving through a third
document. Read as a mark it would add ₹34,700 twice to NAV.

### The register: the same decision as the consolidated review, for the same reason

`NEW INVESTMENT SHEET.xlsx` is the family's own record of every direct and
private investment — angel tickets, LLP capital, pre-IPO allotments, fund
commitments — with the date, the entity it was made under and the amount paid.
It reads perfectly (`lib/sheet.mjs`, 8 sheets). It is still **not a source**, and
for exactly the reason the adviser's consolidated review is not one: no
institution struck it, its `INVESTMENT AMOUNT` column is a **cash outflow rather
than a mark**, and `CURRENT VALUATION` is empty. Every figure in this book traces
to the statement of the institution that struck it, and that guarantee ends on
the first cell of an aggregation.

What it is genuinely good for is three things, none of which is a book figure:
`npm run build-register` emits it to its own page at `/register`, whose ONLY
reader is `src/pages/Register.tsx` and which reads that module directly rather
than through `PortfolioContext`, so nothing on it can reach a total;
`npm run reconcile:register` cross-checks the generated book against it; and the
family-input layer (`src/lib/deals.ts`, Stage 10b) exists precisely because a
shareholders' agreement and a cap table have no statement issuer and no reader.

**IT IS MATCHED ON A HEADER NO CUSTODIAN PRINTS**, like the review before it: a
depository tracks units, never whether the family holds the paper certificate, so
`ORG. SHARE CERTIFICATE STATUS` is the anchor. Without that rule it was measured
classifying as provider **Green Lantern Capital LLP**, strategy **Aristos Equity
Portfolio**, owner **"COMMUNITY PRIVATE LIMITED BHARAT"**, accountNo
**"EDUGORILLA"** and reportType **`capital-call`** — five fields scraped off
PORTFOLIO COMPANY names in its own cells. Green Lantern has a reader and
`capital-call` is a live report type, so unlike the review workbook this one
would have been **handed to a reader** rather than merely misfiled.

Adding it also exposed that the review's own protection was luck: its rule lived
in `ISSUER_PROVIDER_RULES`, which run AFTER `match360One`/`matchGoldstandard`, so
the workbook escaped those only because its cells spell "Green Lantern Growth
Strategy" rather than "GREEN LANTERN CAPITAL". Both house matchers now return
null for either signature, and `pipeline.test.mjs` asserts that a non-statement
reaches **no report type, no account and no owner** — while an ordinary
Goldstandard appraisal, which also names Aristos, still resolves to its own house.

`november-2026-i/` holds Ajay's ICICI NSDL demat **49794950** equity order books,
sent 20 November: the FY 2025-26 trade report (Aug 2025 → 10 March 2026) and the
"April 2026 to as-on-date" report (24 June → 3 November 2026). Both are
`orderBook_Equity` exports named `.xls`; `sheet.mjs` reads the BIFF bytes and
`equityOrderBook.mjs` files each under 49794950 by its `IN302902-49794950` DP Id.
The 27 October order book already in the book carried 24 June → 27 October, so
precedence (dated rows unioned, deduped by order ref) takes from these only the
prior financial year's trades — IFB Industries, E2E and others the account traded
and exited within FY25-26 — and the 3 November 2026 Yash Highvoltage sales. The
account keeps its 31 October holdings close; the later sale is on record
(Stage 10pw). The same two reports arrived again as Apple `.numbers` inside
`icicidematstatementajayjaisinghani_1.zip` and are not added.

`november-2026-j/` holds the family's four **LLP partner capital ledgers**, sent
20 November: FH Edutech LLP and FH Enable LLP (Bharat), and Sky Vision Cure LLP
(Bharat and Ankita). Each is a partner's own capital account from the LLP's books
— contributions, share of FY losses, closing balance — not a statement any
custodian struck. They are held out of the book by decision (`classify.mjs`'s
`PARTNER CAPITAL ACCOUNT` signature → "LLP partner capital ledger (not a
statement)"), their figures carried as the committed record in
`shared/reviewHolders.mjs` (Sky Vision Cure's ₹5.65 Cr, Stage 10px). They join the
Statement Library for provenance (Stage 10py).

`november-2026-m/` holds the family's 18 November download of Ajay's HDFC Securities
trading account **3110320**, two Equity Trade Details workbooks that extend its trade history
before the FY2026-27 report in `november-2026-c/` back through two full years:
`3110320_Equity_Trade_Details_Report_1.xlsx` is FY2024-25 (1 April 2024 – 31 March 2025,
12,222 fills) and `3110320_Equity_Trade_Details_Report.xlsx` FY2025-26 (1 April 2025 – 31
March 2026, 14,537 fills) — one row per fill, every charge and the net amount. With the
466-fill FY2026-27 report they are one continuous tape of 26,759 dated buys and sells from
April 2024 to October 2026, read by `providers/hdfcSecurities.mjs`, dating the account's cost
and realised history. The all-sells FY2026-27 window had hidden two reader bugs (a buy's net
is negative; a zero-warning window must read `ok`, not the `partial` default) — both fixed
(Stage 10qe).
