// Shared aggregation math over positions & funds. Values are INR.
//
// The rollups that used to key off a free-text account label now take the
// account registry, because "which entity owns this" and "which platform holds
// this" are two different questions the account string cannot answer on its own.
import type { Account, FundInvestment, Position, StartupInvestment } from "./types";
import { accountIndex, custodyLabelOf, ownerOf } from "./accounts";
// Straight from the shared read rather than through `./aifCategory`, which
// imports `isMandateHeld` from here: the one sentence is all this file needs.
import { MARKET_SIDE_UNPLACED } from "../../shared/aifCategory.mjs";
// A cycle (`familyTaxonomy` imports `isCashEquivalent` from here), safe because
// neither module calls the other while it loads: `isDebtHolding` reads the
// family's classes only when a return is struck.
import { familyAssetClass } from "./familyTaxonomy";
import type { YtdFrom } from "./ytdAvailable";

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/**
 * Sum values that may be absent, and stay absent when they ALL are.
 *
 * A null in this book means the statement did not report the figure — not that
 * it reported zero. Coercing nulls to 0 and summing gives a total of 0, which
 * renders as a measurement of nothing rather than as the absence of one. So a
 * null contributes nothing to a total that has at least one real value, and a
 * column of nothing but nulls sums to null and renders "—".
 */
export const sumOrNull = (xs: (number | null | undefined)[]): number | null => {
  const seen = xs.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  return seen.length ? seen.reduce((a, b) => a + b, 0) : null;
};

/**
 * A UNIT COUNT ACROSS SEVERAL ROWS — `null` the moment any row has no count.
 *
 * Unlike `sumOrNull`, which skips a missing money figure and lets a caption name
 * the coverage, a count over SOME of the rows is not a count of the holding: the
 * family's consolidated review records most private investments as an amount
 * paid with no share count (Stage 10dh), and adding the rows that do print one
 * would state a holding of fewer shares than it is. So it is all or nothing.
 */
export const totalQuantity = (rows: readonly { quantity: number | null }[]): number | null =>
  rows.length && rows.every((r) => r.quantity != null) ? rows.reduce((a, r) => a + (r.quantity as number), 0) : null;

/**
 * A row that carries a unit count — what a price, a split or a NAV can be
 * applied to (Stage 10dh). A type guard, so a caller that has checked it may
 * multiply by the count; the review's lines recorded with no count fail it.
 */
export const isCounted = <T extends { quantity: number | null }>(p: T): p is T & { quantity: number } =>
  typeof p.quantity === "number" && Number.isFinite(p.quantity);

/**
 * DUPLICATE POLICY — carry both, count once.
 *
 * PENDING CONFIRMATION FROM THE PROVIDER. Reversible policy, not a fact, and it
 * lives here alone on the app side (its twin is in scripts/ingest/reconcile.mjs)
 * so it can be changed in one place.
 *
 * The same position can be reported on two family members' statements — the
 * 360 ONE Special Opportunities Fund Series 8 Class A3 appears with identical
 * figures under both CRNs. Neither row is suppressed: an ACCOUNT or per-owner
 * view shows each statement exactly as printed. But a CONSOLIDATED family total
 * must count the holding once, or the book overstates itself.
 *
 * Use this — not a raw `sum(positions.map(p => p.marketValue))` — anywhere a
 * figure spans more than one owner.
 */
export function dedupedPositions(positions: Position[]): Position[] {
  const seen = new Set<string>();
  const out: Position[] = [];
  for (const p of positions) {
    if (p.dedupeGroup) {
      if (seen.has(p.dedupeGroup)) continue;
      seen.add(p.dedupeGroup);
    }
    out.push(p);
  }
  return out;
}

/** Consolidated market value, each dedupeGroup counted once. */
export const consolidatedMarketValue = (positions: Position[]) =>
  sum(dedupedPositions(positions).map((p) => p.marketValue));

/**
 * What the naive sum would have overstated by. Surfaced in the UI rather than
 * quietly absorbed, so the reader can see a duplicate was collapsed.
 */
export const doubleCountedValue = (positions: Position[]) =>
  sum(positions.map((p) => p.marketValue)) - consolidatedMarketValue(positions);

/**
 * ── LISTED vs PRIVATE vs NOT PLACED, over any subset of positions ───────────
 *
 * The split `BOOK_SUMMARY` carries family-wide, computed the same way for one
 * member's rows. It reads `Position.marketSide`, which `build-book` GENERATES
 * through `shared/aifCategory.mjs` — so the book, this app and the AIF
 * drill-down's own sections all answer from one rule.
 *
 * ── WHY IT IS NOT A CLASS LIST ANY MORE ─────────────────────────────────────
 *
 * It was `PRIVATE_CLASSES = {AIF, Unlisted, Structured Product}`, mirroring
 * `build-book`'s own set. Two sites computing one split from two copies of a
 * rule is how a page disagrees with the book it renders, and that mirroring was
 * the right fix for THAT failure — but the rule itself was wrong, and being
 * wrong in both places is not an improvement.
 *
 * Every AIF was private capital. That was true of the AIFs the book held when
 * it was written and false from the drop that brought the Category III folios:
 * **₹297.78 Cr — 84% of the private half — is Sanshi, Buoyant and Carnelian
 * Bharat Amritkaal**, open-ended funds trading LISTED securities. The family
 * said so in as many words: *"these are not private market investments."*
 *
 * The stated principle did not survive its own book either. The old comment
 * called the axis "a mark from an exchange vs a mark from a manager" — and a
 * MUTUAL FUND's NAV comes from its AMC and counted as listed, while a Category
 * III AIF's came from its manager and counted as private. Same shape, opposite
 * sides. The axis was never the mark; it was `assetClass === "AIF"` standing in
 * for private capital.
 *
 * ── AND `null` IS A THIRD ANSWER, NEVER A DEFAULT ───────────────────────────
 *
 * Three funds here print no SEBI category (₹16.69 Cr). Putting them on either
 * side is a claim no document makes, so the split returns all three and NONE is
 * `total − the others` — a residual absorbs whatever a rule stops naming.
 */
export const isPrivateClass = (p: Position) => p.marketSide === "private";

/**
 * Holdings no statement places on either side. Named wherever the other two are
 * printed, with their value — an unnamed third bucket is a page whose own
 * figures do not add up.
 */
export const isUnplacedSide = (p: Position) => (p.marketSide ?? null) === null;

export function publicPrivateSplit(
  positions: Position[],
): { listed: number; private: number; unplaced: number } {
  const rows = dedupedPositions(positions);
  return {
    listed: sum(rows.filter((p) => p.marketSide === "listed").map((p) => p.marketValue)),
    private: sum(rows.filter(isPrivateClass).map((p) => p.marketValue)),
    unplaced: sum(rows.filter(isUnplacedSide).map((p) => p.marketValue)),
  };
}

/**
 * ── THE SIDES, AS AN ORDERED LIST, so no surface can forget one ─────────────
 *
 * Four places print this split — the Data Refresh tile and its coverage rows,
 * Upload History's snapshot line, and Morning CIO's concentration row — and
 * each renders it differently (compact money, list rows, percentages). What
 * they must NOT do differently is decide which sides exist: two of them read
 * `Listed X · Private Y`, and the moment a third side existed those two
 * captions stopped adding to the total printed beside them, which is the
 * contradiction a reader finds by adding.
 *
 * So the SET is defined once and each caller renders it. A side with no rows is
 * left out — a `₹0 private` claims a private book worth nothing, which is the
 * failure Upload History's own comment already records — and every caller can
 * therefore print `sides.length` terms without checking for emptiness itself.
 */
export type MarketSideRow = {
  key: "listed" | "private" | "unplaced";
  label: string;
  value: number;
  /** Why this side is what it is, for the hover on the figure. */
  why: string;
};

/**
 * ── WHAT EACH SIDE OF THE BOOK IS, IN THE RULE THE BOOK FOLLOWS NOW (CK-C5) ──
 *
 * ONE definition, read by every surface that says what a side is: the hovers on
 * Upload History and Data Refresh (through `marketSides`), and the facets and
 * side tiles on Morning CIO and `/holdings` (through `SIDE_NOTE`, which
 * `drilldown.ts` re-exports). Two copies stood here once, and the one these
 * hovers read still described the rule before Stage 10bw — "the Category III
 * AIFs … Category I or II" — when the SEBI category alone placed a fund.
 *
 * The family have since placed their funds themselves, and their word outranks
 * the category (`FAMILY_MARKET_SIDE`): Motilal Oswal's Founders Fund prints no
 * category and invests in listed equities, so it is listed; Delphi is Category
 * II by the family's own declaration and is listed; Neo Infra prints Category II
 * on its registration line and is private. `shared/aifCategory.mjs` is the
 * order — the family's placing, then a fund whose own name says private equity
 * or venture, then the category its statement prints — and these say that order.
 *
 * AND THE REVIEW'S PRIVATE-MARKET LINES COME BEFORE ALL OF IT (Stage 10dh). The
 * family made their consolidated review (MOPWM) the source of every
 * private-market figure on 5 Oct 2026, and every line the book takes from it is
 * private by the review's own tabs, whatever wrapper it is — so the private
 * reason names it first.
 */
export const SIDE_NOTE = {
  listed: "Money invested in listed markets: company shares, mutual funds, ETFs, cash, and the AIFs that trade"
    + " listed securities — placed there by the family's own word for each fund, or by the Category III its"
    + " statement prints where they have not said.",
  private: "Private capital: every private-market line of the family's consolidated review (MOPWM, 30 Jun 2026),"
    + " which is the source for private markets; and on the statements, unlisted holdings, structured products"
    + " and the AIFs that invest privately — placed there by the family's own word for each fund, by a fund whose"
    + " own name says private equity or venture, or by the Category I or II its statement prints.",
  unplaced: `${MARKET_SIDE_UNPLACED}. These are in the total above and on neither side of it; one line from the`
    + " family, or the fund's own SEBI registration, would settle each one.",
} as const;

export function marketSides(positions: Position[]): MarketSideRow[] {
  const s = publicPrivateSplit(positions);
  return ([
    { key: "listed", label: "Listed", value: s.listed, why: SIDE_NOTE.listed },
    { key: "private", label: "Private", value: s.private, why: SIDE_NOTE.private },
    { key: "unplaced", label: "Not placed", value: s.unplaced, why: SIDE_NOTE.unplaced },
  ] as MarketSideRow[]).filter((r) => r.value !== 0);
}

/**
 * A FUND VEHICLE — one purchase of a MANAGER'S PORTFOLIO, never a share in a
 * company. THIS IS THE AXIS `isPrivateClass` DOES NOT ANSWER, and conflating
 * the two is what put fund units into this book's company-level views.
 *
 * `isPrivateClass` splits the book by WHERE THE MONEY IS INVESTED — listed
 * markets or private capital, read from the SEBI category the statements print.
 * That is the right axis for "listed vs private" and the wrong one for "is this
 * a company": a Category III AIF is listed exposure and is still a fund, and
 * it has no GICS sector, no market cap, no NSE symbol, no P&L statement and no
 * concall. Every surface that asks a COMPANY question — a sector table, a
 * market-cap band, a stock page, a news search, a peer comparison — must key on
 * THIS predicate, not on that one.
 *
 * Sector Composition learnt it the expensive way. Excluding only the private
 * classes left "Unclassified" reading 49.0%, ₹88.6 Cr, with **Helios Flexi Cap
 * Fund at the head of a sector table** — a mutual fund taking the largest slice
 * of an equity chart while describing nothing. The classes named below are the
 * three that hold OTHER securities: an AIF folio, a mutual-fund scheme and an
 * ETF are all one line standing for a portfolio somebody else assembled.
 *
 * There is no look-through behind them and this book cannot invent one: a
 * fund's underlying holdings would need each scheme's own portfolio disclosure,
 * which the drop carries for exactly ONE scheme and does not join to any folio
 * the family holds. So a fund's value stays whole, inside its own fund row —
 * never spread across sectors it was never reported against.
 */
const FUND_CLASSES = new Set(["AIF", "Mutual Fund", "ETF"]);

/**
 * Takes anything carrying an `assetClass`, not just a `Position`: the holdings
 * table builds consolidated ROWS that are not positions, and a second copy of
 * this set living over there is exactly how two surfaces come to disagree.
 */
export const isFundVehicle = (p: { assetClass: string }) => FUND_CLASSES.has(p.assetClass);

/**
 * ── A FUND HOLDING REDEEMED TO NIL, DERIVED FROM THE BOOK ITSELF ────────────
 *
 * *"the 3P funds on the dashboard stable growth basket are lacking invested and
 * current market value figures, so please check why they are missing."*
 *
 * They are not missing. 3P's own statement, dated 05-08-2026 and drawn to
 * 31-07-2026, prints `0.000` units and `0.000` value against all three unit
 * classes: B1 and B2 were reclassified into B3 on 31-03-2026 and B3 was a
 * `Full Units Redemption` on 31-07-2026 for ₹31,05,82,835.17 — the exact figure
 * on the ICICI payment advice this book already carries. The family's review is
 * drawn 30 June, five weeks BEFORE that, which is why it still shows ₹52.12 Cr.
 *
 * So the book's zero is right and the SCREEN was wrong: a row of dashes beside a
 * ₹0 reads as a feed that failed, and this book's own rule is that a measured
 * zero and an absent measurement must never look the same. This is what lets the
 * row say which it is.
 *
 * THE TEST IS THE FUND STILL PRICING WHAT THE FAMILY NO LONGER HOLDS. A NAV with
 * no units behind it is a redemption; there is no other way for a fund to report
 * one. Scoped to a fund VEHICLE deliberately — measured over the whole book,
 * eight positions stand at zero units and three of them are CASH balances
 * (Buoyant's sleeve twice, Molecule's TDS), which are nil and not redeemed. The
 * other five are this: 3P's three classes and HDFC's two schemes.
 *
 * OR THE STATEMENT PRINTS THE NIL ITSELF (Stage 10eq). Motilal Oswal's folio
 * statement 90414963315 prints `Balance Units: 0.000` under each of its three
 * schemes and no NAV at all: Arbitrage redeemed on 23 Sep 2026, Midcap and
 * Liquid at nil all period. Zero units and a zero value, both read off the
 * statement (`parseNum`: a dash or a blank is null, never 0), are the
 * measurement a NAV would otherwise witness, and the test `tranches.ts` already
 * uses for a line that holds nothing. Without it the three rows stayed current
 * at ₹0, and the NAV movers card drew Midcap as a ₹0 row once AMFI had a
 * previous NAV for it.
 */
export const isRedeemedToNil = (p: { assetClass: string; quantity: number | null; currentPrice: number | null; marketValue?: number | null }) =>
  isFundVehicle(p) && p.quantity === 0 && (p.currentPrice != null || p.marketValue === 0);

/**
 * ── WHAT THE FAMILY STILL HOLDS ─────────────────────────────────────────────
 *
 * *"we only need to show the current holdings in these allocation drill down
 *  pages, if anything has been redeemed or sold completely then remove it from
 *  these pages since they are supposed to be the current holdings allocation
 *  only."*
 *
 * ONE DEFINITION, READ BY EVERY ALLOCATION SURFACE. The Portfolio Monitor
 * dropped closed positions at the base of its row build a stage ago; Morning
 * CIO's Positions tile and the `/holdings` drill-down it opens did not, so the
 * tile counted 371 and the table it opened listed two redeemed schemes at ₹0. A
 * second copy of this filter would be a second answer to "what does the family
 * hold", and the tile and the page it opens are the one pair where that
 * disagreement is guaranteed to be visible.
 *
 * THE CLOSED HALF MOVES NO MONEY. A closed position is a measured ₹0 with no
 * reported cost, so every sum, weight, denominator and return is identical
 * either way. What changes is the COUNT — and a count of holdings that includes
 * what was sold is the wrong count.
 *
 * THE ₹1,000 FLOOR BELOW *DOES* MOVE MONEY, BY ₹848.24, and this paragraph said
 * otherwise for exactly as long as the floor did not exist. Both filters are
 * applied at the BASE for the same reason — the filters, the weight
 * denominator, the footer set and every section subtotal are then struck over
 * one set and cannot disagree — but only one of them is free. What the floor
 * costs is named on the surfaces that draw it and carried as an explicit term
 * by the suites that tie to `BOOK_SUMMARY`, never absorbed into a tolerance.
 *
 * THE ZERO IS NOT DELETED, ONLY THE HOLDINGS TABLES. `BOOK_POSITIONS` still
 * carries every one of these rows, `isRedeemedToNil` still says which they are,
 * and the redemption itself is a dated movement on Transactions → My
 * investments. This is a filter on what a CURRENT-holdings page draws, never a
 * decision to stop being able to see the position.
 */
