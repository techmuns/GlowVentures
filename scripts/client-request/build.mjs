#!/usr/bin/env node
/**
 * THE CLIENT RECORDS REQUEST — "All records still needed from the client"
 * (Stage 10mq). Replaces the hand-made 27 October 2026 PDF, in its format.
 *
 *   npm run client:request              writes docs/client/Glow-Ventures-records-still-needed-<date>.pdf
 *   CHECKED=2026-11-11 npm run client:request
 *   CHROME=<path to chrome/edge> …      the browser that prints the PDF
 *
 * Three sections, as before:
 *   1. Named records — WRITTEN BY HAND (`ITEMS` below), because each one says
 *      what is wrong with a particular balance. Every item carries a `check`
 *      against the book; an item the book no longer bears out (cost now
 *      recovered, units changed, statement now newer) STOPS the build, so a
 *      request for something already supplied can never be printed.
 *   2. PMS stocks with no purchase date — DERIVED: every PMS line the
 *      dashboard's own `investedOnOf` leaves undated.
 *   3. Private investments carried at cost — DERIVED: every holding in the
 *      "Private investments at cost" section (`holdingBucket`).
 * Nothing here writes to the book.
 */
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CHECKED = process.env.CHECKED ?? new Date().toISOString().slice(0, 10);
const OUT = process.env.OUT ?? join(ROOT, "docs", "client", `Glow-Ventures-records-still-needed-${CHECKED}.pdf`);

// ── 1. The facts, read by the dashboard's own rules ──────────────────────────
const tmp = mkdtempSync(join(tmpdir(), "glow-request-"));
const bundle = join(tmp, "facts.mjs");
const factsFile = join(tmp, "facts.json");
await build({
  entryPoints: [join(ROOT, "scripts", "client-request", "facts.ts")],
  bundle: true, platform: "node", format: "esm", outfile: bundle, logLevel: "warning",
  alias: { "@": join(ROOT, "src") }, loader: { ".json": "json" },
  define: { "import.meta.env": JSON.stringify({ DEV: false, PROD: true, MODE: "production", BASE_URL: "/" }) },
});
const { execFileSync } = await import("node:child_process");
execFileSync(process.execPath, [bundle, factsFile], { stdio: "inherit" });
const F = JSON.parse(readFileSync(factsFile, "utf8"));
rmSync(tmp, { recursive: true, force: true });

const ACC = new Map(F.accounts.map((a) => [a.accountId, a]));
const near = (a, b) => a != null && b != null && Math.abs(a - b) <= 0.0005;
const pos = (accountId, key) => F.positions.find((p) => p.accountId === accountId && p.securityKey === key);
const unvalued = (accountId, key) => F.unvalued.find((u) => u.accountId === accountId && u.securityKey === key);
const movement = (accountId, prefix) => F.movements.find((m) => m.accountId === accountId && m.securityKey.startsWith(prefix));
const recoveredAt = (accountId, q) => F.recovered.some((r) => r.accountId === accountId && near(r.quantity, q));
const advised = (accountId, recordQuantity) => F.advised.find((b) => b.accountId === accountId && near(b.recordQuantity, recordQuantity));
const tradesOf = (accountId, key) => F.trades[`${accountId}|${key}`] ?? [];
const asOf = (accountId) => ACC.get(accountId)?.asOf;
const rolledThrough = (accountId) => F.rolls.filter((r) => r.accountId === accountId).map((r) => r.through).sort().at(-1);

const ICICI = "icici-bank-nsdl-demat-49794950";
const MO_AJAY = "motilal-oswal-financial-services-demat-1201090012539150";
const MO_ANKITA = "motilal-oswal-financial-services-demat-1201090012838316";
const MO_BHARAT = "motilal-oswal-financial-services-demat-1201090012838320";
const MO_AARTI = "motilal-oswal-financial-services-demat-1201090012838335";
const MO_TRUST = "motilal-oswal-financial-services-demat-1201090032387399";
const HDFC_BHARAT = "hdfc-bank-nsdl-demat-22025655";
const HDFC_SEC = "hdfc-securities-3110320";
const LKP = "lkp-securities-98245";

/** A position the book holds at `q` units with no cost recorded. */
const noCost = (accountId, key, q) => { const p = pos(accountId, key); return !!p && near(p.quantity, q) && p.costBasis == null; };
/** A position the book holds at `q` units with no purchase date. */
const undated = (accountId, key, q) => { const p = pos(accountId, key); return !!p && near(p.quantity, q) && !p.dated; };
/** A depository balance on a statement that values nothing, with no recovered cost. */
const bareUnits = (accountId, key, q) => { const u = unvalued(accountId, key); return !!u && near(u.quantity, q) && !recoveredAt(accountId, q); };
/** A closing balance on a transaction-only demat, with no recovered cost. */
const bareClosing = (accountId, prefix, q) => { const m = movement(accountId, prefix); return !!m && near(m.closing, q) && !recoveredAt(accountId, q); };

/** Every unit the account holds came in on a dated capital move printing its units, the last on or before `by`. */
const unitsDatedBy = (accountId, by) => {
  const ms = F.moves.filter((m) => m.accountId === accountId);
  const held = F.positions.filter((p) => p.accountId === accountId).reduce((n, p) => n + p.quantity, 0);
  return ms.length > 0 && ms.every((m) => m.units != null && m.date <= by) && near(ms.reduce((n, m) => n + m.units, 0), held);
};
/** The generated cost-recovery report's "Not recovered" row for a holding, matched whole. */
const COST_RECOVERY = readFileSync(join(ROOT, "docs", "COST-RECOVERY.md"), "utf8");
const notRecovered = (cells) => COST_RECOVERY.split("\n").includes(`| ${cells.join(" | ")} |`);

const SAME_HISTORY = "Send the original purchase records showing each date, shares bought and amount paid. If transferred from another account, include the transfer record and the earlier purchases. The holding statements already supplied (31 March and 14 November 2026) show only the share balance and its value.";
const fmt = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 3 });
const DATE = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

