// DSP MUTUAL FUND — the AMC's since-inception account statement, a transaction
// ledger per scheme that ends, for both of these folios, REDEEMED TO NIL.
//
// Ajay's folio 5799104 (3 Jun 2019 → 19 Nov 2026) and Ankita's 5827311 hold
// three DSP schemes — Mid Cap (Direct Growth), the Liquidity/Overnight parking
// funds it was switched through, and a daily-IDCW liquid fund — every one
// redeemed to zero units by 2024. So the account carries NO market value today;
// what the statement is the only source for is the dated purchase, switch and
// redemption history behind the family's realised gain (the no-survivorship
// rule: an exited holding stays in since-inception gain and capital deployed).
//
// ── WHY NOT THE DISTRIBUTOR ─────────────────────────────────────────────────
//
// The statement names MOTILAL OSWAL WEALTH MANAGEMENT LTD as its DISTRIBUTOR
// (ARN INP000004409) in the footer, and the generic classifier read that as the
// issuer. It is not: the document is issued by DSP (dspim.com, DSP MUTUAL FUND),
// and the distributor a statement merely names is not the house that made it —
// the same rule `nsdlDemat`/`classify` apply to ICICI and HDFC. `classify.mjs`
// routes it on DSP's own letterhead, ahead of the Motilal keyword match.
//
// ── A SWITCH IS INTERNAL, A PURCHASE AND A REDEMPTION ARE NOT ───────────────
//
// `Switch In - From Liquidity Fund` and `Switch Out - To Mid Cap Fund` move
// money BETWEEN two schemes of the same folio — no external cash crosses the
// account, and counting a switch as a contribution would double the capital the
// family put in. Only the opening `Purchase` (external money in) and the closing
// `Redemption` (external money out) are external flows; switches are recorded
// with their own kind and are not external capital.
import { makeHolding, makeCashFlow, makeTotals } from "../lib/document.mjs";
import { parseNum } from "../lib/parseNum.mjs";
import { toIso } from "../lib/classify.mjs";
import { resolveOwner } from "../../../shared/owners.mjs";

export const PROVIDER = "DSP Mutual Fund";

const warn = (w, code, detail) => w.push({ code, detail });
// A money/unit token: grouped digits, a dot, decimals, maybe wrapped in parens
// (a debit — switch out or redemption) and maybe trailing.
const NUM = String.raw`\(?-?[\d,]+\.\d+\)?`;
const n = (s) => {
  const t = String(s ?? "").trim();
  const neg = /^\(.*\)$/.test(t);
  const v = parseNum(t.replace(/[()]/g, ""));
  return v == null ? null : neg ? -v : v;
};
const DAY = String.raw`\d{2}/\d{2}/\d{4}`;