/**
 * ── THE ₹1,000 FLOOR — A HOLDING TOO SMALL TO BE WORTH A ROW ────────────────
 *
 * *"यह तो ना यहां पर irrelevant items हैं. यह सबको हटा दो यह. 54 rupees क्या
 *  होता है? … or we can just say that less than thousand rupees remove
 *  automatically."*
 *
 * The ₹54 they were pointing at is `INVES CON R GROWTH`, 0.39 units of a
 * mutual fund. Measured over the whole book there are SIX such rows and they
 * come to **₹848.24** between them — a hundred-thousandth of a ₹710 Cr book,
 * occupying six rows of a table the family read top to bottom.
 *
 * THIS IS A FAMILY DECISION, NOT A PARSING RULE, so it is applied at the
 * DISPLAY layer and nowhere else — the same standing `RINGFENCED_SECURITY_KEYS`
 * has one layer up. `glowData.ts` still carries every one of these rows, the
 * archive still carries the statement that reported them, and moving the floor
 * to 0 here restores them everywhere in one edit. What it must never become is
 * an ingest rule: a figure a statement printed does not stop being a figure
 * because it is small.
 *
 * ── IT IS STRUCK ON THE SECURITY, NEVER ON THE STATEMENT ROW ────────────────
 *
 * The obvious `p.marketValue < FLOOR` is wrong in a way this book has no case
 * of today and would not survive the next drop: a name held at ₹900 in five
 * accounts is ₹4,500 the family really owns, and a per-row test deletes every
 * one of those rows and the holding with them. So the test is the security's
 * whole consolidated value, and a row is dropped only because the HOLDING is
 * negligible — which is also what keeps the per-account view and the
 * consolidated view agreeing about which names exist at all.
 *
 * Measured on this book: 130 of 213 securities are reported by more than one
 * statement, and the number where every row is under the floor while the
 * holding is not is **ZERO** — the smallest row belonging to a multi-row
 * security is ₹6,208. So the two readings agree here, and the one that is
 * right in general is the one implemented.
 *
 * ── AND IT IS THE MAGNITUDE, WHICH IS WHAT PROTECTS THE PAYABLES ────────────
 *
 * Two rows in this book carry a NEGATIVE market value: V.E.C's `CASH
 * Rec/Payable` at −₹84,556.96 and −₹1,37,488.47, a settlement obligation inside
 * a mandate. A naive `value < 1000` is true of both, so it would drop ₹2.22 L of
 * real liability and silently INFLATE two mandates by exactly that. `Math.abs`
 * is therefore the test, and it is not merely defensive: a −₹54 payable is as
 * irrelevant as a +₹54 holding, and both should go for the same reason.
 *
 * ── WHAT IT MOVES, MEASURED RATHER THAN ASSUMED ─────────────────────────────
 *
 * The floor may move market value, never hide an investment's purchase cost,
 * realised gain, sold cost or income. A later source can establish those on a
 * tiny residual balance, so any such history protects the whole security from
 * this display filter. Paid-out cash at its own value remains the exception.
 * Suites tie the removed value to the book as a named term rather than a
 * widened tolerance; every source record stays retained regardless of display.
 */
export const NEGLIGIBLE_VALUE_FLOOR = 1000;

/**
 * The securityKeys whose WHOLE consolidated value sits under the floor.
 *
 * Deduped first, so the answer cannot depend on whether the caller handed us
 * `portfolio.positions` or the already-deduped `consolidated` set: every caller
 * passes one or the other, `dedupedPositions` is idempotent, and summing by key
 * over either then gives the same total. A helper whose verdict changed with
 * its caller would put a row on one page and drop it from the next.
 */
export function negligibleKeys<T extends NegligibleInput>(positions: readonly T[]): Set<string> {
  const byKey = new Map<string, number>();
  const financialHistory = new Set<string>();
  for (const p of dedupedPositions(positions as unknown as Position[])) {
    byKey.set(p.securityKey, (byKey.get(p.securityKey) ?? 0) + p.marketValue);
    // The display floor may remove an uncosted speck, never the family's
    // invested capital or economic history. A tiny remaining balance can be
    // what is left after substantial sales. Paid-out cash at its own value is
    // the existing exception: removing it moves no investment gain.
    const cashAtValue = p.assetClass === "Cash" && p.costBasis != null && Math.abs(p.costBasis - p.marketValue) < 0.005;
    if ((p.costBasis != null && !cashAtValue) ||
      [p.realizedPnL, p.costOfUnitsSold, p.dividendReceived].some(v => typeof v === "number" && v !== 0)) {
      financialHistory.add(p.securityKey);
    }
  }
  const out = new Set<string>();
  for (const [key, value] of byKey) {
    /**
     * A MEASURED ZERO IS NOT A SPECK, AND `value !== 0` IS WHAT SAYS SO.
     *
     * `Math.abs(0) < 1000` is true, so the obvious test takes the three rows
     * this book carries at exactly ₹0 — two `Cash` sleeves and a `Tax Deducted
     * at Source` line — along with the six the family pointed at. It should
     * not, for reasons this book has already written down:
     *
     *   • A COMPUTED ZERO IS LEGITIMATE AND STAYS. `₹0` of cash in a mandate is
     *     a MEASUREMENT — the account holds none — and this book's founding rule
     *     is that a measured zero and an absent measurement must never look the
     *     same. Dropping it makes them identical.
     *   • THE FAMILY POINTED AT ₹54, NOT AT ₹0. "54 rupees क्या होता है?" is a
     *     complaint about a figure too small to matter, and a zero row was on
     *     that same screen and was not what they named.
     *   • THE REDEEMED ROWS ARE ₹0 AND ALREADY HAVE A BETTER REASON.
     *     `isRedeemedToNil` says the fund still prices units the family no
     *     longer holds. Folded in here they would be described to the reader as
     *     specks, which is a confidently wrong reason for a redemption.
     *   • AND IT KEEPS THE GUARANTEE CHECKABLE. Excluding zero, the floor moves
     *     MARKET VALUE and nothing else — the suite asserts exactly that. The
     *     three zero rows carry `costBasis: 0`, so including them would move no
     *     money either, but it would move the cost-COVERAGE counts ("309 of 369
     *     report a cost") for no gain, and a guarantee with an exception is one
     *     nobody can check.
     *
     * So this is deliberate and is not a `Math.abs` written carelessly. A future
     * session simplifying it to `Math.abs(value) < FLOOR` will find the suite's
     * partition and cost checks failing by name.
     */
    if (value !== 0 && Math.abs(value) < NEGLIGIBLE_VALUE_FLOOR && !financialHistory.has(key)) out.add(key);
  }
  return out;
}

type NegligibleInput = {
  assetClass: string; quantity: number | null; currentPrice: number | null;
  securityKey: string; marketValue: number; dedupeGroup?: string;
  costBasis?: number | null; realizedPnL?: number | null;
  costOfUnitsSold?: number | null; dividendReceived?: number | null;
};

/**
 * The rows a current-holdings surface drops, and WHY each one went — so a page
 * can name them rather than letting a reader who counted 371 wonder where seven
 * rows have gone.
 *
 * A redeemed holding is ₹0, so it is under the floor too and the two reasons
 * would double-count it. `closed` is the more specific finding and wins: the
 * fund is still publishing a NAV against units the family no longer holds,
 * which is a different sentence from "this is worth ₹54". The two lists
 * therefore partition, which is what lets their counts be added.
 */
export function droppedHoldings<T extends NegligibleInput>(
  positions: readonly T[],
): { closed: T[]; negligible: T[] } {
  const small = negligibleKeys(positions);
  const closed: T[] = [];
  const negligible: T[] = [];
  for (const p of positions) {
    if (isRedeemedToNil(p)) closed.push(p);
    else if (small.has(p.securityKey)) negligible.push(p);
  }
  return { closed, negligible };
}

export const currentHoldings = <T extends NegligibleInput>(
  positions: readonly T[],
): T[] => {
  const small = negligibleKeys(positions);
  return positions.filter((p) => !isRedeemedToNil(p) && !small.has(p.securityKey));
};

/**
 * COMPANY SHARES — a share in a company, whoever pressed the button.
 *
 * A PMS mandate is an ENGAGEMENT, not an asset class (see `Account.engagement`),
 * so the shares SVAN, Carnelian and Goldstandard hold for this family are the
 * same asset as the ones sitting in its own demat and belong in the same set.
 * What is NOT in it is a fund unit: buying the Buoyant AIF is not buying the
 * companies Buoyant owns.
 *
 * IT USED TO BE CALLED `isDirectEquity`, AND THE NAME WAS THE BUG. The family
 * opened Jammu Kashmir Bank, saw it labelled "direct equity", and read on the
 * same page that Carnelian manages it — so the label was claiming something the
 * page itself contradicted two lines down. The set was right and its name was
 * not: these are company shares, and WHETHER THE FAMILY BOUGHT THEM OR A
 * MANAGER DID is a separate axis that this predicate never encoded and every
 * caption pretended it did. That axis is `holdingRoute` below.
 */
export const isCompanyShare = (p: { assetClass: string }) => p.assetClass === "Equity";

/**
 * HOW A HOLDING CAME TO BE HELD — the axis the "direct equity" label was
 * silently asserting.
 *
 * `Account.engagement` already carries it, read off each statement's own
 * wording and never defaulted. Nothing on screen was reading it, so ₹127 Cr of
 * shares a discretionary manager chose sat under the same word as ₹30 Cr the
 * family bought in its own demat. They are the same ASSET and a different
 * DECISION, and a reader deciding whether to sell needs to know which.
 */
export type HoldingRoute = "mandate" | "own" | "fund" | "unknown";

export function holdingRoute(engagement: string | null | undefined): HoldingRoute {
  switch (engagement) {
    case "PMS": return "mandate";
    case "Direct": case "Execution": return "own";
    case "AIF": case "Distribution": case "Advisory": return "fund";
    default: return "unknown";
  }
}

/** How to say it on screen, in the second person the rest of the app uses. */
export const ROUTE_LABEL: Record<HoldingRoute, string> = {
  mandate: "manager's mandate",
  own: "own account",
  fund: "fund vehicle",
  unknown: "route not stated",
};

/** The longer form, for a caption that has room to explain the difference. */
export const ROUTE_NOTE: Record<HoldingRoute, string> = {
  mandate: "chosen by a discretionary manager under a PMS mandate — the family owns the shares, the manager decides them",
  own: "bought in the family's own demat or broking account",
  fund: "one purchase of a manager's portfolio, not of the companies inside it",
  unknown: "no statement for this account states how it is run",
};

/**
 * THE SCREEN LABEL FOR AN ASSET CLASS. One place, because a label that is
 * re-typed on each surface is a label that disagrees with itself.
 *
 * `AssetClass` (src/lib/types.ts) is the MODEL's vocabulary and does not change:
 * it is what `assertNormalized` enforces at ingest, what `precedence.mjs` and
 * `glowData.ts` are written in, and what every predicate above tests. Renaming
 * the value would rewrite the generated book for a wording change.
 *
 * What did have to change is the WORD ON SCREEN, and it took two goes to get a
 * word that carries no second claim.
 *
 * `Equity` heads the largest section of the holdings table, and the family read
 * that heading as covering the whole table — their AIF folios included — and
 * reported the book as mixing fund units into equity. It never did. So the
 * heading became **"Direct Equity"**, which fixed that misreading and
 * introduced another: the family opened Jammu Kashmir Bank, saw it chipped
 * Direct Equity, and read two lines below that Carnelian manages it. "Direct"
 * asserts WHO CHOSE THE POSITION, and for ₹127 Cr of this book a discretionary
 * manager did.
 *
 * **"Company Shares"** carries neither claim. It cannot be misread as holding
 * fund units — a fund is not a company — and it says nothing about whose
 * decision it was, which is a separate axis with its own vocabulary
 * (`holdingRoute` below) now that something on screen finally reads it.
 *
 * Every other class is already unambiguous and passes through unchanged.
 */
const CLASS_LABEL: Record<string, string> = { Equity: "Company Shares" };

export const assetClassLabel = (cls: string) => CLASS_LABEL[cls] ?? cls;

/**
 * ── THE THIRD TIME THE SAME COMPLAINT ARRIVED, THE WORD WAS NEVER THE PROBLEM ──
 *
 * "Direct Equity" was read as a claim about who chose the position, so it became
 * "Company Shares". The family came back a third time and said what they had
 * meant all along, plainly: *a stock held through a PMS or an AIF should be
 * shown INSIDE that mandate's drill-down, and Direct Equity should mean shares
 * held directly.* That is not a request for a better label. It is a request for
 * a different GROUPING — and once the grouping is right, "Direct Equity" becomes
 * TRUE and goes back on the heading, which is why `CLASS_LABEL` above now reads
 * the word the first two rounds could not honestly use.
 *
 * SO THE TWO WORDS NAME TWO DIFFERENT SETS, and both are now true of theirs.
 * `assetClassLabel("Equity")` stays **"Company Shares"** — it answers "what IS
 * this?", and a share a manager picked is a company share exactly like one the
 * family picked. `DIRECT_EQUITY_BUCKET` is **"Direct Equity"**, and it answers
 * "who chose it?", which is the holdings-table question and the narrower set.
 * Neither can be misread as the other, because neither is being asked to carry
 * both claims — which is what the first two rounds each tried to make one word do.
 *
 * `assetClass` does not move. §5 stands: PMS is an ENGAGEMENT, never an asset
 * class, and `assertNormalized` still rejects a document that says otherwise.
 * The shares Carnelian holds for this family ARE ordinary listed equity. What
 * changes is only how the holdings tables GROUP them, and this is the one place
 * that decides it — a bucket re-derived per screen is a bucket that disagrees
 * with itself, which is exactly how "Direct Equity" survived on the Morning CIO
 * allocation row after every other surface had stopped saying it.
 *
 * A mandate's CASH SLEEVE buckets with it deliberately. The Carnelian mandate is
 * worth what its statement says it is worth — ₹39.53 Cr of shares and cash — so
 * bucketing the cash elsewhere would make the mandate row disagree with the
 * document it came from. That also gives every mandate row a figure that ties to
 * an account total, which is the check that keeps this honest.
 */
export const DIRECT_EQUITY_BUCKET = "Direct Equity";
export const MANDATE_BUCKET = "PMS mandates";
/** Shares whose account states no engagement — neither claim can be made. */
export const UNROUTED_EQUITY_BUCKET = "Equity — how it is held is not stated";

/**
 * ── HELD AT COST: WHAT WAS PAID, AND NO VALUATION (Stage 10dh) ──────────────
 *
 * The family's consolidated review is the source for private-market holdings,
 * and it records most of its private investments as an amount PAID with no
 * valuation. `build-book` carries each as a position whose value IS its cost
 * and marks it `valuedAtCost` (`types.ts`). Its gain and its return are not
 * zero; they are not measured, and nothing may divide by them.
 *
 * SO THEY ARE ONE SECTION OF THEIR OWN ON THE CATEGORY AXIS. Measured on this
 * book, the at-cost AIF lines are ₹11.73 Cr of a ₹383.61 Cr AIF row, 3.06%,
 * over the half a percent `costCoversSet` allows. Left under AIF they would
 * either refuse the AIF row's return outright, or — counted as invested and as
 * value — blend a 0% gain nobody measured into the return the family reads for
 * its valued funds. A section of their own keeps every other row's return
 * honest and states the at-cost money in one place, with no return beside it.
 *
 * On the family's own axes (their asset class and basket) an at-cost line goes
 * where the review files it, and the row it lands in counts its value as
 * uncovered: a return there is refused and says why.
 */