// ── Section 1: written by hand, each checked against the book ────────────────
const ITEMS = [
  { holder: "Ajay Jaisinghani", account: "ICICI NSDL 49794950", what: "Borosil Renewables", units: 283018, from: "Client accounts team",
    send: "The register records 2,83,018 warrants at Rs 530, a quarter (Rs 3,74,99,885) paid on 13 February 2025, and ICICI converted them into shares on 2 November 2026. Send the date the balance was paid (Rs 11,24,99,655). The cost is already carried; without that date the holding has no money-weighted return.",
    check: () => { const p = pos(ICICI, "borosil-renewables"); return !!p && near(p.quantity, 283018) && p.costBasis != null && F.recovered.some((r) => r.accountId === ICICI && near(r.quantity, 283018) && !r.dated); } },
  { holder: "Ajay Jaisinghani", account: "Motilal 1201090012539150", what: "Insolation Energy", units: 110000, from: "Motilal and ICICI",
    send: "Send the original purchases, sales, transfers and share-change records for these 110,000 Motilal shares. Show how they relate to Ajay's separate ICICI shares, so the same purchase is not counted twice. Each purchase must show its date, shares and amount paid.",
    check: () => bareClosing(MO_AJAY, "insolation-energy", 110000) },
  // Stage 10qn: the 14 Nov statement values the 91,000 shares, still with no cost.
  // The review's purchases for Bharat leave 91,260, so they cannot be matched.
  { holder: "Bharat Jaisinghani", account: "HDFC NSDL 22025655", what: "Insolation Energy", units: 91000, from: "HDFC or the earlier broker",
    send: "The family's review records Bharat's purchases as 91,260 shares, but the HDFC statements of 31 March and 14 November 2026 hold 91,000. Send the sale, transfer or share-change record for the other 260 shares, or Bharat's corrected purchase records: date, shares and amount paid. Ajay's purchase records cannot be used for Bharat.",
    check: () => noCost(HDFC_BHARAT, "insolation-energy", 91000) && asOf(HDFC_BHARAT) === "2026-11-14"
      && notRecovered(["Bharat Jaisinghani", "22025655", "INSOLATION ENERGY LIMITED", "INE0LGX01024", "91000", "FIFO holds 91260 units; custodian records 91000"]) },
  { holder: "Ajay Jaisinghani", account: "Motilal 1201090012539150", what: "Vedanta Aluminium Metal", units: 281000, from: "Motilal and the original broker",
    send: "For the 115,000 shares received from the Vedanta demerger on 30 April 2026, send the original Vedanta Ltd purchases and the cost assigned to the new shares. Show original dates, quantities and amounts. The separate July purchases of 90,000 and 76,000 shares are already recorded.",
    check: () => bareClosing(MO_AJAY, "vedanta-aluminium-metal", 281000) },
  ...[["Power Grid Corporation of India", "power-grid-corporation-of-india", 177], ["Sterlite Technologies", "sterlite-technologies", 25],
    ["Havells India", "havells-india", 20], ["KEI Industries", "kei-industries", 5], ["Vindhya Telelinks", "vindhya-telelinks", 5],
    ["Universal Cables", "universal-cables", 5], ["Finolex Cables", "finolex-cables", 5]].map(([what, key, units]) => ({
    holder: "Bharat Jaisinghani", account: "HDFC NSDL 22025655", what, units, from: "HDFC or the earlier broker", send: SAME_HISTORY,
    // Valued since the 14 Nov statement (Stage 10qn); still no cost and no purchase date.
    check: () => noCost(HDFC_BHARAT, key, units) && undated(HDFC_BHARAT, key, units) && asOf(HDFC_BHARAT) === "2026-11-14" })),
  { holder: "Ajay Jaisinghani", account: "ICICI NSDL 49794950", what: "Indian Bank, IndusInd Bank, Karur Vysya Bank and RBL Bank",
    unitsText: "Indian Bank 27,200; IndusInd Bank 15,950; Karur Vysya Bank 50,500; RBL Bank 40,900", from: "ICICI and the broker or account the shares came from",
    send: "These four holdings first appear on the 31 October 2026 statement. They are not on the 31 March statement, and the ICICI order book (24 June to 27 October) shows no purchase of them. Send the transfer-in record and the original purchases: date, shares and amount paid.",
    check: () => [["indian-bank", 27200], ["indusind-bank", 15950], ["karur-vysya-bank", 50500], ["rbl-bnk", 40900]]
      .every(([k, q]) => noCost(ICICI, k, q) && !tradesOf(ICICI, k).length) },
  { holder: "Ajay Jaisinghani", account: "ICICI NSDL 49794950", what: "City Union Bank", units: 104400, from: "ICICI and the broker or account the shares came from",
    send: "The ICICI order book shows 79,283 shares bought on 2 July 2026; the 31 October statement shows 104,400. Send the purchase or transfer record for the other 25,117 shares, with date, shares and amount paid.",
    check: () => noCost(ICICI, "city-union", 104400) && tradesOf(ICICI, "city-union").reduce((n, t) => n + (t.side === "buy" ? t.quantity : -t.quantity), 0) === 79283 },
  { holder: "Ajay Jaisinghani", account: "ICICI NSDL 49794950", what: "Vantage Oak Fund I, Class A2", units: 2275000, from: "Vantage Oak / fund manager", move: true,
    send: "Send the subscription or drawdown record (dates and amounts paid), the latest fund statement showing the NAV and its date, and the fund's SEBI AIF category. Ankita's Motilal demat 1201090012838316 also shows 1,225,000 units of this class; include her records too.",
    check: () => noCost(ICICI, "vof-i-class-a2", 2275000) && !!unvalued(MO_ANKITA, "vof-i-class-a2") },
  // Man Industries, Deepak Fertilisers and Kingfa: dated off the 30 June review's
  // purchases since Stage 10ms — no longer asked of HDFC Securities.
  { holder: "Ajay Jaisinghani", account: "HDFC Securities 3110320", what: "Sterlite Technologies and its demerged shares",
    unitsText: "Sterlite Technologies 1,850; STL Networks 1,850; Sterlite Electric 1,140; Sterlite Grid 5 1,140", from: "HDFC Securities",
    send: "Send the original Sterlite Technologies purchases (date, shares, amount paid) and the cost assigned to each demerged company. Sterlite Electric and Sterlite Grid 5 have no price on the statement yet.",
    check: () => noCost(HDFC_SEC, "sterlite-technologies", 1850) && noCost(HDFC_SEC, "stl-networks", 1850)
      && bareUnits(HDFC_SEC, "sterlite-electric", 1140) && bareUnits(HDFC_SEC, "sterlite-grid-5", 1140) },
  ...[["Ajay Jaisinghani", "Motilal 1201090012539150", MO_AJAY, 49.071, " The saved report for folio 470353 belongs to a different balance."],
    ["Ankita Jaisinghani", "Motilal 1201090012838316", MO_ANKITA, 257.411, ""],
    ["Bharat Jaisinghani", "Motilal 1201090012838320", MO_BHARAT, 3828.05, " The review closes at 3,816.251 units; explain the difference."],
    ["Aarti Jaisinghani", "Motilal 1201090012838335", MO_AARTI, 7679.495, " The review closes at 5,169.754 units; explain the difference."]].map(([holder, account, id, statement, extra]) => {
    const b = advised(id, statement);
    return { holder, account, what: "Nippon India Liquid BeES", units: b?.quantity, from: "Broker and fund registrar",
      unitsNote: `${fmt(statement)} on the 31 July statement`,
      send: `Send the full purchase, sale, transfer and payout-unit history from the first purchase to the family's 21 October balance of ${b ? fmt(b.quantity) : "—"} units, with dates, units and amounts paid.${extra}`,
      check: () => !!b && !recoveredAt(id, statement) && !recoveredAt(id, b.quantity) };
  }),
  { holder: "Bharat Jaisinghani", account: "LKP 98245", what: "Nippon India Liquid BeES", units: 17.111, from: "Broker and fund registrar",
    send: "Send the full purchase, sale, transfer and payout-unit history for these 17.111 units. Each purchase needs its date, units and amount paid.",
    check: () => noCost(LKP, "nip-etnf1d-rtliqbees", 17.111) },
  { holder: "Hope India Trust", account: "Kotak folio 4295974", what: "Kotak Liquid Direct Daily IDCW", units: 641.954, from: "Kotak fund company or registrar",
    send: "Send the missing transactions after 19 October 2023 through the latest statement, including units added from payouts. The saved history leaves 541.2893 units. Explain why the dated statement shows 641.448 but available units show 641.954, and confirm the cost for the agreed balance. The original 2019 purchase is already available.",
    check: () => noCost("kotak-mahindra-mutual-fund-4295974", "kotak-liquid-fund-direct-plan-daily-idcw", 641.954) },
  { holder: "Hope India Trust", account: "ABSL folio 1019265797", what: "ABSL Liquid Daily IDCW Direct", units: 7756.542, from: "ABSL fund company or registrar",
    send: "Send the missing transactions after 19 October 2023, including units added from payouts, linking 6,544.5539 units to 7,756.542 units. The original 10 July 2019 purchase and recorded cost are already available.",
    check: () => undated("aditya-birla-sun-life-mutual-fund-1019265797", "aditya-birla-sun-life-liquid-fund-daily-idcw-direct-plan", 7756.542) },
  { holder: "Hope India Trust", account: "ABSL folio 1038104611", what: "ABSL Liquid Growth Direct", units: 1752.565, from: "ABSL fund company or registrar",
    send: "Confirm whether old folio 1019265797 became current folio 1038104611. Send the folio-change record. The old folio has purchases and a sale leaving exactly 1,752.565 units. If these are different investments, send the original purchases for current folio 1038104611.",
    check: () => undated("aditya-birla-sun-life-mutual-fund-1038104611", "absl-liquid-fund-direct-growth", 1752.565) },
  { holder: "Hope India Trust", account: "Mirae folio 70413280453", what: "Mirae Asset Liquid Direct Growth", units: 316.19, from: "Mirae fund company or registrar",
    send: "Send the since-inception transaction history: each purchase date, units and amount. The 11 July 2019 entry on the saved statement is an opening balance, not a purchase. The cost is already available.",
    check: () => undated("mirae-asset-mutual-fund-70413280453", "mirae-asset-liquid-fund-formerly-mirae-asset-cash-management-fund-direct-plan-mirae-asset-liquid-fund-formerly-mirae-asset-cash-management-fund-direct-plan-growth", 316.19) },
  { holder: "Ajay Jaisinghani", account: "ICICI NSDL 49794950", what: "Grand Continent Hotels", units: 262125, from: "Client accounts team",
    send: "Confirm whether any extra money was paid on the 26 September 2024 bonus or split entry. If yes, send payment proof. The same amount appears again on that entry, so we need to confirm it was not a second payment.",
    check: () => !!pos(ICICI, "grand-continent-hotels") && near(pos(ICICI, "grand-continent-hotels").quantity, 262125) },
  { holder: "Ajay Jaisinghani", account: "Franklin India Credit AIF folio 10387", what: "Franklin India Credit AIF - Scheme I, Class DB2", units: 201254.604, from: "Franklin Templeton / fund manager", move: true,
    send: "Send a fund valuation or NAV dated after the investment on 22 October 2026, plus any later payments or payouts. The only statement on file is dated 22 October, the day of the investment. Purchase amount and date are already available.",
    check: () => asOf("franklin-india-credit-aif-10387") === "2026-10-22" },
  ...[["Ajay Jaisinghani", "Motilal 1201090012539150", MO_AJAY], ["Ankita Jaisinghani", "Motilal 1201090012838316", MO_ANKITA],
    ["Bharat Jaisinghani", "Motilal 1201090012838320", MO_BHARAT], ["Bharat Jaisinghani Family Trust", "Motilal 1201090032387399", MO_TRUST]].map(([holder, account, id]) => ({
    holder, account, what: "Current Motilal holding and cost statement", from: "Motilal",
    send: `Send the latest dated Motilal holding and purchase-cost report, plus transactions after 31 July 2026. The dashboard applies the later trades in the adviser's transaction report (through ${DATE(rolledThrough(id))}), but the latest Motilal statement on file is dated 31 July 2026. We need the broker's own statement to confirm what is still held.`,
    check: () => asOf(id) === "2026-07-31" && !!rolledThrough(id) })),
  { holder: "Bharat Jaisinghani", account: "Motilal 1201090012838320", what: "Invesco Contra Regular", units: 0.39, from: "Fund company or registrar",
    send: "Include this small balance in the same full fund transaction export, showing purchase dates, units and amounts. No separate document is needed.",
    check: () => bareUnits(MO_BHARAT, "inves-con-r-growth", 0.39) },
  { holder: "Bharat Jaisinghani", account: "Motilal 1201090012838320", what: "ICICI Nifty Next 50 Regular", units: 0.629, from: "Fund company or registrar",
    send: "Include this small balance in the same full fund transaction export, showing purchase dates, units and amounts. No separate document is needed.",
    check: () => bareUnits(MO_BHARAT, "icici-nft-nx-50-r-gr", 0.629) },
  ...[["Ankita Jaisinghani", "marathon-trends-advisory-pvt-ltd-5110758"], ["Ajay Jaisinghani", "marathon-trends-advisory-pvt-ltd-5110837"]].map(([holder, id]) => ({
    holder, account: `Marathon Trends ${ACC.get(id)?.accountNo ?? id}`, what: "Holding statement", from: "Marathon Trends Advisory", move: true,
    send: `Send the latest dated holding statement for this account, or confirm in writing that it is closed. The statements received (capital gains, dividends, income and expenses, transactions, up to ${DATE(asOf(id))}) do not state what the account holds.`,
    check: () => !F.positions.some((p) => p.accountId === id) && !!ACC.get(id) })),
  { holder: "Bharat Jaisinghani", account: "LKP account on the original report", what: "Files 519_06102026124925.xls and 666125807_06102026125819.xls", from: "LKP or the person who received the email",
    send: "Send the actual spreadsheets (XLSX or CSV), or a ZIP file or download link. Each saved attachment is only an email notice saying the file was removed. A fresh full LKP export covering the same period is also enough.",
    check: () => ["519_06102026124925.xls", "666125807_06102026125819.xls"].every((f) => new RegExp(`${f.replace(/\./g, "\\.")} NEVER ARRIVED`).test(readFileSync(join(ROOT, "docs", "EXTRACTION-REPORT.md"), "utf8"))) },
];

