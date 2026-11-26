// The book's join key — one implementation, used by both the app and the ingest.
//
// Several of the providers in this book print a security NAME and nothing else —
// no ISIN, no ticker. So the identity of a security cannot be an identifier the
// source may not carry; it has to be derived from the one field that is always
// there. `securityKeyOf` turns a printed name into a stable slug, and that slug
// is what every grouping, look-through, dedupe and /stock/:securityKey link uses.
//
// It lives in shared/ for the same reason the owner registry does: the extractor
// keys the rows it pulls out of a PDF, and the app joins on those keys. Two
// implementations would drift, and drift here means a holding silently splitting
// into two positions that never add up.
//
// The normalisation is deliberately conservative. It folds the differences that
// are pure typography — case, punctuation, spacing, and the legal-form suffix a
// statement may or may not print ("HFCL LIMITED" vs "HFCL Ltd.") — and nothing
// else. Tokens that distinguish real securities (series, class, tranche, roman
// numerals, years) are preserved, because collapsing two different instruments
// into one key silently merges two positions, which is worse than showing them
// apart. That matters directly here: "360 ONE Special Opportunities Fund -
// Series 8 - Class A3" must not collapse onto Class A1.

// ─────────────────────────────────────────────────────────────────────────────
// An ISIN glued onto the end of a name.
//
// Carnelian's capital gain statement prints the two identifiers in ONE column:
// `CRIZAC LIMITED-INE0S4R01014`. That is a name AND an ISIN, and treating the
// whole string as a name does two kinds of damage at once. It keys the row
// `crizac-limited-ine0s4r01014` while the same manager's transaction statement
// keys the same company `crizac`, so the two never join — and it throws away a
// real ISIN in a book whose providers otherwise print none.
//
// THE PATTERN IS ANCHORED AND NARROW, ON PURPOSE. An Indian ISIN is `INE` (or
// `INF` for mutual-fund units) followed by nine alphanumerics, and it is matched
// only as a TRAILING token after a separator. An unanchored search finds
// "INDraprastha Medical Corp. Ltd." — `IND` plus nine more characters is the
// same shape — and would amputate a real company name. Three statements in this
// drop carry that name, which is how the anchor earned its place.
//
// AND `IN9` IS THE THIRD FORM, for PARTLY PAID-UP shares (NSDL's own numbering:
// the third character says what the issuer issued, and `9` is a partly paid
// share). ASK's capital gain statements print `Bharti Airtel Ltd PP-IN9397D01014`
// — the company code `397D` is Bharti Airtel's own (INE397D01024) — while the
// same accounts' transaction statements print the name bare. Unsplit, 95 lots
// keyed `bharti-airtel-ltd-pp-in9397d01014` and joined no sale on the tape.
// The anchor and the separator are unchanged, so the form adds nothing a real
// name could match.
const ISIN_TAIL = /[\s-]+(IN[EF9][0-9A-Z]{9})\s*$/i;
// A separator printed with nothing after it: the column was empty, but the glue
// character still made it into the name ("Vedanta Iron and Steel Limited-").
const EMPTY_TAIL = /[\s-]+$/;

/**
 * Split a printed security name into `{ security, isin }`.
 *
 * Returns the name unchanged and `isin: null` when nothing is glued on, so it is
 * safe to run over every name from every provider — which is the point. The glue
 * is one provider's habit today; the next drop's provider will have its own, and
 * a split that only ran on capital gains would miss it.
 */
export function splitSecurityName(raw) {
  const s = String(raw ?? "").trim();
  const m = s.match(ISIN_TAIL);
  if (m) {
    const name = s.slice(0, s.length - m[0].length).replace(EMPTY_TAIL, "").trim();
    // Never let the split empty the name: a row printed as the bare ISIN keeps
    // it as its name rather than becoming nameless.
    if (name) return { security: name, isin: m[1].toUpperCase() };
    return { security: s, isin: null };
  }
  return { security: s.replace(EMPTY_TAIL, "").trim() || s, isin: null };
}

// Legal-form words, stripped only from the END of a name.
const LEGAL_SUFFIX = new Set([
  "limited", "ltd", "pvt", "private", "plc", "inc", "incorporated",
  "corp", "corporation", "co", "company", "llp", "lp",
]);

/**
 * Normalised form of a security name: lower-cased, punctuation collapsed to
 * single spaces, trailing legal-form words removed.
 */