export const AT_COST_BUCKET = "Private investments at cost";

/**
 * ── REAL ESTATE HELD AS COMPANY SHARES (Stage 10mg) ─────────────────────────
 *
 *   "Glowterra LLP and Glowsphere LLP: show their Nzuri Pune Knowledge Park
 *    holdings under Real Estate … as line items on the Real Estate tab and as
 *    real-estate exposure on the Category / Asset class views, counted once in
 *    the total."
 *
 * The two LLPs hold Nzuri Pune Knowledge Park's unlisted equity and preference
 * shares, at cost (Stage 10jq). This map is the one list of book holdings the
 * family files as real estate, and three surfaces read it: the Category axis
 * (`holdingBucket`, ahead of the at-cost section), the family's asset class
 * (`FAMILY_SAID_CLASS`) and the Real Estate page's line items. Each is the same
 * book position, so no total moves: a line leaves "Private investments at cost"
 * or "Alternate" for "Real Estate" and is still counted once.
 *
 * Held at cost, a Real Estate section carries no gain and refuses its return
 * through `costCoversSet`, as the at-cost section did.
 */
export const REAL_ESTATE_KEYS: Readonly<Record<string, string>> = {
  "nzuri-pune-knowledge-park": "Nzuri Pune Knowledge Park equity shares — Glowterra LLP and Glowsphere LLP",
  "nzuri-pune-knowledge-park-private-limited-pref-24sp46": "Nzuri Pune Knowledge Park preference shares — Glowterra LLP and Glowsphere LLP",
};
export const REAL_ESTATE_BUCKET = "Real Estate";
/** Is this a book holding the family files as real estate? */
export const isRealEstateHolding = (p: { securityKey?: string }): boolean =>
  !!p.securityKey && Object.prototype.hasOwnProperty.call(REAL_ESTATE_KEYS, p.securityKey);
/** Is this a review line held at cost — a value that is its cost, and no measured gain? */
export const isValuedAtCost = (p: { valuedAtCost?: boolean }): boolean => p.valuedAtCost === true;
/** The reason a return is absent on a line held at cost, in one wording for every surface. */
export const AT_COST_RETURN =
  "held at cost: the family's consolidated review or written note records what was paid and no valuation, so there is no gain to strike a return on";
/** Why a line held at cost shows no gain — its value is its cost, never a measured ₹0. */
export const AT_COST_PNL =
  "held at cost: the family's consolidated review or written note records what was paid and no valuation, so its value is its cost and there is no gain to show — a ₹0 would read as a measured holding that did not move";
/** Why a review line, or a row holding one, has no unit count. */
export const NO_UNIT_COUNT =
  "the family's consolidated review records what was paid for this private investment and no unit count — a count here would be a figure no document states";
/** Why a line held at cost has no per-unit mark. */
export const AT_COST_MARK =
  "held at cost: the family's consolidated review or written note records what was paid and no valuation, so there is no price per unit to show";
/** Why a review line it DOES value has no per-unit mark: the review values it as a total. */
export const REVIEW_NO_MARK =
  "the family's consolidated review values this holding as a total and prints no price per unit, so there is no price to show";
/** Why a review line carries no realised gain. */
export const REVIEW_NO_REALISED =
  "the family's consolidated review records what this holding cost and what it is worth, not what any sale or payout realised, so no realised gain is reported";

/**
 * ── CASH IS CASH, WHATEVER WRAPPER IT ARRIVED IN ────────────────────────────
 *
 *   "why should an ETF show here? Like, a liquid ETF should actually show in
 *    cash. It should not come here… Cash is liquid, arbitrage. All of it is
 *    cash. Then all of that has to go in cash."  … "please look at the mapping
 *    because as of now, it looks all over the place to me."
 *
 * IT WAS ALL OVER THE PLACE, AND THAT IS MEASURABLE RATHER THAN A MATTER OF
 * TASTE. One security — Nippon India ETF Nifty 1D Rate LIQUID BeES, the
 * family's own example — reached this book under TWO different asset classes:
 *
 *   ETF          in three Motilal demat accounts   ₹1.1764 Cr
 *   Mutual Fund  in the LKP broking account        ₹0.0017 Cr
 *
 * and the liquid FUNDS split two ways for the same reason: Axis Liquid arrives
 * inside a PMS statement, whose own section heading types it `Cash`, while
 * ABSL, ICICI and HDFC Liquid arrive on a depository statement that types every
 * scheme `Mutual Fund`. Nothing is misread. `assetClass` is what the ISSUING
 * DOCUMENT called it (§5), and four documents called one kind of instrument
 * three different things.
 *
 * SO THE FIX IS ON THE BUCKET, NOT ON `assetClass`. The archive must go on
 * describing the statements — `assertNormalized` still rejects a document that
 * says otherwise, and `glowData.ts` still regenerates byte-identically — while
 * the CATEGORY AXIS answers the question a reader actually asks of it: how much
 * of this book is cash? This is the same seam `MANDATE_BUCKET` already uses,
 * where an account's engagement overrides the class of every row in it.
 *
 * WHAT IT WAS COSTING, AND IT IS NOT A LABEL. On the deduped current-holdings
 * set the Cash row read **₹0.0000 Cr** — every real rupee of cash was either
 * inside a mandate (correctly, see below) or filed under Mutual Fund and ETF.
 * The family were being shown a book with no cash in it while holding
 * ₹14.07 Cr of liquid funds and liquid ETFs. After this: Mutual Fund
 * ₹99.90 → ₹87.01 Cr, ETF ₹24.56 → ₹23.38 Cr, Cash ₹0 → ₹14.07 Cr, and the
 * footer does not move by a rupee — which is the check that says this is a
 * regrouping and not a re-measurement.
 *
 * ── A COMMITTED LIST, CITED PER ENTRY, AND DELIBERATELY NOT A NAME MATCHER ──
 *
 * Every entry names the row in the family's own consolidated review (30 June
 * 2026) that files it under Cash — the same standing `familyTaxonomy.ts` gives
 * its `reviewProduct`, and the same three-witness workbook. A pattern over
 * names is what this book refuses everywhere else and for a measured reason:
 * "Motilal Oswal Active Momentum Fund" matched "Motilal Oswal Founders Fund II"
 * on a shared HOUSE, and a section heading looks equally authoritative whichever
 * rows sit under it.
 *
 * ── ARBITRAGE IS CASH, EVERYWHERE, AND THE FAMILY HAS NOW SAID SO TWICE ────
 *
 *   "Wherever we have cash as asset class or category — arbitrage funds or
 *    holdings into that cash as well, because arbitrage funds are nothing but
 *    basically cash. Implement this everywhere on the dashboard. Whenever,
 *    wherever we have cash as a line item, we need to show arbitrage funds
 *    inside it. Arbitrage funds need not be classified into any other category
 *    except for cash."  (23 Sep 2026)
 *
 * This block used to record arbitrage as "in the rule and not yet in the book":
 * the family named it beside liquid, their review carries four arbitrage funds,
 * and no POSITION carried one, so this map had no arbitrage entry and the
 * screen showed none. The second half was true of the positions and it was not
 * the whole truth. Three arbitrage funds ARE held — Motilal Oswal, Kotak and
 * Bandhan, on Ajay's main demat 1201090012539150 — and the only document that
 * says so is that account's TRANSACTION statement, which prints closing units
 * and no rate. The book carries them as quantities (`BOOK_SHARE_MOVEMENTS`) and
 * the dashboard now values them at AMFI's published NAV — `fundNavs.ts`, where
 * the reasoning and the gates live. They are keyed below on the depository's
 * own securityKey, because that is the key those holdings carry.
 *
 * ── HOW EACH ARBITRAGE ENTRY IS KNOWN TO BE ONE — BY IDENTIFIER, NOT BY NAME ─
 *
 * AMFI files every scheme under SEBI's own category, and `build-fund-navs`
 * records it against the ISIN. Each entry below is `Hybrid Scheme - Arbitrage
 * Fund` in that file; `familyTaxonomy.test.ts` asserts it, and asserts the
 * converse too — any scheme the dashboard carries that AMFI files as a liquid or
 * arbitrage fund must be in this map, or the suite fails and names it. That is
 * a stronger net than the name pattern below, which cannot see a depository's
 * clipping of a name.
 *
 * ── AND IT OVERRULES THE FAMILY'S OWN WORKBOOK, ON PURPOSE ─────────────────
 *
 * Their review lists its arbitrage funds on the DEBT sheet, and codes every one
 * basket `Liquid`. "Need not be classified into any other category except for
 * cash" is the family overruling their own sheet, on every axis — category,
 * their own asset class, and the basket axis's cash, which is Liquidity. That is
 * theirs to do, and `familyTaxonomy.ts` files it as their RULE rather than as
 * the review, so the page can say which.
 *
 * The detector below still REPORTS and never DECIDES — check (c)'s "flagged,
 * never deduped", one axis over — because a rule that moved money on the
 * strength of a name is the failure the committed list exists to refuse.
 */
export const CASH_EQUIVALENT_KEYS: Readonly<Record<string, string>> = {
  "absl-liqf-d-growth": "Aditya Birla SL Liquid Fund-Direct (G) — Cash sheet",
  "icici-liqf-d-growth": "ICICI Pru Liquid Fund-Direct(G) — Cash sheet",
  "hdfc-liquid-fund-direct-plan-growth-option": "HDFC Liquid Fund -Direct(G) — Cash sheet",
  "nip-etnf1d-rtliqbees": "Nippon India ETF Nifty 1D Rate Liquid Bees-IDCW — Cash sheet",
  /**
   * Already `Cash` by its own PMS statement's section heading, and listed
   * anyway. It reaches this map only inside a mandate, where the mandate wins
   * (below) and this entry never fires — but a set called "the cash
   * equivalents in this book" that omitted a liquid fund BECAUSE one document
   * happened to type it correctly is a set that cannot be checked against the
   * review, and the first drop reporting it from a depository instead would
   * find it missing.
   */
  "axis-liquid-fund-direct-plan-growth-option": "Axis Liquid Fund - Direct Plan - Growth Option — Cash sheet",
  /**
   * THE ARBITRAGE FUNDS — the family's instruction of 23 Sep 2026, each one an
   * `Arbitrage Fund` in AMFI's own SEBI categorisation against its ISIN.
   * Motilal Oswal's is the holding their 30 June review carries (Debt tab,
   * Liquid basket), and its own transaction rows record the same 16,308,407.445
   * units the depository credited on 21 May. The review's Kotak line is that
   * scheme's REGULAR plan, 642,940 units bought in May 2025 — a different
   * holding from these Direct-plan units, which the depository credited on
   * 3 July 2026 with Bandhan's, after the review was drawn.
   */
  "motilal-oswal-arbitrage-fund-direct-plan-growth":
    "Motilal Oswal Arbitrage Fund - Direct Growth (INF247L01ED1) — AMFI: Hybrid Scheme - Arbitrage Fund; the review's Debt tab, overruled by the family's instruction",
  "bandhan-amc-ltd-bandhan-mf-bandhan-arbitrage-fund-direct-pl-growth":
    "Bandhan Arbitrage Fund - Direct Growth (INF194K01Y60) — AMFI: Hybrid Scheme - Arbitrage Fund; the family's instruction",
  "bandhan-amc-ltd-bandhan-mf-bandhan-cash-fund-direct-pl-growth":
    "Bandhan folio 8652064, 26 Oct 2026 — Liquid Fund (INF194K01I60), redeemed to nil; the family's cash-equivalent rule",
  "bandhan-amc-ltd-bandhan-mf-bandhan-overnight-fund-direct-growth":
    "Bandhan folio 8652064, 26 Oct 2026 — Overnight Fund (INF194KB1447), redeemed to nil; the family's cash-equivalent rule",
  /**
   * DSP folios 5799104 (Ajay) and 5827311 (Ankita), redeemed to nil (Stage 10qj):
   * a Liquid Fund and an Overnight Fund — cash-equivalent categories in AMFI's own
   * classification, like Bandhan's above; listed so the family's cash-equivalent
   * rule covers them wherever their redeemed history is shown.
   */
  "dsp-liquid-fund-direct-plan-idcw-daily-reinvest-idcw":
    "DSP folios 5799104/5827311 — Liquid Fund, redeemed to nil (Stage 10qj); the family's cash-equivalent rule",
  "dsp-overnight-fund-dir-growth":
    "DSP folios 5799104/5827311 — Overnight Fund, redeemed to nil (Stage 10qj); the family's cash-equivalent rule",
  /**
   * Ankita's ICICI Prudential folio 14320536 (Stage 10ep — first read in the
   * October delivery): both arbitrage schemes are redeemed to a printed 0.000
   * units, so they hold nothing today; listed so the family's arbitrage-is-cash
   * rule covers them wherever their history is shown.
   */
  "icici-prudential-arbitrage-fund-direct-plan-growth":
    "ICICI Prudential Arbitrage Fund - Direct Plan - Growth — named an Arbitrage Fund on its own statement; the family's instruction of 23 Sep 2026",
  "icici-prudential-arbitrage-fund-direct-plan-idcw-idcw-reinvestment":
    "ICICI Prudential Arbitrage Fund - Direct Plan - IDCW (reinvestment) — named an Arbitrage Fund on its own statement; the family's instruction of 23 Sep 2026",
  /**
   * THE BHARAT JAISINGHANI FAMILY TRUST'S DEMAT (Stage 10db). Its holding
   * statement spells two of its three funds the depository's clipped way, and
   * the third, ICICI Pru Liquid, shares `icici-liqf-d-growth` with the other
   * demats and is listed above.
   *
   * Invesco's units are the 1,092,470.994 the family's 30 June review carries
   * under the trust on its Debt tab, Liquid basket (Debt row 4; "Transactions
   * since inception", rows 148–149).
   *
   * THE KOTAK KEY IS NOW BOTH ACCOUNTS'. Ajay's Kotak line on demat 12539150
   * comes from a transaction statement, and a depository window takes the key
   * the book already carries for its ISIN (Stage 10cc). Before this stage
   * nothing else carried INF174K01LC6, so his line kept the statement's own
   * long spelling. The trust's holding statement carries the same ISIN as
   * `KOTAK ARBFD DP GROW`, so both lines are one scheme under one key. The
   * trust's units were credited on 2 Jul 2026, after the review was drawn,
   * which is why the review does not carry them.
   */
  "inves-arbf-d-grow":
    "Invesco India Arbitrage Fund - Direct Growth (INF205K01KR8) — AMFI: Hybrid Scheme - Arbitrage Fund; the review's Debt tab, overruled by the family's instruction",
  "kotak-arbfd-dp-grow":
    "Kotak Arbitrage Fund - Direct Growth (INF174K01LC6) — Ajay's demat 12539150 and the trust's demat 32387399 — AMFI: Hybrid Scheme - Arbitrage Fund; the family's instruction",
  "hdfc-arbitrage-fund-direct-plan-growth-option": "HDFC folio statements — Arbitrage Fund; the family's cash-equivalent rule",
  "hdfc-arbitrage-fund-direct-plan-monthly-idcw-payout-option": "HDFC folio statements — Arbitrage Fund; the family's cash-equivalent rule",
  "hdfc-liquid-fund-direct-plan-idcw-daily-reinvest": "HDFC folio statements — Liquid Fund; the family's cash-equivalent rule",
  "hdfc-overnight-fund-direct-plan-growth-option": "HDFC folio statements — Overnight Fund; the family's cash-equivalent rule",
  "invesco-india-arbitrage-fund-direct-plan-growth-af-d1": "Invesco September folio statements (INF205K01KR8) — Arbitrage Fund; the family's cash-equivalent rule",
  "invesco-india-arbitrage-fund-regular-plan-growth-af-gp": "Invesco September folio statement (INF205K01122) — Arbitrage Fund; the family's cash-equivalent rule",
  "motilal-oswal-liquid-fund-direct-plan-growth": "Motilal folio statement (INF247L01734) — Liquid Fund; the family's cash-equivalent rule",
  /**
   * HOPE INDIA TRUST'S FOLIOS (Stage 10fj) — in the book as its own entity since
   * the family's decision of 21 Oct 2026 (shared/owners.mjs). Every scheme it
   * holds is a liquid fund by the name its own statement prints; two Kotak
   * schemes on the same folio are the same fund's Direct and Regular plans.
   */
  "aditya-birla-sun-life-liquid-fund-daily-idcw-direct-plan":
    "ABSL folio 1019265797, CAMS listing of 6 Oct 2026 — \"Aditya Birla Sun Life Liquid Fund - Daily IDCW-Direct Plan\"; the family's cash-equivalent rule",
  "absl-liquid-fund-direct-growth":
    "ABSL folio 1038104611 — \"Aditya Birla Sun Life Liquid Fund - Growth-Direct Plan\" (portfolio summary: ABSL Liquid Fund - Direct-Growth); the family's cash-equivalent rule",
  "kotak-arbitrage-fund-growth-regular-plan":
    "Kotak folios of 2 Nov 2026 (INF174K01302) — Arbitrage Fund, Regular Plan, redeemed to nil; the family's instruction",
  "kotak-overnight-fund-direct-growth":
    "Kotak folio of 2 Nov 2026 (INF174KA1BF9) — Overnight Fund; the family's cash-equivalent rule",
  "kotak-liquid-fund-direct-plan-daily-idcw":
    "Kotak folio 4295974 (INF174K01NH1) — Kotak Liquid Fund Direct Plan Daily IDCW; the family's cash-equivalent rule",
  "kotak-liquid-fund-regular-plan-daily-idcw":
    "Kotak folio 4295974 (INF174K01NL3) — Kotak Liquid Fund Regular Plan Daily IDCW, redeemed to nil; the family's cash-equivalent rule",
  "mirae-asset-liquid-fund-formerly-mirae-asset-cash-management-fund-direct-plan-mirae-asset-liquid-fund-formerly-mirae-asset-cash-management-fund-direct-plan-growth":
    "Mirae folio 70413280453 (INF769K01CM1) — Mirae Asset Liquid Fund (formerly Cash Management Fund) - Direct Growth; the family's cash-equivalent rule",
};