const failed = ITEMS.filter((it) => !it.check());
if (failed.length) {
  console.error("These requests are no longer borne out by the book — update or remove them:");
  for (const it of failed) console.error(`  • ${it.holder} | ${it.account} | ${it.what}`);
  process.exit(1);
}

// ── Section 2: PMS stocks the dashboard cannot date ──────────────────────────
const pmsGroups = new Map();
for (const p of F.positions) {
  if (p.engagement !== "PMS" || p.bucket !== "PMS mandates" || !(p.quantity > 0) || p.dated) continue;
  if (/^(cash|balance with banks|cash rec\/payable)$/i.test(p.security.trim())) continue;
  const g = pmsGroups.get(p.accountId) ?? [];
  g.push({ name: p.security, units: p.quantity, earlier: Number(/so ([\d.]+) of them are on no dated trade/.exec(p.undatedReason ?? "")?.[1]) || null, cost: p.costBasis });
  pmsGroups.set(p.accountId, g);
}
const pms = [...pmsGroups].map(([id, rows]) => ({ a: ACC.get(id), rows: rows.sort((x, y) => x.name.toLowerCase().localeCompare(y.name.toLowerCase())) }))
  .sort((x, y) => x.a.provider.localeCompare(y.a.provider) || x.a.accountNo.localeCompare(y.a.accountNo));
const pmsWithoutCost = pms.flatMap((g) => g.rows.filter((r) => r.cost == null));
if (pmsWithoutCost.length) { console.error("Section 2 says purchase costs are recorded, but these PMS lines have none:", pmsWithoutCost.map((r) => r.name)); process.exit(1); }