export function normalizeSecurityName(name) {
  const cleaned = String(name ?? "")
    .normalize("NFKD")
    .toLowerCase()
    // "&" carries meaning in Indian company names (L&T, M&M) — keep it as a word
    // so "l&t" and "l and t" land on the same key.
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (!cleaned) return "";
  const tokens = cleaned.split(" ");
  // Peel legal-form words off the tail, but never empty the name: a fund called
  // "Company" keeps its only token.
  while (tokens.length > 1 && LEGAL_SUFFIX.has(tokens[tokens.length - 1])) tokens.pop();
  return tokens.join(" ");
}

/**
 * DEPOSITORY FURNITURE — REMOVED BEFORE THE NAME IS READ AS AN IDENTITY.
 *
 * A demat statement prints the SERIES and the FACE VALUE after the company name,
 * because that is what identifies a line in a depository's own books:
 * `CLEAN MAX ENVIRO ENERGY SOLUTIONS LIMITED - EQ NEW FV RE.1/`, `SBI - EQ`,
 * `FEDERAL BANK EQ 2/`, `RBL BNK-EQ RE 10`. None of it tells a reader anything
 * about the holding — every one of these is ordinary equity — and it pushes the
 * actual name out of the column.
 *
 * ANCHORED AT THE END, AND ONLY THERE. Three funds in this book are named
 * "…Equity Fund" (3P India Equity Fund, Baring Private Equity India Fund,
 * Motilal Oswal Wealth Delphi Equity Fund) and a rule matching "EQUITY" anywhere
 * would amputate all three. Measured over every name in the book: 28 change, and
 * those five fund names are untouched.
 *
 * WHAT IT DELIBERATELY KEEPS is anything naming a DIFFERENT INSTRUMENT — the
 * `WARRANTS 13AG26` on Borosil Renewables, the `PREF 18042043` on EFPL. A
 * warrant and a preference share are not the equity, and folding them into the
 * company name would merge two holdings on screen. Same reasoning as
 * `normalizeSecurityName` above, which preserves series, class and tranche.
 *
 * AND IT ONLY EVER REMOVES. Nothing here supplies a name the statement did not
 * print, so a row still reads as its document does — which is why the clipped
 * `THE KARUR VYS-EQ` becomes `The Karur Vys` and not "Karur Vysya Bank".
 *
 * IT IS ROUTED INTO `securityKeyOf`, and that is the whole of the ICICI fix.
 * This paragraph used to say the opposite — "DISPLAY ONLY … nothing here can
 * move a position between groups" — and the price of that was one company
 * standing in the book as two: Goldstandard's appraisal prints `ICICI Bank
 * Ltd.` and the Motilal demat prints `ICICI BANK-EQ`, so ₹3.00 Cr of one
 * company was two identities that never added up. The furniture is not part of
 * the security's identity; it is the depository's own bookkeeping, exactly as a
 * glued-on ISIN is another provider's, and `splitSecurityName` above already
 * strips THAT before the key is taken so "the key comes from the CLEAN name".
 * This is the same rule, one column over.
 *
 * WHAT THAT COSTS WAS MEASURED, NOT ASSUMED, over every security name in the
 * archive with the ISIN as the witness. 49 keys change and exactly THREE
 * merges follow, each corroborated by evidence outside the name:
 *
 *   icici-bank      `ICICI Bank Ltd.` + `ICICI BANK-EQ` — and NSE's own name
 *                   for the depository row's INE090A01021 is "ICICI Bank
 *                   Limited", which normalises to that same key. An identifier
 *                   nobody in this join controls agrees.
 *   everest-fleet   two spellings carrying the SAME ISIN, INE0LTR01029.
 *   buoyant-…-a4    three spellings of one class, the third carrying the
 *                   broker's own `[BOUYA388]` code.
 *
 * and ZERO pairs whose ISINs disagree — which is the test that says a merge is
 * a merge of two NAMES and not of two SECURITIES. `build-book.mjs` runs that
 * test on every build and prints it even when it is zero, because a guard that
 * only speaks when it fires is indistinguishable from one that was deleted.
 *
 * It lives beside the key so the two rules are read together, and it is shared
 * with the Node side so the symbol report, the archive and the screen agree.
 */