/**
 * Is this holding one of the family's cash equivalents?
 *
 * Keyed on `securityKey` — this book's identity for a security (§1) — so it
 * holds wherever the holding is reported rather than only where it is reported
 * today, which is the same reason `RINGFENCED_SECURITY_KEYS` is keyed that way.
 */
export const isCashEquivalent = (p: { securityKey?: string }) =>
  p.securityKey != null && Object.prototype.hasOwnProperty.call(CASH_EQUIVALENT_KEYS, p.securityKey);

/**
 * THE CLASS A READER IS SHOWN FOR A HOLDING.
 *
 * `assetClass` stays what the ISSUING DOCUMENT called the instrument — §5, and
 * the archive goes on describing the statements. This is the class a PAGE
 * prints wherever a holding's class is a line a reader reads: every cash
 * equivalent is `Cash`, never the wrapper its statement typed it as. One place,
 * because "arbitrage need not be classified into any other category except for
 * cash" is a claim about every surface at once, and a second copy of it on one
 * page is how one page ends up disagreeing with the rest.
 *
 * It is for DISPLAY and for grouping what a page shows. What a holding IS for
 * logic — whether it is a fund with a disclosure to look through, which side of
 * the listed/private split it sits on — still reads `assetClass`.
 */
export const readerClassOf = (p: { assetClass: string; securityKey?: string }): string =>
  isCashEquivalent(p) ? "Cash" : p.assetClass;

/**
 * WHAT THE MAP DOES NOT NAME, SO THE NEXT DROP CANNOT LAND SILENTLY.
 *
 * Returns the holdings whose printed name reads as a cash equivalent and which
 * `CASH_EQUIVALENT_KEYS` does not carry. It is a LEAD, never a verdict, and
 * nothing on screen and no total reads it: its one caller is the suite, which
 * fails and names the offenders so a human commits them with a citation.
 *
 * The pattern is anchored on whole words on purpose. `liquid` unanchored also
 * matches nothing dangerous here, but `arb` would match "Arbor", and this book
 * has already measured what a loose name rule does to it.
 */
const CASH_EQUIVALENT_HINT = /\b(liquid|liqf|liqbees|arbitrage|overnight|money\s*market)\b/i;

export function cashEquivalentCandidates<T extends { securityKey: string; security: string }>(
  positions: readonly T[],
): T[] {
  return positions.filter((p) => !isCashEquivalent(p)
    && (CASH_EQUIVALENT_HINT.test(p.security) || CASH_EQUIVALENT_HINT.test(p.securityKey)));
}

/**
 * Which bucket a holding belongs to on a HOLDINGS TABLE.
 *
 * Keys are strings, and every class that is not touched passes through as its
 * own `assetClass`, so a caller can keep grouping on one key and still get AIF,
 * Mutual Fund, ETF, Cash and Unlisted exactly where they were.
 *
 * `engagement` comes from the ACCOUNT (`engagementOf`), never from the position:
 * how a holding is run is a fact about the account that holds it, and reading it
 * off the position is what would let two rows of one mandate land in two
 * buckets.
 */
/**
 * WHERE A RECORD GOES WHEN ITS OWN DOCUMENT NEVER SAID WHAT THE INSTRUMENT IS.
 *
 * Unreachable from a HOLDING — `Position.assetClass` is required and the ingest
 * refuses a document that does not state one. It exists because a DATED TRADE
 * is filed on this same axis and its class is what the STATEMENT printed, which
 * is sometimes nothing (`txnAxis.ts` measures it). Its own section with its own
 * reason on screen, never folded into a real one.
 */
export const UNSTATED_BUCKET = "Not classified by the statement";

export function holdingBucket(p: { assetClass: string | null; securityKey?: string; valuedAtCost?: boolean }, engagement: string | null | undefined): string {
  const route = holdingRoute(engagement);
  // A mandate takes its whole account — the shares AND the cash sleeve beside
  // them — because that is what the manager runs and what the statement totals.
  if (route === "mandate") return MANDATE_BUCKET;
  /**
   * CASH AFTER THE MANDATE, AND THE ORDER IS THE WHOLE OF IT.
   *
   * Both of this book's Axis Liquid rows sit INSIDE a Green Lantern mandate,
   * and a mandate is worth what its own statement says it is worth. Lifting its
   * liquid sleeve into Cash would leave that row unable to tie to the document
   * it came from — which is the check that keeps the mandate bucket honest, and
   * the identical reason the ordinary cash sleeve is not lifted either.
   */
  if (isCashEquivalent(p)) return "Cash";
  // Real estate before at cost: the family files these by what they ARE, and
  // the section still carries no gain; see `REAL_ESTATE_KEYS`.
  if (isRealEstateHolding(p)) return REAL_ESTATE_BUCKET;
  // A review line held at cost has no measured gain; see `AT_COST_BUCKET`.
  if (isValuedAtCost(p)) return AT_COST_BUCKET;
  /**
   * AN UNREADABLE ENGAGEMENT DOES NOT BECOME "DIRECT".
   *
   * `Account.engagement` is `unknown` where no statement states how the account
   * is run, and it is never defaulted (§5). Falling through to Direct Equity
   * here would restore the exact bug being fixed, one rung down: a share nobody
   * can show the family picked, filed under the heading that says they did. No
   * account in this drop is in that state, which is precisely why it has to be
   * written now — the first one that arrives would otherwise land silently in
   * the wrong bucket.
   */
  if (p.assetClass === "Equity") return route === "own" ? DIRECT_EQUITY_BUCKET : UNROUTED_EQUITY_BUCKET;
  // A CLASS NOBODY STATED IS NOT A BUCKET. Only reachable for a dated record —
  // see `UNSTATED_BUCKET` — and it is named rather than guessed at, because the
  // alternative here is a section heading spelled `null`.
  return p.assetClass ?? UNSTATED_BUCKET;
}

/**
 * ── WHEN A RETURN ON COST MAY BE PRINTED BESIDE THE VALUE IT IS STRUCK OVER ──
 *
 * `sumOrNull` skips a holding whose statement reports no cost rather than
 * entering it as zero, which is right — and it leaves Invested covering a
 * NARROWER SET of holdings than Market value in the same row. A return divides
 * one by the other, so where the two sets differ materially the printed figure
 * describes neither column beside it: Direct Equity reports a cost on 9 of its
 * 37 holdings, and a return on cost read −18.9% in a row printing ₹1.22 Cr
 * invested against ₹94.9 Cr current. Every figure was right on its own terms.
 *
 * So a return is struck only where the costed holdings account for essentially
 * the whole set, to half a percent of its market value. Measured on this book
 * that keeps AIF (₹98,742 uncovered of ₹352.3 Cr) and the PMS mandates (fully
 * costed), and refuses Direct Equity, Mutual Fund and ETF.
 *
 * IT LIVES HERE BECAUSE TWO SCREENS ASK IT OF THE SAME BUCKETS. Morning CIO's
 * allocation table and the Portfolio Monitor's per-category totals row both
 * print a return per bucket, and a test copied into each is two chances for one
 * screen to show a figure the other refuses for the same category — this book's
 * most expensive recurring bug, and the reason `holdingBucket` itself is a
 * single function rather than a per-page reflex.
 */
const COST_COVERAGE_TOLERANCE = 0.005;   // not exported: nothing outside reads it, and an uncalled export is the dead-builder failure this book keeps naming
/**
 * `mv` is the set's whole market value; `uncostedMV` the part of it whose
 * holdings report no cost. An empty set never licenses a return.
 */
export const costCoversSet = (mv: number, uncostedMV: number) =>
  mv > 0 && uncostedMV <= mv * COST_COVERAGE_TOLERANCE;

type GainInput = { costBasis: number | null; costUnavailable?: boolean; valuedAtCost?: boolean };
/**
 * A HOLDING A GAIN CAN BE STRUCK ON: a usable cost AND a valuation of its own.
 * A depository row fails the first — it reports no cost — and a review line
 * held at cost fails the second, because its value IS its cost (Stage 10dh).
 * Every return set reads this one test, so no page strikes a return over a line
 * the page beside it refuses.
 */
export const strikesGain = (p: GainInput): boolean =>
  typeof p.costBasis === "number" && Number.isFinite(p.costBasis) && !p.costUnavailable && !isValuedAtCost(p);

/**
 * The market value in a set that no gain can be struck on — holdings that
 * report no cost, and lines held at cost. It is `costCoversSet`'s second
 * argument wherever a caller holds the rows themselves.
 */
export const unstruckValue = (set: readonly (GainInput & { marketValue: number })[]): number =>
  set.reduce((s, p) => (strikesGain(p) ? s : s + p.marketValue), 0);

/** The screen label for a bucket. Class keys fall through to `assetClassLabel`. */
export const bucketLabel = (key: string) => (key === MANDATE_BUCKET ? MANDATE_BUCKET : assetClassLabel(key));

/**
 * DIRECT EQUITY, MEANING WHAT THE WORDS SAY: a share the family bought itself.
 *
 * `isCompanyShare` is deliberately NOT this and deliberately stays. The two
 * answer different questions and both are asked in this app:
 *
 *   isCompanyShare  — "is this a share in a company?"  A PMS-held share is, and
 *                     it has a GICS sector, a market cap, an NSE symbol and a
 *                     concall exactly like any other. Sector Composition,
 *                     Exposure & IPS, Compare and the market-cap bands must keep
 *                     using it: narrowing THOSE to own-held shares would throw
 *                     away ₹127.12 Cr of real sector exposure and leave a sector
 *                     table built from depository rows that carry no sector at
 *                     all. A look-through into a mandate is a gain for exposure
 *                     analysis, not something to undo.
 *   isDirectEquity  — "did the family choose this?"  That is the holdings-table
 *                     question, and the one the family has now asked three times.
 */
export const isDirectEquity = (p: { assetClass: string }, engagement: string | null | undefined) =>
  p.assetClass === "Equity" && holdingRoute(engagement) === "own";

/** Held under a discretionary mandate — the set that rolls up into its manager. */
export const isMandateHeld = (engagement: string | null | undefined) =>
  holdingRoute(engagement) === "mandate";

/**
 * WHAT TO CALL A MANDATE ON SCREEN — and why it needs a helper at all.
 *
 * A mandate's own name is `Account.strategy`, which the statements print
 * ("CARNELIAN BESPOKE PORTFOLIO", "Aristos Equity Portfolio"). Four of this
 * book's ten mandates SHARE that name with another one, because the same
 * strategy is run for two family members: Goldstandard's Aristos for Ankita and
 * Ajay, SVAN's Velocity for Ajay and Bharat, Green Lantern's GLC Growth Fund
 * for Ankita and Ajay, V.E.C Assago's Small and Mid-Cap Growth for both. Listed
 * on strategy alone that is four pairs of rows that look like duplicates of each
 * other, and a reader who sees "Aristos Equity Portfolio" twice with two
 * different values has no way to tell which is whose.
 *
 * So the OWNER is part of the name wherever mandates are listed together, and it
 * is derived here rather than re-typed per surface. An account with no strategy
 * printed falls back to its provider — the manager is at least a fact the
 * statement states.
 */
export function mandateLabel(a: Account | undefined): string {
  if (!a) return "Mandate not in the account registry";
  return a.strategy || a.provider || "Mandate not named on its statement";
}

/** The same name, qualified by whose money it runs — for lists of mandates. */
export function mandateLabelWithOwner(a: Account | undefined, owner: string): string {
  const base = mandateLabel(a);
  return owner ? `${base} · ${owner}` : base;
}

/** One asset class's contribution, for naming what a narrowed view left out. */
export type ClassSlice = { key: string; mv: number; count: number };

/**
 * The classes a narrowed view does NOT cover, largest first.
 *
 * A page that answers a company question over company shares alone is answering
 * a narrower question than its heading implies, and the standing rule is that
 * the remainder is NAMED with its value rather than quietly dropped. Every
 * caller of `isCompanyShare` pairs it with this.
 */
export function excludedClasses(positions: Position[], keep: (p: Position) => boolean): ClassSlice[] {
  const m = new Map<string, { mv: number; count: number }>();
  for (const p of positions) {
    if (keep(p)) continue;
    // THE READER'S CLASS, so a liquid or arbitrage fund left out of a company
    // view is named under Cash — the one category the family allows it.
    const k = readerClassOf(p);
    const e = m.get(k) ?? { mv: 0, count: 0 };
    e.mv += p.marketValue; e.count += 1;
    m.set(k, e);
  }
  return [...m.entries()].map(([key, v]) => ({ key, ...v })).sort((a, b) => b.mv - a.mv);
}

/**
 * A position whose statement reported a usable cost basis.
 *
 * Return analysis, contribution decomposition and the winners/losers split are
 * all questions about a gain, and a gain needs a cost. A depository holding
 * statement reports a value and no cost, so those positions cannot answer and
 * must be EXCLUDED — not defaulted to zero, which would report the whole value
 * as profit at an infinite return.
 *
 * Excluding them silently is the other half of the mistake: `unpriced()` counts
 * what was left out so a page can say "N of M positions, the rest report no cost
 * basis" instead of quietly answering a narrower question than the heading asks.
 */
