// THE REGISTER'S PAYMENTS AND THE ACCOUNT'S OWN PRICED TRADES, WITNESSED BY THE
// DEPOSITORY — and a PMS mandate's custody demat counted once (Stage 10qo).
//
// Read off the committed register and Ajay's committed ICICI statements, then
// broken on copies of them: every record must refuse when the depository's
// opening, a credit, a debit, its close, or a register amount stops tying.
import assert from "node:assert/strict";
import fs from "node:fs";
import { fromDepositoryWindow } from "../../lib/recoverHoldingCosts.mjs";
import { readRegisterWorkbook } from "../../lib/registerRecords.mjs";
import { dropPmsCustodyDemats } from "../../lib/pmsCustodyDemats.mjs";

const wb = readRegisterWorkbook(".");
const ICICI = "icici-bank-nsdl-demat-49794950";
const acct = { accountId: ICICI, provider: "ICICI Bank (NSDL demat)", accountNo: "49794950", owner: "Ajay Jaisinghani" };
const audit = (k, f = "document.json") => JSON.parse(fs.readFileSync(`public/audit/${k}/${f}`, "utf8"));
const window = audit(`${ICICI}-2026-11-17-demat-transactions`);
const clone = (x) => structuredClone(x);
const at = (w, isin) => w.positionsAsOf.find((p) => p.isin === isin);
const run = (t, { docs = [window], holdingTrades = {}, register = wb } = {}) => fromDepositoryWindow(t, acct, { wb: register, docs, holdingTrades });
const hold = (isin, securityKey, quantity) => ({ accountId: ICICI, isin, securityKey, quantity, asOf: "2026-11-17" });

