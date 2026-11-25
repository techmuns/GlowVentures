// LISTED DEMAT SHARES AT EACH DAY'S PUBLISHED CLOSE, IN THE BOOK LINE (Stage 10iz).
//   npm run test:family
//
// Struck on constructed books for each rule, then on the real book with a
// public-price fixture:
//
//   1. A demat the statement values keeps its other holdings at their statement
//      values and values its assumed shares at every close FROM the statement
//      date — that day at its own close, never at the statement's mark.
//   2. A gross dividend leaves the holding on its ex-date as money paid out, so
//      the line counts it once, as return.
//   3. A demat no statement values becomes its own investment and joins the
//      return on its statement date.
//   4. A later trade, a newer valuation of the account, or a missing price keeps
//      the holding off the published closes, with its reason; a price still
//      loading is counted as pending.
//   5. On the real book, the line's end level is the statement series' plus
//      exactly what the published closes add.
import assert from "node:assert/strict";
import { assumedBookNav, dematHoldings, ASSUMED_KEY } from "../assumedBookNav";
import { bookNavSeries, type NavUnit } from "../bookNav";
import { navIndexSeries } from "../navSeries";
import type { AssumedReturnBook } from "../assumedHoldingReturns";
import type { Account, Position } from "../types";
import type { ActionFeed } from "../corporateActions";
import type { MarketHistory } from "../marketReturns";
import { WHOLE_BOOK_NAV, BOOK_NAV_UNITS } from "../bookNavBook";
import { BOOK_ACCOUNTS, BOOK_POSITIONS } from "@/data/glowData";
import { shareCandidates } from "../depositoryShares";
import { marketInstruments } from "../useMarketReturns";
import { assumedHoldingBook } from "../assumedHoldingBook";
import { CAPTURE } from "./liveBook";

let fails = 0;
const ok = (name: string, pass: boolean, detail = "") => {
  if (!pass) { fails++; console.log(`FAIL ${name}${detail ? `: ${detail}` : ""}`); }
  else console.log(`ok   ${name}${detail ? ` — ${detail}` : ""}`);
};
const near = (a: number | null | undefined, b: number, eps = 1e-6) => a != null && Math.abs(a - b) <= eps;

// ── The constructed book ─────────────────────────────────────────────────────
const demat = { accountId: "d", owner: "Test owner", provider: "Test depository", accountNo: "1", asOf: "2026-03-31", engagement: "Direct" } as Account;
const bare = { accountId: "q", owner: "Second owner", provider: "Test depository", accountNo: "2", asOf: "2026-07-31", engagement: "Direct" } as Account;
const share = { accountId: "d", securityKey: "share", security: "Example share", symbol: "SHARE", isin: "INE000000001",
  assetClass: "Equity", marketSide: "listed", quantity: 10, marketValue: 5000, costBasis: null } as Position;
const kept = { ...share, securityKey: "kept", security: "Unlisted line", symbol: undefined, isin: "INE000000002", marketValue: 2000 } as Position;
const loose = { ...share, accountId: "q", securityKey: "loose", security: "Quantity-only share", symbol: "LOOSE", isin: "INE000000003", quantity: 4, marketValue: 0 } as Position;
const dates = ["2026-03-30", "2026-04-15", "2026-05-15", "2026-07-31", "2026-08-15", "2026-09-30"];
const history = (closes: number[]): MarketHistory => ({ ok: true, version: 2, symbol: "X.NS", isin: null, name: "X", source: "Public price fixture",
  basis: "adjusted-close", first: dates[0], last: dates.at(-1)!, t: dates, v: closes, c: closes, splits: [] });
const dividend = { id: "div", ticker: "SHARE", isin: share.isin!, company: "Example", type: "dividend", exDate: "2026-05-15", recordDate: null,
  purpose: "dividend", source: "fixture", sourceUrl: null, factor: null, cashPerShare: 5, issue: null };
const actions = { version: 1, capturedAt: "2026-10-01T00:00:00Z", requestedFrom: "2023-01-01", requestedTo: "2027-01-01",
  verifiedThrough: "2026-09-30", symbols: ["SHARE", "LOOSE"], isins: [], sourceUrl: "fixture", rows: [dividend] } as unknown as ActionFeed;
