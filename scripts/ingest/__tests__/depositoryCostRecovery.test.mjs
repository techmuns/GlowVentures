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
{
  // A MANAGER THAT TRADED BETWEEN ITS STATEMENTS: a declared link at 70% is still
  // its custody account — counted once and named as drifted, never a stopped
  // build (a routine upload the month a mandate rebalanced must still publish).
  const ps = book(3), notes = [];
  const review = dropPmsCustodyDemats(ps, [], accounts(), notes, LINK);
  assert.equal(ps.filter((p) => p.accountId === "d").length, 0, "a declared custody demat is counted once even as it drifts");
  assert.deepEqual(review.drifted.map((o) => [o.dematAccountId, o.matched, o.lines]), [["d", 7, 10]]);
}
assert.throws(() => dropPmsCustodyDemats(book(6), [], accounts(), [], LINK), /only 4 of its 10 lines.*not the mandate's custody account as declared/,
  "a demat mostly not the mandate's is a wrong declaration, and stops the build");
assert.throws(() => dropPmsCustodyDemats(book(0), [], accounts().map((a) => (a.accountId === "m" ? { ...a, engagement: "Direct" } : a)), [], LINK), /not PMS/);
assert.throws(() => dropPmsCustodyDemats(book(0), [], accounts().map((a) => (a.accountId === "d" ? { ...a, ownerId: "x" } : a)), [], LINK), /not both o's/);
{
  const ps = book(0).filter((p) => p.accountId === "m");
  dropPmsCustodyDemats(ps, [], accounts().filter((a) => a.accountId === "m"), [], LINK);
  assert.equal(ps.length, 10, "no demat statement in the drop: nothing to do");
}
console.log("pmsCustodyDemats: a custody demat is dropped only where nearly every line is the mandate's at the same units");

// ── What on file names a holding (Stage 10qo, `costEvidence.mjs`) ────────────
import { namesMatch, nameTokens, costEvidenceFor, evidenceKey } from "../../lib/costEvidence.mjs";
import { custodyOverlaps } from "../../lib/pmsCustodyDemats.mjs";
assert.ok(namesMatch("ESDS SOFTWARE SOLUTION LIMITED - EQ NEW FV RS .1/", "ESDS PARTNERS LLC"), "a distinctive first word names the company");
assert.ok(namesMatch("YASH HIGHVOLTAGE LIMITED - EQ NEW FV RS. 5/", "KEYUR GIRISHCHANDRA SHAH- YASH HIGH VOLTAGE"), "two words run together are one");
assert.ok(namesMatch("BOROSIL RENEWABLES LIMITED - EQ NEW FV RE. 1/", "BOROSIL RENEWABLE LTD"));
assert.ok(namesMatch("INDIAN BANK - EQ", "Indian Bank"));
assert.ok(!namesMatch("INDIAN BANK - EQ", "Indian Energy Exchange Ltd"), "a common first word needs the second");
assert.ok(!namesMatch("HDFC ASSET MANAGEMENT COMPANY LIMITED", "HDFC Bank Ltd"));
assert.ok(!namesMatch("TATA MOTORS LIMITED", "Tata Steel Ltd"), "two words, both required, where the first is common");
assert.ok(namesMatch("DEEPAK FERTS_ CHM", "Deepak Nitrite Ltd"), "a candidate only: recovery's exact unit tie, not the spelling, picks the security");
// ONE-WORD NAMES (Stage 10qo): "BSE" is three letters and an exchange's name, and
// was invisible — Ajay's 40,000 BSE shares had rows on file nothing found.
assert.deepEqual(nameTokens("BSE LIMITED-EQ 2/"), ["bse"], "a name that is only an exchange's is that exchange");
assert.ok(namesMatch("BSE LIMITED-EQ 2/", "BSE Ltd"));
assert.ok(!namesMatch("BSE LIMITED-EQ 2/", "BSE Sensex ETF"), "where other words follow, BSE is furniture");
assert.ok(namesMatch("ITC LIMITED", "ITC Ltd"), "a one-word name is matched where the source begins with it");
assert.ok(!namesMatch("ITC LIMITED", "Mitcon Consultancy"));
assert.ok(namesMatch("TATAMOTORS", "Tata Motors Ltd"), "an exchange symbol is two words run together");
// AN ANGEL VEHICLE IS NOT THE COMPANY: every AL Trust series matched every other.
assert.ok(namesMatch("AL TRUST - Tamasha -FC - Restricted Transferability", "TAMASHA"));
assert.ok(!namesMatch("AL TRUST - Tamasha -FC - Restricted Transferability", "AL TRUST - KARBAN ENVIROTECH (RUV)."));
assert.ok(namesMatch("AL TRUST - Forbidden Foods - Restricted Transferability", "AL TRUST - FORBIDDEN FOODS"));
{
  const row = (source, name, ownerId, units, r) => ({ source, path: `${source}.xlsx`, sheet: "S", row: r, ownerId, name, text: name, units });
  const index = { byOwner: new Map([["o", [
    row("mopwm", "Finolex Cables Ltd", "o", 3233, 992), row("mopwm", "Finolex Cables Ltd", "o", -3233, 993),
    row("register", "ESDS PARTNERS LLC", "o", null, 56), row("review", "Kingfa Science & Technology Ltd.", "o", 100, 7)]]]) };
  const t = (security, isin, extra = {}) => ({ accountId: "a", securityKey: security.toLowerCase().replace(/\W+/g, "-"), security, isin, quantity: 5, ...extra });
  assert.deepEqual(costEvidenceFor(t("FINOLEX CABLES LIMITED", "INE235A01022"), { ownerId: "o", index }), [], "a round trip sold to nil bought none of today's units");
  assert.deepEqual(costEvidenceFor(t("ESDS SOFTWARE SOLUTION LIMITED", "INE0DRI01029"), { ownerId: "o", index }).map((e) => [e.source, e.rows]), [["register", [56]]]);
  assert.deepEqual(costEvidenceFor(t("ESDS SOFTWARE SOLUTION LIMITED", "INE0DRI01029"), { ownerId: "x", index }), [], "another owner's rows are not this holding's");
  const tr = costEvidenceFor(t("KINGFA SCIENCE-EQ", "INE473D01015"), { ownerId: "o", index, holdingTrades: { "a|kingfa-science-eq": [{ side: "buy" }] },
    positions: [{ accountId: "b", isin: "INE473D01015", quantity: 5, costBasis: 1, security: "Kingfa" }], accountById: new Map([["b", { ownerId: "o" }]]) });
  assert.deepEqual(tr.map((e) => e.source), ["review", "trades", "twin"], "the review's rows, the account's own trades and a costed twin all count");
  assert.equal(evidenceKey(tr.slice(0, 1)), "review:S:1 rows 7–7");
}
{
  // Undeclared: a demat whose lines are a mandate's at the same units is counted
  // once and reported; three shared lines short of custody are a possible double count.
  const accounts = [
    { accountId: "d", ownerId: "o", owner: "O", provider: "Bank (NSDL demat)", accountNo: "1", asOf: "2026-11-14", engagement: "Direct", noPositionsReason: null },
    { accountId: "e", ownerId: "o", owner: "O", provider: "Bank (NSDL demat)", accountNo: "2", asOf: "2026-11-14", engagement: "Direct", noPositionsReason: null },
    { accountId: "m", ownerId: "o", owner: "O", provider: "Manager", accountNo: "9", asOf: "2026-10-06", engagement: "PMS", noPositionsReason: null },
  ];
  const line = (accountId, i, quantity) => ({ accountId, isin: `INE00000${i}`, securityKey: `s${i}`, security: `S${i}`, quantity, marketValue: 100, assetClass: "Equity" });
  const ps = [...Array.from({ length: 6 }, (_, i) => line("d", i, 10)), ...Array.from({ length: 8 }, (_, i) => line("e", i, i < 3 ? 10 : 7)),
    ...Array.from({ length: 6 }, (_, i) => line("m", i, 10))];
  const isDepository = (a) => /demat/.test(a.provider);
  assert.deepEqual(custodyOverlaps(ps, accounts, isDepository).map((o) => [o.dematAccountId, o.matched, o.custody]), [["d", 6, true], ["e", 3, false]]);
  const notes = [], review = dropPmsCustodyDemats(ps, [], accounts, notes, [], isDepository);
  assert.deepEqual(review.detected.map((o) => o.dematAccountId), ["d"], "found without a declaration, and not counted twice");
  assert.equal(ps.filter((p) => p.accountId === "d").length, 0);
  assert.match(accounts[0].noPositionsReason, /detected by the build, not yet declared/);
  assert.deepEqual(review.partial.map((o) => o.dematAccountId), ["e"], "three lines in common: both counted, and named");
  assert.equal(ps.filter((p) => p.accountId === "e").length, 8);
  assert.ok(notes.some((n) => /possible double count/.test(n)));
}
console.log("costEvidence: rows on file are matched by owner and name, round trips are not purchases, and custody copies are found undeclared");

// ── The register's payments where the units they state are the units held ────
// (Stage 10qo): Bharat's AL Trust units of Tamasha and Forbidden Foods.
import { fromRegisterUnits, statedUnits } from "../../lib/recoverHoldingCosts.mjs";
{
  assert.equal(statedUnits("7500 EQUITY SHARES OF 1000 EACH"), 7500);
  assert.equal(statedUnits("NO OF UNITS 10000"), 10000);
  assert.equal(statedUnits("TOTAL - 1,38,462 EQUITY SHARES OF RS. 10"), 138462);
  assert.equal(statedUnits("664 CCPS - PER PRICE SHARE 26,383"), 664);
  assert.equal(statedUnits("COMMITMENT OF 25 LAKHS"), null, "a commitment states no units");
  const BHARAT = { accountId: "hdfc-bank-nsdl-demat-22025655", ownerId: "bharat-jaisinghani", owner: "Bharat Jaisinghani" };
  const al = (isin, securityKey, security, quantity) => ({ accountId: BHARAT.accountId, isin, securityKey, security, quantity, asOf: "2026-11-14" });
  const tamasha = al("INF0RLL22PC7", "al-trust-tamasha-fc-restricted-transferability", "AL TRUST - Tamasha -FC - Restricted Transferability", 7500);
  const t = fromRegisterUnits(tamasha, BHARAT, { wb });
  assert.equal(t.record?.costBasis, 765000, "PVT INV row 2: 7,500 units for ₹7,65,000");
  assert.deepEqual(t.record.cashRecord, [{ date: "2020-08-20", side: "buy", amount: 765000 }], "a register date typed 20.08.2020 is read");
  assert.deepEqual(t.record.evidence, [{ path: "source/august-2026-f/NEW INVESTMENT SHEET.xlsx", sheet: "PVT INV", rows: [2] }]);
  const ff = fromRegisterUnits(al("INF0RLL22CH4", "al-trust-forbidden-foods-restricted-transferability", "AL TRUST - Forbidden Foods - Restricted Transferability", 5000), BHARAT, { wb });
  assert.equal(ff.record?.costBasis, 500000, "a written-off holding still held has the cost it was bought at");
  assert.match(fromRegisterUnits({ ...tamasha, quantity: 7400 }, BHARAT, { wb }).reason, /state 7500 units; 7400 are held/, "units short of the payments refuse");
  assert.match(fromRegisterUnits(tamasha, BHARAT, { wb, holdingTrades: { [`${BHARAT.accountId}|${tamasha.securityKey}`]: [{ side: "sell" }] } }).reason,
    /the account trades it/, "a traded holding is not costed off its payments alone");
  assert.equal(fromRegisterUnits(tamasha, { ...BHARAT, ownerId: "ajay-jaisinghani" }, { wb }), null, "another owner's payments never cost a holding");
}
console.log("registerUnits: a register payment costs a holding only where its stated units are every unit held");