const DEPOSITORY_TAIL = new RegExp(
  String.raw`[\s,]*(?:[-\u2013\u2014]\s*)?(?:`
  + String.raw`(?:NEW\s+)?(?:FV\s+)?R[SE]\.?\s*\d+(?:\.\d+)?\s*\/?\s*-?`
  + String.raw`|EQ(?:UITY|S)?\s*\d*\s*\/?\s*-?`
  + String.raw`|\[[A-Z0-9]+\]`
  + String.raw`)\s*$`,
  "i",
);

/**
 * ── A FUND'S UNIT CLASS, SPLIT OFF THE FUND ITSELF — DISPLAY ONLY ───────────
 *
 * *"3P Class A B1 B2, all of that should be shown as a single line item as just
 * 3P funds like in the excel sheet … and then when we click on it we should see
 * a drop down list of all the other categories."*
 *
 * A Category-III AIF issues one PORTFOLIO under several UNIT CLASSES, which
 * differ by management fee and by nothing else a holder experiences: 3P's own
 * statement prints B1 1.20%, B2 1.00%, B3 0.70% and a Reclassification table
 * that moved every unit from B1 and B2 into B3 on one day. The family's own
 * review carries one line per FUND for exactly that reason, and the dashboard
 * drew one per class.
 *
 * THE BASE MUST MATCH EXACTLY, WHICH IS WHY THIS IS NOT A NAME MATCHER. Only a
 * recognised class token is removed, from the END, and two holdings group only
 * where what REMAINS is character-for-character identical. `Motilal Oswal
 * Founders Fund Series II` and `Motilal Oswal Active Momentum Fund` share a
 * house and never a base — which is the pair a similarity measure got wrong when
 * `familyTaxonomy.ts` was first attempted with one (see CLAUDE.md, Stage 10z).
 *
 * ANCHORED AT THE END, AND IT ONLY EVER REMOVES — `stripDepositoryTail`'s two
 * rules, for the same reason. `securityKeyOf` is derived from the RAW name and
 * is NOT routed through this, so a class keeps its own identity, its own row in
 * every drill-down and its own join; only the row a reader first sees is
 * clubbed.
 *
 * Returns `null` where the name carries no class, so a caller can tell "this
 * fund has one class" from "this is not a class name at all" without guessing.
 */
const FUND_CLASS_TAIL = new RegExp(
  // A separator the statements actually print — hyphen, en/em dash, or none —
  // then the word CLASS (or SERIES/SUB-CLASS), then the class's own label.
  String.raw`[\s]*[-\u2013\u2014]?\s*`
  + String.raw`(?:SUB[-\s]?)?CLASS\s+`
  + String.raw`([A-Z]{1,2}\d{0,2}|\d{1,2})`
  + String.raw`\s*$`,
  "i",
);

export function splitFundClass(name) {
  const raw = String(name ?? "");
  const m = FUND_CLASS_TAIL.exec(raw);
  if (!m || m.index === 0) return null;
  const fund = raw.slice(0, m.index).replace(/[\s,\-\u2013\u2014]+$/, "");
  // Never strip a name to nothing, and never call a bare label a fund: the same
  // floor `stripDepositoryTail` keeps, so a malformed row degrades to ungrouped
  // rather than to a row named after a class.
  if (!/[A-Za-z]{3}/.test(fund)) return null;
  return { fund, cls: m[1].toUpperCase() };
}

export function stripDepositoryTail(name) {
  let out = String(name ?? "");
  // Repeated because tails stack — `CITY UNION -EQ RE1/` is two of them. Bounded
  // rather than `while (true)`: a pattern that ever matched the empty string
  // would spin, and a loop that cannot hang is cheaper than proving one never will.
  for (let i = 0; i < 6; i++) {
    const m = DEPOSITORY_TAIL.exec(out);
    if (!m || m.index === 0) break;
    const cut = out.slice(0, m.index).replace(/[\s,\-\u2013\u2014]+$/, "");
    if (!/[A-Za-z]{2}/.test(cut)) break;   // never strip a name to nothing
    out = cut;
  }
  return out;
}