export function extract({ grid, meta = {} }) {
  const warnings = [];
  // DSP stamps a build tag on some rows (`… 3,010.549 EISC-KADAMKIR-16.18.0-…`);
  // it is page furniture bled into the line and is stripped before parsing so a
  // row still ends on its own Unit Balance.
  const lines = (grid?.pages ?? []).flatMap((p) => String(p.text ?? "").split("\n"))
    .map((l) => l.replace(/[ \t]+/g, " ").replace(/\s+EISC-[A-Z0-9().\-]+\s*$/i, "").trim());
  const text = lines.join("\n");
  // DSP's own letterhead; the distributor's name in the footer does not issue it.
  if (!/\bDSP\b/.test(text) || !/dspim\.com|DSP\s+MUTUAL\s+FUND/i.test(text)) return null;

  const folio = (/Folio\s*No\.?\s*:?\s*(\d{4,})/i.exec(text) ?? /Account\/Folio\s*No\.?\s*:?\s*(\d{4,})/i.exec(text) ?? [])[1] ?? null;
  // The folio line repeats the holder: `Folio No 5799104 ; Ajay Jaisinghani`.
  const owner = (new RegExp(`Folio\\s*No\\s*${folio ?? "\\d+"}\\s*;\\s*([A-Za-z][A-Za-z .]+?)\\s*(?:Page|$)`, "i").exec(text) ?? [])[1]?.trim()
    ?? (/Account Statement\s*\n+([A-Z][A-Za-z .]+?)\s*\n/.exec(grid.pages?.[0]?.text ?? "") ?? [])[1]?.trim()
    ?? null;
  const period = /From\s+(\d{2}-[A-Z]{3}-\d{4})\s+To\s+(\d{2}-[A-Z]{3}-\d{4})/i.exec(text);
  const periodFrom = toIso(period?.[1]);
  const periodTo = toIso(period?.[2]);

  const resolved = resolveOwner(owner)?.owner ?? null;
  if (!resolved) warn(warnings, "owner-unresolved", `\`${owner ?? "(folio holder not read)"}\` matches no canonical owner in shared/owners.mjs`);

  // ── per-scheme ledgers ────────────────────────────────────────────────────
  const schemes = new Map();
  let current = null;
  for (const line of lines) {
    const head = new RegExp(`^(.+?)\\s+ISIN\\s*:\\s*(IN[EF][A-Z0-9]{9})\\b`).exec(line);
    if (head) {
      const isin = head[2];
      if (!schemes.has(isin)) schemes.set(isin, { name: head[1].trim(), isin, rows: [] });
      current = schemes.get(isin);
      continue;
    }
    if (current) current.rows.push(line);
  }

  const holdings = [];
  const flows = [];
  for (const g of schemes.values()) {
    const moves = [];
    let balance = null, failed = false;
    const fail = (d) => { failed = true; warn(warnings, "unit-ledger-not-reconciled", `${g.name}: ${d}`); };
    for (const line of g.rows) {
      const open = new RegExp(`^Opening Balance as on\\s+(${DAY})\\s+(${NUM})$`).exec(line);
      if (open) { if (balance !== null) { fail("repeated opening"); break; } balance = n(open[2]); continue; }
      // date, type, then amount NAV price units unitBalance
      const m = new RegExp(`^(${DAY})\\s+(.+?)\\s+(${NUM})\\s+(${NUM})\\s+(${NUM})\\s+(${NUM})\\s+(${NUM})$`).exec(line);
      if (!m) {
        // A real transaction this reader did not parse must not pass silently.
        if (new RegExp(`^${DAY}\\s+(Purchase|Switch|Redemption|Reinvest|Dividend|Systematic)`, "i").test(line)) fail(`unread movement: ${line}`);
        continue;
      }
      if (balance === null) { fail(`movement before any opening balance: ${line}`); break; }
      const [, d, typeRaw, amtS, navS, priceS, unitsS, balS] = m;
      const date = toIso(d);
      const amount = n(amtS), nav = n(navS), units = n(unitsS), printedBalance = n(balS);
      const type = typeRaw.trim();
      // The UNIT BALANCE walk is the integrity gate: the running units must
      // reproduce the statement's printed Unit Balance on every row, or the block
      // is not published. units × NAV is only a SOFT cross-check — a switch or a
      // redemption prints the REQUESTED round rupee amount (or the amount net of
      // STT), not units × NAV, so a round-amount switch of ₹14,00,000 executes as
      // 19,482.522 units × 71.86 = ₹14,00,013, a ₹13 gap that is not an error.
      if (nav && Math.abs(Math.abs(units) * nav - Math.abs(amount)) > Math.abs(amount) * 2e-4 + 2) {
        warn(warnings, "amount-not-units-times-nav", `${g.name} ${date}: printed amount ${amount} vs units × NAV ${(units * nav).toFixed(2)} (${type}) — the amount is the instruction, the units are the execution`);
      }
      balance = Math.round((balance + units) * 1000) / 1000;
      if (Math.abs(balance - printedBalance) > 5e-4) { fail(`${date}: running units ${balance} ≠ printed ${printedBalance} (${type})`); break; }
      const kind = /^Purchase/i.test(type) ? "contribution"
        : /^Redemption/i.test(type) ? "withdrawal"
        : /^Switch/i.test(type) ? "switch"
        : "other";
      moves.push(makeCashFlow({
        date, security: g.name, isin: g.isin, kind,
        description: type.replace(/\s*-\s*(UTR|INP)\b.*$/i, "").trim(),
        amount, netAmount: amount, units, balance,
        notes: `source transaction NAV ${nav}${kind === "switch" ? "; internal switch between schemes of this folio, not external capital" : ""}`,
      }));
    }
    // The ledger's own closing: the last printed Unit Balance.
    if (balance === null) { warn(warnings, "no-opening-balance", `${g.name}: no \`Opening Balance as on\` row`); continue; }
    if (!failed) {
      flows.push(...moves);
      holdings.push(makeHolding({
        security: g.name, isin: g.isin, assetClass: "Mutual Fund", quantity: balance,
        // Redeemed to nil is a MEASURED zero. A non-nil balance must carry its
        // own printed closing NAV; this statement prints a transaction NAV only,
        // never a closing valuation, so a surviving balance is left unvalued.
        marketPrice: null, marketValue: balance === 0 ? 0 : null,
        source: meta.docKey,
      }));
    }
  }

  if (!folio || !resolved || !holdings.length) {
    warn(warnings, "folio-fields-missing", "DSP folio identity, holder or a nil/valued holding could not be read");
  }
  return {
    provider: PROVIDER, reportType: "holdings", accountNo: folio,
    owner: resolved?.displayName ?? owner ?? null, ownerId: resolved?.ownerId ?? null,
    asOf: periodTo, periodFrom, periodTo, engagement: "Direct",
    providerEngagement: "DSP Mutual Fund folio (distributed by Motilal Oswal Wealth, ARN INP000004409)",
    holdings, cashFlows: flows,
    totals: makeTotals({
      totalMarketValue: holdings.every((h) => h.printed?.marketValue != null) ? holdings.reduce((s, h) => s + (h.printed.marketValue ?? 0), 0) : null,
      positionCount: holdings.length, source: meta.docKey,
    }),
    sections: { ledger: { name: "Source unit and cash ledger", rows: [["date", "scheme", "kind", "amount", "units", "balance"],
      ...flows.map((f) => [f.date, f.security, f.kind, f.amount, f.units, f.balance])] } },
    warnings,
    status: !holdings.length ? "failed" : warnings.some((w) => w.code === "unit-ledger-not-reconciled" || w.code === "folio-fields-missing" || w.code === "no-opening-balance") ? "partial" : "ok",
  };
}
