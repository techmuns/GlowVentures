#!/usr/bin/env node
// Test runner for the ingest pipeline.  npm run test:ingest
//
// Distinguishes three outcomes, because the golden test has three. A suite that
// could not run for want of input is NOT a pass, and is not reported as one —
// but it also must not block the machinery tests, which verify everything that
// does not depend on the real statements.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));

const SUITES = [
  { name: "financialIntegrity", file: "financialIntegrity.test.mjs", required: true },
  { name: "advisoryAudit", file: "advisoryAudit.test.mjs", required: true },
  { name: "bandhan", file: "bandhanFolio.test.mjs", required: true },
  { name: "capitalOrigins", file: "capitalOrigins.test.mjs", required: true },
  // The demat each account's statements name (Stage 10ic, scripts/lib/dematAccounts.mjs).
  { name: "dematAccounts", file: "dematAccounts.test.mjs", required: true },
  // HDFC Securities InvestRight exports as one snapshot; an order book under its demat (Stage 10kn).
  { name: "brokerExports", file: "brokerExports.test.mjs", required: true },
  { name: "nsdlAccount", file: "nsdlAccount.test.mjs", required: true },
  { name: "dspFolio", file: "dspFolio.test.mjs", required: true },
  // The LLP holding statements and the family's note on them (Stage 10jq).
  { name: "llpStatements", file: "llpStatements.test.mjs", required: true },
  { name: "familyAdvisedBalances", file: "familyAdvisedBalances.test.mjs", required: true },
  { name: "coverage", file: "returnCoverage.test.mjs", required: true },
  { name: "latestReturns", file: "accountReturnRecords.test.mjs", required: true },
  { name: "parseNum", file: "parseNum.test.mjs", required: true },
  { name: "readStatus", file: "readStatus.test.mjs", required: true },
  { name: "checkReads", file: "checkReads.test.mjs", required: true },
  // CAMS auto-intake: the transport-agnostic fetch, dedup and inbox commit (Stage 10pf).
  { name: "camsFetch", file: "camsFetch.test.mjs", required: true },
  // A scan is read only where the page checks it (lib/scan.mjs, providers/nsdlScan.mjs).
  { name: "scanRead", file: "scanRead.test.mjs", required: true },
  { name: "layout",   file: "layout.test.mjs",   required: true },
  { name: "pipeline", file: "pipeline.test.mjs", required: true },
  { name: "altFund",  file: "altFund.test.mjs",  required: true },
  { name: "buoyant",  file: "buoyantFlows.test.mjs", required: true },
  { name: "classSwitch", file: "classSwitch.test.mjs", required: true },
  // The calculation audit's book-side rules and the figures they moved (Stage 10fz).
  { name: "calcAudit", file: "calcAudit.test.mjs", required: true },
  { name: "holdingTrades", file: "holdingTrades.test.mjs", required: true },
  // A PMS account's opening values rebuilt from its own ledgers (Stage 10ni).
  { name: "tradeOpenings", file: "tradeOpenings.test.mjs", required: true },
  { name: "reviewPurchaseDates", file: "reviewPurchaseDates.test.mjs", required: true },
  { name: "registerPurchaseDates", file: "registerPurchaseDates.test.mjs", required: true },
  { name: "capitalCalls", file: "capitalCalls.test.mjs", required: true },
  { name: "payouts", file: "payouts.test.mjs", required: true },
  { name: "hdfcOwner", file: "hdfcNsdlOwner.test.mjs", required: true },
  { name: "hdfcNative", file: "hdfcNative.test.mjs", required: true },
  { name: "motilalOwner", file: "motilalOwner.test.mjs", required: true },
  { name: "nsdlPriceDate", file: "nsdlPriceDate.test.mjs", required: true },
  { name: "neoFlows", file: "neoFlows.test.mjs", required: true },
  { name: "fundTxnDetails", file: "fundTxnDetails.test.mjs", required: true },
  { name: "mfPurchase", file: "mfPurchase.test.mjs", required: true },
  { name: "costRecovery", file: "holdingCostRecovery.test.mjs", required: true },
  // Register lots and the account's own priced trades, witnessed by the depository;
  // a PMS mandate's custody demat counted once (Stage 10qo).
  { name: "depositoryCost", file: "depositoryCostRecovery.test.mjs", required: true },
  { name: "registerRecords", file: "registerRecords.test.mjs", required: true },
  { name: "mopwmTransactions", file: "mopwmTransactions.test.mjs", required: true },
  { name: "tapeRoll", file: "tapeRoll.test.mjs", required: true },
  { name: "franklinAif", file: "franklinAif.test.mjs", required: true },
  { name: "iciciFolio", file: "iciciFolio.test.mjs", required: true },
  { name: "schemeLedger", file: "schemeLedger.test.mjs", required: true },
  { name: "pmsReaders", file: "pmsReaders.test.mjs", required: true },
  { name: "pmsOctober", file: "pmsOctober.test.mjs", required: true },
  { name: "categoryWords", file: "categoryWords.test.mjs", required: true },
  { name: "separate", file: "separateInvestments.test.mjs", required: true },
  { name: "profitLoss", file: "profitLoss.test.mjs", required: true },
  { name: "askArf", file: "askArf.test.mjs", required: true },
  { name: "buoyantSnap", file: "buoyantSnap.test.mjs", required: true },
  { name: "sheetWitness", file: "sheetWitness.test.mjs", required: true },
  { name: "septemberAudit", file: "septemberAudit.test.mjs", required: true },
  { name: "bankStatement", file: "bankStatement.test.mjs", required: true },
  // RENDERS the book report's bank section against a synthetic archive — the one
  // branch of that report no archived document reaches, and the one where four
  // claims were wrong when it was first rendered. See Stage 10dj.
  { name: "bankReport", file: "bankReport.test.mjs", required: true },
  // Exit 2 = BLOCKED: the real statements are not present. Reported, not failed.
  { name: "golden",   file: "golden.mjs",        required: false },
];