// ── Section 3: private investments carried at cost ───────────────────────────
const OWNER_LAST = "Not attributed to a member";
const privateRows = F.positions.filter((p) => p.bucket === "Private investments at cost" && p.valuedAtCost).map((p) => {
  const a = ACC.get(p.accountId);
  return { owner: a.owner, account: a.provider === "Consolidated review (MOPWM)" ? "MOPWM" : a.accountNo, name: p.security.replace(/ — /g, " - "), units: p.quantity, cost: p.costBasis };
}).sort((x, y) => (x.owner === OWNER_LAST) - (y.owner === OWNER_LAST) || (x.owner < y.owner ? -1 : x.owner > y.owner ? 1 : 0) || (x.name < y.name ? -1 : x.name > y.name ? 1 : 0));
/** One investment per name as the review prints it; a name held by several holders counts once. */
const investmentOf = (name) => name.toLowerCase().replace(/\s+/g, " ").trim();
const distinctInvestments = new Set(privateRows.map((r) => investmentOf(r.name))).size;

// ── Section 4: valuations at the start of the year (written by hand; each checked) ──
// The return cards measure the financial year from 31 March 2026 and the calendar
// year from 31 December 2025. Where no valuation on or near that date is on file,
// an account is measured from its first later value, so the year's return starts
// late (12 Nov 2026: ~Rs 812 Cr of the book has no 31 December value, and the
// January–March fall is missed). Each row is held to the book: once a valuation
// on that date arrives (`BOOK_ACCOUNT_NAV_HISTORY`, or a verified return record
// opening on 1 April / 1 January), its check fails and the build stops.
const navsOf = (id) => F.navDates[id] ?? [];
/** No valuation on file within a week of 31 December 2025. */
const noDecValue = (id) => !!ACC.get(id) && !navsOf(id).some((d) => d <= "2026-01-07") && !((F.returnOpen[id] ?? "9999") <= "2026-01-01");
/** No valuation on file within a week of 31 March 2026, and no verified record opening there. */
const noMarValue = (id) => noDecValue(id) && !navsOf(id).some((d) => d <= "2026-04-07") && F.returnOpen[id] == null;
const firstOnFile = (id) => navsOf(id)[0] ?? asOf(id);
const many = (ids, f) => ids.every(f);
const sanshi = [["Aarti", "9039671821"], ["Ajay", "9039671912"], ["Ajay", "9069671634"], ["Ankita", "9069671554"], ["Bharat", "9039671854"]];
const MO_DEMATS = [["Ajay", MO_AJAY, "1201090012539150"], ["Ankita", MO_ANKITA, "1201090012838316"], ["Bharat", MO_BHARAT, "1201090012838320"],
  ["Aarti", MO_AARTI, "1201090012838335"], ["Bharat Jaisinghani Family Trust", MO_TRUST, "1201090032387399"]];
const BOTH = "31 December 2025 and 31 March 2026";
const SANSHI_IDS = sanshi.map(([, n]) => `sanshi-fund-${n}`);
const AMRITKAAL = "carnelian-bharat-amritkaal-fund-4551";
/** No valuation on file on or before 7 April 2026 (so none for 31 March), and no verified record opening there. */
const noMarOnly = (id) => !!ACC.get(id) && !navsOf(id).some((d) => d <= "2026-04-07") && F.returnOpen[id] == null;
// Sanshi's 31 Oct statements print every allotment since inception, so the
// units held on both dates are on file; only each class's NAV on them is missing.
const sanshiNavsOnly = () => many(SANSHI_IDS, (id) => noMarValue(id) && navsOf(id)[0] === "2026-06-30" && asOf(id) === "2026-10-31" && unitsDatedBy(id, "2025-12-31"));
// The 31 Jul and 31 Oct statements print every drawdown since inception; the last
// was allotted on 31 December 2025, at a NAV the statement prints. Only 31 March is missing.
const amritkaalMarchOnly = () => noMarOnly(AMRITKAAL) && firstOnFile(AMRITKAAL) === "2026-07-31" && asOf(AMRITKAAL) === "2026-10-31"
  && unitsDatedBy(AMRITKAAL, "2025-12-31") && F.moves.some((m) => m.accountId === AMRITKAAL && m.date === "2025-12-31" && m.units > 0);