/**
 * ── ONE COMPANY, ONE KEY, WHERE ONLY AN IDENTIFIER CAN SAY SO ──────────────
 *
 *   "Otherwise 2 separate names of the same company does not make sense."
 *
 * The depository strip above closes a split the NAME can show (`ICICI BANK-EQ`
 * is `ICICI Bank Ltd.` with furniture). It cannot close one where the
 * depository ABBREVIATES or CLIPS the company — `SBI - EQ` is not a spelling of
 * `State Bank of India` any rule may derive — and on this book three companies
 * stood as two keys each for exactly that reason: two rows on the security axis,
 * two options in the pick-list, and the family's own question ("how much SBI do
 * I hold") answered in two halves. `docs/BOOK-REPORT.md` has long said what
 * closes such a split: "a hand-checked alias, not another statement".
 *
 * These are those aliases, and each is licensed by an IDENTIFIER rather than a
 * resemblance — the key the depository or broker row makes carries an ISIN,
 * that ISIN resolves an NSE symbol on NSE's own master, and the other key
 * resolves the SAME symbol independently through its name. Two tiers nobody in
 * this join controls, agreeing:
 *
 *   sbi → state-bank-of-india
 *     `SBI - EQ`, Ankita's Motilal demat 1201090012838316, INE062A01020 → SBIN
 *     `State Bank of India` / `State Bank Of India`, four PMS statements → SBIN
 *   the-karur-vys → karur-vysya-bank
 *     `THE KARUR VYS-EQ`, the same demat, INE036D01028 → KARURVYSYA
 *     `Karur Vysya Bank Ltd.`, both Goldstandard appraisals → KARURVYSYA
 *   crompton-greaves-consumer-elec → crompton-greaves-consumer-electrical
 *     LKP's `Crompton Greaves Consumer Elec`, INE299U01018 → CROMPTON
 *     V.E.C's `Crompton Greaves Consumer Electrical Ltd` → CROMPTON
 *
 * THE FULLER NAME'S KEY IS THE ONE KEPT, so the identity reads as the company
 * rather than as a column-width clipping of it. Nothing about the NAME a row
 * displays is decided here — that is `src/lib/securityLabel.ts` — and a key
 * that aliases must never itself be an alias target, or the map would not be a
 * function of the name the way `rekey:archive`'s gate requires.
 *
 * WHAT IS DELIBERATELY NOT HERE: the fund-unit twins `docs/BOOK-REPORT.md` also
 * names (Helios Flexi Cap's AMC folio and its depository rows, and the
 * depository copies of fund-reported AIF units). Those share an ISIN but join
 * three generated stores keyed on the fund's key, and they already render under
 * one label; merging them is its own change, not a side effect of this one.
 */
