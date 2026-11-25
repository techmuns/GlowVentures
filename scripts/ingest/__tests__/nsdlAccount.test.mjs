// ICICI NSDL Statement of ACCOUNT (Stage 10qi) — the depository movement ledger.
// Synthetic page grids throughout; the committed archive is checked at the end.
import assert from "node:assert/strict";
import fs from "node:fs";
import * as acct from "../providers/nsdlAccount.mjs";

// A page grid of rows, each row a list of {x,text} items. The reader takes the
// RIGHTMOST number as the running balance and the other as the amount, and the
// direction from the balance change — so only the order of the numbers matters,
// not their exact x. These x's mirror the real statement's columns.
const DATE = 12, TXN = 111, DESC = 214, AMT = 440, BAL = 595;
const r = (...items) => ({ y: 0, items: items.map(([x, text]) => ({ x, text: String(text) })) });
const isinRow = (isin, name) => r([DATE, "ISIN"], [TXN, isin], [DESC, name]);
const openRow = (sub, n) => r([14, sub], [490, "Opening Balance:"], [610, n.toFixed(3)]);
const closeRow = (n) => r([493, "Closing Balance:"], [610, n.toFixed(3)]);
const credit = (date, desc, amt, bal) => r([DATE, date], [TXN, "81000000000001"], [DESC, desc], [AMT, amt.toFixed(3)], [480, "Cr"], [BAL, bal.toFixed(3)]);
const debit = (date, desc, amt, bal) => r([DATE, date], [TXN, "10000000000001"], [DESC, desc], [501, amt.toFixed(3)], [BAL, bal.toFixed(3)]);

const HEAD = [
  "ICICI BANK LIMITED DP ID : IN302679",
  "Statement of Account from 01-Apr-2023 To 17-Nov-2026",
  "Name AARTI AJAY JAISINGHANI Client Id 36773776",
  "Category Non House Beneficiary Status Active",
  "Type / Sub Type Resident Ordinary BSDA : No",
].join("\n");

function gridOf(rows) {
  const text = HEAD + "\n" + rows.flatMap((row) => row.items.map((i) => i.text)).join(" ");
  return { pages: [{ page: 1, text, rows }] };
}

// ── A real-custody block: buys in, a sale delivery out, walk-verified ─────────
{
  const rows = [
    isinRow("INE001B01026", "KRBL LIMITED - EQ NEW F.V. RE.1/-"),
    openRow("Beneficiary", 0),
    credit("23/09/2025", "By CM NSE CLEARING LIMITED,T+1", 50000, 50000),
    credit("24/09/2025", "By CM NSE CLEARING LIMITED,T+1", 63000, 113000),
    debit("13/03/2026", "To ICICI SECURITIES LIMITED/ eDIS /Block", 113000, 0),
    closeRow(0),
  ];
  const d = acct.extract({ grid: gridOf(rows), meta: { docKey: "t" } });
  assert.deepEqual([d.accountNo, d.reportType, d.asOf], ["36773776", "demat-transactions", "2026-11-17"]);
  assert.equal(d.transactions.length, 3);
  const p = d.positionsAsOf.find((x) => x.isin === "INE001B01026");
  assert.deepEqual([p.opening, p.quantity], [0, 0], "opens 0, closes 0");
  assert.deepEqual([p.movements.unitsIn, p.movements.unitsOut], [113000, 113000], "the eDIS sale delivery is counted out");
  assert.equal(d.transactions.find((t) => t.side === "delivery").quantity, 113000);
}

// ── Lock-in rows are ENCUMBRANCE, never a transfer, even in a Beneficiary block ──
{
  const rows = [
    isinRow("INE1H7V01011", "PARTH ELECTRICALS & ENGINEERING LIMITED - EQ"),
    openRow("Beneficiary Pre IPO Shares 14-AUG-2026", 0),
    credit("27/05/2025", "By Private Placement", 59000, 59000),
    debit("06/08/2025", "By Incorporation of Lock-in", 59000, 0),
    credit("15/08/2026", "By Lock-In Release", 59000, 59000),
    closeRow(59000),
  ];
  const d = acct.extract({ grid: gridOf(rows), meta: { docKey: "t" } });
  const p = d.positionsAsOf.find((x) => x.isin === "INE1H7V01011");
  assert.deepEqual([p.opening, p.quantity], [0, 59000]);
  // The private placement is the only real inflow; the lock-in pair is encumbrance.
  assert.deepEqual([p.movements.unitsIn, p.movements.unitsOut], [59000, 0], "lock-in moves are not units in/out");
  assert.equal(p.movements.encumbrance, 2);
  const sides = d.transactions.map((t) => t.side);
  assert.equal(sides.filter((s) => s === "encumbrance").length, 2, "both lock-in rows are side=encumbrance");
  assert.ok(!d.transactions.some((t) => /Lock-in|Lock-In/.test(t.description) && t.side !== "encumbrance"),
    "no lock-in row carries a receipt/delivery side (cost recovery filters encumbrance)");
}