const OPENINGS = [
  { holder: "Ajay, Ankita, Aarti and Bharat Jaisinghani", account: `Sanshi Fund folios ${sanshi.map(([h, n]) => `${n} (${h})`).join(", ")}`, what: "Sanshi Fund-I (Class A2 and Class E)",
    onFile: `Statements on file: ${DATE("2026-06-30")} and ${DATE("2026-10-31")} (all five folios), listing every allotment since inception`, from: "Sanshi Fund / fund administrator",
    send: `For each folio, the class NAV and value as at ${BOTH}. The units held on both dates are already on file: no allotment or redemption after 31 December 2025.`,
    check: sanshiNavsOnly },
  { holder: "Ajay and Ankita Jaisinghani", account: "Buoyant Capital 103473 (Ajay) and 103472 (Ankita)", what: "Buoyant Opportunities Strategy",
    onFile: `Earliest valuation on file: ${DATE(firstOnFile("buoyant-capital-103473"))}`, from: "Buoyant Capital",
    send: `The portfolio statement as at ${BOTH} (holdings, cash and total value), and the capital and transaction statement from 1 January 2026 to 31 July 2026.`,
    check: () => many(["buoyant-capital-103473", "buoyant-capital-103472"], (id) => noMarValue(id) && firstOnFile(id) === "2026-07-31") },
  { holder: "Ajay and Ankita Jaisinghani", account: "Motilal Oswal Founders Fund 90410016104 (Ajay) and 90410016093 (Ankita)", what: "Motilal Oswal Founders Fund Series II",
    onFile: `Earliest valuation on file: ${DATE(firstOnFile("motilal-oswal-founders-fund-90410016104"))}`, from: "Motilal Oswal AMC / fund administrator",
    send: `The fund statement as at ${BOTH} showing units, NAV and value, and every drawdown, distribution and redemption from 1 January 2026 to 31 July 2026.`,
    check: () => many(["motilal-oswal-founders-fund-90410016104", "motilal-oswal-founders-fund-90410016093"], (id) => noMarValue(id) && firstOnFile(id) === "2026-07-31") },
  { holder: "Ankita Jaisinghani", account: "Carnelian Bharat Amritkaal Fund 4551", what: "Carnelian Bharat Amritkaal Fund",
    onFile: `Statements on file: ${DATE(firstOnFile(AMRITKAAL))} and ${DATE(asOf(AMRITKAAL))}, listing every drawdown since inception`, from: "Carnelian / fund administrator",
    send: "The fund statement or NAV as at 31 March 2026. The units held are already on file (the last drawdown was allotted on 31 December 2025, at the NAV the statement prints for that day), and nothing was drawn, distributed or redeemed after it.",
    check: amritkaalMarchOnly },
  { holder: "Ankita Jaisinghani", account: "Motilal Oswal Active Momentum Fund 904168868444", what: "Motilal Oswal Active Momentum Fund",
    onFile: `Only statement on file: ${DATE(asOf("motilal-oswal-active-momentum-fund-904168868444"))} (the purchase)`, from: "Motilal Oswal AMC / fund administrator",
    send: "The latest statement showing units, NAV and value, and any payments or payouts after the 6 August 2026 purchase. The only statement on file is dated the day of purchase, so no return can be measured yet.",
    check: () => noMarValue("motilal-oswal-active-momentum-fund-904168868444") && asOf("motilal-oswal-active-momentum-fund-904168868444") === "2026-08-06" },
  { holder: "Ajay Jaisinghani", account: "HDFC Securities 3110320", what: "All shares in the account",
    onFile: `Earliest holding statement on file: ${DATE(asOf(HDFC_SEC))}`, from: "HDFC Securities",
    send: `The holding statement as at ${BOTH}, showing the number of every share held. We value them ourselves at that day's exchange closes. The trade details already received cover the purchases and sales.`,
    check: () => noMarValue(HDFC_SEC) && asOf(HDFC_SEC) === "2026-11-02" },
  { holder: "Ajay, Ankita, Bharat, Aarti and the Bharat Jaisinghani Family Trust", account: `Motilal demats ${MO_DEMATS.map(([h, , n]) => `${n} (${h})`).join(", ")}`, what: "All shares and funds in these demats",
    onFile: `Earliest holding statement on file: ${DATE("2026-07-31")}`, from: "Motilal",
    send: `The demat holding statement as at ${BOTH} for each account, showing the quantity of every share and fund. This is in addition to the current statement requested in section 1.`,
    check: () => many(MO_DEMATS, ([, id]) => noMarValue(id) && asOf(id) === "2026-07-31") },
  { holder: "Ajay and Aarti Jaisinghani", account: "Kotak folios 7111389 (Ajay) and 5372722 (Aarti)", what: "Kotak Multi Cap (both) and Kotak Flexi Cap (Aarti)",
    onFile: `Only statement on file: ${DATE(asOf("kotak-mahindra-mutual-fund-7111389"))}`, from: "Kotak fund company or registrar",
    send: "The full transaction statement from 1 January 2026 to date, with each purchase date, units and amount, including the Multi Cap purchases from April 2026. For Aarti's Flexi Cap, also the units held on 31 December 2025. The statement on file gives the balance only.",
    check: () => many(["kotak-mahindra-mutual-fund-7111389", "kotak-mahindra-mutual-fund-5372722"], (id) => noMarValue(id) && asOf(id) === "2026-11-02") },
  { holder: "Ankita Jaisinghani", account: "Bandhan folio 8691267", what: "Bandhan Large & Mid Cap",
    onFile: `Only statement on file: ${DATE(asOf("bandhan-mutual-fund-8691267"))}`, from: "Bandhan fund company or registrar",
    send: "The full transaction statement from the first purchase (April 2026) to date, with each date, units and amount.",
    check: () => noMarValue("bandhan-mutual-fund-8691267") && asOf("bandhan-mutual-fund-8691267") === "2026-09-30" },
  // ICICI NSDL 49794950: answered by ICICI's statement of account from 1 January 2025
  // (Stage 10qk's 17 Nov set) — see RESOLVED.
  { holder: "Ajay and Ankita Jaisinghani", account: "Carnelian 3517383 (Ajay); Goldstandard 100023 (Ajay) and 100022 (Ankita); V.E.C 128005 (Ajay)", what: "PMS portfolios",
    onFile: `Earliest valuation on file: ${DATE("2026-03-31")}; transaction statements start 1 April 2026`, from: "Carnelian, Goldstandard and V.E.C Assago",
    send: "The holding statement as at 31 December 2025 (the number of every share held, and the cash balance), and the transaction and capital statement from 1 January to 31 March 2026. We value the shares ourselves at that day's exchange closes. A from-inception transaction statement and bank book would do instead, and would also answer the purchase dates in section 2.",
    check: () => many(["carnelian-asset-management-and-advisors-pvt-ltd-3517383", "goldstandard-wealth-private-limited-100023", "goldstandard-wealth-private-limited-100022", "v-e-c-assago-capital-management-llp-128005"],
      (id) => noDecValue(id) && firstOnFile(id) === "2026-03-31") },
  { holder: "Ajay and Ankita Jaisinghani", account: "V.E.C 128004 (Ankita); Green Lantern 510861 (Ajay) and 510854 (Ankita)", what: "PMS portfolios",
    onFile: `Earliest valuation on file: ${DATE("2026-03-31")}`, from: "V.E.C Assago and Green Lantern",
    send: "The bank book (cash ledger) from 1 January to 31 March 2026, showing the cash balance on 31 December 2025 and the dividends, fees and expenses in those months. Their from-inception trades are on file, so we work out the shares held on 31 December and value them at that day's exchange closes ourselves; only the cash is missing.",
    check: () => many(["v-e-c-assago-capital-management-llp-128004", "green-lantern-capital-llp-510861", "green-lantern-capital-llp-510854"], (id) => noDecValue(id) && firstOnFile(id) === "2026-03-31") },
  { holder: "Ajay, Ankita, Bharat and Aarti Jaisinghani", account: "Helios 10056128, 10056154, 10063876; HDFC MF 15644806, 16002141, 15725046; Kotak 7125255; ICICI Prudential 36378950, 36379637", what: "Mutual fund folios",
    onFile: "Units on file from the 31 March 2026 opening balance", from: "Fund companies or registrars (or one CAS)",
    send: "An account statement for 1 January to 31 March 2026 for each folio, showing the units held on 31 December 2025 and every transaction to 31 March 2026. One consolidated account statement (CAS) for that period covers all nine folios.",
    check: () => many(["helios-mutual-fund-10056128", "helios-mutual-fund-10056154", "helios-mutual-fund-10063876", "hdfc-mutual-fund-15644806", "hdfc-mutual-fund-16002141",
      "hdfc-mutual-fund-15725046", "kotak-mahindra-mutual-fund-7125255", "icici-prudential-mutual-fund-36378950", "icici-prudential-mutual-fund-36379637"],
      (id) => noDecValue(id) && F.returnOpen[id] === "2026-04-01") },
];
const openingsFailed = OPENINGS.filter((it) => !it.check());
if (openingsFailed.length) {
  console.error("These start-of-year valuation requests are no longer borne out by the book — update or remove them:");
  for (const it of openingsFailed) console.error(`  • ${it.holder} | ${it.account}`);
  process.exit(1);
}