export type PricedPosition = Position & { costBasis: number; unrealizedPnL: number; returnPct: number };

export const isPriced = (p: Position): p is PricedPosition =>
  !p.costUnavailable
  && typeof p.costBasis === "number" && Number.isFinite(p.costBasis) && p.costBasis > 0
  && typeof p.unrealizedPnL === "number" && Number.isFinite(p.unrealizedPnL)
  && typeof p.returnPct === "number" && Number.isFinite(p.returnPct);

/** Costed FIFO inputs include known-cost holdings whose proceeds are unverified. */
export const isCostedForFifo = (p: Position): p is Position & { costBasis: number; unrealizedPnL: number } =>
  !p.costUnavailable && typeof p.costBasis === "number" && Number.isFinite(p.costBasis) && p.costBasis > 0
  && typeof p.unrealizedPnL === "number" && Number.isFinite(p.unrealizedPnL);

/** The positions a cost-based figure cannot cover, for naming them on screen. */
export const unpriced = (positions: Position[]) => positions.filter((p) => !isPriced(p));

export type Bucket = {
  key: string; mv: number; cost: number | null; pnl: number | null;
  count: number; returnPct: number | null; weight: number;
  /** How many of `count` positions reported no cost — the rest of the bucket is still real. */
  withoutCost: number;
  /** FIFO: the realised gain on units already sold and the dividends paid (Stage 10fb), over the costed holdings. */
  realised: number;
  /** FIFO: the capital behind `returnPct` — cost of units held plus cost of units sold. */
  deployed: number | null;
};

/**
 * Group positions and total them.
 *
 * COST AND P&L MAY BE ABSENT and are summed with `sumOrNull`, because a
 * depository holding statement reports a value and no cost. Adding those in as
 * zero would inflate the bucket's return by treating free shares as profit; the
 * bucket's cost stays null when NO position in it reported one, and
 * `withoutCost` names how many were skipped when some did — the "shown for those
 * and the rest are named" rule, at bucket level.
 *
 * Market value is not nullable and is summed plainly: every holdings statement
 * in this book prints one.
 */
export function bucketBy(positions: Position[], keyFn: (p: Position) => string): Bucket[] {
  const m = new Map<string, {
    mv: number; costs: (number | null)[]; pnls: (number | null)[]; count: number; withoutCost: number;
    realised: number; deployed: (number | null)[]; unstruckMV: number; unverifiedReturn: boolean;
  }>();
  for (const p of positions) {
    const k = keyFn(p);
    const c = m.get(k) ?? { mv: 0, costs: [], pnls: [], count: 0, withoutCost: 0, realised: 0, deployed: [], unstruckMV: 0, unverifiedReturn: false };
    c.mv += p.marketValue;
    if (!strikesGain(p)) c.unstruckMV += p.marketValue;
    c.costs.push(p.costBasis);
    c.pnls.push(p.unrealizedPnL);
    c.count += 1;
    if (p.costBasis === null || p.costBasis === undefined) c.withoutCost += 1;
    // FIFO: the realised gain on units already sold, and what they cost. A
    // holding with no cost contributes neither — it is not in the denominator
    // either, so leaving its realised out keeps the two on one set. A line HELD
    // AT COST (Stage 10dh) is in the cost and in no gain, so it stays out of
    // the capital deployed too: in it, it would blend a 0% nobody measured.
    if (p.hprUnavailableReason) c.unverifiedReturn = true;
    if (strikesGain(p)) {
      if (typeof p.realizedPnL === "number" && Number.isFinite(p.realizedPnL)) c.realised += p.realizedPnL;
      // …and the dividends it paid, which are what it earned too (Stage 10fb).
      if (typeof p.dividendReceived === "number" && Number.isFinite(p.dividendReceived)) c.realised += p.dividendReceived;
      c.deployed.push((p.costBasis as number) + (typeof p.costOfUnitsSold === "number" && Number.isFinite(p.costOfUnitsSold) ? p.costOfUnitsSold : 0));
    }
    m.set(k, c);
  }
  const total = [...m.values()].reduce((s, v) => s + v.mv, 0);
  return [...m.entries()]
    .map(([key, v]) => {
      const cost = sumOrNull(v.costs);
      const pnl = sumOrNull(v.pnls);
      const deployed = sumOrNull(v.deployed);
      return {
        key,
        mv: v.mv,
        cost,
        pnl,
        count: v.count,
        withoutCost: v.withoutCost,
        realised: v.realised,
        deployed,
        // FIFO's one return, summed before it is divided: (unrealised +
        // realised + dividends) ÷ (cost held + cost sold). Null when either side is absent
        // — not 0, which reads as "this bucket broke even". A caller that can
        // see WHOLE mandates strikes them on their capital instead
        // (`src/lib/fifo.ts`); this roll-up has no account registry to do so.
        //
        // AND ONLY WHERE COST COVERS THE BUCKET (Stage 10fz) — `costCoversSet`,
        // the gate `fifoTotals` applies: a bucket whose value is mostly
        // depository rows (no cost) or review lines held at cost would print a
        // return over a sliver of it under the whole bucket's name.
        returnPct: !v.unverifiedReturn && deployed !== null && pnl !== null && deployed > 0
          && (costCoversSet(v.mv, v.unstruckMV) || (v.mv === 0 && v.unstruckMV === 0))
          ? ((pnl + v.realised) / deployed) * 100 : null,
        weight: total > 0 ? v.mv / total : 0,
      };
    })
    .sort((a, b) => b.mv - a.mv);
}

/** By owning entity — resolved through the account registry, never from the account string. */
export const byEntity = (p: Position[], accounts: Account[]) => {
  const idx = accountIndex(accounts);
  return bucketBy(p, (x) => ownerOf(idx, x));
};

/** By custodian / manager — the provider on the account, or "Direct / In-house". */
export const byCustodian = (p: Position[], accounts: Account[]) => {
  const idx = accountIndex(accounts);
  return bucketBy(p, (x) => custodyLabelOf(idx, x));
};

export const bySector = (p: Position[]) => bucketBy(p, (x) => x.sector);
export const byAssetClass = (p: Position[]) => bucketBy(p, (x) => x.assetClass);

/** By security — the book's join key, so names with no ISIN consolidate correctly. */
export const bySecurity = (p: Position[]) => bucketBy(p, (x) => x.securityKey);

// Concentration: top-N positions by weight.
export function topByValue(p: Position[], n: number): Position[] {
  return [...p].sort((a, b) => b.marketValue - a.marketValue).slice(0, n);
}

// Indian financial year (1 Apr – 31 Mar).
export function fyStartYear(d: Date): number {
  const y = d.getFullYear();
  return d.getMonth() >= 3 ? y : y - 1;
}
export function fyLabel(startYear: number): string {
  return `FY${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`;
}

// Fund rollups (Pre-IPO / PE / Debt).
export function fundTotals(funds: FundInvestment[]) {
  const committed = sum(funds.map((f) => f.committed));
  const drawn = sum(funds.map((f) => f.drawn));
  const distributed = sum(funds.map((f) => f.distributed));
  const currentValue = sum(funds.map((f) => f.currentValue));
  return {
    committed, drawn, distributed, currentValue,
    unfunded: Math.max(committed - drawn, 0),
    tvpi: drawn > 0 ? (distributed + currentValue) / drawn : null,
    dpi: drawn > 0 ? distributed / drawn : null,
  };
}

export function startupTotals(s: StartupInvestment[]) {
  const invested = sum(s.map((x) => x.invested));
  const fairValue = sum(s.map((x) => x.fairValue));
  return { invested, fairValue, moic: invested > 0 ? fairValue / invested : null, count: s.length };
}

// ── ABSOLUTE vs ANNUALISED (CAGR) RETURN ON A HOLDING ───────────────────────
//
// "There should be a toggle between absolute and CAGR return… more than one
// year it'll be CAGR, less than one year I'd rather see absolute."
//
// THE GUARD IS THE FEATURE. An annualised rate is a claim about a YEAR, and
// compounding a short window onto one is how this book once put +99.0% on the
// Morning CIO strip over a 132-day window (Stage 10g(ii)) — every step of which
// reproduced, and all of which was a lie about a year. The same failure is
// already sitting in the archive: `positionIrrPct`, which the PMS statements
// publish per position, reaches **+47,695%** on this book and reads 193.9% for
// a holding whose return on cost is 56.5%. It is the provider annualising a
// few months. So it is NOT a CAGR source here and this never reads it.
//
// The window can only come from `Position.heldSince` — the oldest unit still
// held — which `build-book` emits only where the lot register accounts for the
// units held exactly. That is a handful of positions; on every other one the
// honest answer is that nobody reported when the holding was bought.

/** India's long-term threshold, and the shortest window that may be annualised. */
export const YEAR_DAYS = 365;

/**
 * ── UNDER A YEAR, A RETURN IS ABSOLUTE; ONLY DEBT IS ANNUALISED (Stage 10hk) ──
 *
 *   *"Never annualise equity returns for periods under one year — Karur Vysya
 *   Bank showed ~54%, which looked annualised over a holding of under a year.
 *   … whatever investments are being held for less than a year need to show
 *   only absolute return, even if we have selected XIRR or CAGR return …
 *   debt investments are to be annualized."* — the family, 22 Oct 2026.
 *
 * So a holding, account or period under 365 days shows its ABSOLUTE return on
 * every measure, tagged as absolute, and a CAGR or XIRR picked for it shows that
 * figure rather than a rate per year or a dash. A year or more may be stated per
 * year. Debt is the one exception: a debt return may be annualised at any
 * length. Every return surface asks this one question.
 */
export const mayAnnualise = (days: number | null | undefined, debt: boolean): boolean =>
  debt || (days != null && days >= YEAR_DAYS);

export type ReturnMode = "absolute" | "cagr";

export type HoldingReturn =
  /** Return on cost over the whole holding, un-annualised. */
  | { kind: "absolute"; pct: number; heldDays: number | null }
  /** Annualised — licensed only by a measured window of at least a year. */
  | { kind: "cagr"; pct: number; heldDays: number; since: string }
  /** No figure, and the reason a reader needs in order to act on it. */
  | { kind: "absent"; reason: string };

export const daysBetween = (fromISO: string, toISO: string) =>
  Math.round((Date.parse(toISO) - Date.parse(fromISO)) / 86_400_000);

/**
 * THE DATE A POSITION'S VALUE IS STRUCK AT — which is where any window that
 * annualises or dates its return must end.
 *
 * It used to be `portfolio.asOf`, the book's NEWEST statement date. On this
 * book that is 29 Aug 2026, the date of two quantity-only trust demats that
 * value nothing, so every return was annualised over days nobody measured:
 * Crompton's LKP holding, marked on its 31 Mar statement, read CAGR −19.65%
 * over 543 days where its own window is 392 days and −26.14%; a Buoyant
 * contribution held 364 days to its 31 Jul valuation was annualised instead of
 * shown as the holding-period return it is. The value behind a return is struck
 * on ONE date — a live quote today, a published NAV on AMFI's date, a
 * statement mark on its statement's date — and the window ends there.
 *
 * A STATEMENT MARK IS STRUCK ON THE DAY IT PRICES, which need not be the day
 * its balances are drawn: ICICI's NSDL statement counts shares at 31 Mar 2026
 * and values them "Prices as on 30-Mar-2026", and Helios's folio at 7 Aug
 * prices at the 6 Aug NAV. `Position.priceAsOf` carries that date where the
 * statement prints one, and is never inferred from the as-of; where it is
 * absent the statement's own date stands (VD-17).
 *
 * `nowMs` is passed in, never read here, so a page and its suite agree.
 */
export function valueDateOf(
  p: { live?: boolean; navPriced?: boolean; navDate?: string; quoteAgeS?: number | null; priceAsOf?: string | null },
  statementAsOf: string | null | undefined,
  nowMs: number,
): string | null {
  if (p.live) {
    // The quote's own moment — now less its age — on the EXCHANGE's calendar
    // (IST, UTC+5:30), never the server's UTC one: at 03:00 IST the UTC date
    // is still yesterday.
    const at = nowMs - Math.max(0, p.quoteAgeS ?? 0) * 1000;
    return new Date(at + 19_800_000).toISOString().slice(0, 10);
  }
  if (p.navPriced && p.navDate) return p.navDate;
  return p.priceAsOf ?? statementAsOf ?? null;
}

/**
 * The ONE date a set of positions is valued at, or `null` where they differ —
 * a row that clubs holdings marked on different dates has no single window to
 * annualise over, and picking any one of the dates would credit the others with
 * days they were not measured across.
 */
export function commonValueDate(dates: readonly (string | null | undefined)[]): string | null {
  const set = new Set(dates);
  if (set.size !== 1) return null;
  const [d] = [...set];
  return d ?? null;
}

/** Where a return's window ends: the row's own value date, else the fallback. */
function windowEnd(p: { valuedAt?: string | null }, asOf: string): string | null {
  return p.valuedAt === undefined ? asOf : p.valuedAt;
}

/** Why a row whose holdings are valued on different dates is not annualised. */
export const MIXED_VALUE_DATES =
  "the holdings behind this row are valued on different dates, so there is no single window to annualise over — "
  + "open the row: each statement line carries its own return";

/**
 * The return to render for one holding, on the mode the reader picked.
 *
 * The window runs from `heldSince` to the date the value was struck —
 * `valuedAt` (see `valueDateOf`); `asOf` is only the fallback for a caller that
 * does not carry one. Never `new Date()` for a statement mark: closing against
 * today on one page and the statement date on another gave the same
 * measurement two values once already (see the XIRR notes in CLAUDE.md).
 *
 * Absolute mode is the column this table has always shown. CAGR mode annualises
 * ONLY where the window is measured and at least a year; under a year it falls
 * back to the ABSOLUTE figure and says so, which is what was asked for; and
 * where the holding's start is unknown it renders absent, because a rate over
 * an unknown window is not a weaker figure, it is not a figure.
 */
export type Holdable = {
  hprUnavailableReason?: string;
  returnPct: number | null;
  heldSince: string | null;
  /**
   * WHEN THE UNITS HELD NOW BEGAN, where the holding's own dated trades prove
   * it held nothing before (`holdingPeriodOf`, Stage 10fw) — what lets a
   * holding opened this year carry its year-to-date return. Unset elsewhere.
   */
  opened?: { nilSince: string; openedOn: string } | null;
  /** The date the value behind `returnPct` is struck at (`valueDateOf`); `null`
   *  where the row's holdings are valued on different dates; omitted where the
   *  caller has no value date and the fallback `asOf` stands. */
  valuedAt?: string | null;
  /**
   * How many distinct dates the units still held were bought on
   * (`Position.purchaseDates`), and what the units already sold cost
   * (`Position.costOfUnitsSold`) — the two facts that say whether `heldSince`
   * is the start of ONE purchase held throughout, which is the only thing a
   * single-start compound rate measures (Stage 10fz; `singlePurchaseGap`).
   */
  purchaseDates?: number;
  costOfUnitsSold?: number | null;
};

/**
 * ── A CAGR IS ONE PURCHASE, HELD THROUGHOUT (Stage 10fz) ────────────────────
 *
 * `heldSince` is the OLDEST unit still held. Compounding the whole holding's
 * return on cost from that date treats every rupee as invested on it — the
 * failure this book already refuses for an ACCOUNT funded over several dated
 * payments (`cap.flows > 1`), and was still committing for a HOLDING bought in
 * lots. V.E.C 128004's Eureka Forbes is three lots — ₹25.02 L on 31 Jul 2025,
 * ₹20.01 L on 15 Jun 2026 and ₹19.97 L on 15 Jul 2026 — and read CAGR −25.50%
 * over 433 days, where its money-weighted rate over the same lots is −46.11%:
 * two thirds of the money had been in for weeks, not fourteen months. Navneet,
 * Greaves Cotton, Shoppers Stop, Amrutanjan and Tejas at V.E.C and Crompton at
 * LKP were the same shape.
 *
 * So a CAGR is struck only where the record PROVES one purchase:
 *   • exactly one purchase date among the units held (`purchaseDates === 1`);
 *   • nothing sold (`costOfUnitsSold` not above zero) — a FIFO return carries
 *     the realised gain on sold units, whose own window is not `heldSince`'s;
 *   • and the count is on file at all — a start date with no count cannot
 *     prove that every unit was bought on it.
 * Otherwise the reason, in the words that are true of THIS row. A clubbed row
 * is one purchase only where every member is, on the same date
 * (`clubbedPurchase`). Applied by `measuredReturn` — the holding's own measure —
 * and not by `holdingReturn`, which is the arithmetic of one dated purchase and
 * is called directly only for a capital tranche, one payment by construction.
 */
