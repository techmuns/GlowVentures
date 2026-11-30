/**
 * WHY A LIVE PRICE IS HELD BACK — the corporate-action gate's own words, read
 * through ONE helper (`liveWithheldReason`), and the cause each refusal names.
 *
 * DL-9: the gate withholds a quote that ARRIVED (a demerger, sales recorded after
 * the statement, a capture further behind the quote's day than a share event's
 * lead, the evidence still loading), and every page said "the price feed
 * returned no quote".
 * DL-15: a security with no NSE symbol can never be priced live, and the
 * corporate-actions table said it was "withheld pending share reconciliation".
 *
 * Each expectation below is a fact about the INPUT — a quote present or absent,
 * a sale after the statement, a demerger or a buyback — never read back out of
 * the module.
 */
import assert from "node:assert/strict";
import { BOOK_ACCOUNTS, BOOK_POSITIONS } from "../../data/glowData";
import { applyCorporateActionQuotes, liveWithheldReason, positionActionKey, SHARE_EVENT_LEAD_DAYS } from "../corporateActions";
import { normalizeActionFeed, type ActionFeed } from "../../../shared/corporateActions.mjs";
import type { Account, Position } from "../types";
import { fifoReturnPct } from "../../../shared/fifo.mjs";
import { symbolFor, type QuoteFeed } from "../quotes";

let passed = 0;
const ok = (label: string, fn: () => void) => { fn(); passed++; console.log(`  ok   ${label}`); };

const base: Position = {
  ...BOOK_POSITIONS.find((x) => x.assetClass === "Equity")!,
  accountId: "gate", securityKey: "gate", security: "Gate test equity", symbol: "GATE", isin: null,
  quantity: 100, avgCost: 10, currentPrice: 10, costBasis: 1000, marketValue: 1000, unrealizedPnL: 0,
  realizedPnL: 0, costOfUnitsSold: 0, realizedLotsAfter: 0, returnPct: 0, dividendReceived: null,
};
const accounts: Account[] = [{ ...BOOK_ACCOUNTS[0], accountId: "gate", asOf: "2026-08-31" }];
const raw = (type: string, date: string, purpose: string) => ({
  id: `${type}:${date}`, ticker: "GATE", company: "Gate test equity", actionType: type, exDate: date,
  purpose, source: "NSE", sources: ["NSE"], isin: null, sourceUrl: "https://www.nseindia.com/test",
});
// A capture must carry at least one row to be valid, so every feed here carries
// one for ANOTHER ticker — filtered out by the symbol selection — and a "clean"
// feed is a real capture that says nothing about this security.
const elsewhere = { ...raw("dividend", "2026-09-01", "Dividend"), id: "dividend:elsewhere", ticker: "ELSEWHERE", company: "Another company" };
const feed = (rows: unknown[]): ActionFeed => {
  const all = [...rows, elsewhere];
  return normalizeActionFeed({
    version: 1, capturedAt: "2026-09-23T10:00:00Z", requestedFrom: "2023-09-24", requestedTo: "2027-09-23",
    rowCount: all.length, rows: all,
    sources: { nse: { capturedAt: "2026-09-23T10:00:00Z" }, screener: { capturedAt: "2026-09-23T09:00:00Z" } },
  }, ["GATE"]);
};
const quotes = (symbol = "GATE", tradedAt = "2026-09-23T09:00:00Z"): QuoteFeed => ({
  asOf: "2026-09-23T10:00:00Z", missing: [], pending: [], fresh: 1, stale: 0, quotes: { [symbol]: {
    price: 11, tradedAt, prevClose: 10.5, open: 10.5, dayLow: 10.5, dayHigh: 11, low52: null, high52: null,
    marketCap: null, volume: 1, yearChangePct: null, ageS: 0, source: "upstox",
  } },
});
const run = (p: Position, q: QuoteFeed | null, f: ActionFeed | null) => {
  const out = applyCorporateActionQuotes([p], accounts, q, f);
  return { priced: out.positions[0], plan: out.returns.get(positionActionKey(p)), returns: out.returns };
};
const clean = feed([]);

ok("a quote that arrives and nothing blocks goes live, and nothing is withheld", () => {
  const { priced, returns } = run(base, quotes(), clean);
  assert.equal(priced.live, true);
  assert.equal(liveWithheldReason(base, returns), null);
});