// ── ESDS: three register payments, the third's units the depository's credit ──
const esds = hold("INE0DRI01029", "esds-software-solution-limited-eq-new-fv-rs-1", 330898);
const e = run(esds);
assert.equal(e.record?.costBasis, 52290974, "ESDS: 2,59,740 × 154 + 60,976 × 164 + 10,182 × 225");
assert.deepEqual(e.record.heldPurchases, { first: "2024-09-17", last: "2025-01-29", lots: 3 });
assert.equal(e.record.cashRecord.length, 4, "the TDS paid to the government is its own dated payment");
assert.equal(e.record.cashRecord.reduce((s, c) => s + c.amount, 0), 52290974);
assert.ok(e.record.notes.some((n) => /10224 AT A PRICE OF RS\. 224/.test(n)), "the register's own mismatched description is named, not hidden");
{
  const w = clone(window);
  w.transactions.find((x) => x.isin === esds.isin && x.date === "2025-02-06" && x.side === "receipt").quantity = 10183;
  assert.match(run(esds, { docs: [w] }).reason, /does not credit 10182/, "the third lot's units are the depository's, or nothing");
}
{
  const w = clone(window);
  at(w, esds.isin).opening = 320000;
  assert.match(run(esds, { docs: [w] }).reason, /holds 3,20,000 units on 2025-01-01/);
}
assert.match(run({ ...esds, quantity: 330899 }).reason, /closes on 3,30,898/);
assert.match(run({ ...esds, asOf: "2026-11-18" }).reason, /runs to the holding's own date/);
{
  const bad = clone(wb);
  const sheet = bad.sheets.find((s) => s.name.trim() === "AJAY SIR - AARTI");
  const r = sheet.rows.findIndex((x) => String(x[0]).trim() === "23b");
  const col = sheet.rows.find((x) => x.includes("INVESTMENT AMOUNT")).indexOf("INVESTMENT AMOUNT");
  sheet.rows[r][col] = 2291950;
  assert.match(run(esds, { register: bad }).reason, /is not the ₹22,91,950 paid/);
}

// ── Yash: one register purchase, every later sale on the ICICI trade book ──
const tb = audit(`${ICICI}-2026-11-03-transaction-statement-trade-book`, "trade-book.json").rows.slice(1);
const yashSells = tb.filter((r) => r[1] === "YASHIG").map((r) => ({ date: r[0], side: r[2], quantity: r[3], amount: Math.round((r[4] - r[5]) * 100) / 100 }));
const yash = hold("INE00GK01023", "yash-highvoltage", 90212);
const y = run(yash, { holdingTrades: { [`${ICICI}|yash-highvoltage`]: yashSells } });
assert.equal(yashSells.reduce((s, x) => s + x.quantity, 0), 48250);
assert.equal(y.record?.costBasis, 6515367.58, "90,212 of 1,38,462 shares bought for ₹1,00,00,120");
assert.equal(y.record.costOfUnitsSold, 3484752.42);
assert.ok(y.record.realizedPnL > 0 && y.record.cashRecord.length === 2 + yashSells.length);
assert.match(run(yash, { holdingTrades: { [`${ICICI}|yash-highvoltage`]: yashSells.slice(1) } }).reason, /debits 48,250 units/, "a sale missing from the trade book refuses the record");

// ── Federal Bank: one trade-book buy is every share; City Union is not ──
const fed = hold("INE171A01029", "federal-bank", 90361);
const f = run(fed, { holdingTrades: { [`${ICICI}|federal-bank`]: [{ date: "2026-07-02", side: "buy", quantity: 90361, amount: 29968197.09 }] } });
assert.equal(f.record?.costBasis, 29968197.09);
assert.deepEqual(f.record.unitRecord, [{ date: "2026-07-02", units: 90361 }]);
assert.match(run(fed, { holdingTrades: { [`${ICICI}|federal-bank`]: [{ date: "2026-07-02", side: "buy", quantity: 90000, amount: 1 }] } }).reason, /361 arrived on no priced record/);
const cub = hold("INE491A01021", "city-union", 104400);
const cubBuys = [50000, 19008, 10275].map((q) => ({ date: "2026-07-02", side: "buy", quantity: q, amount: q * 217 }));
assert.match(run(cub, { holdingTrades: { [`${ICICI}|city-union`]: cubBuys } }).reason, /25,117 arrived on no priced record/);

// ── Indian Bank: credited with no price — named, never costed; nothing at all → no claim ──
const ib = hold("INE562A01011", "indian-bank", 27200);
assert.match(run(ib, { holdingTrades: { [`${ICICI}|federal-bank`]: [] } }).reason, /credits 27,200 of its 27,200 units from 2026-07-02 .* no trade book/);
assert.equal(run(ib), null, "an account with no priced trade and no register lot makes no claim here");

// ── Borosil: warrants at ₹530, a quarter paid, converted — a cost, no dated cash ──
const b = run(hold("INE666D01022", "borosil-renewables", 283018));
assert.equal(b.record?.costBasis, 149999540);
assert.equal(b.record.cashRecord, undefined, "the balance paid on conversion is undated, so no money-weighted return");
assert.deepEqual(b.record.heldPurchases, { first: "2025-02-13", last: "2026-11-02", lots: 1 });
console.log("depositoryCostRecovery: register lots, trade-book trades and the depository window tie, and every broken copy refuses");

// ── A PMS mandate's custody demat ───────────────────────────────────────────
const accounts = () => [
  { accountId: "d", ownerId: "o", owner: "O", provider: "Bank (NSDL demat)", accountNo: "1", asOf: "2026-11-14", engagement: "Direct", noPositionsReason: null },
  { accountId: "m", ownerId: "o", owner: "O", provider: "Manager", accountNo: "9", asOf: "2026-10-06", engagement: "PMS", noPositionsReason: null },
];
const line = (accountId, i, quantity) => ({ accountId, isin: `INE00000${i}`, securityKey: `s${i}`, security: `S${i}`, quantity, marketValue: 100, assetClass: "Equity" });
const book = (differ) => [
  ...Array.from({ length: 10 }, (_, i) => line("d", i, i < differ ? 999 : 10)),
  ...Array.from({ length: 10 }, (_, i) => line("m", i, 10)),
];
const LINK = [{ dematAccountId: "d", mandateAccountId: "m", ownerId: "o", evidence: "the statement says so" }];
{
  const ps = book(1), as = accounts(), notes = [], unvalued = [{ accountId: "d" }];
  dropPmsCustodyDemats(ps, unvalued, as, notes, LINK);
  assert.equal(ps.filter((p) => p.accountId === "d").length, 0, "the custody copy is not counted");
  assert.equal(ps.filter((p) => p.accountId === "m").length, 10, "the mandate's own lines stay");
  assert.equal(unvalued.length, 0);
  assert.match(as[0].noPositionsReason, /^this demat is the custody account of O's Manager PMS \(9\): 9 of its 10 lines/);
  assert.match(as[0].noPositionsReason, /S0 999 \(the manager's 10\)/);
}
assert.throws(() => dropPmsCustodyDemats(book(3), [], accounts(), [], LINK), /only 7 of its 10 lines/, "a demat that is not the mandate's stops the build");
assert.throws(() => dropPmsCustodyDemats(book(0), [], accounts().map((a) => (a.accountId === "m" ? { ...a, engagement: "Direct" } : a)), [], LINK), /not PMS/);
assert.throws(() => dropPmsCustodyDemats(book(0), [], accounts().map((a) => (a.accountId === "d" ? { ...a, ownerId: "x" } : a)), [], LINK), /not both o's/);
{
  const ps = book(0).filter((p) => p.accountId === "m");
  dropPmsCustodyDemats(ps, [], accounts().filter((a) => a.accountId === "m"), [], LINK);
  assert.equal(ps.length, 10, "no demat statement in the drop: nothing to do");
}
console.log("pmsCustodyDemats: a custody demat is dropped only where nearly every line is the mandate's at the same units");