export const SEVERAL_PURCHASES =
  "the units held were bought on several dates, so a single-start compound rate would treat every rupee as invested on the oldest one — "
  + "a staggered purchase has a money-weighted rate, not a CAGR, and this book assembles no dated cash-flow record per holding to solve one; "
  + "its Holding Period Return is the total return on cost";
export const UNITS_SOLD_SINCE =
  "some units of this holding have been sold, and its return on cost carries the gain realised on them, over their own dates — "
  + "so it is not the return of one purchase held since the oldest unit still held, and compounding it from that date is not a CAGR; "
  + "its Holding Period Return is the total return on cost";
export const PURCHASES_NOT_COUNTED =
  "the oldest unit's purchase date is on file but the number of purchases behind the units held is not, so nothing proves they were all bought on that date — "
  + "a CAGR is struck only for one purchase held throughout; its Holding Period Return is the total return on cost";

/** Why `heldSince` does NOT start one purchase held throughout — or null where it does. */
export function singlePurchaseGap(p: Pick<Holdable, "heldSince" | "purchaseDates" | "costOfUnitsSold">): string | null {
  if (!p.heldSince) return null;
  if (typeof p.costOfUnitsSold === "number" && p.costOfUnitsSold > 0) return UNITS_SOLD_SINCE;
  if (p.purchaseDates === undefined || p.purchaseDates === null) return PURCHASES_NOT_COUNTED;
  if (p.purchaseDates !== 1) return SEVERAL_PURCHASES;
  return null;
}

/**
 * The purchase facts of a CLUBBED row — one security across several statement
 * lines — for `holdingReturn` / `measuredReturn`. `heldSince` is the oldest
 * start where EVERY line reports one (one missing start makes the row's start
 * unknown, not older); the row is ONE purchase only where every line is one, on
 * the same date; the cost of units sold is summed over the lines that report it.
 */
export function clubbedPurchase(
  ps: readonly Pick<Position, "heldSince" | "purchaseDates" | "costOfUnitsSold">[],
): { heldSince: string | null; purchaseDates?: number; costOfUnitsSold: number | null } {
  const heldSince = ps.length && ps.every((x) => x.heldSince)
    ? ps.reduce((a: string, x) => (x.heldSince! < a ? x.heldSince! : a), ps[0].heldSince!)
    : null;
  const sold = ps.filter((x) => typeof x.costOfUnitsSold === "number");
  const costOfUnitsSold = sold.length ? sold.reduce((s, x) => s + (x.costOfUnitsSold as number), 0) : null;
  if (!heldSince || !ps.every((x) => typeof x.purchaseDates === "number")) return { heldSince, costOfUnitsSold };
  // Each line's own count, and — where every line is one purchase — the
  // distinct dates across them: two accounts buying on one day is one date.
  const purchaseDates = ps.every((x) => x.purchaseDates === 1)
    ? new Set(ps.map((x) => x.heldSince)).size
    : Math.max(2, ...ps.map((x) => x.purchaseDates as number));
  return { heldSince, purchaseDates, costOfUnitsSold };
}

export function holdingReturn(p: Holdable, mode: ReturnMode, asOf: string, debt = false): HoldingReturn {
  const pct = p.returnPct;
  if (p.hprUnavailableReason) return { kind: "absent", reason: p.hprUnavailableReason };
  const end = windowEnd(p, asOf);
  const heldDays = p.heldSince && end ? daysBetween(p.heldSince, end) : null;
  if (pct === null || pct === undefined) {
    return { kind: "absent", reason: "no statement in this book reports a cost for this holding, so it has no return to strike" };
  }
  if (mode === "absolute") return { kind: "absolute", pct, heldDays };

  if (p.heldSince && end === null) return { kind: "absent", reason: MIXED_VALUE_DATES };
  if (heldDays === null) {
    return {
      kind: "absent",
      reason: "annualising needs to know when this holding was bought, and no statement covering it reports a purchase date — "
        + "the managed accounts publish a capital-account ledger rather than a lot register. Switch to Holding Period Return for its return on cost.",
    };
  }
  // THE GUARD, stated positively: under a year the absolute figure stands, and
  // is labelled absolute so the column never passes one basis off as the other.
  // Debt alone may be annualised under a year (Stage 10hk).
  if (!mayAnnualise(heldDays, debt)) return { kind: "absolute", pct, heldDays };
  if (!(heldDays > 0)) return { kind: "absolute", pct, heldDays };
  // (1 + r)^(365/days) − 1, on the return already struck against cost. A cost
  // at or below zero has no compound rate and is refused upstream by `returnPct`.
  const years = heldDays / YEAR_DAYS;
  const growth = 1 + pct / 100;
  if (growth <= 0) {
    return { kind: "absent", reason: "this holding is worth nothing against its cost, so it has no compound rate — only a total loss" };
  }
  return { kind: "cagr", pct: (Math.pow(growth, 1 / years) - 1) * 100, heldDays, since: p.heldSince! };
}

/** How many rows each state covers, for the caption under a CAGR column. */
export function returnModeCoverage(positions: Holdable[], mode: ReturnMode, asOf: string) {
  let cagr = 0, absolute = 0, absent = 0;
  for (const p of positions) {
    const r = holdingReturn(p, mode, asOf);
    if (r.kind === "cagr") cagr++;
    else if (r.kind === "absolute") absolute++;
    else absent++;
  }
  return { cagr, absolute, absent, total: positions.length };
}

// ── YEAR-TO-DATE ON THE HOLDING ITSELF ──────────────────────────────────────
//
// "Add YTD and calendar-year columns for the holding itself, not just the
// security's market return… if it is not possible to show data then just show
// a dash."
//
// THE DISTINCTION IN THAT SENTENCE IS THE WHOLE PROBLEM. What a SHARE did since
// 1 January is a market fact and `/api/prices` serves it. What THIS FAMILY's
// holding did over the same window is a different measurement: it needs the
// holding's own value on 1 January and every purchase and sale since, because a
// position bought in March did not earn the market's Jan–Mar move.
//
// MEASURED OVER `public/audit/`, the book carries neither for a holding that
// predates the year: the earliest holdings statement of any account is dated
// 2026-03-31 and the transaction tape runs 2026-04-01 onward, with zero trades
// and zero valuations on or before 1 January. `BOOK_POSITIONS` is one dated
// snapshot per account, so there is no opening value to measure a year from.
//
// ONE CASE IS GENUINELY MEASURABLE and is the reason this is a function rather
// than a constant dash: a holding OPENED DURING THE YEAR did not exist on 1
// January, so it has no opening value to be missing — its year-to-date return
// simply IS its return since purchase. That needs `heldSince`, which carries the
// same lot-coverage gate as everything else here. On this drop it fires for no
// position (all three dated holdings were opened in 2025), and it will fire on
// its own the first time a drop brings a within-year purchase through the gate.

export type HoldingYtd =
  /** Opened during the year: its whole return IS its year to date. */
  | { kind: "since-open"; pct: number; since: string }
  | { kind: "absent"; reason: string };

/**
 * The holding's own year-to-date return, or the reason there isn't one.
 *
 * `asOf` is the book's report date, so the "year" is the calendar year that
 * date falls in — never `new Date()`, which would roll the window over at
 * midnight on a page showing figures struck in August.
 */
export function holdingYtd(p: Holdable, asOf: string): HoldingYtd {
  // The year is the one the VALUE is struck in, not the book's newest date.
  const yearStart = `${(windowEnd(p, asOf) ?? asOf).slice(0, 4)}-01-01`;
  /**
   * …OR ITS OWN DATED TRADES (Stage 10fw). Where they run from a nil opening,
   * they say whether the holding held anything on 1 January: nothing, and its
   * return since the buy that opened it IS its year to date; something, and
   * the value it was worth that day is still the missing figure.
   */
  if (!p.heldSince && p.opened) {
    const o = p.opened;
    if (o.openedOn < yearStart) {
      return { kind: "absent",
        reason: `its own dated trades show it already held on 1 January (the units it holds now were first bought on ${o.openedOn}), so its year-to-date return needs its value on that date, which no statement in this book carries — the share's own market move since January is a different figure and is not shown in its place.` };
    }
    if (o.nilSince > yearStart) {
      return { kind: "absent",
        reason: `its account's dated trades begin on ${o.nilSince}, after 1 January, so whether it was held on that day is not on record — and a year-to-date return needs either its value then or proof it held nothing.` };
    }
    if (p.returnPct === null || p.returnPct === undefined) {
      return { kind: "absent", reason: "this holding was opened during the year, but no statement reports a cost for it, so there is nothing to measure a return against" };
    }
    return { kind: "since-open", pct: p.returnPct, since: o.openedOn };
  }
  if (!p.heldSince) {
    return {
      kind: "absent",
      reason: "a year-to-date return on the holding needs its value on 1 January, and no statement covering it reports "
        + "when it was bought or what it was worth then — the book carries one dated snapshot per account and none predates the year.",
    };
  }
  if (p.heldSince < yearStart) {
    return {
      kind: "absent",
      reason: `this holding was already held on 1 January (since ${p.heldSince}), so its year-to-date return needs its value on that date. `
        + "No statement in this book is dated before the year began, so there is no opening value to measure from — "
        + "the share's own market move since January is a different figure and is not shown in its place.",
    };
  }
  if (p.returnPct === null || p.returnPct === undefined) {
    return { kind: "absent", reason: "this holding was opened during the year, but no statement reports a cost for it, so there is nothing to measure a return against" };
  }
  // Opened this year: no opening value is MISSING, because there was none.
  return { kind: "since-open", pct: p.returnPct, since: p.heldSince };
}

/** How many rows the YTD column can and cannot answer, for its caption. */
export function ytdCoverage(positions: Holdable[], asOf: string) {
  let measured = 0;
  for (const p of positions) if (holdingYtd(p, asOf).kind === "since-open") measured++;
  return { measured, absent: positions.length - measured, total: positions.length };
}

// ── THE RETURN-METHODOLOGY LAYER — WHICH RETURN, AND SAY WHICH ───────────────
//
// "When you say return… is it my year-to-date return? my holding-period return?
// my calendar-year return? I can give you ten different returns for one scheme."
// So the reader PICKS which return, and every cell states which one it is. The
// picker replaces the old Absolute/CAGR toggle and offers all of them at once.
//
// And a DEFAULT that follows the rule the family stated: equity held under a
// year is ABSOLUTE, a year or more is CAGR; fixed income is XIRR; multiple
// tranches is XIRR. That default is the `auto` measure below, and it labels each
// cell with the measure it resolved to.
//
// EVERYTHING HERE OBEYS THE TWO STANDING RULES.
//  - The annualisation guard lives in `holdingReturn` and is not re-implemented:
//    `auto` and `cagr` delegate to it, so a sub-year window can never be
//    compounded onto a year (the +99.0% / +47,695% failure this repo has met).
//  - A measure this book cannot strike renders a DASH WITH THE REASON, never a
//    plausible wrong number. Per-holding XIRR is the honest example: it stands
//    only where the holding's own dated trades or lot register account for every
//    unit it holds (Stage 10fw, `holdingFlows.ts`), and `positionIrrPct` is the
//    banned extrapolation — so everywhere else the XIRR measure names why it is
//    absent rather than reaching for a figure.

export type ReturnMeasure = "auto" | "absolute" | "cagr" | "xirr" | "ytd" | "fytd";

export type ReturnMeasureDef = {
  key: ReturnMeasure;
  /** The full name in the picker. */
  label: string;
  /** The tag printed beside the figure, so a cell states which return it is. */
  tag: string;
  /**
   * The column heading. The tag, except where the family asked the heading to
   * say more than the tag: "HPR - Absolute" (Stage 10ml), so a reader sees the
   * holding-period return is not annualised. Cells keep the short tag.
   */
  heading: string;
  /** One line under the picker and in the column caption. */
  hint: string;
};

/** The picker's options, in reading order — `auto` first, as the default. */
export const RETURN_MEASURES: ReturnMeasureDef[] = [
  { key: "auto", label: "By methodology", tag: "AUTO", heading: "Return",
    hint: "Held under a year, or bought on several dates: holding-period return. One purchase held a year or more: CAGR. Fixed income, and an account funded over several dated payments: XIRR. Only debt is annualised under a year. Each cell says which one it is." },
  // The measure KEY stays "absolute" — the URL is `?ret=absolute`, and the
  // internal ReturnMode and HoldingReturn kind are "absolute" too, so the whole
  // not-annualised basis shares one identifier. Only the reader-facing label and
  // tag became "Holding Period Return" / "HPR", at the family's request; every
  // branch that prints the total return on cost is tagged "HPR" below.
  { key: "absolute", label: "Holding Period Return", tag: "HPR", heading: "HPR - Absolute",
    // Stage 10fb put the dividends a statement records into every FIFO return;
    // this hint said the opposite until Stage 10mj.
    hint: "FIFO return on deployed capital, not annualised: unrealised plus realised gain plus the dividends the statements record, over the cost of the units held and sold." },
  { key: "cagr", label: "CAGR — annualised", tag: "CAGR", heading: "CAGR",
    hint: "The return on cost annualised — struck only where the money went in on one dated payment at least a year ago; under a year the holding-period return shows instead (debt alone is annualised), and money that went in over several dates a year or more ago is XIRR's." },
  { key: "xirr", label: "XIRR — money-weighted", tag: "XIRR", heading: "XIRR",
    hint: "A money-weighted return across every cash flow. It needs each payment's date and amount — which the statements carry for a whole account, and for a holding whose every unit its account's dated trades or lot register account for — so it shows on those rows, and is absent, with the reason, everywhere else. Under a year the holding-period return shows instead, never an annual rate (debt alone is annualised)." },
  { key: "ytd", label: "Year to date", tag: "YTD", heading: "YTD",
    hint: "The holding's own return since 1 January — measurable only where it was opened during the year, because otherwise its value on 1 January is missing." },
  { key: "fytd", label: "Financial year to date", tag: "FYTD", heading: "FYTD",
    hint: "The holding's own return since 1 April — the start of the Indian financial year — struck on the same records as the year to date, opened on 31 March's value (or its first dated value this financial year). Not annualised; where no 31 March value is on record it shows a dash naming the first dated value it does have." },
];

const MEASURE_BY_KEY = new Map(RETURN_MEASURES.map((m) => [m.key, m]));
export const returnMeasureDef = (k: ReturnMeasure): ReturnMeasureDef => MEASURE_BY_KEY.get(k) ?? RETURN_MEASURES[0];
export const isReturnMeasure = (k: string): k is ReturnMeasure => MEASURE_BY_KEY.has(k as ReturnMeasure);

/**
 * FIXED INCOME — the class the methodology routes to XIRR rather than CAGR.
 *
 * Only `Bond` today: a bond's return on cost ignores its coupons, so the family
 * asked for a money-weighted figure there. There are zero bonds in the current
 * book, which is exactly why the branch has to be written now rather than when
 * one arrives — the first bond would otherwise be annualised like equity. The
 * fund vehicles (AIF / mutual fund / ETF) are NOT fixed income here: they are
 * pooled holdings marked at a NAV and take the equity-style absolute/CAGR rule.
 */