const KEY_ALIASES = Object.freeze({
  // Exact ISIN matches on Bandhan folio 8652064, received 26 Oct 2026.
  "bandhan-arbitrage-fund-direct-plan-growth": "bandhan-amc-ltd-bandhan-mf-bandhan-arbitrage-fund-direct-pl-growth",
  "bandhan-large-and-mid-cap-fund-direct-plan-growth": "bndh-l-and-mcf-dp-gr",
  "bandhan-amc-ltd-bandhan-mf-bandhan-large-and-mid-cap-fund-direct-pl-growth": "bndh-l-and-mcf-dp-gr",
  "bandhan-overnight-fund-direct-plan-growth": "bandhan-amc-ltd-bandhan-mf-bandhan-overnight-fund-direct-growth",
  "bandhan-liquid-fund-direct-plan-growth": "bandhan-amc-ltd-bandhan-mf-bandhan-cash-fund-direct-pl-growth",
  // Exact ISIN matches on the Kotak folios received 2 Nov 2026 (INF174K01LC6, INF174KA1HV3).
  "kotak-arbitrage-fund-direct-plan-growth": "kotak-arbfd-dp-grow",
  "kotak-multi-cap-fund-direct-plan-growth": "kotak-mtcf-d-grow",
  // Exact ISIN matches on ICICI Bank's NSDL statement for 49794950 of 31 Oct 2026
  // (Stage 10kn), each kept under the key the verified book already files that
  // ISIN under: City Union Bank INE491A01021, Federal Bank INE171A01029, Karur
  // Vysya Bank INE036D01028 and RBL Bank INE976G01028 (Ankita's Motilal demat);
  // Assetgro Fintech's Series B preference INE1BZY03142, the same account's
  // 31 Mar spelling before the company dropped "Private"; and two AIF classes the
  // fund's own statement or another demat names first — Franklin India Credit AIF
  // – Scheme I Class DB2 INF1CLO22066 (folio 10387) and Vantage Oak Fund I
  // Class A2 INF2O4Z22020 (Ankita's Motilal demat).
  "city-union-bank": "city-union",
  "the-federal-bank": "federal-bank",
  "the-karur-vysya-bank": "karur-vysya-bank",
  "rbl-bank": "rbl-bnk",
  "assetgro-fintech-limited-1-series-b-pref-25nv44": "assetgro-fintech-private-limited-1-series-b-pref-25nv44",
  "franklin-templeton-category-ii-alternative-investment-fund-trust-ind-cr-aif-sch-i-cl-db2-restricted-transferability": "franklin-india-credit-aif-scheme-i-unit-class-db2",
  "vantage-oak-fund-vof-i-cl-a2-restricted-transferability": "vof-i-class-a2",
  "sbi": "state-bank-of-india",
  "the-karur-vys": "karur-vysya-bank",
  // Exact ISIN match, INE647U01026 → CLEANMAX (Stage 10ky): `CLEAN MAX ENV-EQ 1/-`
  // on Ankita's Motilal demat 1201090012838316 is the company Ajay's ICICI NSDL
  // statement spells out. These are two holdings of 94,967 shares each, not one
  // holding counted twice (see `fundNavs.test.ts`), and now one company.
  "clean-max-env": "clean-max-enviro-energy-solutions",
  "crompton-greaves-consumer-elec": "crompton-greaves-consumer-electrical",
  // Exact ISIN match, INE205A01025 → Vedanta Ltd (Stage 10lx): Ajay's Motilal
  // demat 1201090012539150 prints `VEDANTA LIMITED#EQUITY SHARES OF RE 1/- AFTER
  // SPLIT`; SVAN's 4 Nov 2026 capital gain statements print the same ISIN as
  // `Vedanta Ltd`, the key the book already carries for the company.
  "vedanta-limited-equity-shares-of-re-1-after-split": "vedanta",
  // Exact ISIN matches across the family's demat sources (Stage 10qc). One company
  // is printed under its verbose depository name on a Motilal 31-Jul holdings
  // statement or the since-inception transaction tape ("…LIMITED-NEW EQUITY SHARES
  // OF RE 1/- AFTER SUB DIVISION"), under a short broker code on the ICICI NSDL
  // statement ("IFBIND", "HDFCBANK"), and under its clean name elsewhere; all are
  // the one security the book already carries, kept under the clean key so one
  // ISIN is not filed under several keys (publication SECURITY_SPLIT).
  "hdfcbank": "hdfc-bank",                                                             // INE040A01034
  "hdfc-bank-limited-new-equity-shares-with-face-value-re-1-after-subdivision": "hdfc-bank",
  "ifbind": "ifb-industries",                                                          // INE559A01017
  "ifb-industries-limited-equity-shares": "ifb-industries",
  "krbl-limited-new-equity-shares-of-re-1-after-sub-division": "krbl",                 // INE001B01026
  "mps-limited-equity-shares": "mps",                                                  // INE943D01017
  // Bharat's scanned HDFC NSDL statement reads these two under their clean names;
  // the book already files the same ISIN under the verbose depository key the scan
  // once read (INE235A01022 Finolex, INE074B01023 Paramount), so both spellings are
  // the one security kept under the clean key.
  "finolex-cables-limited-new": "finolex-cables",                                      // INE235A01022
  "paramount-communications-limited-neweqrs": "paramount-communications",              // INE074B01023
  // Zepto's two demat lines (the 0.01% pref INE143403066 and the equity INE143401029)
  // are a reviewed pairing the book already carries under their verbose depository
  // keys (`shared/reviewHolders.mjs`); the tape joins the equity to that same key by
  // ISIN (`motilalTapeKeys.mjs`) rather than re-keying the established pairing here.
  // Ankita's 14-Nov HDFC NSDL branch-portal statement (account 67613361, Stage 10qm)
  // prints six listed holdings under a verbose depository scrip name or a longer
  // spelling than the book's established key for the same ISIN — each the one
  // security the book already carries on another demat, kept under the clean key so
  // one ISIN is not filed under two keys (the demat key-uniqueness check).
  "icici-bank-limited-new-eq-sh-with-fv-rs-2-after-sub-division": "icici-bank",                   // INE090A01021
  "the-karur-vysya-bank-limited-new-eq-sh-with-fv-re-2-after-sub-division": "karur-vysya-bank",   // INE036D01028
  "suprajit-engineering-limited-re-1-eq-new-f-v": "suprajit-engineering",                         // INE399C01030
  "transport-corporation-of-india-limited-new": "transport-corp-of-india",                        // INE688A01022
  "life-insurance-corporation-of-india": "life-insurance-corp-of-india",                          // INE0J1Y01017
  "poojaa-precision-engg": "poojaa-precision-engineering",                                        // INE288301026 — the book's established Goldstandard key is the longer spelling
  // Two further same-ISIN folds the publication contract (SECURITY_SPLIT) needs on
  // this batch, each ISIN-verified against the book's baseline. Ankita's demat
  // names Motilal Oswal Financial Services (INE338I01027) cleanly; the book already
  // carries that ISIN under the verbose depository spelling on the Motilal demat
  // tape, so the tape's key folds to the clean one. And the two trusts' 14 Nov
  // statements print the Swapeco CCPS scrip (INE2DT103015) in full, where the book
  // carries it clipped to `swapeco-solutions` (its only ISIN — Bharat's own equity
  // keeps its own key), so the full spelling folds back to the clipped key.
  "motilal-oswal-financial-services-limited-equity-shares-of-re-1-after-split": "motilal-oswal-financial-services",  // INE338I01027
  "swapeco-solutions-private-limited-0-01-pre-series-a-pref-01sp45": "swapeco-solutions",          // INE2DT103015
  // Bharat's own 14-Nov HDFC NSDL statement (22025655, Stage 10qn). Its branch-portal
  // reader spells some scrips differently from the book's established key for the same
  // ISIN — sometimes cleaner (dropping a split/face-value suffix), sometimes keeping a
  // `- NEW` or `PREF <date>` fragment — and the clean statement re-enriched the
  // account's 31 Mar scan, shifting its keys too. Each ISIN is isolated to this account
  // except Sky Capital's two classes, which also sit on the fund's own SKY003 account
  // under the class keys below; every variant folds to ONE key per ISIN so the
  // publication contract (SECURITY_SPLIT) holds and the Sky Capital demat copies match
  // the fund account.
  "bhagyanagar-india-limited-eq-new-rv": "bhagyanagar-india",                                        // INE458B01036
  "kei-industries-limited-new": "kei-industries",                                                    // INE878B01027
  "paramount-communications-limited-new": "paramount-communications",                                // INE074B01023
  "reliance-power-limited-eq": "reliance-power",                                                      // INE614G01033
  "stay-vista-private-limited-0-001-series-2-pref-02nv36": "stay-vista-private-limited-0-001-series-2", // INE0GD403024
  "sterlite-electric-limited-pref-02nv36": "sterlite-electric",                                       // INE110V01015
  "sterlite-grid": "sterlite-grid-5",                                                                 // INE03QT01027 — the OCR scan clipped the "5"; Ajay's HDFC Securities holding carries the full name
  "surana-telecom-and-power-limited-eq-new-fv": "surana-telecom-and-power",                           // INE130B01031
  "zippmat-private-limited-0-01-series-seed-2-pref-15fb42": "zippmat-private-limited-0-01-series-seed-2-pref", // INE0X3603063
  "sky-capital-rising-titans-fund-i-sky-rtf-hudle-a1-restricted-transferability": "sky-capital-rising-titans-fund-hudle-class-a1", // INF1V9N22019 — the SKY003 class key
  "sky-capital-rising-titans-fund-i-sky-rtf-ted-a2-restricted-transferability": "sky-capital-rising-titans-fund-ted-class-a2",     // INF1V9N22043 — the SKY003 class key
});

/**
 * Stable slug for a security name — `Position.securityKey`.
 *
 * URL-safe (it is a route segment) and idempotent: feeding a key back through
 * returns the same key. Returns "unknown" for a name that normalises to nothing,
 * so a nameless row still groups somewhere visible rather than crashing a lookup.
 *
 * DERIVED FROM THE NAME WITH THE DEPOSITORY FURNITURE REMOVED — see
 * `stripDepositoryTail` above for what that is, what it measurably merges and
 * what proves each merge. A `-EQ` or a face value is the depository's own
 * bookkeeping about a line in its books; it is not what the security IS, and
 * keying on it split one company into two identities.
 *
 * `normalizeSecurityName` is NOT routed through the strip, deliberately: it is
 * the name normaliser the reconcilers compare a review line against, and both
 * sides of that comparison already reach it through this function.
 */
export function securityKeyOf(name) {
  const norm = normalizeSecurityName(stripDepositoryTail(name));
  const key = norm ? norm.replace(/ /g, "-") : "unknown";
  return KEY_ALIASES[key] ?? key;
}