let failed = 0, blocked = 0;
const lines = [];
const blockedDetail = [];

for (const s of SUITES) {
  const r = spawnSync(process.execPath, [path.join(HERE, s.file)], { encoding: "utf8" });
  const out = (r.stdout ?? "") + (r.stderr ?? "");
  // The count line ("79 passed, 0 failed, …"), not just the last line printed —
  // BLOCKED runs go on to explain themselves after it.
  const counts = out.split("\n").reverse().find((l) => /\d+ passed/.test(l))?.trim() ?? "";
  const tail = out.trim().split("\n").filter(Boolean).slice(-1)[0] ?? "";
  if (r.status === 0) {
    lines.push(`  PASS     ${s.name.padEnd(9)} ${counts || tail.trim()}`);
  } else if (r.status === 2 && !s.required) {
    blocked++;
    lines.push(`  BLOCKED  ${s.name.padEnd(9)} ${counts}`);
    // Carry the suite's own explanation up: which cases were blocked, and what
    // was left unchecked. "no source statements" is not true when most of them
    // are present and 79 figures verified.
    const from = out.split("\n").findIndex((l) => /^ {2}(NOT CHECKED|BLOCKED — no statement in source)/.test(l));
    if (from >= 0) blockedDetail.push(...out.split("\n").slice(from).filter((l) => l.trim()));
  } else {
    failed++;
    lines.push(`  FAIL     ${s.name.padEnd(9)} ${tail.trim()}`);
    lines.push(out.split("\n").filter((l) => /FAIL|got .*want/.test(l)).slice(0, 12).map((l) => `           ${l.trim()}`).join("\n"));
  }
}

console.log("ingest test suites\n");
console.log(lines.filter(Boolean).join("\n"));
console.log("");
if (failed) {
  console.log(`  ${failed} suite(s) FAILED.`);
  process.exit(1);
}
if (blocked) {
  console.log(`  All machinery suites passed, and every golden figure that could be checked`);
  console.log(`  reproduced. ${blocked} suite(s) BLOCKED — some expected accounts have no statement`);
  console.log("  in source/. That is not a pass for those accounts and is not counted as one.");
  if (blockedDetail.length) {
    console.log("");
    for (const l of blockedDetail) console.log(l);
  }
}
process.exit(0);