// ── Sections 1 & 2: PMS mandates and AIF funds, NAMED (not stock-by-stock) ───
// The family asked (16 November 2026, via the adviser): do not send a per-stock
// list — just name the PMS mandates and AIF funds whose records are still
// missing, and the manager sends the complete transaction report. Each name
// carries its own `check` against the book, exactly as every other section does,
// so a mandate whose gap has closed STOPS the build rather than being asked for.
const undatedCount = (id) => pmsGroups.get(id)?.length ?? 0;
const PMS_NEED = [
  { manager: "Carnelian Asset Management and Advisors", accounts: [["3517383", "Ajay Jaisinghani"]],
    check: () => undatedCount("carnelian-asset-management-and-advisors-pvt-ltd-3517383") > 0 || noDecValue("carnelian-asset-management-and-advisors-pvt-ltd-3517383") },
  { manager: "Goldstandard Wealth", accounts: [["100023", "Ajay Jaisinghani"], ["100022", "Ankita Jaisinghani"]],
    check: () => ["goldstandard-wealth-private-limited-100023", "goldstandard-wealth-private-limited-100022"].some((id) => undatedCount(id) > 0) },
  { manager: "V.E.C Assago Capital Management", accounts: [["128005", "Ajay Jaisinghani"], ["128004", "Ankita Jaisinghani"]],
    check: () => undatedCount("v-e-c-assago-capital-management-llp-128005") > 0 || noDecValue("v-e-c-assago-capital-management-llp-128004") },
  { manager: "Green Lantern Capital", accounts: [["510861", "Ajay Jaisinghani"], ["510854", "Ankita Jaisinghani"]],
    check: () => ["green-lantern-capital-llp-510861", "green-lantern-capital-llp-510854"].some((id) => noDecValue(id)) },
  { manager: "Marathon Trends Advisory", accounts: [["5110837", "Ajay Jaisinghani"], ["5110758", "Ankita Jaisinghani"]], note: "No holding statement has been received. Send the latest dated holding statement, or confirm in writing that the account is closed.",
    check: () => ["marathon-trends-advisory-pvt-ltd-5110837", "marathon-trends-advisory-pvt-ltd-5110758"].every((id) => !!ACC.get(id) && !F.positions.some((p) => p.accountId === id)) },
];
const FUND_NEED = [
  // Sanshi and Amritkaal print their whole history on the statements on file, so the
  // general ask (latest statement, full history) would ask for what the book has.
  { fund: "Sanshi Fund-I (Class A2 and Class E)", accounts: sanshi.map(([h, n]) => [n, `${h} Jaisinghani`]),
    ask: `The class NAV and value of each folio on ${BOTH}. The 31 October 2026 statements and every allotment since inception are already on file.`,
    check: sanshiNavsOnly },
  { fund: "Buoyant Opportunities Strategy", accounts: [["103473", "Ajay Jaisinghani"], ["103472", "Ankita Jaisinghani"]],
    check: () => ["buoyant-capital-103473", "buoyant-capital-103472"].some((id) => noMarValue(id)) },
  { fund: "Motilal Oswal Founders Fund Series II", accounts: [["90410016104", "Ajay Jaisinghani"], ["90410016093", "Ankita Jaisinghani"]],
    check: () => ["motilal-oswal-founders-fund-90410016104", "motilal-oswal-founders-fund-90410016093"].some((id) => noMarValue(id)) },
  { fund: "Carnelian Bharat Amritkaal Fund", accounts: [["4551", "Ankita Jaisinghani"]],
    ask: "The NAV and value on 31 March 2026. The 31 October 2026 statement and every drawdown since inception (the last allotted on 31 December 2025, with that day's NAV) are already on file.",
    check: amritkaalMarchOnly },
  { fund: "Motilal Oswal Active Momentum Fund", accounts: [["904168868444", "Ankita Jaisinghani"]],
    check: () => noMarValue("motilal-oswal-active-momentum-fund-904168868444") },
  { fund: "Franklin India Credit AIF — Scheme I, Class DB2", accounts: [["10387", "Ajay Jaisinghani"]], note: "Only a statement dated the day of investment (22 October 2026) is on file; a later NAV is needed to measure any return.",
    check: () => asOf("franklin-india-credit-aif-10387") === "2026-10-22" },
  { fund: "Sky Capital Rising Titans Fund I", accounts: [["SKY003", "Bharat Jaisinghani"], ["SKY022", "Ajay Jaisinghani"], ["SKY023", "Bharat Jaisinghani Family Trust 2"], ["SKY024", "Bharat Jaisinghani Family Trust 3"]], note: "Carried at cost; a fund statement with a NAV is needed to show its value.",
    check: () => privateRows.some((r) => /sky capital/i.test(r.name)) },
  { fund: "Vantage Oak Fund I, Class A2", accounts: [["ICICI demat 49794950", "Ajay Jaisinghani"], ["Motilal demat 1201090012838316", "Ankita Jaisinghani"]], note: "Held inside the demats with no value on the statement; send the subscription record, the latest NAV and the SEBI AIF category.",
    check: () => noCost(ICICI, "vof-i-class-a2", 2275000) && !!unvalued(MO_ANKITA, "vof-i-class-a2") },
];
const needFailed = [...PMS_NEED, ...FUND_NEED].filter((x) => !x.check());
if (needFailed.length) {
  console.error("These 'records needed' names are no longer borne out by the book — update or remove them:");
  for (const x of needFailed) console.error(`  • ${x.manager ?? x.fund}`);
  process.exit(1);
}
/** The private companies the review carries at cost — folded into one line, not listed. */
const privateCompanies = privateRows.filter((r) => !/sky capital/i.test(r.name));
const privateHolders = new Set(privateCompanies.map((r) => investmentOf(r.name))).size;

// ── Resolved since 27 October (written by hand; each checked) ────────────────
/**
 * Ajay's ICICI NSDL statement of account opening on or before 31 December 2025 and
 * running past 31 March 2026, read in full: its own archived reading, as the
 * Statement Library serves it. Null if none is on file.
 */