export const isFixedIncome = (assetClass: string | null | undefined) => assetClass === "Bond";

/**
 * DEBT, FOR THE ANNUALISING RULE (Stage 10hk): a bond, or a holding the family's
 * own review files as Debt (`familyAssetClass` — Neo Infra Income, K M Global
 * Credit). Their liquid and arbitrage funds are the family's Cash, not Debt
 * (their instruction), so they stay absolute under a year like everything else.
 * A row with no security to classify is not debt: the rule's safe side.
 */
export type DebtTestable = {
  assetClass: string | null | undefined;
  securityKey?: string | null;
  accountId?: string | null;
  reviewTaxonomy?: Position["reviewTaxonomy"] | null;
};
export function isDebtHolding(p: DebtTestable): boolean {
  if (isFixedIncome(p.assetClass)) return true;
  if (!p.securityKey) return false;
  return familyAssetClass({
    assetClass: (p.assetClass ?? null) as Position["assetClass"] | null,
    securityKey: p.securityKey, accountId: p.accountId ?? "", reviewTaxonomy: p.reviewTaxonomy ?? undefined,
  }, false)?.value === "Debt";
}
/** A set of holdings is debt only where every one that holds money is. */
export const allDebt = (ps: readonly (DebtTestable & { marketValue?: number | null })[]): boolean => {
  const held = ps.filter((p) => (p.marketValue ?? 0) !== 0);
  return held.length > 0 && held.every(isDebtHolding);
};

/**
 * What a return cell needs to decide its own measure.
 * `heldSince` licenses annualisation; `assetClass` routes fixed income to XIRR;
 * `costNA` is the depository case — a value but no cost, so no return at all.
 */
export type ReturnInput = {
  hprUnavailableReason?: string;
  fifo?: { hprUnavailableReason?: string } | null;
  returnPct: number | null;
  heldSince: string | null;
  assetClass: string | null | undefined;
  /**
   * WHAT `isDebtHolding` READS, where the row carries it — or `debt` itself,
   * where the caller has already decided (Stage 10hk). Debt alone may be
   * annualised under a year; a row neither names is not debt.
   */
  securityKey?: string | null;
  accountId?: string | null;
  reviewTaxonomy?: Position["reviewTaxonomy"] | null;
  debt?: boolean;
  costNA?: boolean;
  /**
   * THE ROW'S OWN COST AND VALUE, where the caller has them — what tells a NIL
   * LINE apart from a depository holding (MH-15). Buoyant's cash sleeve reports a
   * cost of ₹0 and a value of ₹0: it is not a holding whose custodian never
   * recorded a cost, and the depository reason on it was a wrong cause.
   */
  costBasis?: number | null;
  marketValue?: number;
  /** See `Holdable.valuedAt`. */
  valuedAt?: string | null;
  /** See `Holdable.purchaseDates` / `singlePurchaseGap` (Stage 10fz). */
  purchaseDates?: number;
  costOfUnitsSold?: number | null;
  /** See `Holdable.opened`. */
  opened?: { nilSince: string; openedOn: string } | null;
  /**
   * THE DATED CAPITAL BEHIND THE ROW, where the row IS one or more whole
   * accounts (`datedCapital.ts`). Undefined on a holding inside an account —
   * which has no cash flows of its own and keeps every rule below unchanged.
   */
  capital?: RowCapital | null;
  /**
   * A COMPANY ONLY A FUND HOLDS (MSX-12). No statement reports it as a holding
   * of the family's, so no measure has a figure of theirs to strike — and the
   * depository reason every other costless row carries would name a custody
   * account that does not exist.
   */
  measuredNA?: boolean;
  /**
   * A REVIEW LINE HELD AT COST (Stage 10dh): its value is what was paid, so
   * every measure is refused with `AT_COST_RETURN` — never a 0% return, which
   * would read as a measurement of a holding that did not move.
   */
  valuedAtCost?: boolean;
  /**
   * THE ROW'S RETURN FROM ITS FIRST DATED VALUE THIS YEAR (Stage 10jl), where
   * the caller resolved one (`ytdAvailable.ts`). The YTD measure shows it where
   * no full year to date stands, tagged with its start date.
   */
  ytdFrom?: YtdFrom | null;
  /**
   * EVERY RUPEE DATED, NO STATEMENT VALUE (Stage 10jm): its recovered record
   * dates each purchase and sale, but only a live price or a published NAV
   * values it (`datedButUnvalued`), so CAGR and XIRR name that.
   */
  needsStatementValue?: boolean;
};

/**
 * ── THE DATED CAPITAL BEHIND A ROW ──────────────────────────────────────────
 *
 * Set by `datedCapital.ts` where a row carries every holding of one or more
 * accounts. `dated: true` where every one of those accounts has a complete dated
 * record of the family's payments (`capitalRollup`) — the one thing a
 * money-weighted return needs — and `dated: false`, with the reason, where the
 * row is whole accounts and one of them has no such record. A HOLDING is not an
 * account and never takes one's record; since Stage 10fw it carries its OWN dated
 * money (`holdings` set) where its trades or lot register date every unit of it,
 * and `capital` is left undefined where they do not.
 */
export type RowCapital =
  | {
      dated: true;
      /** The accounts behind the row, sorted — what the checks re-solve over. */
      accountIds: string[];
      /** How many accounts the rate pools, each closing on its own statement date. */
      accounts: number;
      /** Dated flows behind it, in and out — the family's rule routes more than one to XIRR. */
      flows: number;
      /** The first payment in, and the latest statement date a value is struck on. */
      since: string;
      to: string;
      days: number;
      /** The pooled XIRR, annual; null where the flows do not solve. */
      annualPct: number | null;
      /**
       * SET WHERE THE ROW IS HOLDINGS, NOT WHOLE ACCOUNTS (Stage 10fw): its
       * money is each holding's own dated buys, sales and dividends
       * (`holdingFlows.ts`), and this counts how many of its lines each kind of
       * record dates. `accounts` is then the number of lines pooled.
       */
      holdings?: { trades: number; lots: number; recovered?: number; review?: number };
      /**
       * SET WHERE A LINE CLOSES ON ITS MARKET PRICE (Stage 10jo): no statement
       * values its units, so the rate ends on that price's date and the units
       * of its `from` statement are assumed still held by `owners`.
       */
      assumed?: { owners: string[]; from: string[] };
      /** Each line closed at its market price: what the checks re-solve the rate with (Stage 10jo). */
      closes?: { key: string; isin: string | null; from: string; date: string; value: number }[];
      /**
       * THE SAME MONEY, LINE BY LINE (Stage 10kd): each account's or holding's
       * dated flows (in negative, out positive) and the value it closes on —
       * what the rate above is solved over, kept apart so a benchmark can buy
       * the index with each payment on its day and close each line on its date.
       */
      legs?: CapitalLeg[];
    }
  | { dated: false; accountIds: string[]; reason: string };

/** One account's or holding's dated money behind a row, and its close (null where sold out). */
export type CapitalLeg = { flows: { date: string; amount: number }[]; close: { date: string; value: number } | null };

export type MeasuredReturn =
  /** A figure to print, and the tag that says which measure it is. */
  | { shown: true; pct: number; tag: string; note?: string;
      /** A YTD struck from a later date this year — its first day (Stage 10jl). */
      from?: string;
      /** Units carried at a market price, assumed still held — labelled on the cell (Stage 10jo). */
      assumed?: boolean }
  /**
   * No figure, with the reason a reader needs in order to act on it. `na` where
   * no document could supply one, drawn NA rather than a dash (Stage 10jh).
   */
  | { shown: false; tag: string; reason: string; na?: boolean };

const notApplicable = (tag: string, reason: string): MeasuredReturn => ({ shown: false, tag, reason, na: true });

const YTD_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "31 Mar" — the start a part-year YTD cell is tagged with. */
export const ytdTagDay = (d: string) => `${Number(d.slice(8, 10))} ${YTD_MONTHS[Number(d.slice(5, 7)) - 1] ?? ""}`;

const NO_COST_RETURN =
  "no statement in this book reports a cost for this holding, so it has no return to strike — it is held through a depository account that records what is held and not what it cost";
/**
 * A LINE THAT HOLDS NOTHING (MH-15). Its statement reports a nil balance at a
 * cost of ₹0 — Buoyant's cash sleeves, a TDS line — so there is no gain and
 * nothing to divide one by. It is not the depository case: the statement DID
 * report its cost, and it is zero.
 */
const NIL_LINE_RETURN =
  "this line holds nothing: its statement reports a nil balance at a cost of ₹0, so there is no gain and nothing to divide one by";
const isNilLine = (p: ReturnInput): boolean => !p.costNA && p.costBasis === 0 && (p.marketValue ?? 0) === 0;
/** Why a return is absent where no cost stands behind it — the cause that is true of THIS row. */
const noCostReasonOf = (p: ReturnInput): string => p.hprUnavailableReason ?? p.fifo?.hprUnavailableReason ?? (isNilLine(p) ? NIL_LINE_RETURN : NO_COST_RETURN);
/**
 * "This row is one whole account" — the fact an undated whole-account row's
 * return states in the methodology's note and in the CAGR column's refusal
 * (MH-09, MH-18), in one wording.
 */
const wholeAccountsOf = (n: number): string => n === 1 ? "This row is one whole account" : `This row is ${n} whole accounts`;
const NEEDS_STATEMENT_VALUE =
  "its purchases and sales are all dated (the family's review, register or adviser's report), but no statement values the units it holds now, and its market price carries no date on or after their statement — so there is no dated value to close an annual rate on. A dated price or a holdings statement that values it fills this.";
const DERIVED_ONLY_RETURN =
  "no statement in this book reports this company as a holding — the family reaches it only through funds whose filings name it — so there is no cost or value of the family's own to strike a return on";
/**
 * WHY A HOLDING INSIDE AN ACCOUNT HAS NO XIRR (Stage 10fz). It used to say the
 * statements "cover the current period only", which is false of every
 * lot-dated row — a lot register dates each purchase. What is true is narrower:
 * a money-weighted rate needs the holding's every purchase, sale and payout as
 * dated cash flows, and the book assembles that record per ACCOUNT, never per
 * holding inside one.
 */
const NO_HOLDING_XIRR =
  "a money-weighted return (XIRR) needs every cash flow for this holding — the date and amount of every purchase and sale of every unit it holds — and no statement in this drop carries them all: its account's dated trades or lot register do not account for every unit it holds, or it has neither. The per-account money-weighted return is on the Performance page.";

/**
 * UNDER A YEAR, A CAGR OR AN XIRR DOES NOT EXIST (Stage 10jh): NA, naming the
 * figure that does. `auto` still prints that figure; its measure resolves per row.
 */
const UNDER_A_YEAR_NA = "Not applicable: held";
const SEVERAL_DATES_NO_CAGR = "the money went in and came out over several dates, so a single-start compound rate would treat all of it as invested on the first date — the money-weighted rate for this row is XIRR";
const underAYearNa = (tag: string, days: number | null, returnPct: number): MeasuredReturn =>
  notApplicable(tag, `${UNDER_A_YEAR_NA}${days === null ? " for under a year" : ` ${days} days, under a year`}, and a part-year is never annualised. Its Holding Period Return is ${returnPct >= 0 ? "+" : ""}${returnPct.toFixed(2)}%.`);

/** Under a year of dated capital: the holding-period return, marked, never annualised. */
function capitalSubYear(returnPct: number, cap: Extract<RowCapital, { dated: true }>): MeasuredReturn {
  return { shown: true, pct: returnPct, tag: "HPR",
    note: `The money has been in for ${cap.days} days — under a year — so this is the holding-period return, not an annual rate.` };
}

/**
 * WHAT A MARKET CLOSE ASSUMES, on the figure's own hover (Stage 10jo): the
 * statement the units are from, and whose they are assumed still to be.
 */
const assumedNote = (cap: Extract<RowCapital, { dated: true }>): string => !cap.assumed ? ""
  : ` Valued at the market price on ${cap.to}; the number of units is from the ${cap.assumed.from.join(" and ")} statement. No sale appears in the records we have. We assume ${cap.assumed.owners.join(" and ")} still ${cap.assumed.owners.length > 1 ? "hold" : "holds"} them.`;

/** Said where debt is annualised over less than a year (Stage 10hk), so the rate never reads as a year's measurement. */
const DEBT_UNDER_A_YEAR = " Debt, so it is annualised although the money has been in for under a year.";

/** One dated payment a year or more ago (or debt): the holding-period return compounded over the days since it. */
function capitalCompound(returnPct: number, cap: Extract<RowCapital, { dated: true }>, tag: "CAGR", debt = false): MeasuredReturn {
  if (!mayAnnualise(cap.days, debt) || !(cap.days > 0)) return capitalSubYear(returnPct, cap);
  // ONE PURCHASE OF A HOLDING (Stage 10jf) closes on its statement's value and
  // date. The row's own return may be on a live price, which compounded over the
  // days to the statement date would credit days nobody measured.
  if (cap.holdings && cap.annualPct != null) {
    return { shown: true, pct: cap.annualPct, tag, ...(cap.assumed ? { assumed: true } : {}),
      note: `One purchase on ${cap.since}, compounded over the ${cap.days} days to ${cap.to}, ${cap.assumed ? "the date of its market price" : "the date its statement values it"}.${cap.days < YEAR_DAYS ? DEBT_UNDER_A_YEAR : ""}${assumedNote(cap)}` };
  }
  const growth = 1 + returnPct / 100;
  if (growth <= 0) return { shown: true, pct: returnPct, tag: "HPR", note: "A total loss has no compound rate, so this is the holding-period return." };
  return { shown: true, pct: (Math.pow(growth, YEAR_DAYS / cap.days) - 1) * 100, tag,
    note: `One payment on ${cap.since}, compounded over the ${cap.days} days to ${cap.to}.${cap.days < YEAR_DAYS ? DEBT_UNDER_A_YEAR : ""}` };
}

/**
 * The money-weighted rate over a row's dated capital — or, under a year, its
 * holding-period return, tagged HPR (Stage 10g(ii)'s guard: a sub-year window
 * compounded onto a year is how this book once printed +99.0%). Debt alone keeps
 * its rate under a year (Stage 10hk).
 */
function capitalXirrOf(p: ReturnInput, cap: Extract<RowCapital, { dated: true }>, noCost: boolean, debt = false): MeasuredReturn {
  if (!mayAnnualise(cap.days, debt)) {
    return noCost ? { shown: false, tag: "XIRR", reason: noCostReasonOf(p) } : underAYearNa("XIRR", cap.days, p.returnPct as number);
  }
  if (cap.annualPct == null) return { shown: false, tag: "XIRR", reason: "these dated payments and this value do not solve to a rate" };
  const debtNote = cap.days < YEAR_DAYS ? DEBT_UNDER_A_YEAR : "";
  // A ROW OF HOLDINGS (Stage 10fw): its money is each holding's own dated
  // purchases, sales and dividends, and the note says whose record dates them.
  if (cap.holdings) {
    const many = cap.accounts > 1;
    const by = [cap.holdings.trades ? (many ? "their accounts' dated trades" : "its account's dated trades") : null,
      cap.holdings.lots ? (many ? "their lot registers" : "its lot register") : null,
      cap.holdings.recovered ? (many ? "their reconciled purchase records" : "its reconciled purchase record") : null,
      cap.holdings.review ? "the family review's dated purchases, carried through the account's own trades," : null].filter(Boolean).join(" and ");
    return { shown: true, pct: cap.annualPct, tag: "XIRR", ...(cap.assumed ? { assumed: true } : {}),
      note: `Money-weighted over ${cap.flows} dated ${cap.flows === 1 ? "purchase" : "purchases and sales"}${cap.holdings.trades + cap.holdings.lots > 0 ? " and the dividends paid on them" : " and any income its record dates"}, as ${by} ${many || cap.holdings.trades > 0 || (cap.holdings.review ?? 0) > 0 || / and /.test(by) ? "date" : "dates"} them`
        + (cap.assumed
          ? (cap.accounts > 1 ? `, across ${cap.accounts} holdings each closing on its own value and date` : "") + `, closing at the market price on ${cap.to}`
          : cap.accounts > 1 ? `, across ${cap.accounts} holdings each closing on its own statement's value and date` : ", and the value on the statement's own date")
        + `, from ${cap.since} to ${cap.to} (${cap.days} days).${debtNote}${assumedNote(cap)}` };
  }
  return { shown: true, pct: cap.annualPct, tag: "XIRR",
    note: `Money-weighted over ${cap.flows} dated ${cap.flows === 1 ? "payment" : "payments"}`
      + (cap.accounts > 1 ? ` across ${cap.accounts} accounts, each closing on its own statement's value and date` : ", and the value on the statement's own date")
      + `, from ${cap.since} to ${cap.to} (${cap.days} days) — the same record the Transactions card solves over.${debtNote}` };
}

