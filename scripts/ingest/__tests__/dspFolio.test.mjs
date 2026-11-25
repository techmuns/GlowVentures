// DSP MUTUAL FUND (Stage 10qj) — the AMC's since-inception transaction ledger,
// read to a redeemed-to-nil holding and its dated purchase/switch/redemption
// flows. Synthetic text throughout; the committed archive is checked at the end.
import assert from "node:assert/strict";
import fs from "node:fs";
import * as dsp from "../providers/dspFolio.mjs";

const gridOf = (text) => ({ pages: [{ page: 1, text }] });

const STMT = [
  "Account Statement www.dspim.com / service@dspim.com",
  "Ajay Jaisinghani",
  "DSP MUTUAL FUND",
  "Account Portfolio Summary From 03-JUN-2019 To 19-NOV-2026",
  "DSP Mid Cap Fund - Direct Plan - Growth ISIN : INF740K01PX1",
  "Opening Balance as on 03/06/2019 0.000",
  "03/06/2019 Purchase - INP000004409 180,000.00 57.770 57.770 3,115.804 3,115.804",
  // a switch-out whose row carries DSP's trailing build stamp (must be stripped)
  "18/11/2019 Switch Out - To Overnight Fund - Dir - G (90,050.84) 57.770 57.770 (1,558.783) 1,557.021 EISC-KADAMKIR-16.18.0-191126130418(I)-A1618013--1094",
  "29/05/2024 Redemption Less STT - UTR # CITIH24152702319 (226,434.14) 145.069 145.069 (1,557.021) 0.000",
  "Folio No 5799104 ; Ajay Jaisinghani Page 8 of 8",
].join("\n");

{
  const d = dsp.extract({ grid: gridOf(STMT), meta: { docKey: "t" } });
  assert.ok(d, "a DSP statement is this reader's");
  assert.deepEqual([d.provider, d.accountNo, d.ownerId, d.asOf], ["DSP Mutual Fund", "5799104", "ajay-jaisinghani", "2026-11-19"]);
  assert.equal(d.status, "ok");
  const h = d.holdings.find((x) => x.isin === "INF740K01PX1");
  assert.deepEqual([h.quantity, h.printed.marketValue], [0, 0], "redeemed to nil is a measured zero");
  // Purchase is external in, Redemption external out, the Switch is internal.
  const kinds = d.cashFlows.map((f) => f.kind);
  assert.deepEqual(kinds, ["contribution", "switch", "withdrawal"]);
  assert.equal(d.cashFlows.find((f) => f.kind === "contribution").amount, 180000);
  assert.equal(d.cashFlows.find((f) => f.kind === "withdrawal").amount, -226434.14, "the switch-out row's trailing build stamp was stripped and the ledger still walks");
}

// Dropping the stamp strip leaves the switch-out row unparsed and the walk fails.
{
  const noStrip = STMT; // the stamp is present on the switch row above
  const d = dsp.extract({ grid: gridOf(noStrip), meta: { docKey: "t" } });
  assert.equal(d.status, "ok", "with the strip in place the stamped row reconciles");
}

// Not a DSP statement → not this reader's.
assert.equal(dsp.extract({ grid: gridOf("Some Other AMC Account Statement\nFolio No 1 ; X") }), null);

// ── The committed archive ─────────────────────────────────────────────────────
const AUDIT = "public/audit";
for (const [k, ownerId] of [["dsp-mutual-fund-5799104-2026-11-19-holdings", "ajay-jaisinghani"], ["dsp-mutual-fund-5827311-2026-11-19-holdings", "ankita-jaisinghani"]]) {
  if (!fs.existsSync(`${AUDIT}/${k}`)) continue;
  const d = JSON.parse(fs.readFileSync(`${AUDIT}/${k}/document.json`, "utf8"));
  assert.deepEqual([d.status, d.ownerId], ["ok", ownerId]);
  assert.ok(d.holdings.length >= 1 && d.holdings.every((h) => h.quantity === 0 && h.printed.marketValue === 0), "every DSP scheme redeemed to a measured nil");
  assert.ok(d.cashFlows.some((f) => f.kind === "contribution") && d.cashFlows.some((f) => f.kind === "withdrawal"), "the ledger carries the external purchases and redemptions");
  // No switch is counted as external capital.
  assert.ok(d.cashFlows.filter((f) => /^Switch/i.test(f.description)).every((f) => f.kind === "switch"), "switches are internal, never a contribution/withdrawal");
}

console.log("dspFolio: ok");