const iciciWindow = (() => {
  const dir = join(ROOT, "public", "audit");
  for (const k of readdirSync(dir).filter((k) => k.startsWith(`${ICICI}-`) && k.endsWith("-demat-transactions"))) {
    const d = JSON.parse(readFileSync(join(dir, k, "document.json"), "utf8"));
    if (d.status === "ok" && d.periodFrom && d.periodFrom <= "2025-12-31" && d.periodTo >= "2026-03-31") return d;
  }
  return null;
})();
const RESOLVED = [
  ["Ajay and Bharat Jaisinghani | SVAN 8710067 and 8710090", "Portfolio values on 31 December 2025 and 31 March 2026", "Worked out from SVAN's own records: every trade since inception, its bank book and each day's exchange closes. The same calculation reproduces SVAN's printed totals within 0.02% on 31 May, 30 June and 31 July 2026.",
    () => ["svan-investment-managers-llp-8710067", "svan-investment-managers-llp-8710090"].every((id) => (F.tradeOpenings[id]?.openings ?? []).map((o) => o.date).join() === "2025-12-31,2026-03-31")],
  ["Ankita Jaisinghani | Motilal 1201090012838316", "HDFC Balanced Advantage Regular (37,755.485 units)", "Sold on 23 September 2026; the adviser's transaction report supplies the purchase cost and sale.",
    () => F.rolls.some((r) => r.accountId === MO_ANKITA && near(r.statementQuantity, 37755.485) && r.quantity === 0)],
  ["Ajay Jaisinghani | ICICI NSDL 49794950", "Yash Highvoltage", "The ICICI trade books record all 48,250 shares sold from 24 June to 3 November 2026, with the amounts received; with the register's purchase of 1,38,462 shares, its cost and realised gain are now carried.",
    () => tradesOf(ICICI, "yash-highvoltage").filter((t) => t.side === "sell").reduce((n, t) => n + t.quantity, 0) === 48250 && pos(ICICI, "yash-highvoltage")?.costBasis != null],
  ["Ajay Jaisinghani | ICICI NSDL 49794950", "EMA Partners", "The ICICI order book records the sale of 44,000 shares on 26 October 2026; with the register's purchase, the cost of the 643 shares left is now carried.",
    () => tradesOf(ICICI, "ema-partners-india").filter((t) => t.side === "sell").reduce((n, t) => n + t.quantity, 0) === 44000 && pos(ICICI, "ema-partners-india")?.costBasis != null],
  ["Ajay Jaisinghani | ICICI NSDL 49794950", "ESDS Software Solution", "ICICI's statement of transactions settles the 42-share question: it holds 3,20,716 shares on 1 January 2025 (2,59,740 + 60,976) and credits 10,182 on 6 February 2025, and 10,182 at Rs 225 is the Rs 22,90,950 paid to the rupee. The register's three payments are every one of the 3,30,898 shares; its cost is now carried.",
    () => { const p = pos(ICICI, "esds-software-solution-limited-eq-new-fv-rs-1"); return !!p && near(p.quantity, 330898) && p.costBasis != null; }],
  ["Ajay Jaisinghani | ICICI NSDL 49794950", "Federal Bank", "The ICICI trade book records the 90,361 shares bought on 2 July 2026, every share held; its cost is now carried.",
    () => { const p = pos(ICICI, "federal-bank"); return !!p && near(p.quantity, 90361) && p.costBasis != null; }],
  ["Ajay and Bharat Jaisinghani | SVAN 8710067 and 8710090", "Purchase dates for all 82 stocks", "SVAN's trade records to 4 November 2026 date every stock held.",
    () => !pmsGroups.has("svan-investment-managers-llp-8710067") && !pmsGroups.has("svan-investment-managers-llp-8710090")],
  ["Ajay Jaisinghani | Molecule Ventures 7810404", "Purchase dates for all 8 stocks", "Molecule's 2 November 2026 statements date every stock held.",
    () => !pmsGroups.has("molecule-ventures-llp-7810404")],
  ["Bharat Jaisinghani | LKP 98245", "Purchase dates for the 31 March balances (Belrise, Capri Global, Electronics Mart, Jyothy Labs, Varun Beverages, Pricol)", "LKP's capital gain statement to 31 July 2026 dates every unit held on 31 March: the lots still open and the lots sold after it, at the statement's own cost.",
    () => [["belrise-industries", 12500], ["capri-global-capital", 7000], ["electronics-mart-india", 10000], ["jyothy-labs", 4000], ["varun-beverages", 2700], ["pricol", 650]]
      .every(([k, q]) => { const p = pos(LKP, k); return !!p && near(p.quantity, q) && p.dated && p.dateSources.includes("lots"); })],
  ["Ajay Jaisinghani | ICICI NSDL 49794950", "Sotefin Bharat", "The family's investment register prints both purchases (12 July 2024 and 3 November 2025), and the 10:1 bonus makes them every one of the 1,71,879 shares; its cost is now carried.",
    () => { const p = pos(ICICI, "sotefin-bharat"); return !!p && near(p.quantity, 171879) && p.costBasis != null && p.dated; }],
  ["Ajay Jaisinghani | Bandhan folio 8652064", "Bandhan Large & Mid Cap and Arbitrage purchase dates", "Bandhan's own statement of 14 October 2026 dates every purchase and switch in from a nil opening on 2 April 2026.",
    () => ["bndh-l-and-mcf-dp-gr", "bandhan-amc-ltd-bandhan-mf-bandhan-arbitrage-fund-direct-pl-growth"]
      .every((k) => { const p = pos("bandhan-mutual-fund-8652064", k); return !!p && p.dated && p.dateSources.includes("allotments"); })],
  ["Ajay Jaisinghani | HDFC Securities 3110320", "Man Industries, Deepak Fertilisers and Kingfa purchase dates", "The 30 June review's transaction history dates every unit held, carried through the account's own later sales (Man Industries 10 January and 25 July 2025; Deepak Fertilisers 30 July 2024; Kingfa 22 November 2024).",
    () => ["man-industries-india", "deepak-fertilisers-and-petrochemicals", "kingfa-science-and-technology-india"]
      .every((k) => { const p = pos(HDFC_SEC, k); return !!p && p.dated && p.dateSources.includes("review-lots"); })],
  ["Ajay and Ankita Jaisinghani | Green Lantern 510861 and 510854", "Purchase dates for Ingersoll Rand, Ratnamani, Anup Engineering and Vedanta Aluminium", "Green Lantern's own from-inception trade records date every stock held; Vedanta Aluminium through the parent's purchases and the 30 April 2026 demerger.",
    () => !pmsGroups.has("green-lantern-capital-llp-510861") && !pmsGroups.has("green-lantern-capital-llp-510854")],
  ["Ajay Jaisinghani | MOPWM", "SOTEFIN (private investment valuation)", "Now listed and priced on the ICICI statement, so it is no longer valued at cost; its cost and dates are carried there (above).",
    () => !privateRows.some((r) => /sotefin/i.test(r.name))],
  ["Ajay Jaisinghani | Motilal 1201090012539150", "Nuvama Wealth Management", "The 31 October 2026 Motilal holding statement holds 9,500 shares, which the family's review dates and costs exactly through the split of December 2025; the 3,695 was the 31 July transaction tape's stale closing (Stage 10pz).",
    () => !movement(MO_AJAY, "nuvama-wealth-management") && F.recovered.some((r) => r.accountId === MO_AJAY && r.isin === "INE531F01023" && near(r.quantity, 9500) && r.dated)],
  ["Ajay Jaisinghani | ICICI NSDL 49794950", "Holdings on 31 December 2025 and transactions from 1 January to 31 March 2026", "ICICI's statement of account from 1 January 2025 to 17 November 2026 prints every holding's opening units and each credit and debit since, and walks every position the book counts on the demat to its closing units; the units held on 31 December 2025 and 31 March 2026 follow from it.",
    () => !!iciciWindow && F.positions.filter((p) => p.accountId === ICICI && p.quantity > 0).every((p) => {
      const w = iciciWindow.positionsAsOf.find((x) => x.isin === p.isin);
      return !!w && w.movements != null && near(w.quantity, p.quantity);
    })],
];
const resolvedFailed = RESOLVED.filter(([, , , c]) => !c());
if (resolvedFailed.length) { console.error("These 'resolved' notes are not borne out by the book:", resolvedFailed.map((r) => r[1])); process.exit(1); }