const book: AssumedReturnBook = {
  positions: [share, kept], unvalued: [{ accountId: "q", securityKey: "loose", isin: loose.isin, quantity: 4, asOf: "2026-07-31" } as never],
  trades: {}, moves: [], movements: {}, actions,
  instruments: new Map([["share", { key: "share", query: "symbol=SHARE" }], ["loose", { key: "loose", query: "symbol=LOOSE" }]]),
  histories: { share: history([300, 320, 330, 350, 360, 400]), loose: history([50, 52, 54, 55, 56, 60]) },
};
// The statement series' own unit for the demat: one mark, its statement's 7,000.
const unit: NavUnit = { key: "d", accountId: "d", securityKey: null, marks: [{ date: "2026-03-31", value: 7000, source: "book" }],
  flows: [], origin: null, originDated: false, atCost: false, recordTo: null, steps: [], bookValue: 7000 };
const other: NavUnit = { key: "fund", accountId: "fund", securityKey: null,
  marks: [{ date: "2026-03-31", value: 1000, source: "statement" }, { date: "2026-09-30", value: 1100, source: "statement" }],
  flows: [], origin: null, originDated: false, atCost: false, recordTo: "2026-09-30", steps: [], bookValue: 1100 };
const base = bookNavSeries([other, unit]);
const run = (b: AssumedReturnBook = book, units: NavUnit[] = [other, unit]) =>
  assumedBookNav({ units, series: base, accounts: [demat, bare], holdings: [share, kept, loose], book: b })!;