ok("sales recorded after the statement: the quote ARRIVED and is held back, in the gate's words", () => {
  const p = { ...base, realizedLotsAfter: 2 };
  const { priced, returns } = run(p, quotes(), clean);
  assert.equal(priced.live, false, "the statement mark stays");
  const why = liveWithheldReason(p, returns);
  assert.ok(why && /Sales are recorded after this statement/.test(why), String(why));
});

ok("a demerger after the statement holds the quote back, and the reason is the gate's own open question", () => {
  const f = feed([raw("demerger", "2026-09-04", "Demerger")]);
  const { priced, returns, plan } = run(base, quotes(), f);
  assert.equal(priced.live, false);
  const why = liveWithheldReason(base, returns) ?? "";
  // A demerger credits new shares the feed cannot allocate to this holding, so
  // the gate asks for reconciliation or a newer statement…
  assert.ok(/reconciliation|newer holding statement/.test(why), why);
  // …and the helper says exactly what the gate says, not a paraphrase of it.
  assert.equal(why, [...new Set(plan!.quantityIssues)].join(". "));
});

// Stage 10gr: EMA Partners on the ICICI NSDL demat was ranked "by % move only ·
// share count unverified" because a buyback after its statement was gated like
// a share event. A buyback buys only what a holder tenders, and a tender is a
// sale the account's own record carries.
ok("a buyback after the statement changes no share count on its own: the quote goes live and the event is listed as the holder's election", () => {
  const f = feed([raw("buyback", "2026-09-04", "Buyback · Tender Offer")]);
  const { priced, returns, plan } = run(base, quotes(), f);
  assert.equal(priced.live, true);
  assert.equal(priced.quantity, base.quantity, "the statement's quantity stands");
  assert.equal(liveWithheldReason(base, returns), null);
  assert.deepEqual(plan!.lines.map((l) => l.status), ["elective"]);
  assert.ok(/tendered/.test(plan!.lines[0].reason ?? ""), String(plan!.lines[0].reason));
});

ok("…and a buyback beside sales the account records after the statement is still held back, for those sales", () => {
  const p = { ...base, realizedLotsAfter: 1 };
  const { priced, returns } = run(p, quotes(), feed([raw("buyback", "2026-09-04", "Buyback")]));
  assert.equal(priced.live, false);
  assert.ok(/Sales are recorded after this statement/.test(liveWithheldReason(p, returns) ?? ""));
});

// Stage 10hb: "Review's 116,462" — the family, 22 Oct 2026. Yash Highvoltage's
// ICICI NSDL statement of 31 Mar held 138,462 and the review rolled it on its
// June sales. The account's own statement of 17 Nov 2026 now holds 90,212 — its
// latest snapshot, superseding the 31 Oct 104,462 (Stage 10ql) — so the statement
// is the count and nothing rolls. The BSE quote marks it.
ok("Yash Highvoltage is the 17 Nov statement's 90,212 shares: nothing rolls, and its BSE quote marks them", () => {
  const y = BOOK_POSITIONS.find((x) => x.securityKey === "yash-highvoltage")!;
  assert.equal(y.quantity, 90212, "the 17 Nov statement's own count");
  assert.equal(y.rolledForward, undefined, "no sale on any record falls after the statement");
  // A capture and a quote after the 17 Nov statement: one dated before it is held back.
  const f = normalizeActionFeed({
    version: 1, capturedAt: "2026-11-18T10:00:00Z", requestedFrom: "2023-11-19", requestedTo: "2027-11-18",
    rowCount: 1, rows: [elsewhere],
    sources: { nse: { capturedAt: "2026-11-18T10:00:00Z" }, screener: { capturedAt: "2026-11-18T09:00:00Z" } },
  }, ["GATE"], ["INE00GK01023"]);
  const after = quotes("GATE", "2026-11-18T09:00:00Z");
  const q: QuoteFeed = { ...after, asOf: "2026-11-18T10:00:00Z", quotes: { "BSE:YASHHV": { ...after.quotes.GATE, price: 950, prevClose: 940 } } };
  const out = applyCorporateActionQuotes([y], BOOK_ACCOUNTS as Account[], q, f);
  const live = out.positions[0];
  assert.equal(liveWithheldReason(y, out.returns), null);
  assert.equal(live.live, true);
  assert.equal(live.quantity, 90212);
  assert.equal(live.marketValue, 90212 * 950);
  assert.equal(live.dayChange, 90212 * 10);
  // Its cost is recovered (Stage 10qo): the register's purchase, less the shares the
  // ICICI trade book sold. The quote moves the value; cost, realised and cost sold do not.
  assert.equal(live.costBasis, y.costBasis);
  assert.ok(Math.abs(live.returnPct! - fifoReturnPct(live.marketValue, y.costBasis, y.realizedPnL, y.costOfUnitsSold, y.dividendReceived)!) < 1e-9,
    "the recovered cost strikes the return on the quote");
  const offline = applyCorporateActionQuotes([y], BOOK_ACCOUNTS as Account[], null, f).positions[0];
  assert.equal(offline.quantity, 90212);
  assert.equal(offline.marketValue, y.marketValue, "without a quote the statement's own value stands");
});