/**
 * The return to print for one holding, on the measure the reader picked.
 *
 * `auto` applies the family's rule and tags each cell with the measure it
 * resolved to — XIRR where the row's dated money (whole accounts', or since
 * Stage 10fw its holdings' own) went in over several payments, and the return on
 * cost, saying so, where nothing dates it. The concrete measures
 * render that measure or a dash naming why this book cannot. `absolute` and
 * `cagr` delegate to `holdingReturn` so the annualisation guard is defined once.
 */
export function measuredReturn(p: ReturnInput, measure: ReturnMeasure, asOf: string): MeasuredReturn {
  const unavailable = p.hprUnavailableReason ?? p.fifo?.hprUnavailableReason;
  // A ROW OF HOLDINGS IS STRUCK ON THE SAME MONEY ITS HPR IS (Stage 10fw): a CAGR
  // compounds that HPR, and its XIRR spends the same sales, so an unverified HPR
  // refuses every measure there. Only a whole account's own record stands apart.
  if (unavailable && (measure === "absolute" || !p.capital?.dated || p.capital.holdings)) return { shown: false, tag: returnMeasureDef(measure).tag, reason: unavailable };
  if (p.measuredNA) return notApplicable(returnMeasureDef(measure).tag, DERIVED_ONLY_RETURN);
  if (p.valuedAtCost) return { shown: false, tag: returnMeasureDef(measure).tag, reason: AT_COST_RETURN };
  const noCost = !!p.costNA || p.returnPct === null || p.returnPct === undefined;
  /**
   * A LINE THAT HOLDS NOTHING HAS NO RETURN ON ANY MEASURE (MH-15). With every
   * measure its own column, the CAGR, XIRR and YTD cells beside its HPR gave
   * the generic reasons — no cost reported, a cash-flow history missing, no
   * earlier window — about a line whose statement reports a cost of ₹0 and holds
   * nothing. The cause true of this row is the same in every column.
   */
  if (noCost && isNilLine(p)) return notApplicable(returnMeasureDef(measure).tag, NIL_LINE_RETURN);

  if (measure === "absolute") {
    if (noCost) return { shown: false, tag: "HPR", reason: noCostReasonOf(p) };
    return { shown: true, pct: p.returnPct as number, tag: "HPR" };
  }

  const debt = p.debt ?? isDebtHolding(p);
  const cap = p.capital;
  if (measure === "cagr" && cap?.dated) {
    // UNDER A YEAR, NO ANNUAL RATE (Stage 10hk, 10jh) — ahead of the refusal
    // below: however many dates the money went in on.
    if (!mayAnnualise(cap.days, debt)) {
      return noCost ? { shown: false, tag: "CAGR", reason: noCostReasonOf(p) } : underAYearNa("CAGR", cap.days, p.returnPct as number);
    }
    // SEVERAL DATED PAYMENTS: a single-start compound rate would treat every
    // rupee as invested on the first date. The Transactions card refuses the
    // same account the same way, so the two pages cannot disagree about it.
    if (cap.flows > 1) {
      return notApplicable("CAGR", SEVERAL_DATES_NO_CAGR);
    }
    if (noCost) return { shown: false, tag: "CAGR", reason: noCostReasonOf(p) };
    return capitalCompound(p.returnPct as number, cap, "CAGR", debt);
  }

  /**
   * …AND AN UNDATED WHOLE ACCOUNT IS NOT ANNUALISED ON A PURCHASE DATE EITHER
   * (MH-09). Its CAGR cell said annualising "needs to know when this holding was
   * bought" — the promise the methodology's note stopped making: an account's
   * annual rate is a money-weighted XIRR over the family's dated payments, and
   * the reason this one has none is the account's own.
   */
  if (measure === "cagr" && cap && !cap.dated) {
    return { shown: false, tag: "CAGR",
      reason: `${wholeAccountsOf(cap.accountIds.length)}, and an account is not annualised on a purchase date: its annual rate is a money-weighted XIRR over the family's dated payments, and ${cap.reason.replace(/\.$/, "")}` };
  }

  if (measure === "cagr" && p.needsStatementValue && !cap) return { shown: false, tag: "CAGR", reason: NEEDS_STATEMENT_VALUE };
  if (measure === "cagr") {
    const r = holdingReturn(p, "cagr", asOf, debt);
    if (r.kind === "absent") return /worth nothing/.test(r.reason) ? notApplicable("CAGR", r.reason) : { shown: false, tag: "CAGR", reason: r.reason };
    // The guard fired: under a year, so no annual rate — for a holding bought in
    // lots too (Stage 10hk): its OLDEST unit is under a year old, so every unit is.
    if (r.kind === "absolute") return underAYearNa("CAGR", r.heldDays, r.pct);
    // NOT ONE PURCHASE (Stage 10fz): refused on the CAGR measure from a year,
    // exactly as an account funded over several dated payments is
    // (`cap.flows > 1` above). The gate is HERE, on the holding's own measure,
    // and not in `holdingReturn`: that is the arithmetic of one dated purchase,
    // which a capital tranche (`tranches.ts`) is by construction.
    const gap = singlePurchaseGap(p);
    // Bought on several dates or partly sold is what the holding IS; an uncounted
    // purchase record is what the book lacks.
    if (gap) return gap === PURCHASES_NOT_COUNTED ? { shown: false, tag: "CAGR", reason: gap } : notApplicable("CAGR", gap);
    return { shown: true, pct: r.pct, tag: "CAGR",
      note: `Annualised over the ${r.heldDays} days from ${r.since}, the oldest unit still held, to its valuation on ${windowEnd(p, asOf)}.${r.heldDays < YEAR_DAYS ? DEBT_UNDER_A_YEAR : ""}` };
  }

  if (measure === "ytd") {
    const y = holdingYtd(p, asOf);
    if (y.kind !== "absent") {
      return { shown: true, pct: y.pct, tag: "YTD",
        note: `Opened ${y.since}, during the current year, so its year-to-date return is its whole return since purchase.` };
    }
    /**
     * …OR ON THE ROW'S YEAR-TO-DATE RECORD (`ytdBook.of`): since Stage 10nv
     * every part opens on 31 December, or at nil on a holding bought this
     * year, so a shown figure is a full year to date. A `from` tag survives
     * only for a book built with no opening day.
     */
    const a = p.ytdFrom;
    if (a?.shown) return { shown: true, pct: a.pct, tag: a.fullYear ? "YTD" : `from ${ytdTagDay(a.from)}`, note: a.note, from: a.from, ...(a.assumed ? { assumed: true } : {}) };
    // THE ROW'S OWN RECORD SAYS WHY (Stage 10ot): `holdingYtd`'s sentence is the
    // older engine's ("no statement is dated before the year began"), which the
    // book no longer bears out, so a row with a year-to-date record reads that
    // record's reason alone.
    return { shown: false, tag: "YTD", reason: a ? a.reason : y.reason };
  }

  // #369 — FINANCIAL YEAR TO DATE. The FY-to-date book (`ytdBook` opened on 31 March)
  // already handles a holding bought inside this financial year (its own `bought`
  // branch opens it at nil), so there is no calendar-year `holdingYtd` shortcut here;
  // the row's record IS the FY-to-date record carried in the same `ytdFrom` field.
  if (measure === "fytd") {
    const a = p.ytdFrom;
    if (a?.shown) return { shown: true, pct: a.pct, tag: a.fullYear ? "FYTD" : `from ${ytdTagDay(a.from)}`, note: a.note, from: a.from, ...(a.assumed ? { assumed: true } : {}) };
    return { shown: false, tag: "FYTD", reason: a ? a.reason : "No value on record for the start of the financial year (31 March)." };
  }

  if (measure === "xirr") {
    if (cap && !cap.dated) return { shown: false, tag: "XIRR", reason: cap.reason };
    if (!cap) {
      // A HOLDING KNOWN TO BE HELD UNDER A YEAR has no XIRR whatever its record
      // (Stage 10hk, 10jh): no cash-flow record is needed to say a part-year is
      // not annualised, so this is NA and not a missing record's dash.
      const r = noCost || debt ? null : holdingReturn(p, "cagr", asOf);
      if (r?.kind === "absolute" && r.heldDays !== null) return underAYearNa("XIRR", r.heldDays, r.pct);
      return { shown: false, tag: "XIRR", reason: p.needsStatementValue ? NEEDS_STATEMENT_VALUE : NO_HOLDING_XIRR };
    }
    return capitalXirrOf(p, cap, noCost, debt);
  }

  // ── auto: the methodology ──────────────────────────────────────────────────
  if (noCost) return { shown: false, tag: "AUTO", reason: noCostReasonOf(p) };
  /**
   * A ROW THAT IS WHOLE ACCOUNTS ON A DATED RECORD takes the family's rule on
   * its dated payments — the rule the Transactions card applies to the same
   * accounts: under a year the holding-period return; a year or more, XIRR
   * where the money went in (or came out) over several dates and CAGR for a
   * single payment. The HPR itself is this row's own FIFO figure, unchanged.
   */
  if (cap?.dated) {
    if (!mayAnnualise(cap.days, debt)) return capitalSubYear(p.returnPct as number, cap);
    if (cap.flows > 1) {
      const x = capitalXirrOf(p, cap, false, debt);
      return x.shown ? x : { shown: true, pct: p.returnPct as number, tag: "HPR",
        note: `Several dated payments call for XIRR, and ${x.reason} — so this is the holding-period return.` };
    }
    return capitalCompound(p.returnPct as number, cap, "CAGR", debt);
  }
  /**
   * A ROW THAT IS WHOLE ACCOUNTS WITH NO DATED RECORD (MH-09, MH-18, DL-8).
   * Its hover read "No purchase date on file … a holding a year or older is
   * shown as CAGR once a date is known" — which promises something that cannot
   * happen: an ACCOUNT is never annualised on a purchase date. Its annual rate is
   * a money-weighted XIRR over the family's dated payments, and the reason this
   * one has none is the account's own (`datedCapital.ts`).
   */
  if (cap && !cap.dated) {
    return { shown: true, pct: p.returnPct as number, tag: "HPR",
      note: `${wholeAccountsOf(cap.accountIds.length)}, so this is its total return — cumulative, not annualised: an account's annual rate is a money-weighted XIRR over the family's dated payments, and ${cap.reason.replace(/\.$/, "")}.` };
  }
  const end = windowEnd(p, asOf);
  const heldDays = p.heldSince && end ? daysBetween(p.heldSince, end) : null;
  if (isFixedIncome(p.assetClass)) {
    // The rule routes fixed income to XIRR, which this book cannot strike per
    // holding — so the return on cost stands, tagged HPR, and the note names the
    // measure the methodology would use once the cash-flow history exists.
    return { shown: true, pct: p.returnPct as number, tag: "HPR",
      note: "Fixed income — the methodology would show a money-weighted XIRR, which needs every coupon and tranche this book does not carry per holding, so this is the total return on cost." };
  }
  // Equity and the pooled vehicles: annualise a measured year, otherwise the
  // total return on cost, tagged so the two bases never read as one.
  // A holding bought in lots, or partly sold, is held a year by its OLDEST
  // unit only: its return stays the HPR, with the cause (Stage 10fz).
  // Debt alone is annualised under a year (Stage 10hk).
  const annualisable = heldDays !== null && mayAnnualise(heldDays, debt);
  const gap = annualisable && end !== null ? singlePurchaseGap(p) : null;
  if (gap) {
    return { shown: true, pct: p.returnPct as number, tag: "HPR",
      note: `Total return on cost, not annualised: the oldest unit has been held ${heldDays} days, but ${gap.replace(/; its Holding Period Return is the total return on cost$/, "")}.` };
  }
  if (annualisable) {
    const r = holdingReturn(p, "cagr", asOf, debt);
    if (r.kind === "cagr") {
      return { shown: true, pct: r.pct, tag: "CAGR", note: `Held ${r.heldDays} days, so the return on cost is annualised.${r.heldDays < YEAR_DAYS ? DEBT_UNDER_A_YEAR : ""}` };
    }
    // A total loss has no compound rate — fall through to the absolute figure.
  }
  return { shown: true, pct: p.returnPct as number, tag: "HPR",
    note: p.heldSince && end === null
      ? `Total return on cost — ${MIXED_VALUE_DATES}.`
      : heldDays === null
      ? "No dated trade or lot register accounts for every unit this row holds, so this is the total return on cost, not annualised — a holding whose every purchase is dated shows as CAGR or XIRR once it is a year old."
      : `Held ${heldDays} days to its valuation on ${end} — under a year, so this is the total return on cost.` };
}

/**
 * How many rows a measure can and cannot answer, for the column caption.
 *
 * `cagr` / `absolute` split the shown rows so the CAGR caption can say how many
 * were annualised versus held under a year; `absent` is the rest. Counted rather
 * than claimed — the same discipline `returnModeCoverage` keeps for the toggle.
 */
export function returnCoverage(rows: ReturnInput[], measure: ReturnMeasure, asOf: string) {
  let shown = 0, absent = 0, cagr = 0, absolute = 0, xirr = 0, staggered = 0, lotted = 0, na = 0, subYear = 0, otherNa = 0, partYear = 0;
  const notOnePurchase = new Set([SEVERAL_PURCHASES, UNITS_SOLD_SINCE, PURCHASES_NOT_COUNTED]);
  for (const r of rows) {
    const m = measuredReturn(r, measure, asOf);
    // A row that is whole accounts funded over several dated payments — the
    // case CAGR refuses and XIRR answers — counted so a header can say where
    // those rows' annual rate is rather than filing them under "no date". Under
    // a year it is counted there instead: that, not its dates, is why it has none.
    const several = !m.shown && m.reason === SEVERAL_DATES_NO_CAGR;
    if (several) staggered++;
    // A dated holding bought in lots or partly sold (Stage 10fz): refused by
    // CAGR for a cause of its own, so a header does not file it under "no date".
    if (!m.shown) {
      absent++;
      if (m.na) na++;
      if (notOnePurchase.has(m.reason)) lotted++;
      else if (m.na && m.reason.startsWith(UNDER_A_YEAR_NA)) subYear++;
      else if (m.na && !several) otherNa++;
      continue;
    }
    shown++;
    // A YTD struck from a later date this year (Stage 10jl), counted apart.
    if (m.from) partYear++;
    if (m.tag === "CAGR") cagr++;
    else if (m.tag === "XIRR") xirr++;
    else absolute++;   // ABS (absolute, guarded, fixed-income) and YTD alike
  }
  return { total: rows.length, shown, absent, cagr, absolute, xirr, staggered, lotted, na, subYear, otherNa, partYear };
}

/**
 * The shape `returnCoverage` returns, named so a caller can take it as an
 * argument rather than re-deriving it. The Monitor's column header does exactly
 * that: the count it prints and the sentence behind it are struck from ONE
 * coverage object, so they cannot describe different sets.
 */
export type ReturnCoverage = ReturnType<typeof returnCoverage>;