{
  const r = run();
  const d = r.series.coverage.units.find((u) => u.key === "d")!;
  const shares = r.series.coverage.units.find((u) => u.key === "d|assumed")!;
  ok("the demat's assumed share is valued at published closes, its other holding at its statement value",
    r.assumedCount === 2 && r.holdings.find((h) => h.securityKey === "kept")?.status === "statement");
  // 10 × 400 on 30 Sep, beside the 2,000 carried.
  ok("…to its last close in the window", near(shares?.endValue ?? null, 10 * 400) && near(d.endValue, 2000), `${shares?.endValue} + ${d.endValue}`);
  // REVIEW: a sibling priced every day must not make the carried holding look
  // freshly valued — it stays an investment of its own, at its statement date.
  ok("the holding left at its statement value keeps its statement date", d.lastValued === "2026-03-31" && shares.lastValued === "2026-09-30");
  ok("…and the statement book is unchanged by the split", near(r.series.coverage.statementBook, base.coverage.statementBook));
  const pts = r.series.points;
  const at = (date: string) => pts.find((p) => p.date === date);
  // The statement day is 10 × 300 + 2,000 = 5,000 — never the statement's 7,000.
  ok("the statement day is valued at that day's close, not at the statement's mark",
    near(at("2026-03-31")?.panelValue ?? null, 1000 + 2000 + 10 * 300));
  const idx = navIndexSeries(pts);
  // Link by link, each over the investments in it at both ends: the demat is
  // 2,000 carried + 10 × the close, the fund 1,000 → 1,100 on 30 Sep, and the
  // quantity-only demat (4 × its close) joins on 31 Jul and counts from there.
  //   31 Mar → 15 Apr  6,000 → 6,200
  //   15 Apr → 15 May  6,200 → 6,300, with 50 of dividend paid out
  //   15 May → 31 Jul  6,300 → 6,500 (the joining demat in neither end)
  //   31 Jul → 15 Aug  6,720 → 6,824
  //   15 Aug → 30 Sep  6,824 → 7,340
  const want = 100 * (6200 / 6000) * ((6300 + 50) / 6200) * (6500 / 6300) * (6824 / 6720) * (7340 / 6824);
  ok("the chain counts the dividend once, as money paid out on its ex-date", near(idx.at(-1)!.index, want, 1e-9),
    `${idx.at(-1)!.index.toFixed(4)} vs ${want.toFixed(4)}`);
  ok("…and the dividend is a flow on its ex-date", r.series.points.some((p) => p.date === "2026-05-15" && near(p.flowIn ?? 0, -50)));
  const q = r.series.coverage.units.find((u) => u.key === "q");
  ok("a demat no statement values is its own investment, joining on its statement date",
    q?.returnFrom === "2026-07-31" && q.entry === "valuation" && near(q.endValue, 4 * 60));
  ok("no step of an assumed demat is left unproven", r.series.points.every((p) => !(p.unreportedFlowValue ?? 0)));
  ok("the owners are named", r.owners.join("|") === "Second owner|Test owner");
}
{
  const r = run({ ...book, trades: { "d|share": [{ date: "2026-06-01", side: "sell", quantity: 5, price: 1, amount: 5 } as never] } });
  ok("a later sale keeps the share at its statement value", r.holdings.find((h) => h.securityKey === "share")?.status === "statement"
    && /later purchase, sale/.test(r.holdings.find((h) => h.securityKey === "share")?.reason ?? ""));
}
{
  const newer: NavUnit = { ...unit, marks: [...unit.marks, { date: "2026-06-30", value: 7500, source: "statement" }] };
  const r = run(book, [other, newer]);
  ok("a newer valuation of the account wins over units carried from an older statement",
    r.holdings.find((h) => h.securityKey === "share")?.status === "statement");
}
{
  // An account valued BEFORE its shares' statement too: that earlier value is
  // the whole account's and cannot be split, so the shares at their closes and
  // the listings no price reaches stay ONE investment, valued through the end.
  // It is never a carried part left at the statement date beside the shares.
  const earlier: NavUnit = { ...unit, marks: [{ date: "2026-01-31", value: 6500, source: "statement" }, ...unit.marks] };
  const r = run(book, [other, earlier]);
  const d = r.series.coverage.units.filter((u) => u.accountId === "d");
  ok("a demat valued before its shares' statement stays one investment, valued at the closes",
    d.length === 1 && d[0].key === "d" && d[0].lastValued === "2026-09-30" && near(d[0].endValue, 2000 + 10 * 400),
    d.map((u) => `${u.key} ${u.endValue} to ${u.lastValued}`).join("; "));
}
{
  const r = run({ ...book, histories: { loose: book.histories.loose } });
  ok("a price still loading is pending, never valued", r.pending === 1 && r.holdings.find((h) => h.securityKey === "share")?.pending === true);
}
{
  const r = run({ ...book, histories: { ...book.histories, loose: { ok: false, reason: "404" } } });
  ok("a quantity-only share with no price is in neither line", r.holdings.find((h) => h.securityKey === "loose")?.status === "left-out"
    && !r.series.coverage.units.some((u) => u.key === "q"));
  ok("…and a history that failed to load is marked for retry", r.holdings.find((h) => h.securityKey === "loose")?.retry === true);
}
{
  // REVIEW: money the account records after its statement has no place in a
  // daily mark of fixed shares, so the account stays on its statement.
  const withFlow: NavUnit = { ...unit, flows: [{ date: "2026-06-01", amount: 1500 }] };
  const r = run(book, [other, withFlow]);
  const h = r.holdings.find((x) => x.securityKey === "share");
  ok("an account recording money after its statement keeps its shares on the statement", h?.status === "statement"
    && /money in or out after its statement/.test(h.reason ?? "") && !r.series.coverage.units.some((u) => u.key === "d|assumed"));
}