// Stage 10he: Goldstandard's statement prints Poojaa Precision with neither an
// ISIN nor an NSE symbol, so the capture could never be asked about it and its
// BSE quote was held back as "outside the feed's coverage". Asked about by its
// listing's ISIN, it goes live; a capture that was not asked still holds it.
ok("Poojaa Precision is covered by its listing's ISIN, and goes live on its BSE quote", () => {
  const p = BOOK_POSITIONS.find((x) => x.securityKey === "poojaa-precision-engineering")!;
  const capture = (isins: string[]) => normalizeActionFeed({
    version: 1, capturedAt: "2026-10-21T10:00:00Z", requestedFrom: "2023-10-22", requestedTo: "2027-10-21",
    rowCount: 1, rows: [elsewhere],
    sources: { nse: { capturedAt: "2026-10-21T10:00:00Z" }, screener: { capturedAt: "2026-10-21T09:00:00Z" } },
  }, ["GATE"], isins);
  const mark = p.marketValue / p.quantity!;
  const q: QuoteFeed = { ...quotes("GATE", "2026-10-21T09:00:00Z"), asOf: "2026-10-21T10:00:00Z",
    quotes: { "BSE:PPEL": { ...quotes().quotes.GATE, price: mark * 1.02, prevClose: mark, tradedAt: "2026-10-21T09:00:00Z" } } };
  const asked = applyCorporateActionQuotes([p], BOOK_ACCOUNTS as Account[], q, capture(["INE288301026"]));
  assert.equal(liveWithheldReason(p, asked.returns), null);
  assert.equal(asked.positions[0].live, true);
  const notAsked = applyCorporateActionQuotes([p], BOOK_ACCOUNTS as Account[], q, capture([]));
  assert.ok(/outside the saved feed's coverage/.test(liveWithheldReason(p, notAsked.returns) ?? ""));
});

// The capture below is verified through 23 Sep (its sources' own dates). A
// share event is announced well ahead of its ex-date, so a capture a few days
// behind the quote cannot hide one (`SHARE_EVENT_LEAD_DAYS`): the price goes
// live and only the DIVIDEND side waits. Further behind than that, the price
// itself is held back — and the helper must follow the gate both ways.
const quoteDay = (days: number) =>
  new Date(Date.parse("2026-09-23T05:00:00Z") + days * 86_400_000).toISOString();

ok("a quote dated FURTHER beyond the event capture than a share event's lead is held back — the capture does not reach its day", () => {
  const { priced, returns } = run(base, quotes("GATE", quoteDay(SHARE_EVENT_LEAD_DAYS + 2)), clean);
  assert.equal(priced.live, false);
  assert.ok(/does not cover the valuation date/.test(liveWithheldReason(base, returns) ?? ""));
});

ok("a quote ONE day beyond the capture goes live, nothing is withheld, and the gap is named on the dividend side only", () => {
  const { priced, returns, plan } = run(base, quotes("GATE", quoteDay(1)), clean);
  assert.equal(priced.live, true, "a short lag cannot hide a split or bonus");
  assert.equal(liveWithheldReason(base, returns), null, "…so no reason for withholding is claimed");
  assert.ok(plan!.incomeIssues.some((x) => /does not cover the valuation date/.test(x)), plan!.incomeIssues.join(" | "));
  assert.ok(!plan!.quantityIssues.some((x) => /does not cover the valuation date/.test(x)), plan!.quantityIssues.join(" | "));
});

ok("before the corporate-action evidence loads, a quote that arrived is held back and says so", () => {
  const { priced, returns } = run(base, quotes(), null);
  assert.equal(priced.live, false);
  assert.ok(/Waiting for corporate-action evidence/.test(liveWithheldReason(base, returns) ?? ""));
});

ok("NO QUOTE ARRIVED: the helper claims nothing, even where the gate has open questions", () => {
  const p = { ...base, realizedLotsAfter: 2 };
  const { returns, plan } = run(p, quotes("OTHER"), clean);
  assert.ok(plan && plan.quantityIssues.length > 0, "the gate still has its open question");
  assert.equal(liveWithheldReason(p, returns), null, "…but no quote was held back, so none is claimed");
  assert.ok(plan!.incomeIssues.some((x) => /No live quote arrived/.test(x)), plan!.incomeIssues.join(" | "));
  assert.ok(!plan!.incomeIssues.some((x) => /pending share reconciliation/.test(x)));
});

ok("NO NSE SYMBOL: the reason is that it can never be priced live — never 'pending share reconciliation'", () => {
  const p = { ...base, symbol: null, securityKey: "gate-no-symbol-anywhere", isin: null };
  const { plan, returns } = run(p, quotes(), clean);
  assert.equal(liveWithheldReason(p, returns), null);
  assert.ok(plan!.incomeIssues.some((x) => /No NSE symbol resolves/.test(x)), plan!.incomeIssues.join(" | "));
  assert.ok(!plan!.incomeIssues.some((x) => /pending share reconciliation/.test(x)), plan!.incomeIssues.join(" | "));
});

ok("a fund is never gated, so nothing is ever withheld for one", () => {
  const p = { ...base, assetClass: "Mutual Fund" as const };
  const { returns } = run(p, quotes(), null);
  assert.equal(liveWithheldReason(p, returns), null);
});

ok("THE BOOK: a share sold after its statement that the tape did NOT roll forward is withheld, by that reason — and one it did roll is not (Stage 10dw)", () => {
  const all = BOOK_POSITIONS.filter((x) => x.assetClass === "Equity" && (x.realizedLotsAfter ?? 0) > 0);
  assert.ok(all.length > 0, "the book carries holdings sold after their statement");
  const after = all.filter((x) => !x.rolledForward);
  const rolledOn = all.filter((x) => x.rolledForward && x.rolledForward.quantity > 0 && symbolFor(x));
  assert.ok(rolledOn.length > 0, "and at least one the tape rolled forward and still holds");
  const rq: QuoteFeed = { asOf: "2026-09-23T10:00:00Z", missing: [], pending: [], fresh: rolledOn.length, stale: 0, quotes: {} };
  for (const x of rolledOn) rq.quotes[symbolFor(x)!] = { ...quotes().quotes.GATE, price: (x.currentPrice ?? 1) * 1.1 };
  const rOut = applyCorporateActionQuotes(rolledOn, BOOK_ACCOUNTS as Account[], rq, clean);
  for (const x of rolledOn) {
    assert.ok(!/Sales are recorded after this statement/.test(liveWithheldReason(x, rOut.returns) ?? ""), `${x.securityKey} is rolled, never held back for its sales`);
  }
  if (after.length === 0) return;
  const q: QuoteFeed = { asOf: "2026-09-23T10:00:00Z", missing: [], pending: [], fresh: after.length, stale: 0, quotes: {} };
  for (const x of after) {
    const s = symbolFor(x);
    if (!s) continue;
    q.quotes[s] = { ...quotes().quotes.GATE, price: (x.currentPrice ?? 1) * 1.1 };
  }
  const out = applyCorporateActionQuotes(after, BOOK_ACCOUNTS as Account[], q, clean);
  const quoted = after.filter((x) => symbolFor(x));
  for (const x of quoted) {
    assert.ok(/Sales are recorded after this statement/.test(liveWithheldReason(x, out.returns) ?? ""), x.securityKey);
  }
});

console.log(`\nlive price gate: ${passed} passed, 0 failed`);