// ── A transit/lock sub-account's units are in no position total ───────────────
{
  const rows = [
    // eDIS staging: shares blocked then delivered, nets to zero — not a position.
    isinRow("INE153T01027", "BLS INTERNATIONAL SERVICES LIMITED - EQ NEW FV RE. 1/-"),
    openRow("Beneficiary - Blocked", 0),
    credit("12/03/2026", "By eDIS /Block Mechanism", 30000, 30000),
    debit("13/03/2026", "To ICICI SECURITIES LIMITED/ eDIS /Block", 30000, 0),
    closeRow(0),
    // the real custody: received from the market, delivered out
    isinRow("INE153T01027", "BLS INTERNATIONAL SERVICES LIMITED - EQ NEW FV RE. 1/-"),
    openRow("Beneficiary", 0),
    credit("30/09/2025", "By CM NSE CLEARING LIMITED,T+1", 30000, 30000),
    debit("13/03/2026", "To ICICI SECURITIES LIMITED/ eDIS /Block", 30000, 0),
    closeRow(0),
  ];
  const d = acct.extract({ grid: gridOf(rows), meta: { docKey: "t" } });
  const p = d.positionsAsOf.find((x) => x.isin === "INE153T01027");
  // Counted once, from the Beneficiary block only — the Blocked transit is excluded.
  assert.deepEqual([p.movements.unitsIn, p.movements.unitsOut], [30000, 30000], "the Blocked transit does not double the count");
}

// ── "No Transactions Present" is a read, measured-empty period, not a gap ─────
{
  const text = HEAD.replace("01-Apr-2023 To 17-Nov-2026", "01-Apr-2015 To 31-Mar-2019") + "\nNo Transactions Present For the Client.";
  const d = acct.extract({ grid: { pages: [{ page: 1, text, rows: [] }] }, meta: { docKey: "t" } });
  assert.deepEqual([d.transactions.length, d.positionsAsOf.length], [0, 0]);
  assert.ok(d.warnings.some((w) => w.code === "section-reported-empty"));
}

// ── A document that is not a Statement of Account is not this reader's ────────
assert.equal(acct.extract({ grid: { pages: [{ page: 1, text: "ICICI BANK LIMITED DP ID : IN302679\nStatement of Holding 31-Mar-2026", rows: [] }] } }), null);
assert.equal(acct.extract({ grid: { pages: [{ page: 1, text: "some other bank\nStatement of Account", rows: [] }] } }), null);

// ── The committed archive ─────────────────────────────────────────────────────
const AUDIT = "public/audit";
const read = (k) => JSON.parse(fs.readFileSync(`${AUDIT}/${k}/document.json`, "utf8"));
const AARTI = "icici-bank-nsdl-demat-36773776-2026-11-17-demat-transactions";
if (fs.existsSync(`${AUDIT}/${AARTI}`)) {
  const d = read(AARTI);
  assert.deepEqual([d.status, d.ownerId], ["ok", "aarti-jaisinghani"]);
  const pos = (isin) => d.positionsAsOf.find((p) => p.isin === isin);
  // KRBL and BLS bought and sold in full → closing 0; Polycab 62,500 → 55,500 (7,000 sold).
  assert.deepEqual([pos("INE001B01026").movements.unitsIn, pos("INE001B01026").movements.unitsOut, pos("INE001B01026").quantity], [113000, 113000, 0]);
  assert.deepEqual([pos("INE153T01027").movements.unitsIn, pos("INE153T01027").movements.unitsOut, pos("INE153T01027").quantity], [30000, 30000, 0]);
  assert.deepEqual([pos("INE455K01017").opening, pos("INE455K01017").movements.unitsOut, pos("INE455K01017").quantity], [62500, 7000, 55500]);
  // No lock-in / freeze row is ever a receipt or delivery.
  assert.ok(!d.transactions.some((t) => /Freeze|Unfreeze|Lock-?in/i.test(t.description) && t.side !== "encumbrance"));
}
const AJAY = "icici-bank-nsdl-demat-49794950-2026-11-17-demat-transactions";
if (fs.existsSync(`${AUDIT}/${AJAY}`)) {
  const d = read(AJAY);
  assert.deepEqual([d.status, d.ownerId], ["ok", "ajay-jaisinghani"]);
  const pos = (isin) => d.positionsAsOf.find((p) => p.isin === isin);
  // The SoA cross-checks the order books: Smartworks sold to nil, EMA 44,643 → 643.
  assert.equal(pos("INE0NAZ01010").quantity, 0);
  assert.deepEqual([pos("INE0ZOL01023").opening, pos("INE0ZOL01023").quantity], [44643, 643]);
}

console.log("nsdlAccount: ok");