// ── The real book, on a public-price fixture ─────────────────────────────────
{
  const holdings = dematHoldings(BOOK_ACCOUNTS, BOOK_POSITIONS, shareCandidates());
  ok("the demats are the depository and broking accounts holding shares, never a fund folio",
    new Set(holdings.map((p) => p.accountId)).size >= 5 && holdings.every((p) => !/mutual-fund/.test(p.accountId)));
  const end = WHOLE_BOOK_NAV.coverage.to!;
  const t: string[] = []; for (let ms = Date.parse("2026-01-01"); ms <= Date.parse(end); ms += 864e5) t.push(new Date(ms).toISOString().slice(0, 10));
  const c = t.map((_, i) => 100 + i * 0.05);
  const instruments = marketInstruments(holdings);
  const histories = Object.fromEntries([...instruments.values()].map((i) => [i.key, { ok: true, version: 2, symbol: i.key, isin: null,
    name: i.key.startsWith("fund:") ? "Fixture - Growth" : i.key, source: "fixture", basis: i.key.startsWith("fund:") ? "nav" : "adjusted-close",
    first: t[0], last: t.at(-1)!, t, v: c, c, splits: [] } as MarketHistory]));
  // The fixture's prices have no splits; the capture is read through the end.
  const feed = { ...CAPTURE, verifiedThrough: end, requestedTo: "2027-12-31",
    rows: CAPTURE.rows.filter((r: { type: string }) => r.type !== "split" && r.type !== "bonus") } as ActionFeed;
  const r = assumedBookNav({ units: BOOK_NAV_UNITS, series: WHOLE_BOOK_NAV, accounts: BOOK_ACCOUNTS, holdings,
    book: assumedHoldingBook({ actions: feed, instruments, histories }) })!;
  ok("the real demats' shares are valued at published closes", r.assumedCount > 0 && r.pending === 0,
    `${r.assumedCount} holdings, ${(r.assumedValue / 1e7).toFixed(2)} Cr`);
  // THE TIE: per demat, its end level less the statement series' is the
  // published closes' value less the statement values they replace — plus any
  // dividend dated after its last close and on or before the end.
  const stmt = new Map(WHOLE_BOOK_NAV.coverage.units.map((u) => [u.key, u.endValue ?? 0]));
  const byAccount = new Map<string, number>();
  for (const h of r.holdings.filter((x) => x.status === "assumed")) {
    const own = BOOK_POSITIONS.find((p) => p.accountId === h.accountId && p.securityKey === h.securityKey)?.marketValue ?? 0;
    byAccount.set(h.accountId, (byAccount.get(h.accountId) ?? 0) + h.value - own);
  }
  const endOf = (id: string) => r.series.coverage.units.filter((u) => u.accountId === id).reduce((a, u) => a + (u.endValue ?? 0), 0);
  const ties = [...byAccount].every(([id, delta]) => Math.abs(endOf(id) - (stmt.get(id) ?? 0) - delta) <= 1);
  ok("each demat's end value moves by exactly what its published closes add", ties);
  ok("…and the investments outside the demats are untouched", WHOLE_BOOK_NAV.coverage.units.every((u) =>
    byAccount.has(u.accountId) || Math.abs((r.series.coverage.units.find((x) => x.key === u.key)?.endValue ?? 0) - (u.endValue ?? 0)) <= 1e-6));
  // A DEMAT WHOSE STATEMENT PRICES ONLY SOME OF ITS LISTINGS SPLITS: the listings no
  // published price reaches stay one investment at the statement's own date, and the
  // priced shares are a second at their closes through the series' end — two units,
  // keyed `<id>` and `<id>|assumed`. 49794950 split until the 17 Nov 2026 batch valued
  // its whole listed sleeve at closes (its remainder fell to ≈ 0, so it is now one
  // unit at the end, not two); LKP Securities 98245, whose 31 Mar statement leaves an
  // unpriced remainder, is the real-book example of the split now (Stage 10ql). Where
  // an account was valued BEFORE the shares' statement its earlier value is the whole
  // account's and cannot be split; the constructed cases above keep that branch
  // covered. Found dynamically so the check follows whichever demat still splits.
  const splitId = [...new Set(r.series.coverage.units.filter((u) => u.key.endsWith(ASSUMED_KEY)).map((u) => u.accountId))]
    .find((id) => r.series.coverage.units.some((u) => u.key === id && u.accountId === id));
  const splitUnits = r.series.coverage.units.filter((u) => u.accountId === splitId);
  const splitKept = splitUnits.find((u) => u.key === splitId);
  const splitShares = splitUnits.find((u) => u.key === `${splitId}${ASSUMED_KEY}`);
  const splitAsOf = BOOK_ACCOUNTS.find((a) => a.accountId === splitId)?.asOf;
  ok("a demat first valued at its shares' own statement splits: the rest at that date, the shares at the closes",
    !!splitId && splitUnits.length === 2 && !!splitKept && !!splitShares && splitKept.lastValued === splitAsOf && splitShares.lastValued === end,
    `${splitId?.slice(-16) ?? "none"}: ` + splitUnits.map((u) => `${u.key.endsWith(ASSUMED_KEY) ? "shares" : "kept"} ${((u.endValue ?? 0) / 1e7).toFixed(2)} Cr to ${u.lastValued}`).join("; "));
  ok("every holding not valued this way says why", r.holdings.every((h) => h.status === "assumed" ? h.reason === null : !!h.reason));
  ok("the start days still include the series' first", r.starts[0] === WHOLE_BOOK_NAV.coverage.from);
}

if (fails) { console.log(`\n${fails} failing`); process.exit(1); }
console.log("\nall passing");