// ── Render ───────────────────────────────────────────────────────────────────
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const rs = (n) => `Rs ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const checkedLong = DATE(CHECKED);

const acctList = (accounts) => accounts.map(([no, owner]) => `${esc(no)} — ${esc(owner)}`).join("<br>");
const PMS_ASK = "The complete from-inception transaction report — every purchase, sale, transfer, bonus and split, with dates and amounts — the latest holding statement, and the holdings and cash on 31 December 2025 and 31 March 2026.";
const FUND_ASK = "The latest fund statement (units, NAV, value and date), the full subscription, drawdown, distribution and redemption history, and — where the fund was held before 1 April 2026 — the value on 31 December 2025 and 31 March 2026.";

// §1 PMS mandates — named, one complete report each
const sPms = PMS_NEED.map((m, i) => `<tr><td>${i + 1}. ${esc(m.manager)}</td><td>${acctList(m.accounts)}</td><td>${m.note ? esc(m.note) : PMS_ASK}</td></tr>`).join("\n");

// §2 AIF & funds — named, statements + full history each
const sFund = FUND_NEED.map((f, i) => `<tr><td>${i + 1}. ${esc(f.fund)}</td><td>${acctList(f.accounts)}</td><td>${f.note ? `${esc(f.note)} ` : ""}${f.ask ? esc(f.ask) : FUND_ASK}</td></tr>`).join("\n");

// §1 direct holdings, per STOCK (the family's instruction, 16 Nov 2026: "where
// are the stock names? … stock ke transaction statement chahiye … dont change
// this"). Each row names the holding and what to send for it; the family needs
// to see which stocks' transaction statements to pull, not just an account list.
const directItems = ITEMS.filter((it) => !it.move);
// The family asked (16 Nov 2026) to keep the stock names but make the "what to
// send" column just "transaction records" — not the per-stock explanations.
// The specific note on each holding is still held in the book (it.send) and is
// what the check() above validates; it is simply not printed here.
const DIRECT_SEND = "Complete transaction statement — every purchase, sale and transfer, with dates and amounts.";
const s1 = directItems.map((it, i) => {
  const units = it.unitsText ? `<br>Recorded shares / units: ${esc(it.unitsText)}` : it.units != null ? `<br>Recorded shares / units: ${fmt(it.units)}${it.unitsNote ? ` (${esc(it.unitsNote)})` : ""}` : "";
  return `<tr><td>${esc(it.holder)}<br>${esc(it.account)}</td><td>${i + 1}. ${esc(it.what)}${units}</td><td>${DIRECT_SEND}</td><td>${esc(it.from)}</td></tr>`;
}).join("\n");

// RESOLVED is still validated above (so a request already answered can never be
// printed), but the family asked (16 Nov 2026) to drop the "no longer needed"
// table from the client's copy — it is housekeeping, not something to act on.

const wordmark = readFileSync(join(ROOT, "public/brand/glow-ventures-wordmark.png")).toString("base64");
const logo = `<img src="data:image/png;base64,${wordmark}" alt="Glow Ventures" style="width:38mm;height:auto;display:block">`;
const html = `<!doctype html><html><head><meta charset="utf-8"><title>Glow Ventures — records still needed (short list)</title><style>
@page { size: A4 landscape; margin: 16mm 12mm 16mm 12mm; }
* { box-sizing: border-box; }
body { font-family: Arial, Helvetica, sans-serif; color: #1e293b; font-size: 9.5pt; margin: 0; }
h1 { font-size: 19pt; margin: 4mm 0 2mm; color: #1e293b; }
h2 { font-size: 15pt; margin: 6mm 0 2mm; color: #1e293b; break-after: avoid; }
p.lead { color: #475569; font-size: 9pt; margin: 0 0 4mm; line-height: 1.4; }
p.note { color: #334155; font-size: 9pt; margin: 0 0 5mm; line-height: 1.4; background: #f8fafc; border-left: 1mm solid #94a3b8; padding: 2.5mm 3.5mm; }
table { width: 100%; border-collapse: collapse; margin: 0 0 5mm; }
thead { display: table-header-group; }
tr { break-inside: avoid; }
th { background: #26364a; color: #fff; text-align: left; font-weight: bold; padding: 2.6mm 3mm; font-size: 9pt; }
td { padding: 2.6mm 3mm; vertical-align: top; border-bottom: 0.3mm solid #dbe2ea; line-height: 1.35; }
tbody tr:nth-child(even) td { background: #f1f5f9; }
.names col.c1 { width: 28%; } .names col.c2 { width: 22%; } .names col.c3 { width: 50%; }
.names2 col.c1 { width: 58%; } .names2 col.c2 { width: 42%; }
.s1 col.c1 { width: 19%; } .s1 col.c2 { width: 24%; } .s1 col.c3 { width: 44%; } .s1 col.c4 { width: 13%; }
.s4 col.c1 { width: 25%; } .s4 col.c2 { width: 25%; } .s4 col.c3 { width: 50%; }
.newpage { break-before: page; }
@media print { .screen-brand { display: none; } }
</style></head><body>
<div class="screen-brand">${logo}</div>
<h1>Records still needed from the client — short list</h1>
<p class="lead">Checked ${checkedLong} against the dashboard's records (latest statement dated ${DATE(F.bookAsOf)}). This is the short cleanup list, in the order to work through it: the family's own direct holdings first (section 1), then the PMS mandates (section 2), then the AIF and other funds (section 3). For the PMS mandates and the funds there is no stock-by-stock list to go through — one complete set of records for each named manager or fund answers everything we need.</p>
<h2>1. Direct holdings — the stock transaction statements still needed</h2>
<p class="lead">For each holding below, send that stock or fund's complete transaction statement — every purchase, sale, transfer, bonus and split, with dates and amounts. That one statement answers its cost and its purchase dates; nothing more is needed per holding.</p>
<table class="s1"><colgroup><col class="c1"><col class="c2"><col class="c3"><col class="c4"></colgroup>
<thead><tr><th>Holder and account</th><th>Stock, fund or file</th><th>Exactly what to send</th><th>Ask for it from</th></tr></thead><tbody>
${s1}
</tbody></table>
<p class="note"><b>Start-of-year holdings for these accounts.</b> To measure this year's return from its start, we also need the holdings on <b>31 December 2025</b> and <b>31 March 2026</b> — the number of every share and fund held (we value them ourselves, so no manager valuation is needed): the holding statements for <b>HDFC Securities 3110320</b> and the <b>five Motilal demats</b>, and one <b>consolidated account statement (CAS)</b> for 1 January to 31 March 2026 for the mutual-fund folios opened before 2026.</p>
<h2 class="newpage">2. PMS mandates — send the complete records for each</h2>
<p class="lead">Ask each manager below for one complete set of records (the ask is the same for all). This single report replaces any stock-by-stock list: it answers the purchase dates, the current holdings and the start-of-year value together.</p>
<table class="names"><colgroup><col class="c1"><col class="c2"><col class="c3"></colgroup>
<thead><tr><th>PMS manager</th><th>Account — owner</th><th>What to send</th></tr></thead><tbody>
${sPms}
</tbody></table>
<h2>3. AIF and other funds — send the statement and full history for each</h2>
<p class="lead">Ask each fund below for what its row names — for most, its statements and full transaction history. One export per fund answers the current value, the transactions and the start-of-year position together.</p>
<table class="names"><colgroup><col class="c1"><col class="c2"><col class="c3"></colgroup>
<thead><tr><th>Fund</th><th>Folio / account — owner</th><th>What to send</th></tr></thead><tbody>
${sFund}
</tbody></table>
<p class="note"><b>Private companies (unlisted stakes) — nothing needed for now.</b> The family also holds ${privateHolders} private companies (the unlisted stakes shown in the consolidated review, such as Blue Ashva, Everest Fleet and the AngelList deals). The dashboard carries these at the review's own cost values (MOPWM, as at 30 June 2026), with no gain shown — they are not required for the current book. If a more recent valuation, funding round, statement or exit exists for any of them, send it and we will update that value.</p>
</body></html>`;

const CANDIDATES = [process.env.CHROME, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/opt/pw-browsers/chromium-1194/chrome-linux/chrome", "/usr/bin/chromium", "/usr/bin/google-chrome"].filter(Boolean);
const executablePath = CANDIDATES.find((p) => existsSync(p));
if (!executablePath) { console.error("No Chrome/Edge found; set CHROME."); process.exit(1); }
const browser = await chromium.launch({ executablePath });
const page = await browser.newPage();
await page.setContent(html, { waitUntil: "load" });
const band = (side, inner) => `<div style="font-family:Arial,Helvetica,sans-serif;font-size:7pt;color:#64748b;width:100%;margin:0 12mm;${side}">${inner}</div>`;
await page.pdf({
  path: OUT, format: "A4", landscape: true, printBackground: true, displayHeaderFooter: true,
  margin: { top: "16mm", bottom: "16mm", left: "12mm", right: "12mm" },
  headerTemplate: band("border-bottom:0.3mm solid #dbe2ea;padding-bottom:1mm;display:flex;align-items:center;justify-content:space-between;", `${logo}<span>Records still needed (short list) | Checked ${checkedLong}</span>`),
  footerTemplate: band("border-top:0.3mm solid #dbe2ea;padding-top:2mm;display:flex;justify-content:space-between;",
    `<span>Quantities refer to the named saved records; later transactions may change them.</span><span>Page <span class="pageNumber"></span></span>`),
});
await browser.close();
if (process.env.HTML_OUT) writeFileSync(process.env.HTML_OUT, html);
console.log(`${OUT.replace(ROOT + "\\", "").replace(ROOT + "/", "")}: ${directItems.length} direct-holding records, ${PMS_NEED.length} PMS mandates, ${FUND_NEED.length} AIF/funds, ${privateHolders} private companies folded into one note. (${RESOLVED.length} resolved and ${OPENINGS.length} start-of-year gaps still validated against the book.)`);
